import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Compass,
  Flame,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useDailyAssignment } from '../hooks/useDailyAssignment';
import { useLearningPaths } from '../hooks/useDataServices';
import { useSpacedRepetition } from '../hooks/useSpacedRepetition';
import { buildTopicMastery } from '../lib/analytics';
import {
  buildSkillRecommendations,
  buildStarterRoute,
  type LearnerExperienceLevel,
  type LearnerGoal,
  type LearnerStudyMinutes,
} from '../lib/learningRoute';
import {
  evaluateAllLearningPaths,
  getCurrentStreak,
  getLocalDateKey,
  isDailyChallengeCompleted,
} from '../lib/progress';

export default function StarterRouteSection() {
  const { status: authStatus } = useAuth();
  const {
    learnerRoute,
    updateLearnerRoute,
    pendingNewAccountOnboarding,
    dismissNewAccountOnboarding,
    problems,
    solvedIds,
    activityLog,
    submissions,
    dailyCompletions,
  } = useApp();
  const { data: learningPaths } = useLearningPaths();
  const { dueItems } = useSpacedRepetition();
  const dailyAssignment = useDailyAssignment();

  const [justConfigured, setJustConfigured] = useState(false);
  const [experienceLevel, setExperienceLevel] = useState<LearnerExperienceLevel>(
    () => learnerRoute?.experienceLevel ?? 'beginner',
  );
  const [goal, setGoal] = useState<LearnerGoal>(() => learnerRoute?.goal ?? 'fundamentals');
  const [dailyMinutes, setDailyMinutes] = useState<LearnerStudyMinutes>(
    () => learnerRoute?.dailyMinutes ?? 30,
  );

  const todayKey = getLocalDateKey();
  const dailyProblem = dailyAssignment.data.problem;
  const dailyDone = isDailyChallengeCompleted(dailyCompletions, todayKey, dailyProblem?.id);

  const evaluatedPaths = useMemo(
    () => evaluateAllLearningPaths(learningPaths, problems, solvedIds),
    [learningPaths, problems, solvedIds],
  );
  const topicMastery = useMemo(
    () => buildTopicMastery(problems, solvedIds, activityLog, submissions),
    [problems, solvedIds, activityLog, submissions],
  );
  const currentStreak = useMemo(() => getCurrentStreak(activityLog), [activityLog]);

  const routePlan = useMemo(() => {
    if (!learnerRoute) return null;
    return buildStarterRoute(learnerRoute, {
      evaluatedPaths,
      problems,
      solvedIds,
      dueReviewItems: dueItems,
      dailyProblem,
      dailyDone,
    });
  }, [learnerRoute, evaluatedPaths, problems, solvedIds, dueItems, dailyProblem, dailyDone]);

  const skillRecs = useMemo(
    () =>
      buildSkillRecommendations({
        topicMastery,
        dueReviewItems: dueItems,
        evaluatedPaths,
        problems,
        solvedIds,
        dailyProblem,
        dailyDone,
      }),
    [topicMastery, dueItems, evaluatedPaths, problems, solvedIds, dailyProblem, dailyDone],
  );

  function handleSaveRoute() {
    updateLearnerRoute({ experienceLevel, goal, dailyMinutes });
    setJustConfigured(true);
  }

  // Only show right after a new account is created (or during the immediate post-submit view)
  if (authStatus !== 'authenticated' || (!pendingNewAccountOnboarding && !justConfigured)) {
    return null;
  }

  if (pendingNewAccountOnboarding && !justConfigured) {
    return (
      <section
        className="rounded-2xl border p-6 space-y-5"
        style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
        aria-labelledby="starter-route-setup-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted">First-use study setup</p>
            <h2
              id="starter-route-setup-title"
              className="mt-1 font-display text-lg sm:text-xl font-medium tracking-tight text-primary"
            >
              Choose your starting route
            </h2>
            <p className="mt-1 text-xs text-muted">
              Tell us where you are starting from and how much time you have. We’ll connect Learning Paths, Mastery, Problems, Daily Challenges, and Reviews into one clear next step.
            </p>
          </div>
          <button
            type="button"
            onClick={dismissNewAccountOnboarding}
            className="btn-secondary text-xs py-1.5 px-3"
          >
            Skip
          </button>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {/* 1. Experience level */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-primary">1. Experience level</p>
            <div className="space-y-2" role="radiogroup" aria-label="Experience level">
              {([
                {
                  id: 'beginner' as const,
                  label: 'New to coding',
                  desc: 'Start with core syntax, arrays, and step-by-step foundations',
                },
                {
                  id: 'intermediate' as const,
                  label: 'Building on existing skills',
                  desc: 'Focus on patterns, timed practice, and gap areas',
                },
              ]).map((opt) => {
                const selected = experienceLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setExperienceLevel(opt.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface-muted)]'
                        : 'border-[var(--ca-border)] hover:border-[var(--ca-text-muted)]'
                    }`}
                  >
                    <p className="text-xs font-medium text-primary">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-muted leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Goal */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-primary">2. Primary goal</p>
            <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Primary goal">
              {([
                { id: 'fundamentals' as const, label: 'Learn DSA fundamentals' },
                { id: 'interviews' as const, label: 'Prepare for coding interviews' },
                { id: 'debugging' as const, label: 'Practice debugging real bugs' },
                { id: 'daily_habit' as const, label: 'Build a steady daily habit' },
              ]).map((opt) => {
                const selected = goal === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setGoal(opt.id)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                      selected
                        ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface-muted)] text-primary'
                        : 'border-[var(--ca-border)] text-secondary hover:text-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Available study time */}
          <div className="space-y-2 flex flex-col justify-between">
            <div className="space-y-2">
              <p className="text-xs font-medium text-primary">3. Daily study time</p>
              <div className="space-y-2" role="radiogroup" aria-label="Daily study time">
                {([
                  { value: 15 as const, label: '15 min / day', desc: 'One short daily exercise or review' },
                  { value: 30 as const, label: '30 min / day', desc: 'One guided lesson plus practice' },
                  { value: 60 as const, label: '60+ min / day', desc: 'Deep pattern drills and mock practice' },
                ]).map((opt) => {
                  const selected = dailyMinutes === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setDailyMinutes(opt.value)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${
                        selected
                          ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface-muted)]'
                          : 'border-[var(--ca-border)] hover:border-[var(--ca-text-muted)]'
                      }`}
                    >
                      <p className="text-xs font-medium text-primary">{opt.label}</p>
                      <p className="mt-0.5 text-xs text-muted">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button type="button" onClick={handleSaveRoute} className="btn-primary w-full justify-center">
                Build my starting route <ArrowRight size={15} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!routePlan) return null;

  return (
    <section
      className="rounded-2xl border p-6 space-y-5"
      style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
      aria-labelledby="active-route-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
              <Compass size={14} strokeWidth={1.5} /> Your starting route
            </span>
            <span
              className="rounded-md border px-2 py-0.5 font-mono text-xs text-secondary tabular-nums"
              style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface-muted)' }}
            >
              {routePlan.paceLabel}
            </span>
          </div>
          <h2 id="active-route-title" className="font-display text-lg sm:text-xl font-medium tracking-tight text-primary">
            {routePlan.headline}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setJustConfigured(false)}
          className="btn-secondary py-1.5 px-3 text-xs font-medium gap-1.5"
        >
          <X size={13} strokeWidth={1.5} /> Dismiss
        </button>
      </div>

      {/* Single Recommended Next Step */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border p-4"
        style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface-muted)' }}
      >
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium themed-link inline-flex items-center gap-1">
              <Sparkles size={13} strokeWidth={1.5} /> Recommended next step
            </span>
            <span className="font-mono text-xs text-muted tabular-nums">
              ~{routePlan.recommendedNextStep.estimatedMinutes} min
            </span>
          </div>
          <p className="text-sm font-medium text-primary truncate">
            {routePlan.recommendedNextStep.title}
          </p>
          <p className="text-xs text-muted leading-relaxed">
            {routePlan.recommendedNextStep.reason}
          </p>
        </div>
        <Link to={routePlan.recommendedNextStep.to} className="btn-primary shrink-0">
          {routePlan.recommendedNextStep.ctaLabel} <ArrowRight size={15} strokeWidth={1.5} />
        </Link>
      </div>

      {/* Connected Journey Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {routePlan.journeyStages.map((stage, idx) => (
          <Link
            key={stage.id}
            to={stage.to}
            className="rounded-xl border p-3.5 transition-colors hover:border-[var(--ca-accent-solid)]"
            style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-muted tabular-nums">0{idx + 1}</span>
              <span className="font-mono text-xs text-secondary tabular-nums">{stage.statusLabel}</span>
            </div>
            <p className="mt-1.5 text-xs font-medium text-primary">{stage.label}</p>
            <p className="mt-0.5 text-xs text-muted truncate">{stage.detail}</p>
          </Link>
        ))}
      </div>

      {/* Learning Evidence & Supporting Streak Snapshot */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-muted">
          <span className="inline-flex items-center gap-1.5">
            <TrendingUp size={14} strokeWidth={1.5} />
            <span>
              Improving:{' '}
              <strong className="font-medium text-primary">
                {skillRecs.improvingTopics.length > 0
                  ? skillRecs.improvingTopics.slice(0, 2).map((t) => `${t.topic} (${t.masteryPct}%)`).join(', ')
                  : 'Complete a problem to establish baseline'}
              </strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 size={14} strokeWidth={1.5} />
            <span>
              Needs practice:{' '}
              <strong className="font-medium text-primary">
                {skillRecs.needsPracticeTopics.length > 0
                  ? skillRecs.needsPracticeTopics.slice(0, 2).map((t) => t.topic).join(', ')
                  : 'All topics balanced'}
              </strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Brain size={14} strokeWidth={1.5} />
            <span>
              Reviews due: <strong className="font-medium text-primary tabular-nums">{dueItems.length}</strong>
            </span>
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 text-muted tabular-nums">
          <Flame size={13} strokeWidth={1.5} />
          <span>Consistency streak: {currentStreak} {currentStreak === 1 ? 'day' : 'days'}</span>
        </span>
      </div>
    </section>
  );
}
