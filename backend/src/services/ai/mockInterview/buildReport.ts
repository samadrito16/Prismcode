import type { ModelRouter } from '../providers/router.js';
import type { CompanySimulation, InterviewFormat } from './formats.js';
import { buildFinalReportPrompt, type InterviewLevel, type InterviewType } from './prompts.js';
import {
  callGeminiJsonWithRetry,
  FinalReportSchema,
  type FinalReport,
  type LlmCallMetrics,
} from './schemas.js';

const SCORING_DIMENSIONS = ['relevance', 'structure', 'specificity', 'clarity'] as const;
type ScoringDimension = typeof SCORING_DIMENSIONS[number];
type VerifiedScores = Record<ScoringDimension, number | null>;

export async function buildReportWithGemini(
  input: {
    role: string;
    level: InterviewLevel;
    interviewType: InterviewType;
    format?: InterviewFormat;
    companySimulation?: CompanySimulation;
    evaluationsSummary: Array<{
      questionIndex: number;
      questionText: string;
      scores: VerifiedScores;
      strengths: string[];
      gaps: string[];
    }>;
  },
  router: ModelRouter,
): Promise<{ report: FinalReport; metrics: LlmCallMetrics }> {
  if (input.evaluationsSummary.length === 0) {
    return {
      report: {
        overall_score: null,
        hire_signal: null,
        evidence_status: 'insufficient_evidence',
        summary: 'The interview ended before any questions were answered. Complete at least a few questions to receive a full evaluation.',
        top_strengths: ['Started a structured practice session'],
        top_improvements: ['Answer at least 3-5 questions so the evaluator can assess your responses'],
        practice_next: input.companySimulation === 'campus_placement'
          ? 'Try another early-career round and explain your project choices and problem-solving steps with specific examples.'
          : input.companySimulation === 'startup_round'
            ? 'Try another ambiguous product or engineering scenario and make your assumptions and priorities explicit.'
            : input.companySimulation === 'leadership_principles'
              ? 'Try another behavioral round and make your individual decisions, actions, and outcomes easy to follow.'
              : input.format === 'group_discussion'
          ? 'Try another group discussion and respond to a specific point before offering your own.'
          : 'Try another round and support each answer with concrete details.',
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
  const verifiedScores = input.evaluationsSummary.flatMap(({ scores }) =>
    SCORING_DIMENSIONS.flatMap((dimension) => {
      const value = scores[dimension];
      return typeof value === 'number' ? [{ dimension, value }] : [];
    }),
  );
  const verifiedDimensions = new Set(verifiedScores.map(({ dimension }) => dimension));
  const enoughEvidence = verifiedDimensions.size >= 3;
  const overallScore = enoughEvidence && verifiedScores.length
    ? Number((verifiedScores.reduce((sum, score) => sum + score.value, 0) / verifiedScores.length).toFixed(1))
    : null;
  return {
    report: {
      ...data,
      overall_score: overallScore,
      hire_signal: enoughEvidence ? data.hire_signal : null,
      evidence_status: enoughEvidence ? 'ready' : 'insufficient_evidence',
    },
    metrics,
  };
}
