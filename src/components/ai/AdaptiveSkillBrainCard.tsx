import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Brain, CalendarPlus, CheckCircle2, LoaderCircle, MessageSquare, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAi } from '../../context/AiContext';
import { useApp } from '../../context/AppContext';
import { useProblems } from '../../hooks/useDataServices';
import { readStorage, writeStorage } from '../../lib/storage';
import {
  getAdaptiveBrainProfile,
  streamCoach,
  type AdaptiveBrainAxis,
  type AdaptiveBrainProfile,
} from '../../services/aiService';
import { AiMarkdown } from './AiMarkdown';
import { AiCreditsPill, AiPlanBadge, AiStreamingBadge, AiThinkingIndicator } from './AiUiPrimitives';

interface YearPlanRecord {
  id: string;
  title: string;
  dateKey: string;
  category: 'work' | 'learning' | 'health' | 'travel' | 'personal';
  createdAt: string;
}

const LOCAL_AXIS_DEFS: Array<{ id: string; label: string; keywords: string[] }> = [
  { id: 'arrays_hashing', label: 'Arrays & Hashing', keywords: ['array', 'hash', 'string', 'matrix'] },
  { id: 'two_pointers', label: 'Two Pointers', keywords: ['two pointers', 'sorting', 'linked list'] },
  { id: 'sliding_window', label: 'Sliding Window', keywords: ['sliding window', 'substring', 'subarray'] },
  { id: 'binary_search', label: 'Binary Search', keywords: ['binary search', 'divide'] },
  { id: 'trees_graphs', label: 'Trees & Graphs', keywords: ['tree', 'graph', 'bfs', 'dfs', 'trie', 'heap'] },
  { id: 'dp', label: 'Dynamic Programming', keywords: ['dynamic programming', 'dp', 'backtracking', 'greedy'] },
];

function buildLocalFallbackProfile(
  solvedIds: string[],
  submissions: ReturnType<typeof useApp>['submissions'],
  problems: ReturnType<typeof useProblems>['data'],
  plan: AdaptiveBrainProfile['plan'],
): AdaptiveBrainProfile {
  const solvedSet = new Set(solvedIds);
  const matches = (topics: string[], kws: string[]) =>
    kws.some(kw => topics.some(t => t.toLowerCase().includes(kw)));

  const axes: AdaptiveBrainAxis[] = LOCAL_AXIS_DEFS.map(def => {
    const subs = submissions.filter(s => matches(s.topics, def.keywords));
    const solvedInAxis = problems.filter(p => solvedSet.has(p.id) && matches(p.topics, def.keywords)).length;
    const accepted = subs.filter(s => s.outcome === 'accepted').length;
    const passRate = subs.length > 0 ? accepted / subs.length : solvedInAxis > 0 ? 0.75 : 0;
    const score = subs.length === 0 && solvedInAxis === 0
      ? 18
      : Math.min(100, Math.max(20, Math.min(45, solvedInAxis * 12) + Math.round(passRate * 55)));
    return {
      id: def.id,
      label: def.label,
      score,
      attempts: subs.length,
      solved: solvedInAxis,
      status: score >= 72 ? 'strong' : score >= 45 ? 'building' : 'gap',
    };
  });

  const overallReadiness = Math.round(axes.reduce((sum, a) => sum + a.score, 0) / axes.length);
  const sorted = [...axes].sort((a, b) => a.score - b.score);
  const picked = new Set<string>();
  const recommendations: AdaptiveBrainProfile['recommendations'] = [];

  for (const axis of sorted) {
    if (recommendations.length >= 3) break;
    const def = LOCAL_AXIS_DEFS.find(d => d.id === axis.id);
    if (!def) continue;
    const candidate = problems.find(p => !solvedSet.has(p.id) && !picked.has(p.id) && matches(p.topics, def.keywords));
    if (candidate) {
      picked.add(candidate.id);
      recommendations.push({
        problemId: candidate.id,
        title: candidate.title,
        difficulty: candidate.difficulty,
        topic: axis.label,
        reason: `Strengthen ${axis.label} (${axis.score}% readiness)`,
        estimatedMinutes: candidate.difficulty === 'Easy' ? 15 : candidate.difficulty === 'Medium' ? 25 : 40,
      });
    }
  }

  return {
    plan,
    overallReadiness,
    axes,
    failureSignatures: [],
    recommendations,
    aiAssistStats: {
      recentCoachCalls: 0,
      verifiedFixesCount: 0,
      deepRoadmapUnlocked: plan === 'pro' || plan === 'premium',
    },
    generatedAt: new Date().toISOString(),
  };
}

function ReadinessRadar({ axes }: { axes: AdaptiveBrainAxis[] }) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 74;
  const count = axes.length;

  const pointAt = (index: number, ratio: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  const ringPolygons = [0.33, 0.66, 1].map(ring =>
    axes.map((_, i) => {
      const pt = pointAt(i, ring);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(' '),
  );

  const dataPolygon = axes.map((axis, i) => {
    const pt = pointAt(i, Math.max(0.12, axis.score / 100));
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-52 w-52 overflow-visible"
        role="img"
        aria-label="Topic readiness radar chart"
      >
        {ringPolygons.map((pts, i) => (
          <polygon key={i} points={pts} className="ai-radar-ring" strokeWidth={1} />
        ))}
        {axes.map((_, i) => {
          const edge = pointAt(i, 1);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              className="ai-radar-ring"
              strokeWidth={1}
            />
          );
        })}
        <polygon points={dataPolygon} className="ai-radar-area" />
        {axes.map((axis, i) => {
          const pt = pointAt(i, Math.max(0.12, axis.score / 100));
          const labelPt = pointAt(i, 1.2);
          return (
            <g key={axis.id}>
              <circle cx={pt.x} cy={pt.y} r={3} fill="var(--ca-accent-solid)" />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor={labelPt.x < cx - 8 ? 'end' : labelPt.x > cx + 8 ? 'start' : 'middle'}
                dominantBaseline="middle"
                className="fill-[var(--ca-text-muted)] text-[10px] font-medium"
              >
                {axis.label.split(' ')[0]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AdaptiveSkillBrainCard({ compact = false }: { compact?: boolean }) {
  const { status, canUseMode, isProctoredRoute, refreshStatus } = useAi();
  const { solvedIds, submissions } = useApp();
  const { data: problems } = useProblems();
  const [remoteProfile, setRemoteProfile] = useState<AdaptiveBrainProfile | null>(null);
  const [prescription, setPrescription] = useState('');
  const [prescriptionBusy, setPrescriptionBusy] = useState(false);
  const [prescriptionError, setPrescriptionError] = useState('');
  const [syncedCount, setSyncedCount] = useState<number | null>(null);
  const abortRef = useRef<AbortController>();

  useEffect(() => {
    if (isProctoredRoute) return;
    const controller = new AbortController();
    getAdaptiveBrainProfile(controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setRemoteProfile(data);
      })
      .catch(() => {
        // Fallback profile remains active seamlessly offline.
      });
    return () => controller.abort();
  }, [isProctoredRoute, solvedIds.length, submissions.length]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const plan = remoteProfile?.plan ?? status?.plan ?? 'free';
  const fallbackProfile = useMemo(
    () => buildLocalFallbackProfile(solvedIds, submissions, problems, plan),
    [plan, problems, solvedIds, submissions],
  );
  const profile = remoteProfile && (remoteProfile.axes.some(a => a.attempts > 0 || a.solved > 0) || !submissions.length)
    ? remoteProfile
    : fallbackProfile;

  if (isProctoredRoute) return null;

  function syncRecommendationsToPlanner() {
    if (!profile.recommendations.length) return;
    const existing = readStorage<YearPlanRecord[]>('prismcode-year-plans', []);
    const now = new Date();
    const added: YearPlanRecord[] = [];
    profile.recommendations.forEach((rec, index) => {
      const target = new Date(now);
      target.setDate(now.getDate() + index);
      const dateKey = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
      const title = `AI Drill: ${rec.title} (${rec.estimatedMinutes}m)`;
      if (!existing.some(item => item.dateKey === dateKey && item.title === title)) {
        added.push({
          id: `ai-brain-${Date.now()}-${index}`,
          title,
          dateKey,
          category: 'learning',
          createdAt: new Date().toISOString(),
        });
      }
    });
    if (added.length) {
      writeStorage('prismcode-year-plans', [...existing, ...added]);
    }
    setSyncedCount(added.length || profile.recommendations.length);
  }

  async function generatePrescription() {
    if (prescriptionBusy || !canUseMode('adaptive_coach')) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPrescriptionBusy(true);
    setPrescription('');
    setPrescriptionError('');
    try {
      const summary = [
        `Overall readiness: ${profile.overallReadiness}%`,
        `Axes: ${profile.axes.map(a => `${a.label}=${a.score}%`).join(', ')}`,
        profile.failureSignatures.length
          ? `Top failure patterns: ${profile.failureSignatures.map(f => `${f.label} (${f.count}x)`).join(', ')}`
          : 'No repeated failure signatures yet.',
        `Recommended targets: ${profile.recommendations.map(r => `${r.title} (${r.topic})`).join(', ')}`,
      ].join('\n');
      const prompt = profile.aiAssistStats.deepRoadmapUnlocked
        ? 'Generate a focused multi-session adaptive study prescription and micro-drill sequence based on my readiness radar.'
        : 'Give me a concise 3-step adaptive study prescription for my weakest topic today.';
      const res = await streamCoach('adaptive_coach', { prompt, logs: summary }, controller.signal, chunk => {
        if (!controller.signal.aborted) setPrescription(prev => prev + chunk);
      });
      if (!controller.signal.aborted && res.text) setPrescription(res.text);
    } catch (err) {
      if (!controller.signal.aborted) {
        setPrescriptionError(err instanceof Error ? err.message : 'Unable to generate prescription.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = undefined;
        setPrescriptionBusy(false);
        void refreshStatus();
      }
    }
  }

  if (compact) {
    const weakest = [...profile.axes].sort((a, b) => a.score - b.score)[0];
    const nextRec = profile.recommendations[0];
    return (
      <section
        aria-label="Adaptive Skill Brain summary"
        className="rounded-2xl border p-5"
        style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-secondary">
              <Brain size={16} strokeWidth={1.5} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-primary">Adaptive Skill Brain</h2>
                <span className="font-mono text-xs font-medium text-muted tabular-nums">
                  {profile.overallReadiness}% readiness
                </span>
                <AiPlanBadge plan={profile.plan} />
              </div>
              <p className="mt-1 text-xs text-secondary">
                {weakest ? `Highest leverage focus: ${weakest.label} (${weakest.score}%)` : 'Track your pattern readiness'}
                {nextRec ? ` · Next drill: ${nextRec.title}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {nextRec && (
              <Link to={`/workspace/${nextRec.problemId}`} className="btn-primary text-xs">
                <span>Practice {nextRec.title}</span>
                <ArrowRight size={14} strokeWidth={1.5} />
              </Link>
            )}
            <Link to="/progress" className="btn-secondary text-xs">
              Open Readiness Radar
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="adaptive-brain-heading"
      className="rounded-2xl border p-5 sm:p-6 space-y-5"
      style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
      data-testid="adaptive-skill-brain-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-secondary">
            <Brain size={18} strokeWidth={1.5} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="adaptive-brain-heading" className="font-display text-lg font-medium tracking-tight text-primary">
                Adaptive Skill Brain
              </h2>
              <span className="font-mono text-xs font-medium text-secondary tabular-nums">
                {profile.overallReadiness}% readiness
              </span>
              <AiPlanBadge plan={profile.plan} />
            </div>
            <p className="mt-1 text-xs text-secondary">
              Cross-platform diagnosis from submissions, pattern coverage, and sandbox-verified fixes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {status && <AiCreditsPill remaining={status.credits.remaining} limit={status.credits.limit} />}
          <button
            type="button"
            className="ai-action-chip"
            onClick={syncRecommendationsToPlanner}
            disabled={!profile.recommendations.length}
          >
            <CalendarPlus size={14} strokeWidth={1.5} className="text-muted" />
            <span>Sync to Year Planner</span>
          </button>
          <button
            type="button"
            className="apple-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium disabled:opacity-45"
            style={{ background: 'var(--ca-accent-solid)', color: 'var(--ca-accent-text)' }}
            disabled={prescriptionBusy || !canUseMode('adaptive_coach')}
            onClick={() => void generatePrescription()}
          >
            {prescriptionBusy ? <LoaderCircle size={13} className="animate-spin" /> : <MessageSquare size={13} strokeWidth={1.5} />}
            <span>{profile.aiAssistStats.deepRoadmapUnlocked ? 'Generate Pro roadmap' : 'AI study prescription'}</span>
          </button>
        </div>
      </div>

      {syncedCount !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 py-2 text-xs text-primary">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-emerald-500" />
            <span>Scheduled {syncedCount} targeted study blocks in your Year Planner.</span>
          </span>
          <Link to="/year" className="themed-link font-medium">Open Year Planner →</Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
        <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)]/40 p-4">
          <ReadinessRadar axes={profile.axes} />
          <div className="mt-2 grid w-full grid-cols-2 gap-x-3 gap-y-1 text-xs">
            {profile.axes.map(axis => (
              <div key={axis.id} className="flex items-center justify-between gap-1">
                <span className="truncate text-muted">{axis.label.split(' ')[0]}</span>
                <span className="font-mono font-medium text-primary tabular-nums">{axis.score}%</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <Target size={14} strokeWidth={1.5} />
              <span>Recommended next moves</span>
            </h3>
            <div className="space-y-2">
              {profile.recommendations.map(rec => (
                <Link
                  key={rec.problemId}
                  to={`/workspace/${rec.problemId}`}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)]/45 px-3 py-2.5 transition-colors hover:border-[var(--ca-text-muted)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-medium text-primary">{rec.title}</span>
                      <span className="font-mono text-xs text-muted tabular-nums">{rec.estimatedMinutes}m</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-secondary">{rec.reason}</p>
                  </div>
                  <ArrowRight size={14} strokeWidth={1.5} className="shrink-0 text-muted group-hover:text-primary" />
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-medium text-muted">Failure pattern diagnosis</h3>
            {profile.failureSignatures.length > 0 ? (
              <div className="space-y-2">
                {profile.failureSignatures.map(sig => (
                  <div
                    key={sig.outcome}
                    className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)]/45 px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-primary">{sig.label}</span>
                      <span className="font-mono text-xs text-muted tabular-nums">{sig.count}×</span>
                    </div>
                    <p className="mt-1 text-xs text-secondary">{sig.guidance}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)]/45 p-3 text-xs text-secondary">
                No recurring failure signatures detected yet. Submit solutions or use Find Counterexample in a workspace to calibrate your radar.
              </div>
            )}
          </div>
        </div>
      </div>

      {prescriptionError && <p role="alert" className="text-xs text-rose-500">{prescriptionError}</p>}
      {prescriptionBusy && !prescription && (
        <AiThinkingIndicator
          state="weaving"
          label={profile.aiAssistStats.deepRoadmapUnlocked ? 'Weaving your Pro roadmap…' : 'Building study prescription…'}
        />
      )}
      {prescription && (
        <div className="ai-insight-card p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span className="inline-flex items-center gap-2">
              <span>Adaptive prescription</span>
              {prescriptionBusy && <AiStreamingBadge />}
            </span>
            {profile.aiAssistStats.deepRoadmapUnlocked && <AiPlanBadge label="Pro Depth" />}
          </div>
          <AiMarkdown text={prescription} />
        </div>
      )}
    </section>
  );
}
