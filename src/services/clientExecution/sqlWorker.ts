import { checkProjectSql } from '../../../backend/src/shared/projects/sqlChecks';
import type { SqlMilestone } from '../../../backend/src/shared/projects/types';
import { PGlite } from '@electric-sql/pglite';
import { evaluateSql } from './sqlEngine';
import type { SqlChallengeInput } from './sqlWasmRunner';

self.onmessage = async ({ data }: MessageEvent<SqlChallengeInput | { project: SqlMilestone; files: Record<string, string> }>) => {
  try {
    const db = await PGlite.create();
    self.postMessage({ ready: true });
    self.postMessage({ result: 'project' in data ? await checkProjectSql(db, data.project, data.files) : await evaluateSql(db, data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'PostgreSQL could not start.' });
  }
};
