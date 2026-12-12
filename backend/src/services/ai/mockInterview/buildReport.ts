import type { CompanySimulation, InterviewFormat } from './formats.js';
import type { FinalReport } from './schemas.js';

const SCORING_DIMENSIONS = ['relevance', 'structure', 'specificity', 'clarity'] as const;
type ScoringDimension = typeof SCORING_DIMENSIONS[number];

export function performanceTier(score: number | null): FinalReport['hire_signal'] {
  if (score === null) return null;
  if (score >= 9) return 'strong_hire';
  if (score >= 7) return 'hire';
  if (score >= 5) return 'lean_hire';
  if (score >= 3) return 'lean_no_hire';
  return 'no_hire';
}

export function buildReport(input: {
  format?: InterviewFormat;
  companySimulation?: CompanySimulation;
  evaluationsSummary: Array<{
    scores: Record<ScoringDimension, number | null>;
    strengths: string[];
    gaps: string[];
  }>;
}): FinalReport {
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
  const practiceTips: Partial<Record<CompanySimulation, string>> = {
    campus_placement: 'Practice explaining your project choices and problem-solving steps with specific examples.',
    startup_round: 'Practice an ambiguous scenario and make your assumptions and priorities explicit.',
    leadership_principles: 'Practice a behavioral example that explains your decisions, actions, and outcomes.',
  };
  const practiceNext = (input.companySimulation && practiceTips[input.companySimulation])
    || (input.format === 'group_discussion'
      ? 'In your next group discussion, respond to a specific point before offering your own.'
      : 'In your next practice round, support each answer with concrete details.');
  return {
    overall_score: overallScore,
    hire_signal: performanceTier(overallScore),
    evidence_status: enoughEvidence ? 'ready' : 'insufficient_evidence',
    coaching_verified: true,
    summary: enoughEvidence
      ? 'Your overall score is based on the rubric scores with verified transcript citations.'
      : 'There was insufficient transcript evidence to calculate an overall score.',
    top_strengths: [...new Set(input.evaluationsSummary.flatMap(item => item.strengths))].slice(0, 4),
    top_improvements: [...new Set(input.evaluationsSummary.flatMap(item => item.gaps))].slice(0, 4),
    practice_next: practiceNext,
  };
}
