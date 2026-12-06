import { Worker } from 'node:worker_threads';
import { randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import { build, type Plugin } from 'esbuild-wasm';
import { getCompilerId } from '../languageRegistry.js';
import { executeCode } from './engine.js';
import { parseReviewReport } from '../review/isolatedVerification.js';
import { projectDispatcherSource } from '../../shared/projects/dispatcher.js';
import { filesForChecks, testEntry, type Check, type ProjectMilestone, type SqlMilestone } from '../../shared/projects/types.js';

function modules(files: Record<string, string>, entry: string): Plugin {
  return {
    name: 'project-files',
    setup(plugin) {
      plugin.onResolve({ filter: /.*/ }, input => {
        const file = input.kind === 'entry-point' ? entry
          : /^\.{1,2}\//.test(input.path) ? posix.normalize(posix.join(posix.dirname(input.importer), input.path)) : '';
        const match = file && ['', '.ts', '.js', '.json', '/index.ts', '/index.js'].map(ext => file + ext)
          .find(key => Object.hasOwn(files, key));
        return match ? { path: match, namespace: 'project' } : { errors: [{ text: 'Cannot resolve ' + input.path }] };
      });
      plugin.onLoad({ filter: /.*/, namespace: 'project' }, ({ path }) => ({
        loader: path.endsWith('.json') ? 'json' : path.endsWith('.ts') ? 'ts' : 'js', contents: files[path],
      }));
    },
  };
}

function verifySql(spec: SqlMilestone, files: Record<string, string>): Promise<Check[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./projectSqlWorker.js', import.meta.url), {
      workerData: { spec, files }, env: {}, resourceLimits: { maxOldGenerationSizeMb: 64 },
    });
    const stop = () => { clearTimeout(timer); void worker.terminate(); };
    const fail = (error: Error) => { stop(); reject(error); };
    const timer = setTimeout(() => fail(new Error('SQL verification timed out.')), 9000);
    worker.once('error', fail);
    worker.once('message', (result: Check[]) => { stop(); resolve(result); });
  });
}

export async function verifyProjectMilestone(milestone: ProjectMilestone, files: Record<string, string>): Promise<Check[]> {
  if (milestone.sql) return verifySql(milestone.sql, files);
  let bundle: string;
  try {
    const result = await build({ entryPoints: [testEntry], plugins: [modules(filesForChecks(milestone, files), testEntry)], bundle: true,
      format: 'cjs', platform: 'browser', write: false, logLevel: 'silent' });
    bundle = result.outputFiles[0].text;
  } catch (error) {
    return [{ testId: 'Compile project', passed: false, error: (error instanceof Error ? error.message : String(error)).slice(0, 600) }];
  }
  const sentinel = '__PROJECT_' + randomBytes(16).toString('hex') + '__';
  const program = `
const report = console.log.bind(console);
const serialize = JSON.stringify.bind(JSON);
const runTests = (${milestone.testScript});
${projectDispatcherSource()}
(async () => {
  const module = { exports: {} };
  Function('module', 'exports', ${JSON.stringify(bundle)})(module, module.exports);
  const rows = await runTests(module.exports, { dispatchRequest });
  report(${JSON.stringify(sentinel)} + serialize(rows));
})().catch(() => { process.exitCode = 1; });
`;
  const result = await executeCode('javascript', getCompilerId('javascript'), program, '', true);
  if (result.exitCode === 0) {
    const report = parseReviewReport(result.stdout, sentinel, milestone.testIds);
    if (report) return report;
  }
  return [{ testId: 'Run isolated checks', passed: false, error: 'The project exited early or timed out.' }];
}
