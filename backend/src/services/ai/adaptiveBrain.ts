import { getPool } from '../../data/questionCatalog.js';
import type { Database } from '../../db/database.js';
import type { SubmissionOutcome, UserPlan } from '../../types/index.js';
import type { AiRepository } from './repository.js';

export interface RadarAxis {
  id: string;
  label: string;
  score: number;
  attempts: number;
  solved: number;
  status: 'strong' | 'building' | 'gap';
}

export interface FailureSignatureStat {
  outcome: SubmissionOutcome;
  count: number;
  label: string;
  guidance: string;
}

export interface BrainRecommendation {
  problemId: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  reason: string;
  estimatedMinutes: number;
}

export interface AdaptiveBrainProfile {
  plan: UserPlan;
  overallReadiness: number;
  axes: RadarAxis[];
  failureSignatures: FailureSignatureStat[];
  recommendations: BrainRecommendation[];
  aiAssistStats: {
    recentCoachCalls: number;
    verifiedFixesCount: number;
    deepRoadmapUnlocked: boolean;
  };
  generatedAt: string;
}

const AXIS_DEFINITIONS: Array<{ id: string; label: string; keywords: string[] }> = [
  { id: 'arrays_hashing', label: 'Arrays & Hashing', keywords: ['array', 'hash', 'string', 'matrix'] },
  { id: 'two_pointers', label: 'Two Pointers', keywords: ['two pointers', 'sorting', 'linked list'] },
  { id: 'sliding_window', label: 'Sliding Window', keywords: ['sliding window', 'substring', 'subarray'] },
  { id: 'binary_search', label: 'Binary Search', keywords: ['binary search', 'divide'] },
  { id: 'trees_graphs', label: 'Trees & Graphs', keywords: ['tree', 'graph', 'bfs', 'dfs', 'trie', 'heap'] },
  { id: 'dp', label: 'Dynamic Programming', keywords: ['dynamic programming', 'dp', 'backtracking', 'greedy', 'recursion'] },
];

const OUTCOME_DIAGNOSTICS: Record<Exclude<SubmissionOutcome, 'accepted'>, { label: string; guidance: string }> = {
  wrong_answer: {
    label: 'Boundary & invariant misses',
    guidance: 'Use Find Counterexample before submitting to catch empty, duplicate, or off-by-one inputs early.',
  },
  tle: {
    label: 'Quadratic or redundant loops',
    guidance: 'Compare hash-map lookup or sliding-window state transitions against nested O(N^2) passes.',
  },
  runtime_error: {
    label: 'Null / index-out-of-bounds guards',
    guidance: 'Step through the Python Visual Scrubber on boundary inputs to watch pointer bounds before indexing.',
  },
  compilation_error: {
    label: 'Syntax & type mismatches',
    guidance: 'Run quick inline checks in the standalone Code Editor to tighten type and signature habits.',
  },
};

function matchesAxis(topics: string[], keywords: string[]): boolean {
  const lower = topics.map(t => t.toLowerCase());
  return keywords.some(kw => lower.some(topic => topic.includes(kw)));
}

/**
 * Computes a deterministic, telemetry-backed Adaptive Skill Brain profile from submissions,
 * solved progress, and AI usage history so diagnostics remain accurate even offline.
 */
export async function buildAdaptiveBrainProfile(params: {
  userId: string;
  userPlan: UserPlan;
  database: Pick<Database, 'listSubmissions' | 'getUserProgress'>;
  repo: Pick<AiRepository, 'listRecentUsage'>;
}): Promise<AdaptiveBrainProfile> {
  const { userId, userPlan, database, repo } = params;
  const submissions = database.listSubmissions(userId);
  const progress = database.getUserProgress(userId);
  const solvedSet = new Set(progress.solvedIds);
  const practicePool = getPool('practice');

  const recentUsage = await repo.listRecentUsage().catch(() => []);
  const userUsage = recentUsage.filter(u => u.userId === userId);
  const verifiedFixesCount = userUsage.filter(u => u.verified === true).length;

  const axes: RadarAxis[] = AXIS_DEFINITIONS.map(axis => {
    const matchingSubs = submissions.filter(s => matchesAxis(s.topics, axis.keywords));
    const solvedInAxis = practicePool.filter(p => solvedSet.has(p.id) && matchesAxis(p.topics, axis.keywords)).length;
    const acceptedSubs = matchingSubs.filter(s => s.outcome === 'accepted').length;
    const attempts = matchingSubs.length;
    const passRate = attempts > 0 ? acceptedSubs / attempts : solvedInAxis > 0 ? 0.75 : 0;
    const breadthBoost = Math.min(45, solvedInAxis * 12);
    const accuracyScore = Math.round(passRate * 55);
    const rawScore = attempts === 0 && solvedInAxis === 0 ? 18 : Math.min(100, Math.max(20, breadthBoost + accuracyScore));
    const status: RadarAxis['status'] = rawScore >= 72 ? 'strong' : rawScore >= 45 ? 'building' : 'gap';
    return {
      id: axis.id,
      label: axis.label,
      score: rawScore,
      attempts,
      solved: solvedInAxis,
      status,
    };
  });

  const overallReadiness = Math.round(axes.reduce((sum, axis) => sum + axis.score, 0) / axes.length);

  const failureCounts = new Map<Exclude<SubmissionOutcome, 'accepted'>, number>();
  for (const sub of submissions) {
    if (sub.outcome !== 'accepted') {
      failureCounts.set(sub.outcome, (failureCounts.get(sub.outcome) ?? 0) + 1);
    }
  }

  const failureSignatures: FailureSignatureStat[] = [...failureCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([outcome, count]) => ({
      outcome,
      count,
      label: OUTCOME_DIAGNOSTICS[outcome].label,
      guidance: OUTCOME_DIAGNOSTICS[outcome].guidance,
    }));

  const sortedAxes = [...axes].sort((a, b) => a.score - b.score);
  const recommendations: BrainRecommendation[] = [];
  const pickedIds = new Set<string>();

  for (const axis of sortedAxes) {
    if (recommendations.length >= 3) break;
    const def = AXIS_DEFINITIONS.find(d => d.id === axis.id);
    if (!def) continue;
    const candidate = practicePool.find(p => !solvedSet.has(p.id) && !pickedIds.has(p.id) && matchesAxis(p.topics, def.keywords));
    if (candidate) {
      pickedIds.add(candidate.id);
      recommendations.push({
        problemId: candidate.id,
        title: candidate.title,
        difficulty: candidate.difficulty,
        topic: axis.label,
        reason: axis.attempts === 0
          ? `Build baseline fluency in ${axis.label}`
          : `Strengthen ${axis.label} (${axis.score}% readiness)`,
        estimatedMinutes: candidate.difficulty === 'Easy' ? 15 : candidate.difficulty === 'Medium' ? 25 : 40,
      });
    }
  }

  return {
    plan: userPlan,
    overallReadiness,
    axes,
    failureSignatures,
    recommendations,
    aiAssistStats: {
      recentCoachCalls: userUsage.length,
      verifiedFixesCount,
      deepRoadmapUnlocked: userPlan === 'pro' || userPlan === 'premium',
    },
    generatedAt: new Date().toISOString(),
  };
}
