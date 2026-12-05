// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { build } from 'esbuild';
import { expect, test } from 'vitest';
import { SQL_PRACTICE_QUESTIONS } from '../../../data/placement/curriculum/sqlQuestions';
import { sqlChallenges } from '../../../data/practical/sqlChallenges';
import { evaluateSql } from '../sqlEngine';
import { virtualProject } from '../virtualProject';
import type { PracticalFile } from '../../../types/practicalCoding';

test('both SQL catalogs execute against their public and additional datasets', async () => {
  const db = await PGlite.create();
  try {
    const challenges = [
      ...SQL_PRACTICE_QUESTIONS.map(question => ({
        ...question, referenceQuery: question.expectedQuery,
      })),
      ...sqlChallenges.map(challenge => ({
        seedSql: challenge.seedSql!, hiddenSeedSql: challenge.hiddenSeedSql,
        referenceQuery: challenge.solutionFiles[0].content,
        ordered: challenge.sqlOrdered, tests: challenge.testCases,
      })),
    ];
    for (const input of challenges) {
      await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
      const report = await evaluateSql(db, { ...input, query: input.referenceQuery });
      expect(report, report.error).toMatchObject({ success: true });
      expect(report.rowCount).toBeGreaterThan(0);
      expect(report.queryPlanSummary).toContain('Node Type');
      expect(report.previews.every(table => table.rows.length <= 5)).toBe(true);
      expect(report.assertions?.every(assertion => assertion.passed) ?? true).toBe(true);
    }
  } finally {
    await db.close();
  }
}, 20_000);

test('SQL reports real mismatches, syntax errors and additional dataset failures', async () => {
  const db = await PGlite.create();
  try {
    const run = async (query: string, hiddenSeedSql?: string) => {
      await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
      return evaluateSql(db, {
        seedSql: 'CREATE TABLE items (id INT, quantity INT); INSERT INTO items VALUES (1, 9), (2, 4);',
        referenceQuery: 'SELECT id, quantity FROM items', query, hiddenSeedSql,
      });
    };
    const wrong = await run('SELECT id, SUM(quantity) AS quantity FROM items WHERE id = 1 GROUP BY id;');
    expect(wrong.error).toMatch(/Expected 2 rows/);
    expect(wrong.rows).toEqual([{ id: 1, quantity: 9 }]);
    expect((await run('SELECT FROM')).error).toMatch(/syntax error/i);
    expect((await run('SELECT id, quantity FROM items; DELETE FROM items')).success).toBe(false);
    expect((await run('SELECT id, quantity FROM items WHERE id < 3', 'INSERT INTO items VALUES (3, 1);')).error)
      .toBe('Results differ on the additional dataset.');
  } finally {
    await db.close();
  }
}, 20_000);

test('the virtual workspace bundles nested TypeScript, JavaScript and JSON imports', async () => {
  const files: PracticalFile[] = [
    { name: 'src/main.ts', language: 'typescript', content: "import { total } from '../lib/calc'; export const answer: number = total;" },
    { name: 'lib/calc.js', language: 'javascript', content: "import value from './data.json'; export const total = value.quantity * 2;" },
    { name: 'lib/data.json', language: 'json', content: '{"quantity":21}' },
  ];
  const bundle = () => build({
    entryPoints: ['src/main.ts'], plugins: [virtualProject(files, 'src/main.ts')],
    bundle: true, write: false, format: 'cjs', logLevel: 'silent',
  });
  const result = await bundle();
  const module = { exports: {} };
  new Function('module', result.outputFiles[0].text)(module);
  expect(module.exports).toEqual({ answer: 42 });
  files[0].content = 'export const answer: =';
  await expect(bundle()).rejects.toThrow(/src\/main.ts/);
}, 15_000);
