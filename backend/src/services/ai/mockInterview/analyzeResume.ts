import type { ModelRouter } from '../providers/router.js';
import { buildAnalyzeResumePrompt } from './prompts.js';
import {
  callGeminiJsonWithRetry,
  ResumeAnalysisSchema,
  type LlmCallMetrics,
  type ParsedResume,
  type ResumeAnalysis,
} from './schemas.js';

const EXCLUDED_MISSING_SECTION_RE = /\b(certifications?|certificates?|certs?|education|educational)\b/i;

export async function analyzeResumeWithGemini(
  parsedResume: ParsedResume,
  rawText: string,
  jobDescription: string | undefined,
  router: ModelRouter,
): Promise<{ analysis: ResumeAnalysis; metrics: LlmCallMetrics }> {
  const { system, user } = buildAnalyzeResumePrompt(parsedResume, rawText, jobDescription);
  const { data, metrics } = await callGeminiJsonWithRetry(router, {
    tier: 'frontier',
    systemStaticPrefix: system,
    dynamicMessages: [{ role: 'user', content: user }],
    maxOutputTokens: 2500,
    temperature: 0.2,
    schema: ResumeAnalysisSchema,
    label: 'resume analyzer',
  });
  if (!jobDescription?.trim()) {
    data.jd_match = null;
  }
  data.missing_sections = data.missing_sections.filter((section) =>
    section.trim() && !EXCLUDED_MISSING_SECTION_RE.test(section),
  );
  return { analysis: data, metrics };
}
