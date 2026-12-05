import { runIsolatedPreview } from '../isolatedPreview';
import { bundlePreviewHtml } from './previewBundler';
import { PracticalChallenge, PracticalFile, TestAssertionResult } from '../../types/practicalCoding';

import { executeSqlChallenge, type SqlExecutionReport } from '../../services/clientExecution/sqlWasmRunner';
import { executeVfsTests } from '../../services/clientExecution/vfsWorkerRunner';

export function runPracticalSql(challenge: PracticalChallenge, query?: string): Promise<SqlExecutionReport> {
  const referenceQuery = challenge.solutionFiles.find(file => file.language === 'sql')?.content;
  if (!referenceQuery || !challenge.seedSql) throw new Error('This challenge has no SQL dataset.');
  return executeSqlChallenge({ seedSql: challenge.seedSql, hiddenSeedSql: challenge.hiddenSeedSql,
    referenceQuery, query, ordered: challenge.sqlOrdered, tests: challenge.testCases });
}

/** Execute learner code and the catalog test runner outside the application origin. */
export async function executeChallengeTests(
  challenge: PracticalChallenge,
  files: PracticalFile[],
  theme: 'dark' | 'light',
  options: { entry?: string; onSqlReport?: (report: SqlExecutionReport) => void } = {},
): Promise<TestAssertionResult[]> {
  const start = performance.now();
  try {
    let results: Partial<TestAssertionResult>[];
    if (challenge.track === 'frontend_ui') {
      if (!challenge.testRunnerScript) throw new Error('Missing frontend test harness.');
      const html = bundlePreviewHtml(files, theme, false);
      results = await runIsolatedPreview('return (' + challenge.testRunnerScript + ')(document, window);', html);
    } else if (challenge.track === 'backend_api') {
      const entry = options.entry ?? challenge.files.find(file => /\.(ts|js)$/.test(file.name))?.name;
      if (!entry || !challenge.testRunnerScript) throw new Error('Missing backend entry file or test harness.');
      results = await executeVfsTests(files, entry, challenge.testRunnerScript);
    } else {
      const file = files.find(item => item.language === 'sql');
      if (!file) throw new Error('Missing SQL source.');
      const report = await runPracticalSql(challenge, file.content);
      options.onSqlReport?.(report);
      results = report.assertions ?? [];
    }
    if (!Array.isArray(results)) throw new Error('The local runner returned an invalid report.');
    return challenge.testCases.map(test => {
      const result = results.find(item => item?.testId === test.id);
      return {
        testId: test.id,
        title: test.title,
        passed: result?.passed === true,
        error: result ? boundedText(result.error) : 'Test case did not produce an assertion report.',
        expected: boundedText(result?.expected),
        actual: boundedText(result?.actual),
        durationMs: Math.round(performance.now() - start),
      };
    });
  } catch (error) {
    return challenge.testCases.map(test => ({
      testId: test.id,
      title: test.title,
      passed: false,
      error: error instanceof Error ? error.message : 'The local test runner failed.',
      durationMs: Math.round(performance.now() - start),
    }));
  }
}

function boundedText(value: unknown): string | undefined {
  return typeof value === 'string' ? value.slice(0, 1200) : undefined;
}
