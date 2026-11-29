import { z } from 'zod';
import { findCatalogProblem, getEntryPoint } from '../../data/questionCatalog.js';
import { BACKEND_LANGUAGES } from '../languageRegistry.js';
import { runTestCases } from '../onlineCompilerService.js';
import { extractCodeBlocks, maskSecretsAndPii } from './gates.js';
import { getStudioChallenge } from './catalogLoader.js';
import type { ServerFacts } from './types.js';

export type SandboxRunnerFn = typeof runTestCases;

const patchSchema = z.object({
  explanation: z.string().trim().min(1).max(1800),
  oldText: z.string().max(1400),
  newText: z.string().max(1400),
}).strict();

export const FIX_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    explanation: { type: 'string' },
    oldText: { type: 'string' },
    newText: { type: 'string' },
  },
  required: ['explanation', 'oldText', 'newText'],
};

export function parseFixResponse(text: string) {
  try {
    const parsed = patchSchema.safeParse(JSON.parse(text.trim()));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function executionOptions(problem: NonNullable<ReturnType<typeof findCatalogProblem>>, language: string) {
  return { orderInvariant: problem.orderInvariant, functionNameHint: getEntryPoint(problem, language), isolatedOnly: true };
}

function passesAll(result: Awaited<ReturnType<SandboxRunnerFn>>, count: number): boolean {
  return count > 0 && !result.executionUnavailable && result.success && result.verdict === 'Accepted'
    && result.totalTests === count && result.totalPassed === count && result.cases.length === count
    && result.cases.every(test => test.passed && !test.notRun)
    && new Set(result.cases.map(test => test.caseNumber)).size === count;
}

export async function runPreflightDiagnosis({
  problemId, language, userCode, sandboxRunner = runTestCases, canRunSandbox,
}: {
  problemId: string;
  language: string;
  userCode: string;
  sandboxRunner?: SandboxRunnerFn;
  canRunSandbox: boolean;
}): Promise<string> {
  const problem = findCatalogProblem(problemId);
  const visibleTests = problem?.testCases?.filter(test => !test.isHidden) ?? [];
  if (!canRunSandbox || !problem || !Object.hasOwn(BACKEND_LANGUAGES, language) || !visibleTests.length) return '';
  try {
    const result = await sandboxRunner(language, userCode, visibleTests, {
      ...executionOptions(problem, language),
      earlyExit: true,
    });
    if (result.executionUnavailable) return '';
    const failure = result.cases.find(test => !test.passed && !test.notRun);
    const logs = [
      result.verdict,
      failure && `Visible case: input ${failure.input}; expected ${failure.expected}; actual ${failure.actual}`,
      failure?.stderr || result.stderr,
    ].filter(Boolean).join('\n');
    return maskSecretsAndPii(logs).maskedText.slice(0, 8192);
  } catch {
    return '';
  }
}

export async function verifyFixPatch({
  patch, facts, originalCode, sandboxRunner = runTestCases, canRunSandbox,
}: {
  patch: NonNullable<ReturnType<typeof parseFixResponse>>;
  facts: ServerFacts;
  originalCode: string;
  sandboxRunner?: SandboxRunnerFn;
  canRunSandbox: boolean;
}): Promise<{ candidateCode: string | null; verified: boolean }> {
  const problem = facts.problemId ? findCatalogProblem(facts.problemId) : undefined;
  const tests = problem?.testCases;
  const language = facts.language;
  const oldText = patch.oldText.replace(/\r\n/g, '\n');
  const newText = patch.newText.replace(/\r\n/g, '\n');
  const code = originalCode.replace(/\r\n/g, '\n');
  const index = code.indexOf(oldText);
  const changedLines = Math.max(oldText.split('\n').length, newText.split('\n').length);
  if (!canRunSandbox || !problem || !tests || !language || !Object.hasOwn(BACKEND_LANGUAGES, language) || !oldText.trim() || index < 0
    || code.indexOf(oldText, index + 1) >= 0 || oldText === newText || changedLines > 5
    || !tests.some(test => test.isHidden) || !tests.some(test => !test.isHidden)
    || maskSecretsAndPii(newText).maskedSecrets.length > 0) {
    return { candidateCode: null, verified: false };
  }
  const candidate = code.slice(0, index) + newText + code.slice(index + oldText.length);
  if (maskSecretsAndPii(candidate).hadSecrets) return { candidateCode: null, verified: false };
  try {
    const result = await sandboxRunner(language, candidate, tests, executionOptions(problem, language));
    if (passesAll(result, tests.length)) {
      return {
        verified: true,
        candidateCode: originalCode.includes('\r\n') ? candidate.replace(/\n/g, '\r\n') : candidate,
      };
    }
  } catch {
    // The learner can still use the editor and the standard judge.
  }
  return { candidateCode: null, verified: false };
}

export function tokenSimilarity(a: string, b: string): number {
  const tokenize = (source: string) => source.match(/[\w]+|[^\s\w]/g) ?? [];
  const shingles = (tokens: string[]) => new Set(tokens.slice(3).map((_, index) => tokens.slice(index, index + 4).join(' ')));
  const left = shingles(tokenize(a));
  const right = shingles(tokenize(b));
  if (!left.size || !right.size) return 0;
  const common = [...left].filter(token => right.has(token)).length;
  return common / (left.size + right.size - common);
}

export async function checkSolutionLeak(
  text: string,
  facts: Pick<ServerFacts, 'problemId' | 'language' | 'effectiveHintLevel'>,
  sandboxRunner: SandboxRunnerFn = runTestCases,
  canRunSandbox = false,
): Promise<{ leaked: boolean }> {
  const fences = [...text.matchAll(/^\s*(?:```|~~~)([^\n]*)\n([\s\S]*?)^\s*(?:```|~~~)\s*$/gm)];
  const blocks = [...new Set([
    ...extractCodeBlocks(text),
    ...fences.map(match => match[2].trim()),
  ])];
  const problem = facts.problemId ? findCatalogProblem(facts.problemId) : undefined;
  const references = Object.values(problem?.references ?? {}).filter((reference): reference is string => Boolean(reference));
  const studio = getStudioChallenge(facts.problemId);
  if (studio?.owner === 'mastery' && studio.entry.referenceCode) references.push(studio.entry.referenceCode);
  if (blocks.some(block => references.some(reference => tokenSimilarity(block, reference) >= 0.78))) return { leaked: true };
  const looksExecutable = /^\s*(?:(?:async\s+)?(?:def|function|func|fn)\s+|(?:public\s+)?class\s+|#include\s+|(?:let|const|var)\s+\w+\s*=)/mi;
  const executable = blocks.filter(block => looksExecutable.test(block));
  if (executable.length === 0 && looksExecutable.test(text)) executable.push(text);
  const tests = problem?.testCases ?? [];
  const language = facts.language || 'python';
  if (canRunSandbox && problem && Object.hasOwn(BACKEND_LANGUAGES, language) && tests.length && executable.length) {
    try {
      const result = await sandboxRunner(language, executable.join('\n\n'), tests, executionOptions(problem, language));
      if (passesAll(result, tests.length)) return { leaked: true };
    } catch {
      // Code-shaped drafts remain blocked when the judge is unavailable.
    }
  }
  const containsFence = /(?:```|~~~)/.test(text);
  return {
    leaked: executable.length > 0 || (containsFence && (
      facts.effectiveHintLevel < 3 || !fences.length || fences.some(match => !/^(?:text|pseudocode)$/i.test(match[1].trim()))
    )),
  };
}
