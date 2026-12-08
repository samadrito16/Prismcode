import { useMemo } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Play,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDailyAssignment } from '../hooks/useDailyAssignment';
import { useApp } from '../context/AppContext';
import { useLearningPaths } from '../hooks/useDataServices';
import {
  formatActivityTime,
  formatDuration,
  getCurrentStreak,
  getLocalDateKey,
  isDailyChallengeCompleted,
} from '../lib/progress';
import { DifficultyBadge } from '../pages/Dashboard';
import type { Problem, SubmissionRecord } from '../types';

export function QuickStatsRow() {
  const { solvedIds, problems, activityLog, submissions } = useApp();
  const { data: learningPaths } = useLearningPaths();

  const currentStreak = useMemo(() => getCurrentStreak(activityLog), [activityLog]);
  const solvedCount = solvedIds.length;
  const totalProblems = problems.length || 1;
  const solvedPercentage = Math.round((solvedCount / totalProblems) * 100);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-base font-medium text-primary">
          Practice summary
        </h3>
        <Link
          to="/progress"
          className="inline-flex items-center gap-1 text-xs font-medium text-secondary hover:text-primary hover:underline"
        >
          Detailed analytics <ArrowRight size={14} strokeWidth={1.5} />
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className="rounded-2xl p-5 border"
          style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
        >
          <div className="flex items-center justify-between">
            <CheckCircle2 size={16} strokeWidth={1.5} className="text-muted" />
            <span className="text-xs font-mono text-muted tabular-nums">
              {solvedPercentage}% solved
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-medium tracking-tight text-primary tabular-nums font-mono">
              {solvedCount}
              <span className="text-sm font-normal text-muted ml-1.5">
                / {problems.length || 0}
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-muted">Problems solved</p>
          </div>
        </div>

        <div
          className="rounded-2xl p-5 border"
          style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
        >
          <div className="flex items-center justify-between">
            <Flame size={16} strokeWidth={1.5} className="text-muted" />
            <span className="text-xs font-mono text-muted">
              {currentStreak > 0 ? 'Active' : 'Idle'}
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-medium tracking-tight text-primary tabular-nums font-mono">
              {currentStreak}
              <span className="text-sm font-normal text-muted ml-1.5">days</span>
            </div>
            <p className="mt-1 text-xs font-medium text-muted">Daily streak</p>
          </div>
        </div>

        <div
          className="rounded-2xl p-5 border"
          style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
        >
          <div className="flex items-center justify-between">
            <Terminal size={16} strokeWidth={1.5} className="text-muted" />
            <span className="text-xs font-mono text-muted">Runs</span>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-medium tracking-tight text-primary tabular-nums font-mono">
              {submissions.length}
            </div>
            <p className="mt-1 text-xs font-medium text-muted">Code submissions</p>
          </div>
        </div>

        <div
          className="rounded-2xl p-5 border"
          style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
        >
          <div className="flex items-center justify-between">
            <Compass size={16} strokeWidth={1.5} className="text-muted" />
            <span className="text-xs font-mono text-muted">Tracks</span>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-medium tracking-tight text-primary tabular-nums font-mono">
              {learningPaths.length}
            </div>
            <p className="mt-1 text-xs font-medium text-muted">Learning paths</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function DailyChallengeCard() {
  const { dailyCompletions } = useApp();
  const assignment = useDailyAssignment();

  const today = new Date();
  const todayKey = getLocalDateKey(today);

  const challengeProblem = assignment.data.problem;
  const isCompleted = isDailyChallengeCompleted(dailyCompletions, todayKey, challengeProblem?.id);

  if (!challengeProblem) return null;

  return (
    <section
      className="rounded-2xl border p-6"
      style={{
        backgroundColor: 'var(--ca-surface)',
        borderColor: 'var(--ca-border)',
      }}
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium border ${
                isCompleted
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'text-secondary'
              }`}
              style={!isCompleted ? { backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' } : undefined}
            >
              {isCompleted ? (
                <>
                  <Check size={14} strokeWidth={1.5} />
                  <span>Completed today</span>
                </>
              ) : (
                <>
                  <Flame size={14} strokeWidth={1.5} />
                  <span>Daily challenge</span>
                </>
              )}
            </span>

            <span className="text-xs text-muted font-mono">
              {today.toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </span>
          </div>

          <div>
            <Link
              to={`/workspace/${challengeProblem.id}?daily=${todayKey}`}
              className="group apple-press inline-flex items-center gap-2"
            >
              <h3 className="font-display text-xl sm:text-2xl font-medium tracking-tight text-primary [@media(hover:hover)_and_(pointer:fine)]:group-hover:underline">
                {challengeProblem.title}
              </h3>
              <ArrowUpRight
                size={16}
                strokeWidth={1.5}
                className="text-muted transition-[color,transform] duration-150 ease-[var(--ca-ease)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-primary [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5"
              />
            </Link>

            <p className="mt-1.5 text-sm text-secondary line-clamp-2 leading-6">
              {challengeProblem.description?.slice(0, 160) ||
                'Solve today’s selected algorithm problem in the workspace.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <DifficultyBadge difficulty={challengeProblem.difficulty} />
            {challengeProblem.topics.slice(0, 3).map((topic) => (
              <span key={topic} className="tag-pill">
                {topic}
              </span>
            ))}
            <span className="inline-flex items-center gap-1 text-xs text-muted ml-1 font-mono">
              <Clock size={14} strokeWidth={1.5} /> ~15-20 min
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0 sm:items-center md:items-end">
          <Link
            to={`/workspace/${challengeProblem.id}?daily=${todayKey}`}
            className={
              isCompleted
                ? 'btn-secondary'
                : 'btn-primary'
            }
          >
            {isCompleted ? (
              <>
                <CheckCircle2 size={16} strokeWidth={1.5} /> Revisit workspace
              </>
            ) : (
              <>
                Solve today&apos;s challenge <ArrowRight size={16} strokeWidth={1.5} />
              </>
            )}
          </Link>
          <Link
            to="/daily-challenges"
            className="text-xs font-medium text-muted hover:text-primary transition-colors text-center"
          >
            Past challenges and streaks
          </Link>
        </div>
      </div>
    </section>
  );
}

export function RecentActivityFeed() {
  const { activityLog } = useApp();
  const recentEvents = useMemo(() => activityLog.slice(0, 6), [activityLog]);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg sm:text-xl font-medium tracking-tight text-primary">
            Recent practice and solves
          </h3>
          <p className="text-xs text-muted">Latest problem-solving sessions</p>
        </div>
        <Link
          to="/progress"
          className="inline-flex items-center gap-1 text-xs font-medium text-secondary hover:text-primary hover:underline"
        >
          View full history <ArrowRight size={14} strokeWidth={1.5} />
        </Link>
      </div>

      {recentEvents.length === 0 ? (
        <div
          className="rounded-2xl p-8 text-center border space-y-3"
          style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
        >
          <div
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border text-muted"
            style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
          >
            <Activity size={18} strokeWidth={1.5} />
          </div>
          <div>
            <h4 className="font-display text-sm font-medium text-primary">
              No recent activity recorded
            </h4>
            <p className="mt-1 text-xs text-muted max-w-sm mx-auto">
              Open a problem in the workspace and run your solution to record solves and session times here.
            </p>
          </div>
          <Link to="/problems" className="btn-primary inline-flex text-xs">
            Explore problems <ArrowRight size={14} strokeWidth={1.5} />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {recentEvents.map((event) => {
            const isSolved = event.type === 'solved';
            return (
              <Link
                key={event.id}
                to={`/workspace/${event.problemId}`}
                className="group flex flex-col justify-between rounded-xl p-4 border transition-colors hover:bg-[var(--ca-surface-muted)]"
                style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-md ${
                        isSolved
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      {isSolved ? (
                        <>
                          <CheckCircle2 size={14} strokeWidth={1.5} /> Solved
                        </>
                      ) : (
                        <>
                          <Clock size={14} strokeWidth={1.5} /> Practice
                        </>
                      )}
                    </span>
                    <span className="text-xs font-mono text-muted tabular-nums">
                      {formatActivityTime(event.timestamp)}
                    </span>
                  </div>

                  <h4 className="font-display text-sm font-medium text-primary group-hover:underline line-clamp-1">
                    {event.title}
                  </h4>
                </div>

                <div className="mt-3 flex items-center justify-between pt-2.5 border-t text-xs text-muted" style={{ borderColor: 'var(--ca-border)' }}>
                  <DifficultyBadge difficulty={event.difficulty} />
                  <span className="text-xs truncate max-w-32">{event.topic}</span>
                  {typeof event.durationSeconds === 'number' && event.durationSeconds > 0 && (
                    <span className="text-xs font-mono text-muted tabular-nums">
                      {formatDuration(event.durationSeconds)}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ContinueWhereYouLeftOff() {
  const { submissions, problems, solvedIds } = useApp();

  const recentAttempted = useMemo(() => {
    const seen = new Set<string>();
    const list: { problem: Problem; lastSubmission: SubmissionRecord; isSolved: boolean }[] = [];

    for (const sub of submissions) {
      if (!seen.has(sub.problemId)) {
        seen.add(sub.problemId);
        const prob = problems.find((p) => p.id === sub.problemId);
        if (prob) {
          list.push({
            problem: prob,
            lastSubmission: sub,
            isSolved: solvedIds.includes(prob.id),
          });
        }
      }
      if (list.length >= 2) break;
    }
    return list;
  }, [submissions, problems, solvedIds]);

  if (recentAttempted.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg sm:text-xl font-medium tracking-tight text-primary">
            Continue practicing
          </h3>
          <p className="text-xs text-muted">Return to your recent workspace drafts</p>
        </div>
        <Link
          to="/problems"
          className="inline-flex items-center gap-1 text-xs font-medium text-secondary hover:text-primary hover:underline"
        >
          All problems <ArrowRight size={14} strokeWidth={1.5} />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {recentAttempted.map(({ problem, lastSubmission, isSolved }) => (
          <div
            key={problem.id}
            className="flex flex-col justify-between rounded-2xl p-5 border"
            style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
          >
            <div>
              <div className="flex items-center justify-between gap-3 mb-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-md ${
                    isSolved
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'text-secondary'
                  }`}
                  style={!isSolved ? { backgroundColor: 'var(--ca-surface-muted)' } : undefined}
                >
                  {isSolved ? (
                    <>
                      <CheckCircle2 size={14} strokeWidth={1.5} /> Solved
                    </>
                  ) : (
                    <>
                      <Play size={14} strokeWidth={1.5} /> In progress
                    </>
                  )}
                </span>
                <span className="text-xs font-mono text-muted tabular-nums">
                  Last run: {formatActivityTime(lastSubmission.timestamp)}
                </span>
              </div>

              <h4 className="font-display text-base font-medium text-primary">
                {problem.title}
              </h4>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <DifficultyBadge difficulty={problem.difficulty} />
                <span className="tag-pill">{lastSubmission.language}</span>
                {problem.topics.slice(0, 2).map((t) => (
                  <span key={t} className="tag-pill">{t}</span>
                ))}
              </div>
            </div>

            <div className="mt-5 pt-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--ca-border)' }}>
              <span className="text-xs text-muted">
                Outcome:{' '}
                <span
                  className={`font-medium capitalize ${
                    lastSubmission.outcome === 'accepted'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {lastSubmission.outcome.replace('_', ' ')}
                </span>
              </span>
              <Link
                to={`/workspace/${problem.id}`}
                className="group apple-press inline-flex items-center gap-1.5 text-xs font-medium text-primary [@media(hover:hover)_and_(pointer:fine)]:hover:underline"
              >
                Open workspace <ArrowRight size={14} strokeWidth={1.5} className="transition-transform duration-150 ease-[var(--ca-ease)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
