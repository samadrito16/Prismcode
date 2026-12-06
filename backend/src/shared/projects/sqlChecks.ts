import type { Check, SqlMilestone } from './types.js';
import type { PGlite } from '@electric-sql/pglite';

export async function checkProjectSql(db: PGlite, spec: SqlMilestone, files: Record<string, string>): Promise<Check[]> {
  const checks: Check[] = [];
  try {
    // The workspace role owns its database schema. Administrative commands stay outside the learner role.
    await db.exec("CREATE ROLE project_learner; CREATE SCHEMA project_workspace AUTHORIZATION project_learner; SET ROLE project_learner; SET search_path TO project_workspace;");
    await db.exec("SET statement_timeout = '2200ms';");
    for (const name of spec.files) {
      const source = files[name] ?? '';
      // Milestone files are declarative migrations. Keep statements single and schema-scoped.
      const tokens = source.match(/'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\r\n]*|\/\*[\s\S]*?\*\/|;|[^'"/;-]+|[\s\S]/g) ?? [];
      let statement = '';
      for (const token of [...tokens, ';']) {
        if (token !== ';') { statement += /^(?:--|\/\*)/.test(token) ? ' ' : token; continue; }
        const sql = statement.trim();
        statement = '';
        if (!sql) continue;
        if (!/^CREATE\s+(?:(?:OR\s+REPLACE\s+)?VIEW|TABLE|(?:UNIQUE\s+)?INDEX)\b/i.test(sql)) {
          throw new Error('Use CREATE TABLE, CREATE INDEX, or CREATE VIEW in project migrations.');
        }
        await db.query(sql);
      }
    }
    await db.exec(spec.seedSql);
    const rows = (await db.query<Record<string, unknown>>(spec.query)).rows;
    const normalized = rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
      [key, typeof value === 'bigint' ? Number(value) : value])));
    checks.push({ testId: 'Seeded database results', passed: JSON.stringify(normalized) === JSON.stringify(spec.expected) });
    for (const [index, invalid] of (spec.rejects ?? []).entries()) {
      let rejected = false;
      await db.transaction(async tx => {
        await tx.exec('SAVEPOINT invalid_row');
        try { await tx.exec(invalid); } catch { rejected = true; }
        await tx.exec('ROLLBACK TO SAVEPOINT invalid_row');
      });
      checks.push({ testId: 'Constraint check ' + (index + 1), passed: rejected });
    }
    return checks;
  } catch (error) {
    return [{ testId: 'Execute SQL migration and seed', passed: false, error: String(error).slice(0, 800) }];
  }
}
