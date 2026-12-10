import type { ModelRouter } from '../providers/router.js';
import {
  buildPlanInterviewPrompt,
  LENGTH_PRESET_CONFIG,
  type InterviewLengthPreset,
  type InterviewLevel,
  type InterviewType,
} from './prompts.js';
import {
  callGeminiJsonWithRetry,
  InterviewPlanSchema,
  type InterviewPlan,
  type LlmCallMetrics,
  type ParsedResume,
} from './schemas.js';

export async function planInterviewWithGemini(
  input: {
    role: string;
    level: InterviewLevel;
    interviewType: InterviewType;
    lengthPreset: InterviewLengthPreset;
    parsedResume?: ParsedResume | null;
    jobDescription?: string;
  },
  router: ModelRouter,
): Promise<{ plan: InterviewPlan; metrics: LlmCallMetrics }> {
  const { system, user } = buildPlanInterviewPrompt(input);
  const preset = LENGTH_PRESET_CONFIG[input.lengthPreset];

  const { data, metrics } = await callGeminiJsonWithRetry(router, {
    tier: 'frontier',
    systemStaticPrefix: system,
    dynamicMessages: [{ role: 'user', content: user }],
    maxOutputTokens: 4096,
    temperature: 0.3,
    schema: InterviewPlanSchema,
    label: 'interview planner',
  });

  // Normalize sequential IDs and enforce preset follow-up cap in code
  const normalizedQuestions = data.questions.slice(0, preset.maxQuestions).map((q, idx) => ({
    ...q,
    id: idx + 1,
    max_followups: Math.min(q.max_followups, preset.maxFollowups),
  }));

  return {
    plan: {
      opening_greeting: data.opening_greeting,
      questions: normalizedQuestions,
    },
    metrics,
  };
}
