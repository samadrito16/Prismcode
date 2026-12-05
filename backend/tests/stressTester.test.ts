import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { test, type Mock } from 'node:test';
import express from 'express';
import cookieParser from 'cookie-parser';
import { allowTestLoopbackHttp, setupLearner } from './ai/support.js';
import { findCatalogProblem, getEntryPoint, getPool, publicQuestion, type CatalogProblem } from '../src/data/questionCatalog.js';
import { buildBatchExecutionSource } from '../src/services/execution/harnessBuilder.js';
import { parseBatchCasesOutput } from '../src/services/execution/outputNormalizer.js';
import { generateScaleInputs, generateStressInputs, inferInputSchema, parseExample } from '../src/shared/stressTester/inputGenerator.js';
import { estimateComplexity } from '../src/shared/stressTester/complexityEstimator.js';

const fixtureUrl = 'http://127.0.0.1:9612/compiler-fixture';
process.env.ONLINECOMPILER_API_URL = fixtureUrl;
process.env.ONLINECOMPILER_API_KEY = 'ci-only-stress-fixture';
const { db, user } = await setupLearner();
const { default: router } = await import('../src/routes/submissionRoutes.js');
const { attachUser } = await import('../src/middleware/auth.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');

const practice = findCatalogProblem('squares-of-sorted-array')!;
const oracle = practice.editorial!.referenceCode!;
const wrong = 'function sortedSquares(nums) { return nums.map(x => x * x); }';
const right = 'function sortedSquares(nums) { return nums.map(x => x * x).sort((a, b) => a - b); }';
const long = 'function sortedSquares(nums) { let total = 0; for (const n of nums) total += n * n; return total; }';
const learners = [wrong, right, long];
const python = process.env.PRISMCODE_PYTHON || 'python';
const compilerRounds: { compiler: string; caseCount: number }[] = [];

function runFixture(language: string, program: string, input: string) {
  const result = spawnSync(language === 'python' ? python : process.execPath,
    language === 'python' ? ['-c', program] : ['--input-type=commonjs', '-e', program], {
      input, encoding: 'utf8', timeout: 4500, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
    });
  if (result.error) throw result.error;
  return result;
}

// Execute only the checked-in reference and these known learner fixtures, using the real judge harness.
(globalThis.fetch as Mock<typeof fetch>).mock.mockImplementation(async (url, options) => {
  assert.equal(String(url), fixtureUrl);
  const { compiler, code, input } = JSON.parse(String(options?.body));
  const language = compiler === 'python-3.14' ? 'python' : 'javascript';
  const trusted = language === 'python' ? [oracle.code] : learners;
  const { cases } = JSON.parse(input);
  assert(cases.length <= 40);
  assert(trusted.some(source => [true, false].some(measureDuration =>
    code === buildBatchExecutionSource(language, source, cases, {
      functionNameHint: getEntryPoint(practice, language), measureDuration,
    }).code)));
  compilerRounds.push({ compiler, caseCount: cases.length });
  const result = runFixture(language, code, input);
  return Response.json({ exit_code: result.status ?? 1, output: result.stdout, error: result.stderr, time: 0.002 });
});

test('published references stay private and all catalog questions have deterministic input schemas', () => {
  const problems = (['practice', 'daily', 'interview', 'placement', 'contest'] as const).flatMap(getPool);
  assert.equal(problems.length, 130);
  for (const problem of problems) {
    const schema = inferInputSchema(problem);
    assert(schema, problem.id);
    assert(problem.editorial?.referenceCode?.code || Object.values(problem.references ?? {}).some(Boolean));
    assert(!('editorial' in publicQuestion(problem)) && !('references' in publicQuestion(problem)));
    const cases = generateStressInputs(schema);
    assert(cases.length > 0 && cases.length <= 36, problem.id);
    assert.deepEqual(cases, generateStressInputs(schema));
    assert(cases.every(value => parseExample(value.input)), problem.id);
  }
  const schema = inferInputSchema(practice)!;
  assert.deepEqual(generateScaleInputs(schema).map(value => value.size), [20, 100, 500, 2000, 8000]);
  for (const { args } of generateStressInputs(schema)) {
    const values = args.nums as number[];
    assert(values.length > 0 && values.every((value, i) => i === 0 || value >= values[i - 1]));
  }
});

test('profile fit recognizes constant, logarithmic, linear, N log N, and quadratic trends', () => {
  const sizes = [20, 100, 500, 2000, 8000];
  for (const [label, model] of [
    ['O(1)', () => 1],
    ['O(log N)', (n: number) => Math.log2(n + 1)],
    ['O(N)', (n: number) => n],
    ['O(N log N)', (n: number) => n * Math.log2(n + 1)],
    ['O(N²)', (n: number) => n ** 2],
  ] as const) {
    assert.equal(estimateComplexity(sizes.map(size => ({ size, runtimeMs: model(size) })))?.complexity, label);
  }
  assert.equal(estimateComplexity([{ size: 20, runtimeMs: 2 }]), null);
});

test('diagnostic APIs compare real outputs, shrink an ordering bug, measure durations, and protect proctored sessions', async t => {
  const app = express();
  app.use(express.json(), cookieParser(), attachUser);
  app.use('/submissions', router);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  const port = address.port;
  allowTestLoopbackHttp(port);
  const token = 'ci-stress-learner';
  await db.createSession({ id: token, userId: user.id,
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 180_000).toISOString() });

  function call(path: string, input: Record<string, unknown>, auth = true) {
    const json = JSON.stringify(input);
    return new Promise<{ status: number; body: any; text: string; cache?: string }>((resolve, reject) => {
      const request = http.request({ hostname: '127.0.0.1', port, method: 'POST', path: '/submissions/' + path,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(json),
          ...(auth ? { Authorization: 'Bearer ' + token } : {}) } }, response => {
        let text = '';
        response.setEncoding('utf8').on('data', chunk => { text += chunk; });
        response.on('end', () => resolve({ status: response.statusCode!, body: JSON.parse(text), text, cache: response.headers['cache-control'] }));
        response.on('error', reject);
      });
      request.on('error', reject);
      request.end(json);
    });
  }

  const args = { problemId: practice.id, language: 'javascript', code: wrong, maxCases: 9 };
  assert.equal((await call('stress-test', args, false)).status, 401);
  assert.equal((await call('stress-test', { ...args, maxCases: 41 })).status, 400);
  assert.equal((await call('stress-test', { ...args, cases: [{ input: 'nums = [42]' }] })).status, 400);
  const first = await call('stress-test', args);
  assert.equal(first.status, 200, first.text);
  assert.equal(first.cache, 'private, no-store');
  assert(first.body.shrinkChecks > 0);
  assert(compilerRounds.filter(round => round.compiler === 'python-3.14').reduce((n, round) => n + round.caseCount, 0) <= 9);
  assert.equal((parseExample(first.body.failingCase.input)?.args.nums as number[]).length, 2);
  assert.notEqual(first.body.failingCase.expected, first.body.failingCase.actual);
  assert(!first.text.includes('referenceCode') && !first.text.includes('references') && !first.text.includes('def sorted'));
  const accepted = await call('stress-test', { ...args, code: right });
  assert.equal(accepted.status, 200, accepted.text);
  assert.equal(accepted.body.failingCase, null);
  const scale = await call('profile-complexity', { ...args, code: long, maxCases: 40 });
  assert.equal(scale.status, 200, scale.text);
  assert.equal(scale.body.points.length, 5);
  assert(scale.body.points.every((point: { runtimeMs: number }) => point.runtimeMs > 0));
  assert.equal(scale.body.targetComplexity, practice.editorial!.timeComplexity);

  const contest = db.getContestById('contest-fixture');
  const routeCases = ['stress-test', 'profile-complexity'];
  for (const endpoint of routeCases) assert.equal((await call(endpoint, { ...args, problemId: 'org-chart-mirror-layout' })).status, 403);
  const started = await db.startPlacementAttempt(user.id, 'stress-proctored-fixture', 5);
  for (const endpoint of routeCases) assert.equal((await call(endpoint, args)).status, 403);
  await db.completePlacementAttempt(user.id, 'stress-proctored-fixture', started.id);
  await db.lockAiForContest(user.id, { ...contest, id: 'stress-fixture-contest', endTime: new Date(Date.now() + 60_000).toISOString() } as NonNullable<typeof contest>);
  for (const endpoint of routeCases) assert.equal((await call(endpoint, args)).status, 403);
});

test('Python and JavaScript harnesses emit positive per-call clock readings', () => {
  for (const language of ['python', 'javascript']) {
    const source = language === 'python' ? 'def solve(xs):\n    return sum(xs)' : 'function solve(xs) { return xs.reduce((a,b) => a+b, 0); }';
    const harness = buildBatchExecutionSource(language, source, [{ caseNumber: 1, input: '[[1,2,3]]', expected: '6' }],
      { functionNameHint: 'solve', measureDuration: true });
    const child = runFixture(language, harness.code, harness.stdin);
    assert.equal(child.status, 0, child.stderr);
    const parsed = parseBatchCasesOutput(child.stdout).get(1);
    assert.equal(parsed?.resultValue, '6');
    assert((parsed?.measuredRuntimeMs ?? 0) > 0);
  }
});

test('all catalog reference implementations execute their generated stress corpus', { timeout: 90_000 }, () => {
  const problems = (['practice', 'daily', 'interview', 'placement', 'contest'] as const).flatMap(getPool);
  const failures: string[] = [];
  for (const problem of problems) {
    const schema = inferInputSchema(problem)!;
    const reference = problem.editorial!.referenceCode!;
    const language = reference.language.toLowerCase();
    const cases = generateStressInputs(schema).map(({ args }, i) => ({
      caseNumber: i + 1, input: JSON.stringify(Object.values(args)), expected: '',
    }));
    const wrapped = buildBatchExecutionSource(language, reference.code, cases, { functionNameHint: getEntryPoint(problem, language) });
    const result = runFixture(language, wrapped.code, wrapped.stdin);
    const outputs = parseBatchCasesOutput(result.stdout);
    const errors = cases.filter(entry => outputs.get(entry.caseNumber)?.resultValue === undefined);
    if (result.status !== 0 || errors.length) failures.push(problem.id + ' (' + errors.length + '/' + cases.length + ') '
      + (outputs.get(errors[0]?.caseNumber)?.error?.split('\n').at(-1) ?? result.stderr).slice(0, 150));
  }
  assert.deepEqual(failures, []);
});
