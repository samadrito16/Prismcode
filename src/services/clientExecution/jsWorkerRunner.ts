import type { ClientExecutionResult } from './types';

async function transpileTypeScript(code: string): Promise<string> {
  const ts = await import('typescript');
  const source = ts.createSourceFile('main.ts', code, ts.ScriptTarget.Latest);
  if (ts.isExternalModule(source)) {
    throw new Error('Static imports and exports are not supported. Run TypeScript as a single script.');
  }
  const result = ts.transpileModule(code, {
    fileName: 'main.ts',
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    reportDiagnostics: true,
  });
  const errors = result.diagnostics?.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  if (errors?.length) {
    throw new Error(errors.map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')).join('\n'));
  }
  return result.outputText;
}

/**
 * Generates the worker script code
 */
function createWorkerScript(): string {
  return `
    self.onmessage = async function(e) {
      var data = e.data || {};
      var code = data.code || '';
      var stdin = data.stdin || '';
      var id = data.id;

      var logs = [];
      function serialize(arg) {
        if (arg === undefined) return 'undefined';
        if (arg === null) return 'null';
        if (typeof arg === 'object') {
          try {
            return JSON.stringify(arg, null, 2);
          } catch (err) {
            return String(arg);
          }
        }
        return String(arg);
      }

      var customConsole = {
        log: function() {
          var args = Array.prototype.slice.call(arguments);
          logs.push(args.map(serialize).join(' '));
        },
        info: function() {
          var args = Array.prototype.slice.call(arguments);
          logs.push('[INFO] ' + args.map(serialize).join(' '));
        },
        warn: function() {
          var args = Array.prototype.slice.call(arguments);
          logs.push('[WARN] ' + args.map(serialize).join(' '));
        },
        error: function() {
          var args = Array.prototype.slice.call(arguments);
          logs.push('[ERROR] ' + args.map(serialize).join(' '));
        },
        table: function(data) {
          try {
            logs.push('[TABLE]\\n' + JSON.stringify(data, null, 2));
          } catch (e) {
            logs.push('[TABLE] ' + String(data));
          }
        },
        dir: function() {
          var args = Array.prototype.slice.call(arguments);
          logs.push(args.map(serialize).join(' '));
        },
        debug: function() {
          var args = Array.prototype.slice.call(arguments);
          logs.push('[DEBUG] ' + args.map(serialize).join(' '));
        }
      };

      // Stdin reader helpers
      var stdinLines = stdin ? stdin.split(/\\r?\\n/) : [];
      if (data.interactive && stdin.charCodeAt(stdin.length - 1) === 10) stdinLines.pop();
      var stdinIndex = 0;
      var needsInput = false;
      var inputPending = {};
      function readline() {
        if (stdinIndex < stdinLines.length) {
          return stdinLines[stdinIndex++];
        }
        if (data.interactive && !data.inputEnded) {
          needsInput = true;
          throw inputPending;
        }
        if (!data.interactive && !stdin) needsInput = true;
        return null;
      }
      function readAll() {
        if (!stdin && data.interactive && !data.inputEnded) {
          needsInput = true;
          throw inputPending;
        }
        if (!stdin && !data.interactive) needsInput = true;
        return stdin;
      }
      function prompt(msg) {
        if (msg) logs.push(String(msg));
        return readline();
      }

      var startTime = performance.now();
      try {
        // Execute in isolated function scope
        var AsyncFunction = Object.getPrototypeOf(async function() {}).constructor;
        var fn = new AsyncFunction('console', 'readline', 'readAll', 'prompt', 'stdin', code);
        var result = await fn(customConsole, readline, readAll, prompt, stdin);
        var elapsed = Math.round(performance.now() - startTime);

        var serializedReturn = undefined;
        if (result !== undefined) {
          serializedReturn = serialize(result);
        }

        self.postMessage({
          id: id,
          success: true,
          needsInput: needsInput,
          logs: logs,
          returnValue: serializedReturn,
          runtimeMs: elapsed
        });
      } catch (err) {
        var elapsed = Math.round(performance.now() - startTime);
        self.postMessage({
          id: id,
          success: false,
          needsInput: needsInput,
          logs: logs,
          error: err === inputPending ? undefined : (err && (err.message || String(err))) || 'Unknown runtime error',
          stack: err && err.stack,
          runtimeMs: elapsed
        });
      }
    };
  `;
}

/**
 * Runs JavaScript or TypeScript code inside a dedicated Web Worker sandbox
 * with console capture, stdin handling, and timeout termination.
 */
export async function runJsInWorker(
  code: string,
  stdin: string = '',
  isTypeScript: boolean = false,
  timeoutMs: number = 5000,
  inputMode?: { ended: boolean },
): Promise<ClientExecutionResult> {
  let executableCode = code;
  if (isTypeScript) {
    try {
      executableCode = await transpileTypeScript(code);
    } catch (error) {
      return {
        success: false,
        verdict: 'Compilation Error',
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        runtimeMs: 0,
        engine: 'isolated-worker',
      };
    }
  }
  const workerBlob = new Blob([createWorkerScript()], { type: 'application/javascript' });
  const workerUrl = URL.createObjectURL(workerBlob);

  return new Promise<ClientExecutionResult>((resolve) => {
    let worker: Worker | null = null;
    let timeoutTimer: any = null;
    let isSettled = false;

    const cleanup = () => {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
      if (worker) {
        worker.terminate();
        worker = null;
      }
      URL.revokeObjectURL(workerUrl);
    };

    try {
      worker = new Worker(workerUrl);
    } catch (err: any) {
      cleanup();
      resolve({
        success: false,
        verdict: 'Runtime Error',
        stdout: '',
        stderr: `Failed to initialize isolated Web Worker: ${err?.message || err}`,
        runtimeMs: 0,
        engine: 'isolated-worker',
      });
      return;
    }

    const runId = 'js-' + Math.random().toString(36).substring(2, 9);

    timeoutTimer = setTimeout(() => {
      if (isSettled) return;
      isSettled = true;
      cleanup();
      resolve({
        success: false,
        verdict: 'Time Limit Exceeded',
        stdout: '',
        stderr: `Time Limit Exceeded (${timeoutMs}ms): Execution took too long and was terminated to protect browser responsiveness.\n\nTip: Check for infinite loops (e.g. while (true) {}) or heavy recursion.`,
        runtimeMs: timeoutMs,
        engine: 'isolated-worker',
        details: 'Execution timed out',
      });
    }, timeoutMs);

    worker.onmessage = (event: MessageEvent) => {
      if (isSettled) return;
      const data = event.data || {};
      if (data.id !== runId) return;

      isSettled = true;
      cleanup();

      const logs: string[] = data.logs || [];
      const stdout = logs.join('\n');
      const runtimeMs = Math.max(1, Number(data.runtimeMs) || 1);

      if (data.success) {
        resolve({
          success: true,
          verdict: 'Accepted',
          stdout,
          needsInput: data.needsInput === true,
          returnValue: data.returnValue,
          runtimeMs,
          engine: 'isolated-worker',
        });
      } else {
        const errorMsg = data.error || 'Execution encountered a runtime error';
        resolve({
          success: false,
          verdict: 'Runtime Error',
          stdout,
          needsInput: data.needsInput === true,
          stderr: errorMsg,
          runtimeMs,
          engine: 'isolated-worker',
        });
      }
    };

    worker.onerror = (errEvent: ErrorEvent) => {
      if (isSettled) return;
      isSettled = true;
      cleanup();

      resolve({
        success: false,
        verdict: 'Runtime Error',
        stdout: '',
        stderr: `Worker error: ${errEvent.message || 'Script compilation or execution failed'}`,
        runtimeMs: 0,
        engine: 'isolated-worker',
      });
    };

    worker.postMessage({
      id: runId,
      code: executableCode,
      stdin,
      interactive: Boolean(inputMode),
      inputEnded: inputMode?.ended,
    });
  });
}
