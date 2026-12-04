import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { getAllReviewScenarios, getReviewScenarioBySlug } from '../../src/lib/review/catalog';
import { buildClientJsReviewProgram } from '../../src/lib/review/testRunner';
import { buildPythonReviewProgram } from '../src/services/review/pythonHarnesses';
import { REVIEW_PARTIAL_FIXES } from './reviewPartialFixes';
import { getStudioChallenge } from '../src/services/ai/catalogLoader';

const scenarios = getAllReviewScenarios();
assert.equal(scenarios.length, 15);

for (const scenario of scenarios) {
  assert.equal(getReviewScenarioBySlug(scenario.slug)?.id, scenario.id);
  const studio = getStudioChallenge(scenario.slug);
  assert.ok(studio?.owner === 'review' && studio.entry.id === scenario.id);
  assert.ok(!Object.hasOwn(scenario, 'company_tags'));
  assert.ok(!Object.hasOwn(scenario, 'interview_style'));
  const suite = scenario.testSuite;
  assert.ok(suite, 'Missing tests for ' + scenario.id);
  const original = Object.fromEntries(scenario.files.map(file => [file.filename, file.content]));
  const fixed = { ...original, ...Object.fromEntries(suite.solutionFiles.map(file => [file.filename, file.content])) };
  async function run(files: Record<string, string>): Promise<boolean[]> {
    if (suite.executionMode === 'client_js') {
      // The Node fixture runs only the checked-in catalog sources. The browser uses an isolated frame.
      const report = await new Function(buildClientJsReviewProgram(scenario, files))();
      return report.map((test: { passed: boolean }) => test.passed);
    }
    const code = buildPythonReviewProgram(scenario.id, Object.entries(files).map(([filename, content]) => ({ filename, content })));
    const result = spawnSync(process.env.PRISMCODE_PYTHON || 'python', ['-c', code], {
      encoding: 'utf8', timeout: 5000, windowsHide: true,
    });
    assert.equal(result.status, 0, result.error?.message || result.stderr);
    const report = result.stdout.split('___REVIEW_TEST_RESULTS___')[1]?.trim().split('\n')[0];
    assert.ok(report, 'Missing Python harness report for ' + scenario.id);
    return (JSON.parse(report) as { passed: boolean }[]).map(test => test.passed);
  }
  const before = await run(original);
  const after = await run(fixed);
  assert.equal(before.length, suite.testCases.length);
  assert.equal(after.length, suite.testCases.length);
  assert.ok(before.some(passed => !passed), 'Review starter unexpectedly passed: ' + scenario.id);
  assert.ok(after.every(Boolean), 'Review reference failed: ' + scenario.id);
  if (scenario.release_batch) {
    assert.ok(scenario.files.length >= 2 && scenario.files.length <= 4);
    assert.ok(suite.testCases.some((test, index) => !test.isRegressionCheck && !before[index]),
      'Starter must expose a failing bug test: ' + scenario.id);
    assert.ok(suite.testCases.some((test, index) => test.isRegressionCheck && before[index]),
      'Starter must pass an existing behavior check: ' + scenario.id);
    const partial = REVIEW_PARTIAL_FIXES[scenario.id];
    assert.ok(partial, 'Missing partial fix: ' + scenario.id);
    const filename = suite.solutionFiles[0].filename;
    assert.ok(fixed[filename].includes(partial.from));
    const midway = await run({ ...fixed, [filename]: fixed[filename].replace(partial.from, partial.to) });
    assert.ok(midway.some(Boolean) && midway.some(passed => !passed),
      'Suite must distinguish the partial fix from a full fix: ' + scenario.id);
  }
  console.log('Verified review exercise', scenario.id);
}
