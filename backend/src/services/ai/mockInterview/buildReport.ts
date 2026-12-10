import type { ModelRouter } from '../providers/router.js';
import { buildFinalReportPrompt, type InterviewLevel, type InterviewType } from './prompts.js';
import {
  callGeminiJsonWithRetry,
  FinalReportSchema,
  type FinalReport,
  type LlmCallMetrics,
} from './schemas.js';

export async function buildReportWithGemini(
  input: {
    role: string;
    level: InterviewLevel;
    interviewType: InterviewType;
    evaluationsSummary: Array<{
      questionIndex: number;
      questionText: string;
      scores: { relevance: number; structure: number; specificity: number; clarity: number };
      strengths: string[];
      gaps: string[];
    }>;
  },
  router: ModelRouter,
): Promise<{ report: FinalReport; metrics: LlmCallMetrics }> {
  if (input.evaluationsSummary.length === 0) {
    return {
      report: {
        overall_score: 0,
        hire_signal: 'lean_no_hire',
        summary: 'The interview ended before any questions were answered. Complete at least a few questions to receive a full evaluation.',
        top_strengths: ['Started a structured practice session'],
        top_improvements: ['Answer at least 3-5 questions so the evaluator can assess your responses'],
        practice_next: 'Try a Focused Screen round and answer each question with concrete project details.',
      },
      metrics: {
        inputTokens: 0,
        outputTokens: 0,
        costMicroUsd: 0,
        provider: 'gemini',
        model: 'none',
      },
    };
  }

  const { system, user } = buildFinalReportPrompt(input);
  const { data, metrics } = await callGeminiJsonWithRetry(router, {
    tier: 'frontier',
    systemStaticPrefix: system,
    dynamicMessages: [{ role: 'user', content: user }],
    maxOutputTokens: 1200,
    temperature: 0.2,
    schema: FinalReportSchema,
    label: 'report builder',
  });
  const rubricScores = input.evaluationsSummary.flatMap(({ scores }) => Object.values(scores));
  const overallScore = rubricScores.length
    ? Number((rubricScores.reduce((sum, score) => sum + score, 0) / rubricScores.length).toFixed(1))
    : 0;
  return { report: { ...data, overall_score: overallScore }, metrics };
}
