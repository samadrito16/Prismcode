import { randomBytes } from 'node:crypto';
import { executeCode } from '../execution/engine.js';
import { getCompilerId } from '../languageRegistry.js';
import { buildPythonReviewProgram, isSupportedPythonReviewScenario } from './pythonHarnesses.js';
import { transpileModuleSource } from './moduleSource.js';
import type { StudioChallenge } from '../ai/catalogLoader.js';

type ReviewEntry = Extract<StudioChallenge, { owner: 'review' }>['entry'];
type ReviewFiles = Array<{ path: string; content: string }>;
export type ReviewExecutor = typeof executeCode;
export interface ReviewReportRow {
  testId: string;
  passed: boolean;
  error?: string;
  actual?: string;
  expected?: string;
}

export function parseReviewReport(stdout: string, sentinel: string, testIds: string[]): ReviewReportRow[] | null {
  const frames = stdout.split(/\r?\n/).filter(line => line.startsWith(sentinel));
  if (frames.length !== 1 || frames[0].length > 64_000) return null;
  try {
    const rows: unknown = JSON.parse(frames[0].slice(sentinel.length));
    if (!Array.isArray(rows) || rows.length !== testIds.length) return null;
    const result = new Map<string, ReviewReportRow>();
    const bounded = (value: unknown) => typeof value === 'string' ? value.slice(0, 1200) : undefined;
    for (const row of rows) {
      if (!row || !testIds.includes(row.testId) || result.has(row.testId) || typeof row.passed !== 'boolean') return null;
      result.set(row.testId, { testId: row.testId, passed: row.passed, error: bounded(row.error),
        actual: bounded(row.actual), expected: bounded(row.expected) });
    }
    return testIds.map(id => result.get(id)!);
  } catch {
    return null;
  }
}

function buildJsReviewProgram(harness: string, files: ReviewFiles, sentinel: string): string {
  const modules = Object.fromEntries(files.map(({ path, content }) => [path, transpileModuleSource(path, content)]));
  const payload = Buffer.from(JSON.stringify(modules), 'utf8').toString('base64');
  return `
const files = JSON.parse(Buffer.from(${JSON.stringify(payload)}, 'base64').toString('utf8'));
let cache = Object.create(null);
const externals = Object.create(null);
const globals = { Buffer, process: { env: {} } };
const emit = console.log.bind(console);
const stringify = JSON.stringify.bind(JSON);
function requireLocal(name) {
  if (Object.hasOwn(externals, name)) return externals[name];
  const local = name.replace(/^\\.\\//, '');
  const path = [local, local + '.js', local + '.ts'].find(candidate => Object.hasOwn(files, candidate));
  if (!path) throw Error('Unknown module: ' + name);
  if (Object.hasOwn(cache, path)) return cache[path].exports;
  const module = { exports: {} };
  cache[path] = module;
  const evaluate = new Function('module', 'exports', 'require', ...Object.keys(globals), files[path]);
  evaluate(module, module.exports, requireLocal, ...Object.values(globals));
  return module.exports;
}
const runTests = (${harness});
(async () => {
  const results = await runTests({
    require: requireLocal,
    resetModules() { cache = Object.create(null); },
    setExternalModule(name, value) { externals[name] = value; },
    setGlobal(name, value) { globals[name] = value; },
  });
  emit(${JSON.stringify(sentinel)} + stringify(results));
})().catch(() => { process.exitCode = 1; });
`;
}

export async function verifyReviewRepository(
  entry: ReviewEntry,
  files: ReviewFiles,
  execute: ReviewExecutor = executeCode,
): Promise<boolean> {
  if (!entry.suite.tests.some(test => test.regression) || !entry.suite.tests.some(test => !test.regression)) return false;
  const sentinel = '__CODEWISE_REVIEW_' + randomBytes(16).toString('hex') + '__';
  const python = entry.suite.runtime === 'python';
  if (python ? !isSupportedPythonReviewScenario(entry.id) : !entry.suite.harness) return false;

  try {
    const program = python
      ? buildPythonReviewProgram(entry.id, files.map(({ path, content }) => ({ filename: path, content })))
        .replace('___REVIEW_TEST_RESULTS___', sentinel)
      : buildJsReviewProgram(entry.suite.harness!, files, sentinel);
    const runtime = python ? 'python' : 'javascript';
    const result = await execute(runtime, getCompilerId(runtime), program, '', true);
    if (result.exitCode !== 0) return false;

    return parseReviewReport(result.stdout, sentinel, entry.suite.tests.map(test => test.id))
      ?.every(test => test.passed) === true;
  } catch {
    return false;
  }
}
