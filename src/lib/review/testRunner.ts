import { runIsolatedPreview } from '../isolatedPreview';
import { transpileModuleSource } from '../../../backend/src/services/review/moduleSource';
export { stripTypeScriptSyntax, transpileModuleSource } from '../../../backend/src/services/review/moduleSource';

import {
  ReviewFile,
  ReviewScenario,
  ReviewTestResult,
} from '../../types/review';

/**
 * Minimal browser-safe Buffer shim for Node utilities (e.g. cursorCodec.ts).
 */
function createBrowserBuffer() {
  return {
    from(input: string, encoding: 'utf8' | 'base64' = 'utf8') {
      if (encoding === 'base64') {
        const bin = atob(input);
        return {
          toString(outEnc: 'utf8' | 'base64' = 'utf8') {
            if (outEnc === 'base64') return input;
            const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
            return new TextDecoder().decode(bytes);
          },
        };
      }
      const utf8Bytes = new TextEncoder().encode(input);
      return {
        toString(outEnc: 'utf8' | 'base64' = 'utf8') {
          if (outEnc === 'utf8') return input;
          let bin = '';
          utf8Bytes.forEach((b) => {
            bin += String.fromCharCode(b);
          });
          return btoa(bin);
        },
      };
    },
  };
}

/** Build the local runner. Production executes it in an opaque-origin frame. */
export function buildClientJsReviewProgram(scenario: ReviewScenario, edits: Record<string, string>): string {
  if (!scenario.testSuite) throw new Error('Missing Review test suite.');
  const modules = Object.fromEntries(scenario.files.map(file => [
    file.filename, transpileModuleSource(file.filename, edits[file.filename] ?? file.content),
  ]));
  return 'return (' + runReviewModules.toString() + ')(' + JSON.stringify(modules) + ', ('
    + scenario.testSuite.harnessCode + '), (' + createBrowserBuffer.toString() + ')());';
}

function runReviewModules(
  files: Record<string, string>,
  runTests: (context: unknown) => unknown,
  buffer: ReturnType<typeof createBrowserBuffer>,
) {
  let cache: Record<string, { exports: unknown }> = Object.create(null);
  const external: Record<string, unknown> = Object.create(null);
  const globals: Record<string, unknown> = { Buffer: buffer, process: { env: {} } };

  const context = {
    require(request: string) {
      if (Object.prototype.hasOwnProperty.call(external, request)) return external[request];
      const clean = request.replace(/^\.\//, '');
      const resolved = [clean, clean + '.js', clean + '.ts'].find(name => Object.prototype.hasOwnProperty.call(files, name));
      if (!resolved) throw new Error('Unknown module: ' + request);
      if (Object.prototype.hasOwnProperty.call(cache, resolved)) return cache[resolved].exports;

      const module: { exports: unknown } = { exports: {} };
      cache[resolved] = module;
      const factory = new Function('module', 'exports', 'require', ...Object.keys(globals), files[resolved]);
      factory(module, module.exports, context.require, ...Object.values(globals));
      return module.exports;
    },
    resetModules() { cache = Object.create(null); },
    setExternalModule(name: string, value: unknown) { external[name] = value; },
    setGlobal(name: string, value: unknown) { globals[name] = value; },
  };
  return runTests(context);
}

async function executeClientJsSuite(scenario: ReviewScenario, edits: Record<string, string>): Promise<ReviewTestResult[]> {
  const start = performance.now();
  const raw = await runIsolatedPreview<Array<Partial<ReviewTestResult>>>(buildClientJsReviewProgram(scenario, edits));
  if (!Array.isArray(raw)) throw new Error('The local runner returned an invalid report.');
  return scenario.testSuite!.testCases.map(test => {
    const result = raw.find(item => item?.testId === test.id);
    return {
      testId: test.id, title: test.title, passed: result?.passed === true,
      error: typeof result?.error === 'string' ? result.error.slice(0, 1200) : undefined,
      expected: typeof result?.expected === 'string' ? result.expected.slice(0, 1200) : undefined,
      actual: typeof result?.actual === 'string' ? result.actual.slice(0, 1200) : undefined,
      durationMs: Math.max(1, Math.round(performance.now() - start)),
    };
  });
}

interface BackendReviewRunResponse {
  success: boolean;
  runtimeMs: number;
  error?: string;
  results: Array<Partial<ReviewTestResult>>;
}

/**
 * Executes a Python scenario through the isolated backend container runner.
 */
async function executeBackendContainerSuite(
  scenario: ReviewScenario,
  editedFiles: Record<string, string>,
): Promise<ReviewTestResult[]> {
  const suite = scenario.testSuite;
  if (!suite) return [];

  const filesPayload = scenario.files.map((f: ReviewFile) => ({
    filename: f.filename,
    content: editedFiles[f.filename] ?? f.content,
  }));

  const { apiRequest } = await import('../api');
  const response = await apiRequest<BackendReviewRunResponse>('/review/run', {
    method: 'POST',
    body: JSON.stringify({
      scenarioId: scenario.id,
      files: filesPayload,
    }),
  });

  if (!response.success && response.results.length === 0) {
    return suite.testCases.map((tc) => ({
      testId: tc.id,
      title: tc.title,
      passed: false,
      error: response.error || 'Execution failed before tests could complete.',
      durationMs: response.runtimeMs,
    }));
  }

  return suite.testCases.map((tc) => {
    const match = response.results.find((r) => r.testId === tc.id);
    return {
      testId: tc.id,
      title: tc.title,
      passed: Boolean(match?.passed),
      error: match?.error,
      expected: match?.expected,
      actual: match?.actual,
      durationMs: match?.durationMs ?? response.runtimeMs,
    };
  });
}

export async function runReviewScenarioTests(
  scenario: ReviewScenario,
  editedFiles: Record<string, string>,
): Promise<ReviewTestResult[]> {
  if (!scenario.testSuite) {
    throw new Error(`No test suite configured for scenario ${scenario.id}`);
  }

  if (scenario.testSuite.executionMode === 'client_js') {
    return executeClientJsSuite(scenario, editedFiles);
  }

  return executeBackendContainerSuite(scenario, editedFiles);
}
