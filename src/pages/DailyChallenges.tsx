import { useMemo } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Compass,
  Flame,
  Target,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import StreakVisualizer from '../components/StreakVisualizer';
import { useApp } from '../context/AppContext';
import { useLearningPaths, useProblems } from '../hooks/useDataServices';
import { useDailyAssignment } from '../hooks/useDailyAssignment';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { apiRequest } from '../lib/api';
import type { Problem } from '../types';
import {
  evaluateAllLearningPaths,
  formatDuration,
  getBestStreak,
  getCurrentStreak,
  getLocalDateKey,
  isDailyChallengeCompleted,
} from '../lib/progress';
import { DifficultyBadge } from './Dashboard';
import { StudyCoachButton } from '../components/ai/StudyCoachButton';

export default function DailyChallenges() {
  const {
    solvedIds,
    activityLog,
    dailyChallengeByDate,
    dailyCompletions,
  } = useApp();
  const { data: practice } = useProblems();
  const { data: learningPaths } = useLearningPaths();

  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const assignment = useDailyAssignment();
  const history = useAsyncResource<Problem[]>(
    (signal) => apiRequest('/catalog/daily/history', { signal }),
    [],
    [todayKey, assignment.data.problem?.id],
  );
  const problems = history.data;
  const daily = assignment.data.problem;

  const dailyDone = isDailyChallengeCompleted(dailyCompletions, todayKey, daily?.id);
  const solvedPreviously = Boolean(daily && !dailyDone && solvedIds.includes(daily.id));
  const dailyPath = useMemo(() => {
    if (!daily) return null;
    const evaluated = evaluateAllLearningPaths(learningPaths, practice, solvedIds);
    return (
      evaluated.find((item) =>
        item.modules.some((mod) => mod.module.topicTags.some((topic) => daily.topics.includes(topic))),
      ) ?? null
    );
  }, [daily, learningPaths, practice, solvedIds]);
  const currentStreak = getCurrentStreak(activityLog);
  const bestStreak = getBestStreak(activityLog);
  const practiceSeconds = activityLog.reduce((total, event) => total + (event.durationSeconds ?? 0), 0);
  const challengePoints = daily?.difficulty === 'Hard' ? 30 : daily?.difficulty === 'Medium' ? 20 : 10;

  const previousChallenges = useMemo(
    () =>
      Object.entries(dailyChallengeByDate)
        .filter(([dateKey, problemId]) => dateKey < todayKey && problems.some((problem) => problem.id === problemId))
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 7)
        .map(([dateKey, problemId]) => {
          const problem = problems.find((item) => item.id === problemId)!;
          const completed = isDailyChallengeCompleted(dailyCompletions, dateKey, problemId);
          const solvedLifetime = solvedIds.includes(problemId);
          const date = new Date(`${dateKey}T00:00:00`);
          return {
            dateKey,
            problem,
            completed,
            solvedLifetime,
            dateLabel: date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
          };
        }),
    [dailyChallengeByDate, dailyCompletions, problems, solvedIds, todayKey],
  );

  return (
    <div className="space-y-8">
      <section className="page-heading-row">
        <div>
          <p className="section-kicker">Daily habit</p>
          <h2 className="page-title">Daily Challenges</h2>
          <p className="page-subtitle">One focused problem each day to maintain problem-solving consistency.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {daily && (
            <StudyCoachButton
              title="daily challenge"
              question="Suggest a short warm-up using today’s topic and my practice streak."
              summary={{ difficulty: daily.difficulty, topics: daily.topics, completedToday: dailyDone, currentStreak }}
            />
          )}
          <div
            className="rounded-xl border px-4 py-2.5"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
          >
            <p className="text-xs font-medium text-muted">Current streak</p>
            <p className="font-mono text-lg font-medium text-primary tabular-nums">
              {currentStreak} <span className="text-xs font-normal text-muted">{currentStreak === 1 ? 'day' : 'days'}</span>
            </p>
          </div>
          <div
            className="rounded-xl border px-4 py-2.5"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
          >
            <p className="text-xs font-medium text-muted">Best streak</p>
            <p className="font-mono text-lg font-medium text-primary tabular-nums">
              {bestStreak} <span className="text-xs font-normal text-muted">{bestStreak === 1 ? 'day' : 'days'}</span>
            </p>
          </div>
        </div>
      </section>

      <section className="hero-panel p-6 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[1.5fr_0.8fr] lg:items-center">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-medium text-secondary" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
              <Flame size={14} strokeWidth={1.5} className="text-muted" />
              <span>Today&apos;s challenge · {today.toLocaleDateString([], { month: 'long', day: 'numeric' })}</span>
            </div>
            {daily ? (
              <>
                <h3 className="font-display text-2xl sm:text-3xl font-medium leading-tight text-primary">
                  {daily.title}
                </h3>
                <div className="mt-4 flex flex-wrap gap-2">
                  <DifficultyBadge difficulty={daily.difficulty} />
                  {daily.topics.slice(0, 3).map((topic) => (
                    <span key={topic} className="tag-pill">{topic}</span>
                  ))}
                </div>
                <p className="mt-4 max-w-2xl text-sm leading-6 text-secondary">{daily.description}</p>
                {assignment.data.primer && (
                  <p className="mt-2 text-sm text-primary">{assignment.data.primer}</p>
                )}
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link to={`/workspace/${daily.id}?daily=${todayKey}`} className="btn-primary">
                    {dailyDone ? 'Review challenge' : 'Start today’s challenge'} <ArrowUpRight size={16} strokeWidth={1.5} />
                  </Link>
                  {dailyPath && (
                    <Link to={`/learning-paths/${dailyPath.path.id}`} className="btn-secondary text-xs">
                      Path: {dailyPath.path.title} <ArrowUpRight size={14} strokeWidth={1.5} />
                    </Link>
                  )}
                  {dailyDone && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 size={16} strokeWidth={1.5} /> Completed today
                    </span>
                  )}
                  {solvedPreviously && (
                    <span className="tag-pill">
                      Solved earlier · complete again today to log daily
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <h3 className="font-display text-2xl font-medium text-primary">Today&apos;s challenge</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-secondary">
                  {assignment.status === 'loading'
                    ? 'Finding a challenge for today…'
                    : assignment.error ?? 'Revisit earlier challenges or study a topic in Practice.'}
                </p>
                <Link to="/problems" className="btn-primary mt-5">
                  Explore problems <ArrowRight size={16} strokeWidth={1.5} />
                </Link>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <div
              className="rounded-xl border p-4"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
            >
              <div className="flex items-center gap-2 text-secondary">
                <Trophy size={16} strokeWidth={1.5} className="text-muted" />
                <span className="text-xs font-medium">Challenge points</span>
              </div>
              <p className="mt-2 font-mono text-2xl font-medium text-primary tabular-nums">
                {challengePoints} <span className="text-xs font-normal text-muted">pts</span>
              </p>
              <p className="mt-1 text-xs text-muted">Awarded when solved today</p>
            </div>
            <div
              className="rounded-xl border p-4"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
            >
              <div className="flex items-center gap-2 text-secondary">
                <Clock3 size={16} strokeWidth={1.5} className="text-muted" />
                <span className="text-xs font-medium">Practice time</span>
              </div>
              <p className="mt-2 font-mono text-2xl font-medium text-primary tabular-nums">
                {formatDuration(practiceSeconds)}
              </p>
              <p className="mt-1 text-xs text-muted">Active workspace time</p>
            </div>
          </div>
        </div>
      </section>

      <section>
        <StreakVisualizer problems={problems} />
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="panel-card p-6">
          <div className="flex items-center gap-3">
            <span className="panel-icon">
              <CalendarDays size={16} strokeWidth={1.5} />
            </span>
            <div>
              <p className="section-kicker">Challenge history</p>
              <h3 className="section-title mt-0.5">Recent daily picks</h3>
            </div>
          </div>
          {previousChallenges.length ? (
            <div className="mt-5 divide-y" style={{ borderColor: 'var(--ca-border)' }}>
              {previousChallenges.map(({ dateKey, problem, completed, solvedLifetime, dateLabel }) => (
                <div key={dateKey} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      completed
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'text-muted'
                    }`}
                    style={!completed ? { background: 'var(--ca-surface-muted)' } : undefined}
                  >
                    {completed ? <CheckCircle2 size={16} strokeWidth={1.5} /> : <Target size={16} strokeWidth={1.5} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-primary">{problem.title}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {dateLabel} · {problem.difficulty}{!completed && solvedLifetime ? ' · Solved on another day' : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                      completed
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'tag-pill'
                    }`}
                  >
                    {completed ? 'Completed' : 'Missed'}
                  </span>
                  <Link to={`/workspace/${problem.id}?daily=${dateKey}`} className="text-xs font-medium text-primary hover:underline">
                    Review <ArrowUpRight size={12} strokeWidth={1.5} className="inline" />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-xl px-4 py-6 text-center" style={{ background: 'var(--ca-surface-muted)' }}>
              <CalendarDays size={18} strokeWidth={1.5} className="mx-auto text-muted" />
              <p className="mt-2 text-xs font-medium text-primary">Your challenge history will appear here</p>
              <p className="mt-1 text-xs text-muted">Complete today’s challenge to start building daily history.</p>
            </div>
          )}
        </div>

        <div className="panel-card p-6">
          <div className="flex items-center gap-3">
            <span className="panel-icon">
              <Compass size={16} strokeWidth={1.5} />
            </span>
            <div>
              <p className="section-kicker">How it works</p>
              <h3 className="section-title mt-0.5">Daily workflow</h3>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            <div className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-medium text-secondary border" style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}>1</span>
              <div>
                <p className="text-xs font-medium text-primary">Take on one daily pick</p>
                <p className="mt-1 text-xs leading-5 text-muted">Selected from a dedicated pool based on topics you have studied.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-medium text-secondary border" style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}>2</span>
              <div>
                <p className="text-xs font-medium text-primary">Solve it in the workspace</p>
                <p className="mt-1 text-xs leading-5 text-muted">Submit a passing solution to log your completion for the day.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-medium text-secondary border" style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}>3</span>
              <div>
                <p className="text-xs font-medium text-primary">Maintain your streak</p>
                <p className="mt-1 text-xs leading-5 text-muted">Practice across consecutive days to grow your activity log and points.</p>
              </div>
            </div>
          </div>
          <Link to="/progress" className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            View your progress <ArrowRight size={14} strokeWidth={1.5} />
          </Link>
        </div>
      </section>

      <div className="flex items-center justify-center gap-2 text-xs text-muted">
        <Activity size={14} strokeWidth={1.5} /> Challenge and completion history is saved in this browser.
      </div>
    </div>
  );
}
