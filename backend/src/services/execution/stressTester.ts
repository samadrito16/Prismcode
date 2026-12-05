import { getEntryPoint, type CatalogProblem } from '../../data/questionCatalog.js';
import { AppError } from '../../middleware/errorHandler.js';
import { estimateComplexity } from '../../shared/stressTester/complexityEstimator.js';
import {
  generateScaleInputs, generateStressInputs, inferInputSchema, inputWeight, parseExample,
  serializeInput, shrinkInputs, type GeneratedInput,
} from '../../shared/stressTester/inputGenerator.js';
import type { ComplexityProfile, DiagnosticRequest, ScalePoint, StressReport } from '../../shared/stressTester/types.js';
import { runTestCases, type BatchExecutionResult, type TestCaseEvaluation } from '../onlineCompilerService.js';
import { parseCanonical } from './outputNormalizer.js';

const maximumCases = 40;
const maximumResultLength = 12_000;
const timedRuntimes = new Set(['python', 'javascript', 'typescript']);

function runtimeInput(entry: GeneratedInput, language: string) {
  return timedRuntimes.has(language) ? JSON.stringify(Object.values(entry.args)) : entry.input;
}

function casesFor(inputs: GeneratedInput[], language: string) {
  return inputs.map((entry, i) => ({ caseNumber: i + 1, input: runtimeInput(entry, language), expected: '' }));
}

function resultsFor(batch: BatchExecutionResult): Map<number, TestCaseEvaluation> {
  return new Map(batch.cases.filter(item => !item.stderr && !item.notRun).map(result => [result.caseNumber, result]));
}

function referenceFor(problem: CatalogProblem) {
  const published = problem.editorial?.referenceCode;
  const alternative = Object.entries(problem.references ?? {}).find(([, code]) => code);
  if (published?.code) return { language: published.language.toLowerCase(), code: published.code };
  if (alternative?.[1]) return { language: alternative[0], code: alternative[1] };
  throw new AppError('A verified reference is unavailable for this question.', 422, 'REFERENCE_UNAVAILABLE');
}

function sameValue(expected: unknown, actual: unknown): boolean {
  if (expected === actual) return true;
  if (typeof expected === 'number' && typeof actual === 'number') return Math.abs(expected - actual) < 1e-5;
  if (Array.isArray(expected) || Array.isArray(actual)) {
    return Array.isArray(expected) && Array.isArray(actual) && expected.length === actual.length
      && expected.every((item, i) => sameValue(item, actual[i]));
  }
  if (!expected || !actual || typeof expected !== 'object' || typeof actual !== 'object') return false;
  const entries = Object.entries(expected);
  return entries.length === Object.keys(actual).length && entries.every(([key, value]) =>
    Object.hasOwn(actual, key) && sameValue(value, (actual as Record<string, unknown>)[key]));
}

function equivalent(problem: CatalogProblem, entry: GeneratedInput, expectedText: string, actualText: string): boolean {
  const expected = parseCanonical(expectedText);
  const actual = parseCanonical(actualText);
  if (sameValue(expected, actual)) return true;
  if (problem.id === 'find-peak-element' && typeof actual === 'number' && Number.isInteger(actual) && Array.isArray(entry.args.nums)) {
    const values = entry.args.nums.map(Number);
    return actual >= 0 && actual < values.length && values[actual] > (values[actual - 1] ?? -Infinity)
      && values[actual] > (values[actual + 1] ?? -Infinity);
  }
  if (problem.id === 'three-sum-closest-target' && typeof actual === 'number' && typeof expected === 'number'
    && typeof entry.args.target === 'number' && Array.isArray(entry.args.nums)) {
    const target = entry.args.target;
    const values = entry.args.nums.map(Number);
    if (Math.abs(actual - target) !== Math.abs(expected - target)) return false;
    return values.some((first, i) => {
      const seen = new Set<number>();
      for (let j = i + 1; j < values.length; j++) {
        if (seen.has(actual - first - values[j])) return true;
        seen.add(values[j]);
      }
      return false;
    });
  }
  if (!problem.orderInvariant || !Array.isArray(expected) || !Array.isArray(actual) || expected.length !== actual.length) return false;
  if (problem.id === 'k-closest-points-origin' && Array.isArray(entry.args.points)) {
    const source = [...entry.args.points];
    const distance = (point: unknown) => Array.isArray(point) ? point.reduce((sum, value) => sum + Number(value) ** 2, 0) : Infinity;
    const boundary = Math.max(...expected.map(distance));
    return actual.every(point => {
      const i = source.findIndex(item => sameValue(item, point));
      if (i < 0 || distance(point) > boundary) return false;
      source.splice(i, 1);
      return true;
    }) && !source.some(point => distance(point) < boundary);
  }
  if (problem.id === 'telemetry-top-k-error-codes' && Array.isArray(entry.args.codes)) {
    const frequencies = new Map<unknown, number>();
    for (const code of entry.args.codes) frequencies.set(code, (frequencies.get(code) ?? 0) + 1);
    const boundary = Math.min(...expected.map(code => frequencies.get(code) ?? 0));
    return new Set(actual).size === actual.length && actual.every(code => (frequencies.get(code) ?? -1) >= boundary)
      && [...frequencies].every(([code, count]) => count <= boundary || actual.includes(code));
  }
  const asKeys = (values: unknown[]) => values.map(value => JSON.stringify(problem.id === 'four-sum' && Array.isArray(value)
    ? [...value].sort((a, b) => Number(a) - Number(b)) : value)).sort();
  return sameValue(asKeys(expected), asKeys(actual));
}

export async function findCounterexample(problem: CatalogProblem, request: DiagnosticRequest, run = runTestCases): Promise<StressReport> {
  const started = performance.now();
  const deadline = started + 20_000;
  const schema = inferInputSchema(problem);
  if (!schema) throw new AppError('A diagnostic input could not be generated for this question.', 422, 'INPUT_UNAVAILABLE');
  const reference = referenceFor(problem);
  const fingerprint = (args: Record<string, unknown>) => JSON.stringify(Object.values(args));
  const hidden = new Set((problem.testCases ?? []).filter(test => test.isHidden).flatMap(test => {
    const parsed = parseExample(test.input);
    if (!parsed) return [];
    const values = parsed.positional ? Object.values(parsed.args) : schema.fields.map(field => parsed.args[field.name]);
    return values.length === schema.fields.length ? [JSON.stringify(values)] : [];
  }));
  const tried = new Set<string>();
  let casesTested = 0, shrinkChecks = 0;
  const maxCases = Math.min(maximumCases, request.maxCases ?? maximumCases);
  type Mismatch = { entry: GeneratedInput; expected: string; actual: string };
  const order = (left: GeneratedInput, right: GeneratedInput) => inputWeight(left.args) - inputWeight(right.args)
    || left.input.length - right.input.length;
  const learnerOptions = { orderInvariant: problem.orderInvariant, isolatedOnly: true, captureCaseErrors: true,
    functionNameHint: getEntryPoint(problem, request.language) };
  const referenceOptions = { orderInvariant: problem.orderInvariant, isolatedOnly: true,
    functionNameHint: getEntryPoint(problem, reference.language) };

  async function evaluate(entries: GeneratedInput[], shrinking = false): Promise<Mismatch[]> {
    const selected: GeneratedInput[] = [];
    for (const entry of entries) {
      if (tried.size >= maxCases) break;
      if (tried.has(entry.input) || hidden.has(fingerprint(entry.args))) continue;
      tried.add(entry.input);
      selected.push(entry);
    }
    if (!selected.length) return [];
    if (shrinking) shrinkChecks += selected.length;
    const oracleCases = casesFor(selected, reference.language);
    const expectedBatch = await run(reference.language, reference.code, oracleCases, referenceOptions);
    if (expectedBatch.executionUnavailable) throw new AppError('The judge is unavailable. Try again in a moment.', 503, 'JUDGE_UNAVAILABLE');
    const expected = resultsFor(expectedBatch);
    const valid = oracleCases.filter(test => {
      const result = expected.get(test.caseNumber);
      return result && result.actual.length <= maximumResultLength;
    });
    if (!valid.length) return [];
    const learner = await run(request.language, request.code, valid.map(test => ({ ...test, input: runtimeInput(selected[test.caseNumber - 1], request.language) })), learnerOptions);
    if (learner.executionUnavailable) throw new AppError('The judge is unavailable. Try again in a moment.', 503, 'JUDGE_UNAVAILABLE');
    if (learner.verdict === 'Compilation Error') throw new AppError('Your code did not compile. Run the example to see its compiler output.', 422, 'LEARNER_COMPILATION');
    const actual = new Map(learner.cases.filter(result => result.caseError || !result.stderr && !result.notRun)
      .map(result => [result.caseNumber, result]));
    const failures: Mismatch[] = [];
    for (const test of valid) {
      const result = actual.get(test.caseNumber);
      if (!result) continue;
      casesTested++;
      const value = expected.get(test.caseNumber)!.actual;
      const entry = selected[test.caseNumber - 1];
      if (result.caseError || !equivalent(problem, entry, value, result.actual)) {
        failures.push({ entry, expected: value, actual: result.caseError ? 'Runtime error' : result.actual.slice(0, maximumResultLength) });
      }
    }
    return failures.sort((a, b) => order(a.entry, b.entry));
  }

  const sample = problem.examples[0];
  const generated = generateStressInputs(schema, request.seed, Math.max(1, maxCases - 4));
  if (sample && generated.length < maxCases - 3) {
    generated.unshift({ args: schema.args, input: serializeInput(schema, schema.args), size: inputWeight(schema.args), tier: 'boundary' });
  }
  let smallest = (await evaluate(generated))[0];
  if (!casesTested) throw new AppError('No generated case produced results from both solutions. Run the example and try again.', 422, 'NO_COMPARISONS');
  let granularity = 2;
  for (let round = 0; smallest && tried.size < maxCases && round < 5 && performance.now() < deadline; round++) {
    const fresh = shrinkInputs(schema, smallest.entry, granularity).sort(order)
      .filter(entry => !hidden.has(fingerprint(entry.args)) && !tried.has(entry.input));
    const candidates = [...new Map(fresh.map(candidate => [candidate.input, candidate])).values()];
    if (candidates.length === 0) { granularity *= 2; continue; }
    // Test the biggest reduction and a smaller edit before expanding the search.
    const batch = candidates.length === 1 ? candidates : [candidates[0], candidates[candidates.length - 1]];
    const improved = (await evaluate(batch, true))[0];
    if (improved) { smallest = improved; granularity = 2; } else granularity *= 2;
  }
  return {
    failingCase: smallest ? { input: smallest.entry.input, expected: smallest.expected, actual: smallest.actual } : null,
    casesTested, shrinkChecks, elapsedMs: Math.round(performance.now() - started),
  };
}

function median(values: number[]) {
  const sorted = values.sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export async function profileComplexity(problem: CatalogProblem, request: DiagnosticRequest, run = runTestCases): Promise<ComplexityProfile> {
  const started = performance.now();
  const deadline = started + 20_000;
  const schema = inferInputSchema(problem);
  if (!schema) throw new AppError('A diagnostic input could not be generated for this question.', 422, 'INPUT_UNAVAILABLE');
  const sizes = generateScaleInputs(schema).slice(0, Math.floor((request.maxCases ?? maximumCases) / 3));
  if (sizes.length < 3) throw new AppError('This question has too few distinct valid input sizes to estimate growth.', 422, 'INSUFFICIENT_SIZES');
  const options = { isolatedOnly: true, measureDuration: timedRuntimes.has(request.language),
    functionNameHint: getEntryPoint(problem, request.language) };
  const points: ScalePoint[] = [];
  let casesTested = 0;
  const check = (batch: BatchExecutionResult) => {
    if (batch.executionUnavailable) throw new AppError('The judge is unavailable. Try again in a moment.', 503, 'JUDGE_UNAVAILABLE');
    if (batch.verdict === 'Compilation Error') throw new AppError('Your code did not compile. Run the example to see its compiler output.', 422, 'LEARNER_COMPILATION');
    return resultsFor(batch);
  };
  if (options.measureDuration) {
    const tests = sizes.flatMap(entry => [entry, entry, entry]);
    const runs = check(await run(request.language, request.code, casesFor(tests, request.language), options));
    for (const [i, entry] of sizes.entries()) {
      const measured = [1, 2, 3].map(offset => runs.get(i * 3 + offset)?.measuredRuntimeMs)
        .filter((ms): ms is number => ms !== undefined && ms > 0);
      casesTested += measured.length;
      // Discard the first run when all three ran. This reduces JIT warm-up effects.
      if (measured.length >= 2) points.push({ size: entry.size, runtimeMs: median(measured.slice(-2)) });
    }
  } else {
    // Languages without a per-call clock use the existing judge's isolated runtime per size.
    for (const entry of sizes) {
      if (performance.now() >= deadline) break;
      const runResult = await run(request.language, request.code, casesFor([entry], request.language), options);
      if (!check(runResult).size) break;
      casesTested++;
      points.push({ size: entry.size, runtimeMs: runResult.runtimeMs });
    }
  }
  if (!points.length) throw new AppError('The program did not finish any scaling cases. Run the example and try again.', 422, 'NO_MEASUREMENTS');
  return { points, casesTested, estimate: estimateComplexity(points),
    targetComplexity: problem.editorial?.timeComplexity ?? null, elapsedMs: Math.round(performance.now() - started) };
}
