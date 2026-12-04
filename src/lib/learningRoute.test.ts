import { describe, expect, it } from 'vitest';
import { buildSkillRecommendations, buildStarterRoute } from './learningRoute';
import type { TopicMasteryItem } from './analytics';
import type { EvaluatedLearningPath } from './progress';
import type { Problem } from '../types';
import type { SpacedRepetitionItem } from '../types/spacedRepetition';

const MOCK_PROBLEMS: Problem[] = [
  {
    id: 'two-sum',
    title: 'Two Sum',
    difficulty: 'Easy',
    topics: ['Array', 'Hash Table'],
    acceptance: '50%',
    submissions: '1M',
    description: 'Find two numbers.',
    examples: [],
    constraints: [],
  },
  {
    id: 'binary-search',
    title: 'Binary Search',
    difficulty: 'Easy',
    topics: ['Binary Search'],
    acceptance: '55%',
    submissions: '800K',
    description: 'Search sorted array.',
    examples: [],
    constraints: [],
  },
];

const MOCK_PATHS: EvaluatedLearningPath[] = [
  {
    path: {
      id: 'foundations',
      order: 1,
      title: 'DSA Foundations',
      subtitle: 'Core patterns',
      description: 'Core problems',
      estimatedHours: '10h',
      accent: 'a',
      topics: ['Array', 'Hash Table'],
      modules: [],
    },
    status: 'in_progress',
    solvedCount: 1,
    totalProblems: 2,
    progressPct: 50,
    completedModules: 0,
    availableModules: 1,
    modules: [],
    nextModule: null,
    nextProblem: MOCK_PROBLEMS[1],
  },
];

describe('learningRoute helpers', () => {
  it('builds a beginner starter route with one next step and 4 connected stages', () => {
    const plan = buildStarterRoute(
      {
        experienceLevel: 'beginner',
        goal: 'fundamentals',
        dailyMinutes: 30,
        updatedAt: '2026-12-04T00:00:00.000Z',
      },
      {
        evaluatedPaths: MOCK_PATHS,
        problems: MOCK_PROBLEMS,
        solvedIds: ['two-sum'],
        dueReviewItems: [],
        dailyProblem: MOCK_PROBLEMS[1],
        dailyDone: false,
      },
    );

    expect(plan.headline).toContain('Starter route');
    expect(plan.recommendedNextStep.kind).toBe('path');
    expect(plan.recommendedNextStep.to).toBe('/workspace/binary-search');
    expect(plan.journeyStages.map((s) => s.id)).toEqual(['paths', 'mastery', 'practice', 'review']);
  });

  it('prioritizes due spaced-repetition reviews in both starter route and skill recommendations', () => {
    const dueItem: SpacedRepetitionItem = {
      problemId: 'two-sum',
      problemTitle: 'Two Sum',
      reason: 'failed',
      triggerTimestamp: '2026-12-01T00:00:00.000Z',
      triggerDifficulty: 'Easy',
      nextReviewDate: '2026-12-04',
      stage: 1,
      status: 'due',
      failedSubmissionsCount: 1,
      consecutiveSuccessfulReviews: 0,
      isGraduated: false,
      dismissed: false,
      reviewHistory: [],
    };

    const topicMastery: TopicMasteryItem[] = [
      {
        topic: 'Array',
        solved: 1,
        total: 1,
        masteryPct: 100,
        attempts: 1,
        avgSolveSeconds: 120,
        status: 'strong',
        nextProblemId: null,
        nextProblemTitle: null,
      },
      {
        topic: 'Binary Search',
        solved: 0,
        total: 1,
        masteryPct: 0,
        attempts: 1,
        avgSolveSeconds: null,
        status: 'needs_focus',
        nextProblemId: 'binary-search',
        nextProblemTitle: 'Binary Search',
      },
    ];

    const recs = buildSkillRecommendations({
      topicMastery,
      dueReviewItems: [dueItem],
      evaluatedPaths: MOCK_PATHS,
      problems: MOCK_PROBLEMS,
      solvedIds: ['two-sum'],
      dailyProblem: MOCK_PROBLEMS[1],
      dailyDone: false,
    });

    expect(recs.improvingTopics.map((t) => t.topic)).toEqual(['Array']);
    expect(recs.needsPracticeTopics.map((t) => t.topic)).toEqual(['Binary Search']);
    expect(recs.primaryRecommendation?.kind).toBe('review');
    expect(recs.primaryRecommendation?.to).toBe('/workspace/two-sum');
  });
});
