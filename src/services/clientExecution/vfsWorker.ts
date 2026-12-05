import { build, initialize } from 'esbuild-wasm';
import wasmURL from 'esbuild-wasm/esbuild.wasm?url';
import { virtualProject } from './virtualProject';
import type { PracticalFile } from '../../types/practicalCoding';

self.onmessage = async ({ data }: MessageEvent<{ files: PracticalFile[]; entry: string }>) => {
  try {
    await initialize({ wasmURL, worker: false });
    const output = await build({
      entryPoints: [data.entry], bundle: true, write: false, format: 'cjs', target: 'es2022',
      plugins: [virtualProject(data.files, data.entry)], logLevel: 'silent',
    });
    self.postMessage({ code: output.outputFiles[0].text });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Workspace compilation failed.' });
  }
};
