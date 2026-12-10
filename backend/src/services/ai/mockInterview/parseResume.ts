import type { ModelRouter } from '../providers/router.js';
import { buildParseResumePrompt } from './prompts.js';
import { sanitizeParsedResume } from './sanitizeResume.js';
import { callGeminiJsonWithRetry, ParsedResumeSchema, type LlmCallMetrics, type ParsedResume } from './schemas.js';

export async function parseResumeWithGemini(
  rawText: string,
  router: ModelRouter,
): Promise<{ parsed: ParsedResume; metrics: LlmCallMetrics }> {
  const { system, user } = buildParseResumePrompt(rawText);
  const { data, metrics } = await callGeminiJsonWithRetry(router, {
    tier: 'frontier',
    systemStaticPrefix: system,
    dynamicMessages: [{ role: 'user', content: user }],
    maxOutputTokens: 2048,
    temperature: 0.1,
    schema: ParsedResumeSchema,
    label: 'resume parser',
  });
  return { parsed: sanitizeParsedResume(data), metrics };
}
