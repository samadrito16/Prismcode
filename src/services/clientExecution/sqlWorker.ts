import { PGlite } from '@electric-sql/pglite';
import { evaluateSql } from './sqlEngine';
import type { SqlChallengeInput } from './sqlWasmRunner';

self.onmessage = async ({ data }: MessageEvent<SqlChallengeInput>) => {
  try {
    const db = await PGlite.create();
    self.postMessage({ ready: true });
    self.postMessage({ result: await evaluateSql(db, data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'PostgreSQL could not start.' });
  }
};
