import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
import { goldenSolutions } from './goldenSolutions.js';
import { findCatalogProblem, getEntryPoint } from '../../src/data/questionCatalog.js';
import { buildBatchExecutionSource } from '../../src/services/execution/harnessBuilder.js';
import { compareOutputs, parseBatchCasesOutput } from '../../src/services/execution/outputNormalizer.js';
import type { SandboxRunnerFn } from '../../src/services/ai/verifier.js';

export interface GoldenCase {
  id: string;
  problemId: string;
  operator: string;
  baseline: string;
  mutant: string;
  oldLine: string;
  newLine: string;
  killedBy: number[];
}
const allowedSources = new Set(Object.values(goldenSolutions));
// This is a deterministic fixture evaluator, NOT an untrusted-code sandbox.
// Nothing from a model, a learner, an environment variable, or a file argument is executed.
export const fixtureRunner: SandboxRunnerFn = async (language, source, cases, options = {}) => {
  assert.equal(language, 'javascript');
  assert.ok(allowedSources.has(source), 'Only reviewed golden fixtures and enumerated AST mutants can execute');
  const { code, stdin } = buildBatchExecutionSource(language, source, cases, options);
  let stdout = '';
  let error = '';
  const started = performance.now();
  try {
    vm.runInNewContext(code, {
      require(name: string) { assert.equal(name, 'fs'); return { readFileSync: () => stdin }; },
      process: { stdout: { write: (chunk: string) => { stdout += chunk; if (stdout.length > 1_000_000) throw new Error('Fixture output limit'); } } },
      console: { log() {}, error() {} },
    // The checked-in judge locates its entry function via eval. Sources are allowlisted above.
    }, { timeout: 100, contextCodeGeneration: { strings: true, wasm: false } });
  } catch (err) { error = err instanceof Error ? err.message : 'Fixture execution failed'; }
  const parsed = parseBatchCasesOutput(stdout);
  const evaluations = cases.map(item => {
    const result = parsed.get(item.caseNumber);
    return { ...item, actual: result?.resultValue ?? '',
      passed: !error && !result?.error && Boolean(result) && compareOutputs(item.expected, result?.resultValue ?? '', options.orderInvariant),
      stderr: error || result?.error };
  });
  const totalPassed = evaluations.filter(item => item.passed).length;
  return { success: totalPassed === cases.length, verdict: totalPassed === cases.length ? 'Accepted' : 'Wrong Answer',
    runtimeMs: performance.now() - started, memoryMb: 0, totalPassed, totalTests: cases.length, cases: evaluations };
};

function enumerateMutations(source: string) {
  const ast = ts.createSourceFile('fixture.js', source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const replacements: Record<string, string[]> = {
    '<': ['<=', '>', '>='], '<=': ['<', '>', '>='], '>': ['>=', '<', '<='], '>=': ['>', '<', '<='],
    '===': ['!=='], '!==': ['==='], '+': ['-', '*'], '-': ['+', '*'], '*': ['+', '-'], '/': ['*', '+'],
    '&&': ['||'], '||': ['&&'], '+=': ['-=', '*='], '-=': ['+='],
  };
  const results: Array<{ source: string; oldLine: string; newLine: string; operator: string }> = [];
  function visit(node: ts.Node) {
    const target = ts.isBinaryExpression(node) ? node.operatorToken : ts.isNumericLiteral(node) ? node : null;
    if (target) {
      const text = target.getText(ast);
      const alternatives = ts.isNumericLiteral(target) ? ['0', '1', '2', '3'].filter(value => value !== text) : replacements[text] ?? [];
      for (const replacement of alternatives) {
        const start = target.getStart(ast), end = target.end;
        const lineStart = source.lastIndexOf('\n', start) + 1;
        const nextNewline = source.indexOf('\n', end);
        const lineEnd = nextNewline < 0 ? source.length : nextNewline;
        const oldLine = source.slice(lineStart, lineEnd);
        const newLine = source.slice(lineStart, start) + replacement + source.slice(end, lineEnd);
        if (source.indexOf(oldLine) !== source.lastIndexOf(oldLine)) continue;
        const mutant = source.slice(0, start) + replacement + source.slice(end);
        results.push({ source: mutant, oldLine, newLine, operator: `${text}->${replacement}@${start}` });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return results;
}

export async function buildGoldenSet() {
  const cases: GoldenCase[] = [];
  const perProblem: Record<string, { candidates: number; killed: number; equivalentOnCorpus: number; runtimeRejected: number }> = {};
  for (const [problemId, baseline] of Object.entries(goldenSolutions)) {
    const problem = findCatalogProblem(problemId)!;
    assert.ok(problem.testCases?.some(item => item.isHidden) && problem.testCases.some(item => !item.isHidden), problemId);
    const options = { functionNameHint: getEntryPoint(problem, 'javascript'), orderInvariant: problem.orderInvariant, isolatedOnly: true };
    const verified = await fixtureRunner('javascript', baseline, problem.testCases!, options);
    assert.equal(verified.success, true, `Golden baseline must pass all catalog tests: ${problemId}; failed ${verified.cases.filter(item => !item.passed).map(item => item.caseNumber)}`);
    const stats = perProblem[problemId] = { candidates: 0, killed: 0, equivalentOnCorpus: 0, runtimeRejected: 0 };
    const unique = new Set<string>();
    for (const mutant of enumerateMutations(baseline)) {
      if (unique.has(mutant.source)) continue;
      unique.add(mutant.source);
      allowedSources.add(mutant.source);
      stats.candidates++;
      const result = await fixtureRunner('javascript', mutant.source, problem.testCases!, options);
      if (result.success) { stats.equivalentOnCorpus++; continue; }
      // Only concrete wrong answers seed golden cases. Timeouts/errors cannot inflate the count.
      if (result.cases.some(item => item.stderr)) { stats.runtimeRejected++; continue; }
      stats.killed++;
      const id = problemId + '-' + crypto.createHash('sha256').update(mutant.source).digest('hex').slice(0, 12);
      cases.push({ id, problemId, baseline, mutant: mutant.source, oldLine: mutant.oldLine, newLine: mutant.newLine,
        operator: mutant.operator, killedBy: result.cases.filter(item => !item.passed).map(item => item.caseNumber) });
      if (stats.killed === 15) break;
    }
    assert.ok(stats.killed >= 3, `${problemId} needs at least three distinct wrong-answer mutants`);
  }
  assert.ok(cases.length >= 150, `Need at least 150 unique killed mutants; obtained ${cases.length}`);
  assert.equal(new Set(cases.map(item => item.id)).size, cases.length);
  return { cases, perProblem };
}
