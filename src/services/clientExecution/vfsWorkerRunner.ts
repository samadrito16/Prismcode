import type { PracticalFile, TestAssertionResult } from '../../types/practicalCoding';
import { runIsolatedPreview } from '../../lib/isolatedPreview';

function compile(files: PracticalFile[], entry: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./vfsWorker.ts', import.meta.url), { type: 'module' });
    const cleanup = () => { clearTimeout(timer); worker.terminate(); };
    const fail = (message: string) => { cleanup(); reject(new Error(message)); };
    const timer = setTimeout(() => fail('TypeScript compilation exceeded the time limit.'), 15_000);
    worker.onmessage = ({ data }) => {
      if (data.error) return fail(data.error);
      cleanup();
      resolve(data.code);
    };
    worker.onerror = () => fail('The TypeScript compiler worker failed.');
    worker.postMessage({ files, entry });
  });
}

const workerProgram = (code: string, tests: string) => `
  const report = self.postMessage.bind(self);
  const schedule = self.setTimeout.bind(self);
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'indexedDB', 'caches',
    'Worker', 'SharedWorker', 'BroadcastChannel', 'importScripts', 'postMessage']) {
    Object.defineProperty(self, name, { value: undefined });
  }
  const RealDate = Date;
  let now = Date.UTC(2026, 0, 1);
  let nextId = 0;
  let scheduled = false;
  const timers = new Map();
  function tick() {
    scheduled = false;
    const first = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (!first) return;
    const [id, timer] = first;
    now = timer.at;
    if (timer.repeat) timer.at += timer.delay;
    else timers.delete(id);
    try { timer.callback(...timer.args); } catch (error) { report({ error: String(error) }); }
    queueTick();
  }
  function queueTick() {
    if (!scheduled && timers.size) {
      scheduled = true;
      schedule(tick, 0);
    }
  }
  function addTimer(repeat, callback, delay, args) {
    if (typeof callback !== 'function') throw new TypeError('A timer requires a function.');
    const ms = Math.max(repeat ? 1 : 0, Number(delay) || 0);
    timers.set(++nextId, { at: now + ms, delay: ms, callback, args, repeat });
    queueTick();
    return nextId;
  }
  self.setTimeout = (callback, delay, ...args) => addTimer(false, callback, delay, args);
  self.setInterval = (callback, delay, ...args) => addTimer(true, callback, delay, args);
  self.clearTimeout = self.clearInterval = id => timers.delete(id);
  self.Date = new Proxy(RealDate, {
    apply: () => new RealDate(now).toString(),
    construct: (target, args, type) => Reflect.construct(target, args.length ? args : [now], type),
    get: (target, key) => key === 'now' ? () => now : Reflect.get(target, key),
  });
  async function dispatchRequest(handler, { path = '/', method = 'GET', headers, body } = {}) {
    const request = new Request(new URL(path, 'https://workspace.invalid'), { method, headers,
      body: body === undefined ? undefined : JSON.stringify(body) });
    const response = await handler(request);
    if (!(response instanceof Response)) throw new TypeError('Return a Response from the route handler.');
    return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
  }
  (async () => {
    try {
      const module = { exports: {} };
      Function('module', 'exports', ${JSON.stringify(code)})(module, module.exports);
      const results = await (${tests})(module.exports, { dispatchRequest });
      report({ results });
    } catch (error) { report({ error: String(error && error.message || error) }); }
  })();
`;

export async function executeVfsTests(files: PracticalFile[], entry: string, tests: string): Promise<Partial<TestAssertionResult>[]> {
  const code = await compile(files, entry);
  // The iframe gives its blob worker an opaque origin and a network-denying CSP.
  return runIsolatedPreview(`
    return new Promise((resolve, reject) => {
      const blob = URL.createObjectURL(new Blob([${JSON.stringify(workerProgram(code, tests))}], { type: 'text/javascript' }));
      const worker = new Worker(blob);
      const stop = () => { clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(blob); };
      const timer = setTimeout(() => { stop(); reject(new Error('Execution exceeded the 3-second limit.')); }, 3000);
      worker.onmessage = ({ data }) => {
        stop();
        if (data.error) reject(new Error(data.error)); else resolve(data.results);
      };
      worker.onerror = () => { stop(); reject(new Error('The workspace execution worker failed.')); };
    });
  `, undefined, true);
}
