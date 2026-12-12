import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { Worker as Thread } from 'node:worker_threads';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const workspace = readFileSync(new URL('../src/pages/Workspace.tsx', import.meta.url), 'utf8');
assert.doesNotMatch(workspace, /clientExecution|pyodide|jsWorkerRunner/);

const source = readFileSync(new URL('../src/services/clientExecution/jsWorkerRunner.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const exports = {};
new Function('exports', 'require', outputText)(exports, require);
const { runJsInWorker } = exports;

// Send the Blob text to a separate thread because Node's Blob URLs are thread-local.
const sources = new Map();
const createObjectURL = URL.createObjectURL.bind(URL);
const revokeObjectURL = URL.revokeObjectURL.bind(URL);
URL.createObjectURL = (blob) => {
  const url = createObjectURL(blob);
  sources.set(url, blob.text());
  return url;
};
URL.revokeObjectURL = (url) => {
  sources.delete(url);
  revokeObjectURL(url);
};
globalThis.Worker = class {
  constructor(url) {
    this.ready = sources.get(url).then((script) => {
      if (this.terminated) return;
      this.worker = new Thread(`
        const { parentPort, workerData } = require('node:worker_threads');
        globalThis.self = { postMessage: (data) => parentPort.postMessage(data) };
        new Function(workerData)();
        parentPort.on('message', (data) => self.onmessage({ data }));
      `, { eval: true, workerData: script });
      this.worker.on('message', (data) => this.onmessage?.({ data }));
      this.worker.on('error', (error) => this.onerror?.(error));
    });
  }
  postMessage(data) { void this.ready.then(() => this.worker?.postMessage(data)); }
  terminate() {
    this.terminated = true;
    this.worker?.terminate();
  }
};

assert.equal((await runJsInWorker('console.log(Number(readline()) + 1)', '41\n')).stdout, '42');
assert.equal((await runJsInWorker('const read = readline; console.log(read())')).needsInput, true);
const twoPrompts = 'const first = prompt("First?"); const second = prompt("Second?"); console.log(JSON.stringify([first, second]));';
const firstPrompt = await runJsInWorker(twoPrompts, '', false, 5000, { ended: false });
assert.equal(firstPrompt.stdout, 'First?');
assert.equal(firstPrompt.needsInput, true);
const secondPrompt = await runJsInWorker(twoPrompts, 'Ada\n', false, 5000, { ended: false });
assert.equal(secondPrompt.stdout, 'First?\nSecond?');
assert.equal(secondPrompt.needsInput, true);
const emptyAnswer = await runJsInWorker(twoPrompts, 'Ada\n\n', false, 5000, { ended: false });
assert.equal(emptyAnswer.stdout, 'First?\nSecond?\n["Ada",""]');
assert.equal(emptyAnswer.needsInput, false);
const endInput = await runJsInWorker(twoPrompts, 'Ada\n', false, 5000, { ended: true });
assert.equal(endInput.stdout, 'First?\nSecond?\n["Ada",null]');
assert.equal((await runJsInWorker('Promise.resolve(42).then(x => console.log(x))')).stdout, '42');
assert.equal((await runJsInWorker('console.log(await Promise.resolve(42))')).stdout, '42');
assert.match((await runJsInWorker('await Promise.reject(new Error("audit error"))')).stderr, /audit error/);
assert.equal((await runJsInWorker('await new Promise(() => {})', '', false, 750)).verdict, 'Time Limit Exceeded');
assert.equal((await runJsInWorker('console.log("recovered")')).stdout, 'recovered');
assert.equal((await runJsInWorker('enum Direction { Up, Down }\nconsole.log(Direction.Down)', '', true)).stdout, '1');
assert.equal((await runJsInWorker('console.log("public hello")', '', true)).stdout, 'public hello');
assert.equal((await runJsInWorker('const identity = <T>(value: T) => value; console.log(identity<number>(await Promise.resolve(42)))', '', true)).stdout, '42');
assert.equal((await runJsInWorker('const value: = 1', '', true)).verdict, 'Compilation Error');
assert.match((await runJsInWorker('import thing from "./thing";', '', true)).stderr, /Static imports/);
console.log('JavaScript and TypeScript runner regressions passed.');

// Opt in with the pinned Pyodide distribution used by the editor.
const pyodideDir = process.env.CODEWISE_TEST_PYODIDE_DIR;
if (pyodideDir) {
  const runtimePath = resolve(pyodideDir);
  const { loadPyodide } = require(resolve(runtimePath, 'pyodide.js'));
  const pythonSource = readFileSync(new URL('../src/services/clientExecution/pyodideRunner.ts', import.meta.url), 'utf8');
  const pythonModule = {};
  const pythonBuild = ts.transpileModule(`${pythonSource}\nexport { createPyodideWorkerScript };`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  new Function('exports', pythonBuild.outputText)(pythonModule);
  const messages = [];
  const self = { postMessage: (message) => messages.push(message) };
  runInNewContext(pythonModule.createPyodideWorkerScript(), {
    self, performance, TextDecoder,
    loadPyodide: () => loadPyodide({ indexURL: runtimePath }),
  });
  await self.onmessage({ data: {
    type: 'RUN', id: 'python-output',
    code: 'import sys\nprint("42 Ω", end="")\nsys.stderr.write("diagnostic")\nraise ValueError("test error")',
  } });
  const result = messages.find((message) => message.id === 'python-output');
  assert.equal(result.type, 'ERROR');
  assert.equal(result.stdout, '42 Ω');
  // Pyodide may prepend already written stderr to the Python exception.
  assert.match(result.stderr + result.error, /diagnostic/);
  assert.match(result.error, /ValueError: test error/);
  await self.onmessage({ data: {
    type: 'RUN', id: 'python-stderr', code: 'import sys\nsys.stderr.write("partial stderr")',
  } });
  const nextRun = messages.find((message) => message.id === 'python-stderr');
  assert.equal(nextRun.type, 'SUCCESS');
  assert.equal(nextRun.stderr, 'partial stderr');
  const program = 'print("Name?", end=" ")\nname = input()\ncity = input("City? ")\nprint(f"{name} lives in {city}")';
  await self.onmessage({ data: { type: 'RUN', id: 'python-prompt', code: program } });
  const prompt = messages.find(message => message.id === 'python-prompt');
  assert.equal(prompt.stdout, 'Name? ');
  assert.match(prompt.error, /EOFError: EOF when reading a line/);
  await self.onmessage({ data: { type: 'RUN', id: 'python-prompt-second', code: program, stdin: 'Ada 🌟\n' } });
  const secondPrompt = messages.find(message => message.id === 'python-prompt-second');
  assert.equal(secondPrompt.stdout, 'Name? City? ');
  assert.match(secondPrompt.error, /EOFError: EOF when reading a line/);
  await self.onmessage({ data: { type: 'RUN', id: 'python-prompt-answer', code: program, stdin: 'Ada 🌟\nParis\n' } });
  const answer = messages.find(message => message.id === 'python-prompt-answer');
  assert.equal(answer.type, 'SUCCESS');
  assert.equal(answer.stdout, 'Name? City? Ada 🌟 lives in Paris\n');
  console.log('Python partial output and input prompt regressions passed.');
}
