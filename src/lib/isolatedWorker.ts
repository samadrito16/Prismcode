import { runIsolatedPreview } from './isolatedPreview';

/** Learner programs run in a disposable worker created by an opaque, network-denied iframe. */
export function runIsolatedWorker<T>(source: string, timeoutMessage: string): Promise<T> {
  return runIsolatedPreview(`
    return new Promise((resolve, reject) => {
      const blob = URL.createObjectURL(new Blob([${JSON.stringify(source)}], { type: 'text/javascript' }));
      const worker = new Worker(blob);
      const stop = () => { clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(blob); };
      const timer = setTimeout(() => { stop(); reject(new Error(${JSON.stringify(timeoutMessage)})); }, 3000);
      worker.onmessage = ({ data }) => {
        stop();
        if (data.error) reject(new Error(data.error)); else resolve(data.result);
      };
      worker.onerror = () => { stop(); reject(new Error('The execution worker failed.')); };
    });
  `, undefined, true);
}

export function restrictWorkerGlobals() {
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport',
    'indexedDB', 'caches', 'Worker', 'SharedWorker', 'BroadcastChannel', 'importScripts', 'postMessage']) {
    Object.defineProperty(globalThis, name, { value: undefined, configurable: false, writable: false });
  }
}
