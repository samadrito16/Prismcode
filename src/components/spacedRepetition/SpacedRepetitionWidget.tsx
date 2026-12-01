import React, { useState, useMemo } from 'react';
import {
  ArrowRight,
  Brain,
  Calendar,
  CheckCircle2,
  Clock,
  ClockAlert,
  Flame,
  GraduationCap,
  History,
  MoreVertical,
  Play,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSpacedRepetition } from '../../hooks/useSpacedRepetition';
import { useProblems } from '../../hooks/useDataServices';
import { SPACED_INTERVALS_DAYS, formatSolveTime } from '../../lib/spacedRepetition';
import type { SpacedRepetitionItem } from '../../types/spacedRepetition';
import { DifficultyBadge } from '../../pages/Dashboard';

export default function SpacedRepetitionWidget() {
  const {
    activeItems,
    dueItems,
    upcomingItems,
    graduatedItems,
    summary,
    recordReview,
    snooze,
    dismiss,
    formatScheduleLabel,
  } = useSpacedRepetition();

  const { data: problems } = useProblems();
  const problemsMap = useMemo(() => new Map(problems.map((p) => [p.id, p])), [problems]);

  const [activeTab, setActiveTab] = useState<'due' | 'upcoming' | 'graduated'>(() => {
    return dueItems.length > 0 ? 'due' : 'upcoming';
  });

  const [reviewModalItem, setReviewModalItem] = useState<SpacedRepetitionItem | null>(null);

  const displayedList = useMemo(() => {
    if (activeTab === 'due') return dueItems;
    if (activeTab === 'upcoming') return upcomingItems;
    return graduatedItems;
  }, [activeTab, dueItems, upcomingItems, graduatedItems]);

  return (
    <section
      className="relative overflow-hidden rounded-2xl border p-5 sm:p-7 transition-colors space-y-6"
      style={{
        backgroundColor: 'var(--ca-surface)',
        borderColor: 'var(--ca-border)',
      }}
    >
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">
              <Brain size={14} strokeWidth={1.5} className="text-purple-400" />
              Spaced Repetition
            </span>
            {summary.dueNowCount > 0 ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-purple-500/15 text-purple-300 border border-purple-500/30 tabular-nums">
                {summary.dueNowCount} Due for Review
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                All Caught Up
              </span>
            )}
            {summary.overdueCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20 tabular-nums">
                {summary.overdueCount} Overdue
              </span>
            )}
          </div>
          <h3 className="font-display text-xl sm:text-2xl font-medium tracking-tight text-primary flex items-center gap-2">
            <span>Adaptive Retention Queue</span>
          </h3>
          <p className="text-xs text-muted leading-relaxed">
            Resurfaces problems you failed or solved slowly at <span className="text-primary font-medium">3, 7, and 21 days</span> to reinforce problem patterns.
          </p>
        </div>

        {/* Retention Metrics */}
        <div className="flex items-center gap-4 shrink-0 bg-black/5 dark:bg-white/5 p-3 rounded-xl border tabular-nums" style={{ borderColor: 'var(--ca-border)' }}>
          <div className="text-center px-1">
            <p className="text-xs font-medium text-muted">Retention</p>
            <p className="text-base sm:text-lg font-medium text-purple-400 font-mono">
              {summary.retentionRatePct}%
            </p>
          </div>
          <div className="h-7 w-px bg-border/40" />
          <div className="text-center px-1">
            <p className="text-xs font-medium text-muted">Mastered</p>
            <p className="text-base sm:text-lg font-medium text-emerald-400 font-mono">
              {summary.graduatedCount}
            </p>
          </div>
          <div className="h-7 w-px bg-border/40" />
          <div className="text-center px-1">
            <p className="text-xs font-medium text-muted">Total Tracked</p>
            <p className="text-base sm:text-lg font-medium text-primary font-mono">
              {summary.totalTracked}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b pb-3 overflow-x-auto text-xs" style={{ borderColor: 'var(--ca-border)' }}>
        <button
          type="button"
          onClick={() => setActiveTab('due')}
          className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
            activeTab === 'due'
              ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
              : 'text-muted hover:text-primary hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <Clock size={14} strokeWidth={1.5} />
          <span>Due for Review</span>
          <span className="text-xs font-mono px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 tabular-nums">
            {dueItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
            activeTab === 'upcoming'
              ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
              : 'text-muted hover:text-primary hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <Calendar size={14} strokeWidth={1.5} />
          <span>Upcoming Queue</span>
          <span className="text-xs font-mono px-1.5 py-0.5 rounded-md bg-slate-500/20 text-muted tabular-nums">
            {upcomingItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('graduated')}
          className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
            activeTab === 'graduated'
              ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
              : 'text-muted hover:text-primary hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <GraduationCap size={14} strokeWidth={1.5} />
          <span>Mastered / Graduated</span>
          <span className="text-xs font-mono px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 tabular-nums">
            {graduatedItems.length}
          </span>
        </button>
      </div>

      {/* Cards List or Empty State */}
      {displayedList.length === 0 ? (
        <div className="p-8 text-center rounded-xl border space-y-3 bg-black/5 dark:bg-white/5" style={{ borderColor: 'var(--ca-border)' }}>
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
            {activeTab === 'due' ? <CheckCircle2 size={20} strokeWidth={1.5} /> : <Brain size={20} strokeWidth={1.5} />}
          </div>
          <div>
            <h4 className="font-display text-sm font-medium text-primary">
              {activeTab === 'due'
                ? 'No problems currently due for review'
                : activeTab === 'upcoming'
                ? 'No upcoming problems in the review queue'
                : 'No graduated problems yet'}
            </h4>
            <p className="mt-1 text-xs text-muted max-w-md mx-auto leading-relaxed">
              {activeTab === 'due'
                ? 'Solve problems in the Problem Arena; any failed attempts or slow solves are scheduled here at 3, 7, and 21 days.'
                : activeTab === 'upcoming'
                ? 'Solve problems at your own pace. Whenever a problem needs reinforcement, it appears here with its scheduled intervals.'
                : 'Complete all 3 review cycles (Day 3, Day 7, Day 21) on a problem to mark it mastered.'}
            </p>
          </div>
          <Link to="/problems" className="btn-primary inline-flex text-xs px-4 py-2 mt-2">
            Explore Problem Arena <ArrowRight size={14} strokeWidth={1.5} />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {displayedList.map((item) => {
            const problem = problemsMap.get(item.problemId);
            const title = problem?.title ?? item.problemTitle ?? item.problemId;
            const difficulty = problem?.difficulty ?? item.triggerDifficulty;
            const schedule = formatScheduleLabel(item.nextReviewDate);
            const intervalDays = SPACED_INTERVALS_DAYS[item.stage] ?? 3;

            return (
              <div
                key={item.problemId}
                className="group relative flex flex-col justify-between rounded-xl p-4 border transition-colors"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--ca-surface) 95%, black 5%)',
                  borderColor: schedule.isOverdue
                    ? 'color-mix(in srgb, var(--ca-border) 70%, #f43f5e 30%)'
                    : schedule.isDueToday
                    ? 'color-mix(in srgb, var(--ca-border) 70%, #8b5cf6 30%)'
                    : 'var(--ca-border)',
                }}
              >
                <div className="space-y-3">
                  {/* Top meta tags */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md ${
                        item.isGraduated
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : schedule.isOverdue
                          ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          : schedule.isDueToday
                          ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                          : 'bg-slate-500/10 text-muted border border-border/30'
                      }`}
                    >
                      {item.isGraduated ? (
                        <>
                          <CheckCircle2 size={12} strokeWidth={1.5} /> Mastered
                        </>
                      ) : schedule.isOverdue ? (
                        <>
                          <ClockAlert size={12} strokeWidth={1.5} /> {schedule.label}
                        </>
                      ) : schedule.isDueToday ? (
                        <>
                          <Clock size={12} strokeWidth={1.5} /> Due Today
                        </>
                      ) : (
                        <>
                          <Calendar size={12} strokeWidth={1.5} /> {schedule.label}
                        </>
                      )}
                    </span>

                    <span className="text-xs font-mono px-2 py-0.5 rounded-sm bg-purple-500/10 text-purple-400 font-medium border border-purple-500/20 tabular-nums">
                      Stage {item.stage} ({intervalDays}d)
                    </span>
                  </div>

                  {/* Problem Title & Difficulty */}
                  <div>
                    <h4 className="font-display text-sm font-medium text-primary group-hover:text-purple-400 transition-colors line-clamp-1">
                      {title}
                    </h4>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <DifficultyBadge difficulty={difficulty} />
                      <span
                        className={`text-xs px-2 py-0.5 rounded-md font-medium tabular-nums ${
                          item.reason === 'both'
                            ? 'bg-rose-500/10 text-rose-400'
                            : item.reason === 'failed'
                            ? 'bg-amber-500/10 text-amber-400'
                            : 'bg-sky-500/10 text-sky-400'
                        }`}
                      >
                        {item.reason === 'both'
                          ? 'Failed & Slow solve'
                          : item.reason === 'failed'
                          ? `Failed (${item.failedSubmissionsCount}x)`
                          : `Slow solve (${item.slowestDurationSeconds ? Math.round(item.slowestDurationSeconds / 60) : '>25'}m)`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="mt-4 pt-3 border-t border-[color:var(--ca-border)] flex items-center justify-between gap-2">
                  <Link
                    to={`/workspace/${item.problemId}?mode=review`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white transition-colors"
                  >
                    <Play size={12} strokeWidth={1.5} className="fill-current" /> Review Now
                  </Link>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setReviewModalItem(item)}
                      title="Quick log review result"
                      className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    >
                      <CheckCircle2 size={14} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => snooze(item.problemId, 2)}
                      title="Snooze 2 days"
                      className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-black/5 dark:hover:bg-white/5 transition-colors text-xs"
                    >
                      <RotateCcw size={14} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => dismiss(item.problemId)}
                      title="Dismiss from review queue"
                      className="p-1.5 rounded-lg text-muted hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <X size={14} strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Review Modal */}
      {reviewModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in">
          <div
            className="w-full max-w-md rounded-2xl border p-6 space-y-5"
            style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Brain size={18} strokeWidth={1.5} className="text-purple-400" />
                <h3 className="font-display text-base font-medium text-primary">Log Spaced Review</h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalItem(null)}
                className="p-1 rounded-lg text-muted hover:text-primary"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div>
              <p className="text-sm font-medium text-primary">
                {problemsMap.get(reviewModalItem.problemId)?.title ?? reviewModalItem.problemTitle ?? reviewModalItem.problemId}
              </p>
              <p className="text-xs text-muted mt-0.5 tabular-nums">
                Current: Stage {reviewModalItem.stage} of 3 ({SPACED_INTERVALS_DAYS[reviewModalItem.stage]}-Day interval)
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-primary">How did this review attempt go?</p>
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    recordReview(reviewModalItem.problemId, 'passed');
                    setReviewModalItem(null);
                  }}
                  className="w-full p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-left transition-colors flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-medium text-emerald-400">Solved Cleanly &amp; Fast</p>
                    <p className="text-xs text-muted">Advance to Stage {Math.min(3, reviewModalItem.stage + 1)} ({reviewModalItem.stage === 1 ? '7 Days' : reviewModalItem.stage === 2 ? '21 Days' : 'Graduated'})</p>
                  </div>
                  <CheckCircle2 size={18} strokeWidth={1.5} className="text-emerald-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    recordReview(reviewModalItem.problemId, 'slow');
                    setReviewModalItem(null);
                  }}
                  className="w-full p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-left transition-colors flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-medium text-amber-400">Solved, but Took Too Long / Struggled</p>
                    <p className="text-xs text-muted">Reinforce at Stage 1 (resurface in 3 days)</p>
                  </div>
                  <Clock size={18} strokeWidth={1.5} className="text-amber-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    recordReview(reviewModalItem.problemId, 'failed');
                    setReviewModalItem(null);
                  }}
                  className="w-full p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-left transition-colors flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-medium text-rose-400">Could Not Solve / Incorrect</p>
                    <p className="text-xs text-muted">Reset to Stage 1 (resurface in 3 days)</p>
                  </div>
                  <XCircle size={18} strokeWidth={1.5} className="text-rose-400" />
                </button>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setReviewModalItem(null)}
                className="btn-ghost text-xs px-3 py-1.5"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
