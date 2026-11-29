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
const BrowserBuffer = {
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

/**
 * Executes a JS/TS review scenario locally using a real CommonJS module cache
 * (preserving circular require semantics!) and injected shims.
 */
async function executeClientJsSuite(
  scenario: ReviewScenario,
  editedFiles: Record<string, string>,
): Promise<ReviewTestResult[]> {
  const suite = scenario.testSuite;
  if (!suite) {
    return [];
  }

  const startTime = performance.now();
  const fileMap: Record<string, string> = {};
  for (const f of scenario.files) {
    fileMap[f.filename] = editedFiles[f.filename] ?? f.content;
  }

  let moduleCache: Record<string, { exports: any }> = {};
  const externalModules: Record<string, any> = {};
  const sandboxGlobals: Record<string, any> = {
    Buffer: BrowserBuffer,
    process: { env: {} },
  };

  function resolveFilename(request: string): string {
    const clean = request.replace(/^\.\//, '');
    if (fileMap[clean] !== undefined) return clean;
    for (const ext of ['.js', '.ts']) {
      if (fileMap[clean + ext] !== undefined) return clean + ext;
    }
    return clean;
  }

  function customRequire(request: string): any {
    if (Object.prototype.hasOwnProperty.call(externalModules, request)) {
      return externalModules[request];
    }

    const resolved = resolveFilename(request);
    if (fileMap[resolved] === undefined) {
      throw new Error(`Cannot find module '${request}'`);
    }

    // Real CommonJS behavior: register empty exports object BEFORE evaluating module body
    if (moduleCache[resolved]) {
      return moduleCache[resolved].exports;
    }

    const mod = { exports: {} as any };
    moduleCache[resolved] = mod;

    const transpiled = transpileModuleSource(resolved, fileMap[resolved]);
    const globalNames = Object.keys(sandboxGlobals);
    const globalValues = globalNames.map((k) => sandboxGlobals[k]);

    const factory = new Function(
      'module',
      'exports',
      'require',
      ...globalNames,
      transpiled,
    );
    factory(mod, mod.exports, customRequire, ...globalValues);

    return mod.exports;
  }

  const ctx = {
    require: customRequire,
    resetModules() {
      moduleCache = {};
    },
    setExternalModule(name: string, impl: any) {
      externalModules[name] = impl;
    },
    setGlobal(name: string, val: any) {
      sandboxGlobals[name] = val;
    },
  };

  const runnerFactory = new Function(`return (${suite.harnessCode});`);
  const runTests = runnerFactory();
  const rawResults: Array<Partial<ReviewTestResult>> = await runTests(ctx);
  const elapsed = Math.max(1, Math.round(performance.now() - startTime));

  return suite.testCases.map((tc) => {
    const match = rawResults.find((r) => r.testId === tc.id);
    return {
      testId: tc.id,
      title: tc.title,
      passed: Boolean(match?.passed),
      error: match?.error,
      expected: match?.expected,
      actual: match?.actual,
      durationMs: elapsed,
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
