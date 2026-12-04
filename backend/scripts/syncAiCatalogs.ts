import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { PRACTICAL_CHALLENGES } from '../../src/data/practical/canonicalChallenges.js';
import { getReviewTestSuite } from '../../src/data/review/reviewTestSuites.js';
import type { MasteryCatalog } from '../../src/types/mastery.js';
import type { ReviewCatalog } from '../../src/types/review.js';
import sections from '../src/data/questionSections.json' with { type: 'json' };

const { values } = parseArgs({ options: { check: { type: 'boolean' } } });
const [mastery, review] = await Promise.all([
  readFile(new URL('../../data/mastery/prism_code_mastery_catalog.json', import.meta.url), 'utf8')
    .then(text => JSON.parse(text) as MasteryCatalog),
  readFile(new URL('../../src/data/review/prism_review_scenarios.json', import.meta.url), 'utf8')
    .then(text => JSON.parse(text) as ReviewCatalog),
]);

const manifests = {
  'masteryAiCatalog.json': mastery.problems.filter(problem => sections.mastery.some(row => row.id === problem.id))
    .map(({ id, slug, title, statement, pattern, pattern_clues, ai_avoid_keywords, optimal_solution, brute_force, scale_benchmark }) => ({
      id, slug, title, pattern, patternClues: pattern_clues, avoidKeywords: ai_avoid_keywords,
      statement: {
        description: statement.description,
        constraints: statement.constraints,
        examples: statement.examples.map(({ input, output }) => ({ input, output })),
      },
      referenceCode: optimal_solution.code,
      bruteForceCode: brute_force.code,
      drillBlanks: optimal_solution.code_lines.filter(line => line.is_high_risk)
        .map(line => ({ line: line.line_number, purpose: line.why_this_line, answer: line.code.trim() })),
      scaleBenchmark: scale_benchmark && {
        description: scale_benchmark.description,
        inputSize: scale_benchmark.n_size,
        optimalComplexity: scale_benchmark.optimal_complexity,
        bruteForceComplexity: scale_benchmark.brute_force_complexity,
      },
    })),
  'reviewAiCatalog.json': review.scenarios.filter(scenario => sections.review.some(row => row.id === scenario.id))
    .map(({ id, slug, title, category, context, files, planted_bugs, release_batch }) => {
      const suite = getReviewTestSuite(id);
      if (!suite) throw new Error('Missing Review test suite for ' + id);
      return {
        id, slug, title, category, context, releaseBatch: release_batch,
        files: files.map(({ filename, language, content }) => ({ path: filename, language, starter: content })),
        plantedBugs: planted_bugs.map(({ file, line_range }) => ({ path: file, lines: line_range })),
        suite: {
          runtime: suite.runtimeLanguage,
          tests: suite.testCases.map(({ id, isRegressionCheck }) => ({ id, regression: Boolean(isRegressionCheck) })),
          harness: suite.executionMode === 'client_js' ? suite.harnessCode : undefined,
          references: suite.solutionFiles.map(({ filename, content }) => ({ path: filename, content })),
        },
      };
    }),
  'practicalCatalog.json': PRACTICAL_CHALLENGES.map(({
    id, slug, title, track, description, requirements, designSpecs, files, solutionFiles,
  }) => ({
    id, slug, title, track, description, requirements, designSpecs,
    files: files.map(({ name, language, readOnly }) => ({ path: name, language, readOnly: Boolean(readOnly) })),
    references: solutionFiles.map(({ name, content }) => ({ path: name, content })),
  })),
};

for (const [name, catalog] of Object.entries(manifests)) {
  const path = new URL('../src/data/' + name, import.meta.url);
  const content = JSON.stringify(catalog, null, 2) + '\n';
  if (values.check) {
    if ((await readFile(path, 'utf8')).replace(/\r\n/g, '\n') !== content) {
      throw new Error(name + ' is out of date. Run npm --prefix backend run ai:sync-catalogs.');
    }
  } else {
    await writeFile(path, content);
  }
}
