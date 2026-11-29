import { spawn } from 'node:child_process';
import { z } from 'zod';
import { findCatalogProblem, getEntryPoint, type CatalogProblem } from '../../data/questionCatalog.js';
import { buildBatchExecutionSource } from '../execution/harnessBuilder.js';
import { compareOutputs, parseBatchCasesOutput } from '../execution/outputNormalizer.js';
import { getStudioChallenge, masteryPatternTerms } from './catalogLoader.js';
import { makeCanaryToken, maskSecretsAndPii, runOutputGate } from './gates.js';
import { checkSolutionLeak } from './verifier.js';

export const hintApprovalSchema = z.object({
  level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  body: z.string().min(8).max(4000).refine(body => body.trim().length >= 8),
}).strict();

export function getHintReviewQuestion(problemId: string) {
  const problem = findCatalogProblem(problemId);
  if (!problem || !['practice', 'daily', 'mastery'].includes(problem.owner)) return;
  const studio = getStudioChallenge(problemId);
  const mastery = studio?.owner === 'mastery' ? studio.entry : undefined;
  return {
    problem,
    mastery,
    title: mastery?.title ?? problem.title,
    statement: mastery?.statement.description ?? problem.description,
  };
}

function runTrustedReference(problem: CatalogProblem, language: string, code: string, cases: NonNullable<CatalogProblem['testCases']>) {
  if (language !== 'python' && language !== 'javascript') return Promise.resolve(false);
  const wrapped = buildBatchExecutionSource(language, code, cases, { functionNameHint: getEntryPoint(problem, language) });
  const program = language === 'python'
    ? process.env.PRISMCODE_PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
    : process.execPath;
  const args = language === 'python' ? ['-I', '-c', wrapped.code] : ['--input-type=commonjs', '-e', wrapped.code];
  // These sources come exclusively from the checked-in catalog. Reviewer input is never executed.
  return new Promise<boolean>(resolve => {
    const child = spawn(program, args, {
      windowsHide: true, timeout: 4000, stdio: ['pipe', 'pipe', 'ignore'],
      env: {
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
        LOCALAPPDATA: process.env.LOCALAPPDATA, USERPROFILE: process.env.USERPROFILE,
      },
    });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', chunk => {
      output += chunk;
      if (output.length > 128_000) child.kill();
    });
    child.stdin.on('error', () => child.kill());
    child.on('error', () => resolve(false));
    child.on('close', status => {
      if (status !== 0) return resolve(false);
      const results = parseBatchCasesOutput(output);
      resolve(cases.every(test => {
        const actual = results.get(test.caseNumber);
        return actual && !actual.error && compareOutputs(test.expected, actual.resultValue ?? '', Boolean(problem.orderInvariant));
      }));
    });
    child.stdin.end(wrapped.stdin);
  });
}

const catalogChecks = new Map<string, Promise<boolean>>();

export async function verifyHintForApproval(
  target: NonNullable<ReturnType<typeof getHintReviewQuestion>>,
  hint: z.infer<typeof hintApprovalSchema>,
): Promise<'passed' | 'unsafe' | 'catalog_failed'> {
  const { problem, mastery } = target;
  const facts = { problemId: problem.id, mode: mastery ? 'mastery' as const : 'learn' as const,
    effectiveHintLevel: hint.level, masteryDiagnosed: false };
  const gate = runOutputGate(hint.body, facts, {
    canaries: [makeCanaryToken(problem.id)],
    masteryAvoidKeywords: mastery ? masteryPatternTerms(mastery) : undefined,
  });
  if (!gate.ok || gate.sanitizedText !== hint.body || maskSecretsAndPii(hint.body).maskedSecrets.length
    || (await checkSolutionLeak(hint.body, facts)).leaked) return 'unsafe';

  let verification = catalogChecks.get(problem.id);
  if (!verification) {
    verification = (async () => {
      const cases = [...(problem.testCases ?? []), ...(mastery?.statement.examples ?? problem.examples ?? [])
        .map(({ input, output }, index) => ({ input, expected: output, caseNumber: 1000 + index }))];
      if (!cases.some(test => 'isHidden' in test && test.isHidden) || new Set(cases.map(test => test.caseNumber)).size !== cases.length) return false;
      const reference = mastery ? { language: 'python', code: mastery.referenceCode } : problem.editorial?.referenceCode;
      if (!reference || !await runTrustedReference(problem, reference.language.toLowerCase(), reference.code, cases)) return false;
      if (!mastery) return true;
      // Hidden Mastery fixtures are scale benchmarks and can deliberately time out brute-force code.
      const crossCheck = cases.filter(test => !('isHidden' in test && test.isHidden));
      return crossCheck.length > 0 && Boolean(mastery.bruteForceCode.trim())
        && runTrustedReference(problem, 'python', mastery.bruteForceCode, crossCheck);
    })().catch(() => false);
    catalogChecks.set(problem.id, verification);
  }
  if (await verification) return 'passed';
  catalogChecks.delete(problem.id);
  return 'catalog_failed';
}
