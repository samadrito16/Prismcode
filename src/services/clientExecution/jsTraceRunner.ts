import { restrictWorkerGlobals, runIsolatedWorker } from '../../lib/isolatedWorker';
import type { ExecutionTraceResult, TraceRequestOptions } from '../../types/scrubber';

export function supportsVisualTrace(language: string) {
  return ['python', 'javascript', 'typescript'].includes(language);
}

export function prepareTraceProgram(options: TraceRequestOptions & { countOnly?: boolean }): Promise<Awaited<ReturnType<typeof import('./jsTraceInstrument').prepareJsTrace>>> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./jsTraceCompileWorker.ts', import.meta.url), { type: 'module' });
    const finish = () => { clearTimeout(timer); worker.terminate(); };
    const fail = (message: string) => { finish(); reject(new Error(message)); };
    const timer = setTimeout(() => fail('Trace preparation timed out.'), 15_000);
    worker.onmessage = ({ data }) => {
      if (data.error) { fail(data.error); return; }
      finish();
      resolve(data.result);
    };
    worker.onerror = () => fail('The trace compiler worker could not start.');
    worker.postMessage(options);
  });
}

export async function runJsTrace(options: TraceRequestOptions): Promise<ExecutionTraceResult> {
  try {
    if (options.code.length > 65_536) throw new Error('Trace execution supports up to 65,536 characters.');
    const [{ code, args, argsName, runtimeName, rootName }, { traceRuntimeSource }] = await Promise.all([
      prepareTraceProgram(options), import('./jsTraceRuntime'),
    ]);
    const maxSteps = Math.min(400, Math.max(1, Math.floor(options.maxSteps ?? 400)));
    const runtime = traceRuntimeSource();
    const program = `
      const send = self.postMessage.bind(self);
      (${restrictWorkerGlobals.toString()})();
      const factory = (${runtime.factory});
      const execute = (${runtime.execute});
      const run = new (Object.getPrototypeOf(async function () {}).constructor)(
        ${JSON.stringify(runtimeName)}, ${JSON.stringify(rootName)}, ${JSON.stringify(argsName)}, ${JSON.stringify('"use strict";\n' + code)}
      );
      const finish = result => send({ result });
      const args = JSON.parse(${JSON.stringify(JSON.stringify(args))});
      for (const i of ${JSON.stringify(args.flatMap((arg, i) => arg === undefined ? [i] : []))}) args[i] = undefined;
      execute((runtime, root) => run(runtime, root, args), ${JSON.stringify(options.code)}, ${maxSteps}, finish, factory)
        .then(finish, error => send({ error: String(error) }));
    `;
    return await runIsolatedWorker(program, 'Trace execution exceeded the 3-second limit.');
  } catch (error) {
    return {
      success: false, error: error instanceof Error ? error.message : String(error), code: options.code,
      steps: [], totalSteps: 0, truncated: false,
    };
  }
}
