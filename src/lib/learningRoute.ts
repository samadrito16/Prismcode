import type { TopicMasteryItem } from './analytics';
import type { EvaluatedLearningPath } from './progress';
import { readStorage, removeStorage, writeStorage } from './storage';
import type { Problem } from '../types';
import type { SpacedRepetitionItem } from '../types/spacedRepetition';

export type LearnerExperienceLevel = 'beginner' | 'intermediate';
export type LearnerGoal = 'fundamentals' | 'interviews' | 'debugging' | 'daily_habit';
export type LearnerStudyMinutes = 15 | 30 | 60;

export interface LearnerRouteProfile {
  experienceLevel: LearnerExperienceLevel;
  goal: LearnerGoal;
  dailyMinutes: LearnerStudyMinutes;
  updatedAt: string;
}

export interface RouteNextStep {
  kind: 'review' | 'daily' | 'path' | 'mastery' | 'problem' | 'debugging';
  title: string;
  reason: string;
  ctaLabel: string;
  to: string;
  estimatedMinutes: number;
}

export interface RouteJourneyStage {
  id: 'paths' | 'mastery' | 'practice' | 'review';
  label: string;
  statusLabel: string;
  detail: string;
  to: string;
}

export interface StarterRoutePlan {
  headline: string;
  paceLabel: string;
  recommendedNextStep: RouteNextStep;
  journeyStages: RouteJourneyStage[];
}

export interface SkillRecommendationItem {
  id: string;
  kind: 'review' | 'weak_topic' | 'path' | 'daily' | 'stretch';
  badge: string;
  title: string;
  reason: string;
  ctaLabel: string;
  to: string;
}

export interface SkillRecommendationsResult {
  improvingTopics: TopicMasteryItem[];
  needsPracticeTopics: TopicMasteryItem[];
  primaryRecommendation: SkillRecommendationItem | null;
  items: SkillRecommendationItem[];
}

const LEARNER_ROUTE_STORAGE_KEY = 'prismcode-learner-route';
const PENDING_ONBOARDING_STORAGE_KEY = 'prismcode-pending-onboarding';
export const ONBOARDING_CHANGE_EVENT = 'prismcode-onboarding-change';

export function isNewAccountOnboardingPending(): boolean {
  return readStorage<unknown>(PENDING_ONBOARDING_STORAGE_KEY, false) === true;
}

export function markNewAccountOnboardingPending(): void {
  writeStorage(PENDING_ONBOARDING_STORAGE_KEY, true);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ONBOARDING_CHANGE_EVENT, { detail: true }));
  }
}

export function clearNewAccountOnboardingPending(): void {
  removeStorage(PENDING_ONBOARDING_STORAGE_KEY);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ONBOARDING_CHANGE_EVENT, { detail: false }));
  }
}

export function loadLearnerRouteProfile(): LearnerRouteProfile | null {
  const stored = readStorage<unknown>(LEARNER_ROUTE_STORAGE_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
  const candidate = stored as Partial<LearnerRouteProfile>;
  if (
    (candidate.experienceLevel !== 'beginner' && candidate.experienceLevel !== 'intermediate') ||
    (candidate.goal !== 'fundamentals' &&
      candidate.goal !== 'interviews' &&
      candidate.goal !== 'debugging' &&
      candidate.goal !== 'daily_habit') ||
    (candidate.dailyMinutes !== 15 && candidate.dailyMinutes !== 30 && candidate.dailyMinutes !== 60) ||
    typeof candidate.updatedAt !== 'string'
  ) {
    return null;
  }
  return candidate as LearnerRouteProfile;
}

export function saveLearnerRouteProfile(profile: LearnerRouteProfile): void {
  writeStorage(LEARNER_ROUTE_STORAGE_KEY, profile);
}

export function clearLearnerRouteProfile(): void {
  removeStorage(LEARNER_ROUTE_STORAGE_KEY);
}

function pickTargetLearningPath(
  profile: LearnerRouteProfile,
  evaluatedPaths: EvaluatedLearningPath[],
): EvaluatedLearningPath | undefined {
  const incomplete = evaluatedPaths.filter((p) => p.status !== 'completed' && p.totalProblems > 0);
  if (!incomplete.length) return evaluatedPaths[0];

  if (profile.experienceLevel === 'beginner') {
    return incomplete.find((p) => p.path.order === 1) ?? incomplete[0];
  }
  if (profile.goal === 'interviews') {
    return incomplete.find((p) => p.path.order >= 2) ?? incomplete[0];
  }
  return incomplete[0];
}

export function buildStarterRoute(
  profile: LearnerRouteProfile,
  context: {
    evaluatedPaths: EvaluatedLearningPath[];
    problems: Problem[];
    solvedIds: string[];
    dueReviewItems: SpacedRepetitionItem[];
    dailyProblem?: Problem | null;
    dailyDone?: boolean;
  },
): StarterRoutePlan {
  const { evaluatedPaths, problems, solvedIds, dueReviewItems, dailyProblem, dailyDone } = context;
  const solvedSet = new Set(solvedIds);
  const targetPath = pickTargetLearningPath(profile, evaluatedPaths);
  const firstDue = dueReviewItems[0];
  const fallbackUnsolved =
    problems.find((p) => !solvedSet.has(p.id) && (profile.experienceLevel === 'beginner' ? p.difficulty === 'Easy' : true)) ??
    problems.find((p) => !solvedSet.has(p.id)) ??
    problems[0];

  let recommendedNextStep: RouteNextStep;

  if (firstDue) {
    const dueLabel = firstDue.problemTitle ?? firstDue.problemId;
    recommendedNextStep = {
      kind: 'review',
      title: `Review: ${dueLabel}`,
      reason: `Spaced-repetition interval is due (Stage ${firstDue.stage}) to lock in recall before advancing.`,
      ctaLabel: 'Start due review',
      to: `/workspace/${firstDue.problemId}`,
      estimatedMinutes: Math.min(profile.dailyMinutes, 20),
    };
  } else if (profile.goal === 'daily_habit' && dailyProblem && !dailyDone) {
    recommendedNextStep = {
      kind: 'daily',
      title: `Today’s challenge: ${dailyProblem.title}`,
      reason: `Matches your ${profile.dailyMinutes} min/day habit goal (${dailyProblem.difficulty}).`,
      ctaLabel: 'Solve daily challenge',
      to: `/workspace/${dailyProblem.id}`,
      estimatedMinutes: Math.min(profile.dailyMinutes, 20),
    };
  } else if (profile.goal === 'debugging') {
    recommendedNextStep = {
      kind: 'debugging',
      title: 'Inspect a broken repository scenario',
      reason: 'Practice reproducing failing suites and writing minimal bug fixes.',
      ctaLabel: 'Open Debugging Arena',
      to: '/review',
      estimatedMinutes: profile.dailyMinutes,
    };
  } else if (profile.experienceLevel === 'intermediate' && profile.goal === 'interviews') {
    if (targetPath?.nextProblem) {
      recommendedNextStep = {
        kind: 'path',
        title: targetPath.nextProblem.title,
        reason: `Next step in ${targetPath.path.title} (${targetPath.solvedCount}/${targetPath.totalProblems} solved).`,
        ctaLabel: 'Continue learning path',
        to: `/workspace/${targetPath.nextProblem.id}`,
        estimatedMinutes: profile.dailyMinutes,
      };
    } else {
      recommendedNextStep = {
        kind: 'mastery',
        title: 'Pattern Mastery drills',
        reason: 'Sharpen algorithmic blueprints for technical interviews.',
        ctaLabel: 'Open Pattern Mastery',
        to: '/mastery',
        estimatedMinutes: profile.dailyMinutes,
      };
    }
  } else if (targetPath?.nextProblem) {
    recommendedNextStep = {
      kind: 'path',
      title: targetPath.nextProblem.title,
      reason: `Next guided exercise in ${targetPath.path.title} (${targetPath.solvedCount}/${targetPath.totalProblems} complete).`,
      ctaLabel: 'Start next lesson',
      to: `/workspace/${targetPath.nextProblem.id}`,
      estimatedMinutes: Math.min(profile.dailyMinutes, 25),
    };
  } else if (fallbackUnsolved) {
    recommendedNextStep = {
      kind: 'problem',
      title: fallbackUnsolved.title,
      reason: `Builds ${fallbackUnsolved.topics[0] ?? 'core'} skills (${fallbackUnsolved.difficulty}).`,
      ctaLabel: 'Open workspace',
      to: `/workspace/${fallbackUnsolved.id}`,
      estimatedMinutes: profile.dailyMinutes,
    };
  } else {
    recommendedNextStep = {
      kind: 'mastery',
      title: 'Explore Pattern Mastery',
      reason: 'Walk through guided subgoal blueprints at your own pace.',
      ctaLabel: 'Open Mastery',
      to: '/mastery',
      estimatedMinutes: profile.dailyMinutes,
    };
  }

  const goalTitle: Record<LearnerGoal, string> = {
    fundamentals: 'Core DSA fundamentals',
    interviews: 'Interview readiness',
    debugging: 'Debugging & engineering fluency',
    daily_habit: 'Consistent daily practice',
  };

  const journeyStages: RouteJourneyStage[] = [
    {
      id: 'paths',
      label: 'Learning Paths',
      statusLabel: targetPath ? `${targetPath.solvedCount}/${targetPath.totalProblems}` : 'Guided',
      detail: targetPath ? targetPath.path.title : 'Structured DSA sequence',
      to: targetPath ? `/learning-paths/${targetPath.path.id}` : '/learning-paths',
    },
    {
      id: 'mastery',
      label: 'Pattern Mastery',
      statusLabel: profile.experienceLevel === 'beginner' ? 'Concepts' : 'Drills',
      detail: 'Subgoal blueprints & active recall',
      to: '/mastery',
    },
    {
      id: 'practice',
      label: 'Problems & Daily',
      statusLabel: dailyProblem && !dailyDone ? 'Daily open' : `${solvedIds.length} solved`,
      detail: dailyProblem ? `Today: ${dailyProblem.title}` : 'Workspace coding challenges',
      to: dailyProblem && !dailyDone ? `/workspace/${dailyProblem.id}` : '/problems',
    },
    {
      id: 'review',
      label: 'Spaced Review',
      statusLabel: dueReviewItems.length > 0 ? `${dueReviewItems.length} due` : 'On track',
      detail: dueReviewItems.length > 0 ? `Next: ${dueReviewItems[0].problemTitle ?? dueReviewItems[0].problemId}` : '3/7/21-day retention queue',
      to: dueReviewItems.length > 0 ? `/workspace/${dueReviewItems[0].problemId}` : '/problems?filter=review_due',
    },
  ];

  return {
    headline: `${profile.experienceLevel === 'beginner' ? 'Starter' : 'Skill-builder'} route · ${goalTitle[profile.goal]}`,
    paceLabel: `${profile.dailyMinutes} min/day`,
    recommendedNextStep,
    journeyStages,
  };
}

export function buildSkillRecommendations(context: {
  topicMastery: TopicMasteryItem[];
  dueReviewItems: SpacedRepetitionItem[];
  evaluatedPaths: EvaluatedLearningPath[];
  problems: Problem[];
  solvedIds: string[];
  dailyProblem?: Problem | null;
  dailyDone?: boolean;
}): SkillRecommendationsResult {
  const { topicMastery, dueReviewItems, evaluatedPaths, dailyProblem, dailyDone } = context;

  const improvingTopics = [...topicMastery]
    .filter((item) => item.solved > 0)
    .sort((a, b) => {
      if (b.masteryPct !== a.masteryPct) return b.masteryPct - a.masteryPct;
      return b.solved - a.solved;
    })
    .slice(0, 4);

  const needsPracticeTopics = [...topicMastery]
    .filter((item) => item.solved < item.total)
    .sort((a, b) => {
      // Prioritize topics the learner has attempted but has low mastery on, then untouched core topics
      const aAttemptedUnmastered = a.attempts > 0 && a.masteryPct < 60 ? 0 : 1;
      const bAttemptedUnmastered = b.attempts > 0 && b.masteryPct < 60 ? 0 : 1;
      if (aAttemptedUnmastered !== bAttemptedUnmastered) return aAttemptedUnmastered - bAttemptedUnmastered;
      if (a.masteryPct !== b.masteryPct) return a.masteryPct - b.masteryPct;
      return b.total - a.total;
    })
    .slice(0, 4);

  const items: SkillRecommendationItem[] = [];
  const addedProblemIds = new Set<string>();

  if (dueReviewItems.length > 0) {
    const due = dueReviewItems[0];
    addedProblemIds.add(due.problemId);
    items.push({
      id: `review-${due.problemId}`,
      kind: 'review',
      badge: due.status === 'overdue' ? 'Overdue review' : 'Review due',
      title: due.problemTitle ?? due.problemId,
      reason: `Stage ${due.stage} spaced review is due (${due.reason === 'failed' ? 'prior failed attempt' : due.reason === 'solved_slowly' ? 'slow solve' : 'failed & slow solve'}) — re-solving reinforces long-term recall.`,
      ctaLabel: 'Review problem',
      to: `/workspace/${due.problemId}`,
    });
  }

  const weakTopicWithProblem = needsPracticeTopics.find(
    (t) => t.nextProblemId && !addedProblemIds.has(t.nextProblemId),
  );
  if (weakTopicWithProblem && weakTopicWithProblem.nextProblemId) {
    addedProblemIds.add(weakTopicWithProblem.nextProblemId);
    items.push({
      id: `topic-${weakTopicWithProblem.topic}`,
      kind: 'weak_topic',
      badge: `Focus: ${weakTopicWithProblem.topic}`,
      title: weakTopicWithProblem.nextProblemTitle ?? `Practice ${weakTopicWithProblem.topic}`,
      reason: `${weakTopicWithProblem.solved}/${weakTopicWithProblem.total} solved (${weakTopicWithProblem.masteryPct}% mastery). Completing this strengthens a focus topic.`,
      ctaLabel: 'Practice topic',
      to: `/workspace/${weakTopicWithProblem.nextProblemId}`,
    });
  }

  const activePath = evaluatedPaths.find((p) => p.status !== 'completed' && p.nextProblem && !addedProblemIds.has(p.nextProblem.id));
  if (activePath?.nextProblem) {
    addedProblemIds.add(activePath.nextProblem.id);
    items.push({
      id: `path-${activePath.path.id}`,
      kind: 'path',
      badge: activePath.path.title,
      title: activePath.nextProblem.title,
      reason: `Next structured lesson in ${activePath.path.title} (${activePath.solvedCount}/${activePath.totalProblems} completed).`,
      ctaLabel: 'Continue path',
      to: `/workspace/${activePath.nextProblem.id}`,
    });
  } else if (dailyProblem && !dailyDone && !addedProblemIds.has(dailyProblem.id)) {
    addedProblemIds.add(dailyProblem.id);
    items.push({
      id: `daily-${dailyProblem.id}`,
      kind: 'daily',
      badge: 'Daily challenge',
      title: dailyProblem.title,
      reason: `Builds ${dailyProblem.topics[0] ?? 'problem-solving'} fluency alongside your consistency streak.`,
      ctaLabel: 'Solve daily',
      to: `/workspace/${dailyProblem.id}`,
    });
  }

  return {
    improvingTopics,
    needsPracticeTopics,
    primaryRecommendation: items[0] ?? null,
    items: items.slice(0, 3),
  };
}
