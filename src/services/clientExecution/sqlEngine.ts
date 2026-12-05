import type { PGlite } from '@electric-sql/pglite';
import type { SqlChallengeInput, SqlExecutionReport, SqlTable } from './sqlWasmRunner';

const identifier = (value: string) => '"' + value.replace(/"/g, '""') + '"';
const normalize = (value: unknown): unknown => {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, normalize(v)]));
  return value;
};

type Result = { fields: { name: string; dataTypeID: number }[]; rows: unknown[][] };
function compare(actual: Result, expected: Result, ordered: boolean, projection?: string[]) {
  const names = (result: Result) => result.fields.map(field => field.name.toLowerCase());
  const cols = projection ?? names(expected);
  const actualNames = names(actual);
  const expectedNames = names(expected);
  const simplify = (result: Result, fieldNames: string[]) => {
    const rows = result.rows.map(row => JSON.stringify(cols.map(name => {
      const idx = fieldNames.indexOf(name);
      const value = row[idx];
      const numeric = [20, 21, 23, 700, 701, 1700].includes(result.fields[idx]?.dataTypeID);
      if (numeric && value !== null) {
        return String(value).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
      }
      return normalize(value);
    })));
    return ordered ? rows : rows.sort();
  };
  if ((!projection && actualNames.length !== expectedNames.length) || cols.some(name => !actualNames.includes(name))) {
    return 'Expected columns: ' + cols.join(', ') + '. Returned: ' + actualNames.join(', ') + '.';
  }
  const want = simplify(expected, expectedNames);
  const got = simplify(actual, actualNames);
  const mismatch = want.findIndex((row, i) => row !== got[i]);
  if (want.length !== got.length) return 'Expected ' + want.length + ' rows. Returned ' + got.length + '.';
  if (mismatch >= 0) return 'Expected row ' + want[mismatch].slice(0, 250) + '. Returned ' + got[mismatch].slice(0, 250) + '.';
  return undefined;
}

export async function evaluateSql(db: PGlite, input: SqlChallengeInput): Promise<SqlExecutionReport> {
  await db.exec("SET TIME ZONE 'UTC';");
  await db.exec(input.seedSql);
  const tables = await db.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename");
  const previews: SqlTable[] = [];
  for (const { tablename } of tables.rows) {
    const preview = await db.query<Record<string, unknown>>('SELECT * FROM public.' + identifier(tablename) + ' LIMIT 5');
    previews.push({ name: tablename, columns: preview.fields.map(field => field.name), rows: preview.rows });
  }
  const report: SqlExecutionReport = { success: false, columns: [], rows: [], executionMs: 0, rowCount: 0, previews };
  if (input.query === undefined) return report;
  const start = performance.now();
  const run = async (sql: string, explain: boolean) => db.transaction(async tx => {
    await tx.exec("SET TRANSACTION READ ONLY; SET LOCAL statement_timeout = '2900ms'");
    // Extended-query protocol accepts one statement. EXPLAIN without ANALYZE cannot run it.
    const plan = explain ? await tx.query<{ 'QUERY PLAN': unknown }>('EXPLAIN (FORMAT JSON) ' + sql) : undefined;
    const result = await tx.query<unknown[]>(sql, [], { rowMode: 'array' });
    await tx.rollback();
    return { result, plan: plan && JSON.stringify(plan.rows[0]?.['QUERY PLAN'], null, 2) };
  });
  let differences: (string | undefined)[] = [];
  try {
    const expected = await run(input.referenceQuery, false);
    const actual = await run(input.query, true);
    report.columns = actual.result.fields.map(field => field.name);
    report.rows = actual.result.rows.slice(0, 200).map(row => Object.fromEntries(report.columns.map((col, i) => [col, row[i]])));
    report.rowCount = actual.result.rows.length;
    report.queryPlanSummary = actual.plan;
    report.expected = JSON.stringify(expected.result.rows.slice(0, 5).map(normalize));
    report.actual = JSON.stringify(actual.result.rows.slice(0, 5).map(normalize));
    const fullDifference = compare(actual.result, expected.result, input.ordered ?? false);
    differences = (input.tests ?? [{ id: '', title: '' }]).map(test =>
      compare(actual.result, expected.result, input.ordered ?? false, 'columns' in test ? test.columns : undefined));
    report.error = fullDifference;
    if (input.hiddenSeedSql && !fullDifference) {
      await db.exec(input.hiddenSeedSql);
      const hiddenExpected = await run(input.referenceQuery, false);
      try {
        const hiddenActual = await run(input.query, false);
        const ordered = input.ordered ?? false;
        if (compare(hiddenActual.result, hiddenExpected.result, ordered)) report.error = 'Results differ on the additional dataset.';
        differences = (input.tests ?? [{ id: '', title: '' }]).map((test, i) =>
          differences[i] ?? (compare(hiddenActual.result, hiddenExpected.result, ordered, 'columns' in test ? test.columns : undefined)
            ? 'Results differ on the additional dataset.' : undefined));
      } catch {
        report.error = 'The query failed on the additional dataset.';
        differences = differences.map(error => error ?? report.error);
      }
    }
    report.success = !report.error;
  } catch (error) {
    report.error = error instanceof Error ? error.message : 'PostgreSQL could not execute the query.';
  }
  report.executionMs = Math.round(performance.now() - start);
  report.assertions = input.tests?.map((test, i) => ({
    testId: test.id, title: test.title, passed: !differences[i] && (!report.error || differences.some(Boolean)),
    error: differences[i] ?? (differences.some(Boolean) ? undefined : report.error),
    expected: differences[i] && report.expected, actual: differences[i] && report.actual, durationMs: report.executionMs,
  }));
  return report;
}
