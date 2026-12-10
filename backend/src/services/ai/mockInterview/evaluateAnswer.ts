import type { ModelRouter } from '../providers/router.js';
import { buildEvaluateAnswerPrompt, type InterviewLevel } from './prompts.js';
import {
  AnswerEvaluationSchema,
  callGeminiJsonWithRetry,
  type AnswerEvaluation,
  type LlmCallMetrics,
  type ParsedResume,
} from './schemas.js';

export async function evaluateAnswerWithGemini(
  input: {
    role: string;
    level: InterviewLevel;
    questionText: string;
    whatGoodLooksLike: string;
    qaTranscript: string;
    parsedResume?: ParsedResume | null;
  },
  router: ModelRouter,
): Promise<{ evaluation: AnswerEvaluation; metrics: LlmCallMetrics }> {
  const { system, user } = buildEvaluateAnswerPrompt(input);
  const { data, metrics } = await callGeminiJsonWithRetry(router, {
    tier: 'frontier',
    systemStaticPrefix: system,
    dynamicMessages: [{ role: 'user', content: user }],
    maxOutputTokens: 1200,
    temperature: 0.15,
    schema: AnswerEvaluationSchema,
    label: 'answer evaluator',
  });
  return { evaluation: data, metrics };
}
