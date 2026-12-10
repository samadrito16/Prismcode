import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Quote,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  mockInterviewApi,
  type StoredInterviewReport,
  type StoredInterviewSession,
  type StoredQuestionEvaluation,
  type StoredInterviewMessage,
} from '../lib/mockInterviewApi';

const SIGNAL_LABEL: Record<StoredInterviewReport['overall']['hire_signal'], string> = {
  strong_hire: 'Strong Hire Signal',
  hire: 'Hire Signal',
  lean_hire: 'Lean Hire Signal',
  lean_no_hire: 'Lean No Hire Signal',
  no_hire: 'Needs More Prep',
};

export default function MockInterviewReport() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<StoredInterviewSession | null>(null);
  const [evaluations, setEvaluations] = useState<StoredQuestionEvaluation[]>([]);
  const [report, setReport] = useState<StoredInterviewReport | null>(null);
  const [messages, setMessages] = useState<StoredInterviewMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 5-question beta feedback form
  const [realism, setRealism] = useState(4);
  const [usefulness, setUsefulness] = useState(4);
  const [confusingPart, setConfusingPart] = useState('');
  const [wouldUseAgain, setWouldUseAgain] = useState<'yes' | 'maybe' | 'no'>('yes');
  const [wantedNext, setWantedNext] = useState('');
  const [savingFeedback, setSavingFeedback] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    mockInterviewApi
      .getReport(sessionId)
      .then((data) => {
        if (!active) return;
        setSession(data.session);
        setEvaluations(data.evaluations);
        setReport(data.report);
        setMessages(data.messages);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId) return;
    setSavingFeedback(true);
    try {
      const res = await mockInterviewApi.submitFeedback(sessionId, {
        realism,
        usefulness,
        confusingPart,
        wouldUseAgain,
        wantedNext,
      });
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit feedback.');
    } finally {
      setSavingFeedback(false);
    }
  };

  const handleDelete = async () => {
    if (!sessionId) return;
    await mockInterviewApi.deleteSession(sessionId);
    navigate('/mock-interview');
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-muted">
        <Loader2 size={22} className="mx-auto mb-2 animate-spin text-[var(--ca-accent-solid)]" />
        Loading interview report...
      </div>
    );
  }

  if (!report || !session) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-3">
        <p className="text-sm text-rose-400">{error || 'Report not found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/mock-interview')}
          className="rounded-xl border border-[var(--ca-border)] px-4 py-2 text-xs font-medium text-primary"
        >
          Back to Mock Interview Hub
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/mock-interview')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary hover:text-primary"
        >
          <ArrowLeft size={14} />
          <span>Back to Mock Interviews</span>
        </button>
        <button
          type="button"
          onClick={() => void handleDelete()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ca-border)] px-3 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10"
        >
          <Trash2 size={13} />
          <span>Delete My Data</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Overall Summary */}
      <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-2.5 py-1 text-xs font-medium text-secondary">
              <Sparkles size={13} className="text-[var(--ca-accent-solid)]" />
              <span>Practice Feedback Report (Not a Real Hiring Decision)</span>
            </div>
            <h1 className="mt-2 text-xl font-semibold text-primary">
              {session.role} ({session.level}) — {session.interviewType}
            </h1>
            {session.mode === 'live' && (
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-md border border-[var(--ca-border)] px-2 py-1 text-[11px] text-secondary">Live Voice</span>
                {session.resumeId && <span className="rounded-md border border-[var(--ca-border)] px-2 py-1 text-[11px] text-secondary">Resume</span>}
                {session.githubUrl && <span className="rounded-md border border-[var(--ca-border)] px-2 py-1 text-[11px] text-secondary">GitHub</span>}
                {(session.linkedinUrl || session.linkedinText) && <span className="rounded-md border border-[var(--ca-border)] px-2 py-1 text-[11px] text-secondary">LinkedIn</span>}
              </div>
            )}
            <p className="text-xs text-muted mt-1">
              {evaluations.length} questions evaluated · Tokens: {(report.totalInputTokens + report.totalOutputTokens).toLocaleString()} · Estimated Cost: ${(report.totalCostMicroUsd / 1_000_000).toFixed(4)}
            </p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-semibold text-primary tabular-nums">
              {report.overall.overall_score.toFixed(1)}
              <span className="text-base text-muted">/5.0</span>
            </div>
            <div className="text-xs font-medium text-[var(--ca-accent-solid)]">
              {SIGNAL_LABEL[report.overall.hire_signal]}
            </div>
          </div>
        </div>

        <p className="text-sm text-secondary leading-relaxed">{report.overall.summary}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Top Strengths</h2>
            <ul className="space-y-1.5 text-xs text-secondary">
              {report.overall.top_strengths.map((s, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-400">Top 3 Improvements</h2>
            <ul className="list-disc pl-4 space-y-1.5 text-xs text-secondary">
              {report.overall.top_improvements.map((imp, i) => (
                <li key={i}>{imp}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 text-xs">
          <span className="font-semibold text-primary">Practice Next: </span>
          <span className="text-secondary">{report.overall.practice_next}</span>
        </div>
      </div>

      {messages.length > 0 && (
        <details className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-5">
          <summary className="cursor-pointer text-sm font-semibold text-primary">Full Live Transcript</summary>
          <div className="mt-4 max-h-96 space-y-3 overflow-y-auto">
            {messages.map((message) => (
              <div key={message.id} className={message.role === 'interviewer' ? 'mr-12' : 'ml-12'}>
                <div className="mb-1 text-[11px] font-medium text-muted">{message.role === 'interviewer' ? 'AI interviewer' : 'You'}</div>
                <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 py-2 text-xs text-secondary">{message.content}</div>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Per-Question Breakdown */}
      <div className="space-y-4">
        <h2 className="text-base font-semibold text-primary">Per-Question Rubric & Evidence</h2>
        {evaluations.map((ev, idx) => (
          <div key={ev.id} className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-muted">Question {idx + 1} · {ev.phase}</div>
                <h3 className="text-sm font-semibold text-primary mt-0.5">{ev.questionText}</h3>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-mono">
                <span className="rounded-lg border border-[var(--ca-border)] px-2 py-1">Rel {ev.evaluation.scores.relevance}/5</span>
                <span className="rounded-lg border border-[var(--ca-border)] px-2 py-1">Str {ev.evaluation.scores.structure}/5</span>
                <span className="rounded-lg border border-[var(--ca-border)] px-2 py-1">Spec {ev.evaluation.scores.specificity}/5</span>
                <span className="rounded-lg border border-[var(--ca-border)] px-2 py-1">Clar {ev.evaluation.scores.clarity}/5</span>
              </div>
            </div>

            {ev.evaluation.evidence_quotes.length > 0 && (
              <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <Quote size={13} />
                  <span>Your Answer Evidence Quotes</span>
                </div>
                {ev.evaluation.evidence_quotes.map((q, i) => (
                  <blockquote key={i} className="text-xs italic text-secondary border-l-2 border-[var(--ca-accent-solid)] pl-2.5">
                    "{q}"
                  </blockquote>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="font-semibold text-emerald-400 mb-1">Strengths</div>
                <ul className="list-disc pl-4 space-y-1 text-secondary">
                  {ev.evaluation.strengths.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-amber-400 mb-1">Gaps</div>
                <ul className="list-disc pl-4 space-y-1 text-secondary">
                  {ev.evaluation.gaps.map((g, i) => <li key={i}>{g}</li>)}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 text-xs space-y-1">
              <div className="font-semibold text-emerald-400">Stronger Sample Answer (Using Your Facts)</div>
              <p className="text-secondary leading-relaxed">{ev.evaluation.improved_answer}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Beta Feedback Form */}
      <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 space-y-4">
        <h2 className="text-base font-semibold text-primary">Quick Feedback (5 Questions)</h2>
        {report.userFeedback ? (
          <p className="text-xs text-emerald-400">Thank you! Your feedback for this session has been saved.</p>
        ) : (
          <form onSubmit={handleFeedbackSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1 block">
                <span className="font-medium text-secondary">1. How realistic did the interview feel? (1–5)</span>
                <select value={realism} onChange={(e) => setRealism(Number(e.target.value))} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-2 text-primary">
                  {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="font-medium text-secondary">2. How useful was the feedback? (1–5)</span>
                <select value={usefulness} onChange={(e) => setUsefulness(Number(e.target.value))} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-2 text-primary">
                  {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="font-medium text-secondary">4. Would you use this again before a real interview?</span>
                <select value={wouldUseAgain} onChange={(e) => setWouldUseAgain(e.target.value as 'yes' | 'maybe' | 'no')} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-2 text-primary">
                  <option value="yes">Yes</option>
                  <option value="maybe">Maybe</option>
                  <option value="no">No</option>
                </select>
              </label>
            </div>
            <label className="space-y-1 block">
              <span className="font-medium text-secondary">3. What was the most confusing or annoying part?</span>
              <input type="text" value={confusingPart} onChange={(e) => setConfusingPart(e.target.value)} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-2.5 text-primary" />
            </label>
            <label className="space-y-1 block">
              <span className="font-medium text-secondary">5. What one feature would you want next?</span>
              <input type="text" value={wantedNext} onChange={(e) => setWantedNext(e.target.value)} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-2.5 text-primary" />
            </label>
            <button
              type="submit"
              disabled={savingFeedback}
              className="rounded-xl px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--ca-accent-solid)' }}
            >
              {savingFeedback ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
