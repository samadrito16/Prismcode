import type { PluginBuild } from 'esbuild-wasm';
import type { PracticalFile } from '../../types/practicalCoding';

export function virtualProject(files: PracticalFile[], entry: string) {
  const sources = new Map(files.map(file => ['/' + file.name, file.content]));
  return {
    name: 'virtual-project',
    setup(build: Pick<PluginBuild, 'onResolve' | 'onLoad'>) {
      build.onResolve({ filter: /.*/ }, args => {
        const path = args.kind === 'entry-point' ? '/' + entry
          : (args.path.startsWith('./') || args.path.startsWith('../')) ? new URL(args.path, 'https://workspace.invalid' + args.importer).pathname : '';
        const match = path && ['', '.ts', '.js', '.json', '/index.ts', '/index.js'].map(ext => path + ext)
          .find(candidate => sources.has(candidate));
        return match ? { path: match, namespace: 'project' }
          : { errors: [{ text: 'Cannot resolve "' + args.path + '" from ' + (args.importer || 'the entry file') + '. Use relative workspace imports.' }] };
      });
      build.onLoad({ filter: /.*/, namespace: 'project' }, args => ({
        contents: sources.get(args.path),
        loader: args.path.endsWith('.json') ? 'json' : args.path.endsWith('.ts') ? 'ts' : 'js',
      }));
    },
  };
}
