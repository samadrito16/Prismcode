import type { Check, SqlMilestone } from '../../../backend/src/shared/projects/types';
import type { TestAssertionResult } from '../../types/practicalCoding';

export interface SqlTable {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

export interface SqlExecutionReport {
  success: boolean;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionMs: number;
  queryPlanSummary?: string;
  error?: string;
  expected?: string;
  actual?: string;
  assertions?: TestAssertionResult[];
  previews: SqlTable[];
}

export interface SqlChallengeInput {
  seedSql: string;
  hiddenSeedSql?: string;
  referenceQuery: string;
  query?: string;
  tests?: { id: string; title: string; columns?: string[] }[];
  ordered?: boolean;
}

function runSqlWorker<T>(input: SqlChallengeInput | { project: SqlMilestone; files: Record<string, string> }): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./sqlWorker.ts', import.meta.url), { type: 'module' });
    const fail = (message: string) => { cleanup(); reject(new Error(message)); };
    let timer = setTimeout(() => fail('PostgreSQL could not start in time.'), 30_000);
    const cleanup = () => { clearTimeout(timer); worker.terminate(); };
    worker.onmessage = ({ data }) => {
      if (data.ready) {
        clearTimeout(timer);
        timer = setTimeout(() => fail('SQL execution exceeded the 3-second limit.'), 3000);
        return;
      }
      cleanup();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () => fail('The PostgreSQL worker could not run.');
    worker.postMessage(input);
  });
}

export const executeSqlChallenge = (input: SqlChallengeInput) => runSqlWorker<SqlExecutionReport>(input);
export const executeProjectSql = (project: SqlMilestone, files: Record<string, string>) => runSqlWorker<Check[]>({ project, files });
