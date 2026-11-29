import { runIsolatedPreview } from '../isolatedPreview';
import { bundlePreviewHtml } from './previewBundler';
import { PracticalChallenge, PracticalFile, TestAssertionResult } from '../../types/practicalCoding';

/**
 * Strips basic TypeScript annotations for client-side JS evaluation
 */
export function cleanTypeScriptForEvaluation(tsCode: string): string {
  return tsCode
    .replace(/\/\*[\s\S]*?\*\/|([^:]|^)\/\/.*$/gm, '$1') // remove comments
    .replace(/export\s+(interface|type)\s+[\s\S]*?\{[\s\S]*?\}/g, '') // remove interfaces
    .replace(/export\s+(interface|type)\s+[\s\S]*?;/g, '') // remove type aliases
    .replace(/(interface|type)\s+[A-Za-z0-9_<>,\s]+\{[\s\S]*?\}/g, '') // remove interfaces
    .replace(/(interface|type)\s+[A-Za-z0-9_<>,\s]+=[\s\S]*?;/g, '') // remove type aliases
    .replace(/export\s+default\s+/g, '') // strip export default
    .replace(/export\s+/g, '') // strip export
    .replace(/(private|public|protected|readonly)\s+/g, '') // strip access modifiers
    .replace(/<[A-Za-z0-9_,\s=]+>/g, '') // strip generics
    .replace(/\?\s*:/g, ':') // strip optional parameter ? before :
    .replace(/:\s*Promise<[^>]+>/g, '') // strip Promise return types
    .replace(/:\s*(string|number|boolean|any|void|unknown|never|Promise|RateLimitResult|TokenPair|VerifyResult|JobStatus|WebhookJob|DispatcherConfig|Map|Set|\[\])(\[\])?/g, '') // strip type names
    .replace(/as\s+[A-Za-z0-9_<>]+/g, ''); // strip 'as Type'
}

/** Execute learner code and the catalog test runner outside the application origin. */
export async function executeChallengeTests(
  challenge: PracticalChallenge,
  files: PracticalFile[],
  theme: 'dark' | 'light',
): Promise<TestAssertionResult[]> {
  const start = performance.now();
  try {
    let results: Partial<TestAssertionResult>[];
    if (challenge.track === 'frontend_ui') {
      const html = bundlePreviewHtml(files, theme, false);
      results = await runIsolatedPreview('return (' + challenge.testRunnerScript + ')(document, window);', html);
    } else if (challenge.track === 'backend_api') {
      const file = files.find(item => item.name.endsWith('.ts') || item.name.endsWith('.js'));
      if (!file) throw new Error('Missing implementation file.');
      const source = cleanTypeScriptForEvaluation(file.content);
      results = await runIsolatedPreview(`
        ${source}
        return (${challenge.testRunnerScript})({
          TokenBucketRateLimiter: typeof TokenBucketRateLimiter === 'undefined' ? null : TokenBucketRateLimiter,
          JWTAuthService: typeof JWTAuthService === 'undefined' ? null : JWTAuthService,
          LRUCache: typeof LRUCache === 'undefined' ? null : LRUCache,
          WebhookDispatcher: typeof WebhookDispatcher === 'undefined' ? null : WebhookDispatcher,
        });
      `);
    } else {
      const file = files.find(item => item.name.endsWith('.sql'));
      if (!file) throw new Error('Missing SQL source.');
      results = await runIsolatedPreview('return (' + challenge.testRunnerScript + ')(' + JSON.stringify(file.content) + ');');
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
