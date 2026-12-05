import type { SqlExecutionReport, SqlTable } from '../../services/clientExecution/sqlWasmRunner';

export function SqlResultGrid({ columns, rows }: Pick<SqlTable, 'columns' | 'rows'>) {
  if (!columns.length) return null;
  return <div className="overflow-auto rounded-lg border border-[var(--ca-border)]">
    <table className="w-full text-left text-xs font-mono">
      <thead className="bg-[var(--ca-surface-muted)]">
        <tr>{columns.map((name, i) => <th scope="col" key={i} className="px-3 py-2">{name}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-[var(--ca-border)]">
        {rows.map((row, i) => <tr key={i}>{columns.map((name, j) => <td key={j} className="px-3 py-1.5">
          {row[name] === null ? 'NULL' : Array.isArray(row[name]) ? JSON.stringify(row[name]) : String(row[name])}
        </td>)}</tr>)}
      </tbody>
    </table>
  </div>;
}

export function SqlSchemaExplorer({ tables }: { tables: SqlTable[] }) {
  return <div className="space-y-2">{tables.map(table =>
    <details key={table.name} className="space-y-2">
      <summary className="cursor-pointer text-xs font-medium">{table.name}</summary>
      <SqlResultGrid columns={table.columns} rows={table.rows} />
    </details>)}</div>;
}

export function SqlResults({ report }: { report: SqlExecutionReport }) {
  return <div className="space-y-3 text-xs">
    <p role="status" className={report.success ? 'text-emerald-500' : 'text-rose-500'}>
      {report.success ? 'Query passed all datasets.' : report.error}
    </p>
    {report.columns.length > 0 && <p className="text-muted">{report.rowCount} rows · {report.executionMs} ms
      {report.rowCount > report.rows.length && ' · Showing first ' + report.rows.length}</p>}
    <SqlResultGrid columns={report.columns} rows={report.rows} />
    {report.queryPlanSummary && <details>
      <summary className="cursor-pointer font-medium">Execution Plan (EXPLAIN)</summary>
      <pre className="mt-2 overflow-auto rounded-lg bg-[var(--ca-surface-muted)] p-3">{report.queryPlanSummary}</pre>
    </details>}
  </div>;
}
