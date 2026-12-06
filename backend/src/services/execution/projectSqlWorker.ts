import { parentPort, workerData } from 'node:worker_threads';
import { PGlite } from '@electric-sql/pglite';
import { checkProjectSql } from '../../shared/projects/sqlChecks.js';

const db = await PGlite.create();
try {
  parentPort?.postMessage(await checkProjectSql(db, workerData.spec, workerData.files));
} finally { await db.close(); }
