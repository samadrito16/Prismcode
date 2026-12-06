import { rubricDimensions, type StaffRubric } from '../../../backend/src/shared/interview/types';
import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  Lock,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { ActiveInterviewRound, InterviewScorecard } from '../../types/interview';
import { editorialsService } from '../../services/editorialsService';
import type { ProblemEditorial } from '../../types';
import TimeAllocationChart from './TimeAllocationChart';
import { FocusedAiCoach } from '../ai/FocusedAiCoach';
import { LiveDebriefButton } from '../ai/LiveDebriefButton';
import { apiRequest } from '../../lib/api';

interface InterviewScorecardViewProps {
  scorecard: InterviewScorecard;
  round: ActiveInterviewRound;
  onRetake: () => void;
  onBackToHub: () => void;
}

export default function InterviewScorecardView({
  scorecard,
  round,
  onRetake,
  onBackToHub,
}: InterviewScorecardViewProps) {
  const [activeEditorialTab, setActiveEditorialTab] = useState<1 | 2>(1);
  const [ed1, setEd1] = useState<ProblemEditorial | null>(null);
  const [ed2, setEd2] = useState<ProblemEditorial | null>(null);
  const [editorialLoading, setEditorialLoading] = useState(false);
  const [confirmedRound, setConfirmedRound] = useState<string>();
  const [completionFailed, setCompletionFailed] = useState(false);
  const [completionAttempt, setCompletionAttempt] = useState(0);

  useEffect(() => {
    if (!round.isCompleted) return;
    const controller = new AbortController();
    setCompletionFailed(false);
    void apiRequest('/catalog/interview/rounds/' + encodeURIComponent(round.id) + '/complete', {
      method: 'POST', signal: controller.signal, silent: true,
    }).then(() => {
      if (!controller.signal.aborted) setConfirmedRound(round.id);
    }).catch(() => {
      if (!controller.signal.aborted) setCompletionFailed(true);
    });
    return () => controller.abort();
  }, [round.id, round.isCompleted, completionAttempt]);

  useEffect(() => {
    let cancelled = false;
    setEditorialLoading(true);
    Promise.all([
      editorialsService.getByProblemId(round.problem1.id).catch(() => null),
      editorialsService.getByProblemId(round.problem2.id).catch(() => null),
    ]).then(([res1, res2]) => {
      if (!cancelled) {
        setEd1(res1);
        setEd2(res2);
        setEditorialLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [round.problem1.id, round.problem2.id]);

  const verdictStyles: Record<string, { bg: string; text: string; border: string; label: string }> = {
    'STRONG HIRE': {
      bg: 'bg-emerald-500/15',
      text: 'text-emerald-500',
      border: 'border-emerald-500/30',
      label: 'Strong Hire · High Recommendation',
    },
    HIRE: {
      bg: 'bg-cyan-500/15',
      text: 'text-cyan-500',
      border: 'border-cyan-500/30',
      label: 'Hire · Meets Bar',
    },
    'LEAN HIRE': {
      bg: 'bg-amber-500/15',
      text: 'text-amber-500',
      border: 'border-amber-500/30',
      label: 'Lean Hire · Borderline Qualified',
    },
    'NO HIRE': {
      bg: 'bg-rose-500/15',
      text: 'text-rose-500',
      border: 'border-rose-500/30',
      label: 'No Hire · Further Practice Required',
    },
  };

  const currentVerdictStyle = verdictStyles[scorecard.verdict] || verdictStyles['NO HIRE'];

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 lg:px-9 space-y-8 animate-in fade-in duration-300">
      {confirmedRound === round.id && <div className="panel-card p-4">
        <LiveDebriefButton scope={{ roundId: round.id }} page={{
          title: 'Interview scorecard',
          result: JSON.stringify({
            problems: [round.problem1.title, round.problem2.title], allocation: scorecard.timeAllocation,
            correctness: scorecard.correctness, efficiency: scorecard.efficiency,
          }),
        }} />
        <FocusedAiCoach mode="debrief" title="AI Performance Debrief" scope={{ roundId: round.id }}
          code={[round.problem1State, round.problem2State].flatMap((state, index) => state.latestSubmission
            ? ['Problem ' + (index + 1) + ' (' + state.latestSubmission.language + ')\n' + state.latestSubmission.code.slice(0, 4500)]
            : []).join('\n\n')}
          logs={JSON.stringify({
            problems: [round.problem1.title, round.problem2.title],
            allocation: scorecard.timeAllocation, bestCorrectness: scorecard.correctness, efficiency: scorecard.efficiency,
            latestResults: [round.problem1State, round.problem2State].map(({ latestSubmission }) =>
              latestSubmission ? { passed: latestSubmission.passedCount, total: latestSubmission.totalCount } : null),
          })}
          actions={[{ label: 'Get performance debrief', prompt: 'Review these interview solutions, time allocation, and observed test counts. Recommend two practice priorities. Do not infer hidden test cases.' }]} />
      </div>}
      {completionFailed && <p role="status" className="text-xs text-muted">
        The server couldn’t confirm round completion. <button type="button" className="themed-link underline"
          onClick={() => setCompletionAttempt(attempt => attempt + 1)}>Retry</button>
      </p>}
      {/* Hero Verdict Banner */}
      <div
        className={`rounded-2xl p-6 sm:p-8 border relative overflow-hidden ${currentVerdictStyle.bg} ${currentVerdictStyle.border}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-xs font-medium bg-black/20 text-primary border" style={{ borderColor: 'var(--ca-border)' }}>
              <Trophy size={14} strokeWidth={1.5} className={currentVerdictStyle.text} />
              <span>Technical interview evaluation</span>
            </div>
            <h1 className={`text-3xl sm:text-4xl font-medium tracking-tight ${currentVerdictStyle.text}`}>
              {scorecard.verdict}
            </h1>
            <p className="text-sm text-muted font-medium max-w-xl">
              {currentVerdictStyle.label}. Based on execution correctness, time allocation pacing, and interview integrity.
            </p>
            {scorecard.autoSubmitReason && (
              <div className="rounded-xl p-3 bg-rose-500/20 border border-rose-500/30 text-rose-300 font-medium text-xs flex items-center gap-2 mt-2">
                <AlertTriangle size={16} strokeWidth={1.5} className="shrink-0" />
                <span>{scorecard.autoSubmitReason}</span>
              </div>
            )}
          </div>

          {/* Big Score / Percentile Badges */}
          <div className="flex items-center gap-4 shrink-0 tabular-nums">
            {scorecard.percentile !== undefined && (
              <div className="rounded-xl p-4 bg-black/25 border text-center min-w-[110px]" style={{ borderColor: 'var(--ca-border)' }}>
                <div className="text-xs font-medium text-muted">Percentile</div>
                <div className="text-2xl font-medium text-primary">{scorecard.percentile}%</div>
                <div className="text-xs text-muted">vs peers</div>
              </div>
            )}

            <div className="rounded-xl p-4 bg-black/25 border text-center min-w-[110px]" style={{ borderColor: 'var(--ca-border)' }}>
              <div className="text-xs font-medium text-muted">Composite Score</div>
              <div className="text-2xl font-medium text-primary">{scorecard.overallScore}/100</div>
              <div className="text-xs text-muted">weighted grade</div>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Problem Correctness Cards & Time Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Problem Performance Cards */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-primary">
            Problems evaluated
          </h3>

          {/* Problem 1 Card */}
          <div className="rounded-xl p-4 border space-y-3" style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-amber-500/10 text-xs font-medium text-amber-500 tabular-nums">
                  1
                </span>
                <span className="font-medium text-sm text-primary">{round.problem1.title}</span>
                <span className="rounded-sm bg-amber-500/10 px-1.5 py-0.5 text-xs font-medium text-amber-500">
                  Medium
                </span>
              </div>
              <span className={`text-xs font-medium ${round.problem1State.isSolved ? 'text-emerald-500' : 'text-rose-500'}`}>
                {round.problem1State.isSolved ? 'Solved' : 'Incomplete'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <div className="rounded-lg p-2 bg-black/10 border" style={{ borderColor: 'var(--ca-border)' }}>
                <div className="text-xs text-muted">Tests Passed</div>
                <div className="font-medium text-primary">{scorecard.correctness.problem1Passed} / {scorecard.correctness.problem1Total}</div>
              </div>
              <div className="rounded-lg p-2 bg-black/10 border" style={{ borderColor: 'var(--ca-border)' }}>
                <div className="text-xs text-muted">Time Spent</div>
                <div className="font-medium text-primary">{scorecard.timeAllocation.problem1Minutes}m</div>
              </div>
              <div className="rounded-lg p-2 bg-black/10 border" style={{ borderColor: 'var(--ca-border)' }}>
                <div className="text-xs text-muted">Submissions</div>
                <div className="font-medium text-primary">{round.problem1State.attemptsCount} attempts</div>
              </div>
            </div>
          </div>

          {/* Problem 2 Card */}
          <div className="rounded-xl p-4 border space-y-3" style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-500/10 text-xs font-medium text-indigo-500 tabular-nums">
                  2
                </span>
                <span className="font-medium text-sm text-primary">{round.problem2.title}</span>
                <span className={`rounded-sm px-1.5 py-0.5 text-xs font-medium ${
                  round.problem2.difficulty === 'Hard' ? 'bg-rose-500/10 text-rose-500' : 'bg-amber-500/10 text-amber-500'
                }`}>
                  {round.problem2.difficulty}
                </span>
              </div>
              <span className={`text-xs font-medium ${round.problem2State.isSolved ? 'text-emerald-500' : 'text-rose-500'}`}>
                {round.problem2State.isSolved ? 'Solved' : 'Incomplete'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <div className="rounded-lg p-2 bg-black/10 border" style={{ borderColor: 'var(--ca-border)' }}>
                <div className="text-xs text-muted">Tests Passed</div>
                <div className="font-medium text-primary">{scorecard.correctness.problem2Passed} / {scorecard.correctness.problem2Total}</div>
              </div>
              <div className="rounded-lg p-2 bg-black/10 border" style={{ borderColor: 'var(--ca-border)' }}>
                <div className="text-xs text-muted">Time Spent</div>
                <div className="font-medium text-primary">{scorecard.timeAllocation.problem2Minutes}m</div>
              </div>
              <div className="rounded-lg p-2 bg-black/10 border" style={{ borderColor: 'var(--ca-border)' }}>
                <div className="text-xs text-muted">Submissions</div>
                <div className="font-medium text-primary">{round.problem2State.attemptsCount} attempts</div>
              </div>
            </div>
          </div>

          {/* Interview Integrity Badge */}
          <div className="rounded-xl p-4 border flex items-center justify-between text-xs" style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}>
            <div className="flex items-center gap-2.5">
              {scorecard.integrity.tabSwitches === 0 ? (
                <ShieldCheck size={18} strokeWidth={1.5} className="text-emerald-500" />
              ) : (
                <ShieldAlert size={18} strokeWidth={1.5} className="text-amber-500" />
              )}
              <div>
                <div className="font-medium text-primary">Interview Integrity: {scorecard.integrity.rating}</div>
                <div className="text-muted text-xs tabular-nums">{scorecard.integrity.tabSwitches} tab-switching infractions recorded</div>
              </div>
            </div>
            <span className="font-mono text-muted text-xs">45m HUD Guard</span>
          </div>
        </div>

        {/* Right: Time Allocation Chart & Actionable Recommendations */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-primary">
            Pacing &amp; diagnostics
          </h3>

          <TimeAllocationChart
            p1Minutes={scorecard.timeAllocation.problem1Minutes}
            p2Minutes={scorecard.timeAllocation.problem2Minutes}
            totalDurationMinutes={scorecard.durationMinutes}
            pacingRating={scorecard.timeAllocation.pacingRating}
          />

          {/* Actionable Feedback */}
          <div className="rounded-xl p-5 border space-y-3" style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}>
            <div className="flex items-center gap-2 font-medium text-sm text-primary">
              <MessageSquare size={16} strokeWidth={1.5} className="text-muted" />
              <span>Interviewer Diagnostic Notes</span>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-muted">
              {scorecard.recommendations.map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-indigo-500 shrink-0">&bull;</span>
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Solutions & Editorial Unlocks */}
      <div className="rounded-2xl p-6 sm:p-8 border space-y-6" style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b" style={{ borderColor: 'var(--ca-border)' }}>
          <div className="flex items-center gap-2.5">
            <BookOpen size={18} strokeWidth={1.5} className="text-muted" />
            <div>
              <h3 className="text-base font-medium text-primary">Official Solution &amp; Editorial Unlocked</h3>
              <p className="text-xs text-muted">Review optimal Big-O approaches, progressive hints, and reference implementations.</p>
            </div>
          </div>

          {/* Toggle between P1 and P2 Editorial */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveEditorialTab(1)}
              className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors ${
                activeEditorialTab === 1
                  ? 'btn-primary'
                  : 'bg-white/5 text-muted hover:text-primary'
              }`}
            >
              P1: {round.problem1.title}
            </button>
            <button
              type="button"
              onClick={() => setActiveEditorialTab(2)}
              className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors ${
                activeEditorialTab === 2
                  ? 'btn-primary'
                  : 'bg-white/5 text-muted hover:text-primary'
              }`}
            >
              P2: {round.problem2.title}
            </button>
          </div>
        </div>

        {/* Selected Problem Solution Details */}
        {activeEditorialTab === 1 && ed1 && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2 text-primary font-medium text-sm">
              <span>{ed1.approachTitle}</span>
              <span className="rounded-sm bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-500 font-mono">
                Time: {ed1.timeComplexity} | Space: {ed1.spaceComplexity}
              </span>
            </div>

            <p className="text-muted leading-relaxed">{ed1.summary}</p>

            <div className="space-y-2">
              <div className="font-medium text-primary text-xs">Approach steps</div>
              <ul className="list-disc list-inside space-y-1 text-muted pl-1">
                {ed1.approachSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>

            {ed1.referenceCode && (
              <div className="space-y-1 pt-2">
                <div className="font-medium text-primary text-xs">
                  Reference code ({ed1.referenceCode.language})
                </div>
                <pre className="rounded-xl p-4 bg-black/30 text-emerald-400 font-mono text-xs overflow-x-auto border" style={{ borderColor: 'var(--ca-border)' }}>
                  {ed1.referenceCode.code}
                </pre>
              </div>
            )}
          </div>
        )}

        {activeEditorialTab === 1 && !ed1 && (
          <div className="py-6 text-center space-y-2">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Lock size={18} strokeWidth={1.5} />
            </div>
            <div className="text-xs font-medium text-primary">Editorial Gated by Plan</div>
            <p className="text-xs text-muted max-w-sm mx-auto">
              Complete reference solutions and progressive hints are available with a Pro or Premium plan.
            </p>
          </div>
        )}

        {activeEditorialTab === 2 && ed2 && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2 text-primary font-medium text-sm">
              <span>{ed2.approachTitle}</span>
              <span className="rounded-sm bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-500 font-mono">
                Time: {ed2.timeComplexity} | Space: {ed2.spaceComplexity}
              </span>
            </div>

            <p className="text-muted leading-relaxed">{ed2.summary}</p>

            <div className="space-y-2">
              <div className="font-medium text-primary text-xs">Approach steps</div>
              <ul className="list-disc list-inside space-y-1 text-muted pl-1">
                {ed2.approachSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>

            {ed2.referenceCode && (
              <div className="space-y-1 pt-2">
                <div className="font-medium text-primary text-xs">
                  Reference code ({ed2.referenceCode.language})
                </div>
                <pre className="rounded-xl p-4 bg-black/30 text-emerald-400 font-mono text-xs overflow-x-auto border" style={{ borderColor: 'var(--ca-border)' }}>
                  {ed2.referenceCode.code}
                </pre>
              </div>
            )}
          </div>
        )}

        {activeEditorialTab === 2 && !ed2 && (
          <div className="py-6 text-center space-y-2">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Lock size={18} strokeWidth={1.5} />
            </div>
            <div className="text-xs font-medium text-primary">Editorial Gated by Plan</div>
            <p className="text-xs text-muted max-w-sm mx-auto">
              Complete reference solutions and progressive hints are available with a Pro or Premium plan.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Actions */}
      <div className="flex items-center justify-between pt-4">
        <button
          type="button"
          onClick={onBackToHub}
          className="btn-secondary rounded-lg px-5 py-2.5 text-xs font-medium"
        >
          Back to Interview Hub
        </button>

        <button
          type="button"
          onClick={onRetake}
          className="btn-primary flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-medium"
        >
          <RotateCcw size={14} strokeWidth={1.5} />
          <span>Start New Interview Round</span>
        </button>
      </div>
    </div>
  );
}

export function InteractiveInterviewScorecard({ rubric }: { rubric: StaffRubric }) {
  const total = rubricDimensions.reduce((sum, { id }) => sum + rubric[id].score, 0);
  return <section aria-label="Staff engineering rubric" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="text-xl font-medium text-primary">Interview scorecard</h2>
        <p className="mt-1 text-sm text-muted">AI feedback based on your transcript and submitted work.</p></div>
      <div className="rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm font-mono text-primary">{total} / 25</div>
    </div>
    <div className="grid gap-3 md:grid-cols-2">
      {rubricDimensions.map(({ id, label }) => <article key={id} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4">
        <div className="flex justify-between gap-2"><h3 className="text-sm font-medium text-primary">{label}</h3>
          <span className="shrink-0 text-sm font-mono text-primary">{rubric[id].score} / 5</span></div>
        <meter className="mt-2 w-full" min={0} max={5} value={rubric[id].score} aria-label={label} />
        <dl className="mt-3 space-y-3 text-sm">
          <div><dt className="font-medium text-primary">Evidence</dt><dd className="mt-1 text-muted">{rubric[id].evidence}</dd></div>
          <div><dt className="font-medium text-primary">Next practice step</dt><dd className="mt-1 text-muted">{rubric[id].improvement}</dd></div>
        </dl>
      </article>)}
    </div>
  </section>;
}
