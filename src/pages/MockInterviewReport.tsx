import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MessageCircle,
  MessagesSquare,
  Quote,
  Trash2,
} from 'lucide-react';
import {
  mockInterviewApi,
  type StoredInterviewReport,
  type StoredInterviewSession,
  type StoredQuestionEvaluation,
  type StoredInterviewMessage,
} from '../lib/mockInterviewApi';

type ReportSection = 'overview' | 'questions' | 'transcript' | 'feedback';
type RubricScores = StoredQuestionEvaluation['evaluation']['scores'];

const SIGNAL_LABEL: Record<StoredInterviewReport['overall']['hire_signal'], string> = {
  strong_hire: 'Strong Hire Signal',
  hire: 'Hire Signal',
  lean_hire: 'Lean Hire Signal',
  lean_no_hire: 'Lean No Hire Signal',
  no_hire: 'Needs More Prep',
};

const SCORE_DIMENSIONS: Array<{ key: keyof RubricScores; label: string }> = [
  { key: 'relevance', label: 'Relevance' },
  { key: 'structure', label: 'Structure' },
  { key: 'specificity', label: 'Specificity' },
  { key: 'clarity', label: 'Clarity' },
];

const SCORE_COLORS = ['bg-indigo-500', 'bg-sky-500', 'bg-emerald-500', 'bg-amber-500'];

const REPORT_SECTIONS: Array<{ key: ReportSection; label: string; icon: typeof BarChart3 }> = [
  { key: 'overview', label: 'Overview', icon: BarChart3 },
  { key: 'questions', label: 'Question review', icon: ClipboardList },
  { key: 'transcript', label: 'Transcript', icon: MessagesSquare },
  { key: 'feedback', label: 'Feedback', icon: MessageCircle },
];

function averageRubricScores(evaluations: StoredQuestionEvaluation[]): RubricScores | null {
  if (evaluations.length === 0) return null;
  const average = (key: keyof RubricScores) => Number((
    evaluations.reduce((sum, evaluation) => sum + evaluation.evaluation.scores[key], 0) / evaluations.length
  ).toFixed(1));
  return {
    relevance: average('relevance'),
    structure: average('structure'),
    specificity: average('specificity'),
    clarity: average('clarity'),
  };
}

function questionScore(scores: RubricScores): number {
  return Number((SCORE_DIMENSIONS.reduce((sum, dimension) => sum + scores[dimension.key], 0) / SCORE_DIMENSIONS.length).toFixed(1));
}

function RubricBars({ scores }: { scores: RubricScores }) {
  return (
    <div role="img" aria-label="Rubric score chart out of 10" className="space-y-4">
      {SCORE_DIMENSIONS.map((dimension, index) => {
        const score = Math.max(0, Math.min(10, scores[dimension.key]));
        return (
          <div key={dimension.key} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.5rem] items-center gap-3">
            <span className="text-sm font-medium text-secondary">{dimension.label}</span>
            <div
              role="progressbar"
              aria-label={dimension.label}
              aria-valuemin={0}
              aria-valuemax={10}
              aria-valuenow={score}
              className="h-3 overflow-hidden rounded-full bg-[var(--ca-surface-muted)]"
            >
              <div className={`h-full rounded-full ${SCORE_COLORS[index]}`} style={{ width: `${score * 10}%` }} />
            </div>
            <span className="text-right text-sm font-semibold tabular-nums text-primary">{score.toFixed(1)}<span className="font-normal text-muted">/10</span></span>
          </div>
        );
      })}
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const normalizedScore = Math.max(0, Math.min(10, score));
  const progress = (normalizedScore / 10) * circumference;

  return (
    <div role="img" aria-label={`Overall interview score ${normalizedScore.toFixed(1)} out of 10`} className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--ca-border)" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="var(--ca-accent-solid)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${progress} ${circumference}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tabular-nums text-primary">{normalizedScore.toFixed(1)}</span>
        <span className="text-sm text-muted">out of 10</span>
      </div>
    </div>
  );
}

export default function MockInterviewReport() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<StoredInterviewSession | null>(null);
  const [evaluations, setEvaluations] = useState<StoredQuestionEvaluation[]>([]);
  const [report, setReport] = useState<StoredInterviewReport | null>(null);
  const [messages, setMessages] = useState<StoredInterviewMessage[]>([]);
  const [activeSection, setActiveSection] = useState<ReportSection>('overview');
  const [activeQuestionIndex, setActiveQuestionIndex] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
        setActiveQuestionIndex(data.evaluations[0]?.questionIndex ?? null);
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
    setError('');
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
      <div className="w-full px-0 py-16 text-center text-base text-muted">
        <Loader2 size={26} className="mx-auto mb-3 animate-spin text-[var(--ca-accent-solid)]" />
        Loading interview report...
      </div>
    );
  }

  if (!report || !session) {
    return (
      <div className="w-full px-0 py-16 text-center space-y-4">
        <p className="text-base text-rose-400">{error || 'Report not found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/mock-interview')}
          className="rounded-xl border border-[var(--ca-border)] px-4 py-2.5 text-sm font-medium text-primary"
        >
          Back to Mock Interview Hub
        </button>
      </div>
    );
  }

  const profileScores = averageRubricScores(evaluations);
  const activeEvaluation = evaluations.find((evaluation) => evaluation.questionIndex === activeQuestionIndex) ?? evaluations[0] ?? null;
  const activeEvaluationPosition = activeEvaluation ? evaluations.indexOf(activeEvaluation) : -1;

  return (
    <div className="w-full space-y-5 px-0 pb-10 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/mock-interview')}
          className="inline-flex items-center gap-2 text-sm font-medium text-secondary hover:text-primary"
        >
          <ArrowLeft size={16} />
          <span>Back to Mock Interviews</span>
        </button>
        <button
          type="button"
          onClick={() => void handleDelete()}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--ca-border)] px-4 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/10"
        >
          <Trash2 size={16} />
          <span>Delete My Data</span>
        </button>
      </div>

      <h1 className="text-3xl font-semibold tracking-tight text-primary lg:text-4xl">{session.role} Interview Report</h1>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-400">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div role="tablist" aria-label="Interview report sections" className="flex gap-1 overflow-x-auto border-b border-[var(--ca-border)]">
        {REPORT_SECTIONS.map(({ key, label, icon: Icon }) => {
          const selected = activeSection === key;
          return (
            <button
              key={key}
              id={`report-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="report-active-panel"
              onClick={() => setActiveSection(key)}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                selected
                  ? 'border-[var(--ca-accent-solid)] text-primary'
                  : 'border-transparent text-muted hover:text-primary'
              }`}
            >
              <Icon size={17} />
              {label}
              {key === 'questions' && <span className="rounded-full bg-[var(--ca-surface-muted)] px-2 py-0.5 text-xs tabular-nums">{evaluations.length}</span>}
              {key === 'transcript' && <span className="rounded-full bg-[var(--ca-surface-muted)] px-2 py-0.5 text-xs tabular-nums">{messages.length}</span>}
            </button>
          );
        })}
      </div>

      <section
        id="report-active-panel"
        role="tabpanel"
        aria-labelledby={`report-tab-${activeSection}`}
        className="min-h-[26rem]"
      >
        {activeSection === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]">
              <section className="flex flex-wrap items-center justify-center gap-5 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 sm:justify-start lg:p-8">
                <ScoreRing score={report.overall.overall_score} />
                <div className="max-w-sm space-y-2 text-center sm:text-left">
                  <div className="text-sm font-medium uppercase tracking-wide text-muted">Overall score</div>
                  <h2 className="text-xl font-semibold text-primary">{SIGNAL_LABEL[report.overall.hire_signal]}</h2>
                  <p className="text-sm leading-relaxed text-secondary">Based on {evaluations.length} evaluated {evaluations.length === 1 ? 'answer' : 'answers'}.</p>
                </div>
              </section>

              <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
                <h2 className="mb-6 text-lg font-semibold text-primary">Rubric profile</h2>
                {profileScores ? (
                  <RubricBars scores={profileScores} />
                ) : (
                  <p className="text-sm text-muted">No rubric scores are available for this report.</p>
                )}
              </section>
            </div>

            <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
              <h2 className="mb-2 text-lg font-semibold text-primary">Summary</h2>
              <p className="text-base leading-relaxed text-secondary">{report.overall.summary}</p>
            </section>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
                <h2 className="mb-4 text-lg font-semibold text-primary">Strengths</h2>
                <ul className="space-y-3 text-sm text-secondary">
                  {report.overall.top_strengths.map((strength, index) => (
                    <li key={index} className="flex items-start gap-2.5">
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-400" />
                      <span>{strength}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
                <h2 className="mb-4 text-lg font-semibold text-primary">Focus areas</h2>
                <ul className="space-y-3 text-sm text-secondary">
                  {report.overall.top_improvements.map((improvement, index) => (
                    <li key={index} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-xs font-semibold text-amber-400">{index + 1}</span>
                      <span>{improvement}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <section className="rounded-2xl border border-[var(--ca-accent-solid)]/20 bg-[var(--ca-accent-solid)]/5 p-5 lg:p-6">
              <h2 className="mb-1 text-sm font-semibold text-primary">Practice next</h2>
              <p className="text-sm leading-relaxed text-secondary">{report.overall.practice_next}</p>
            </section>
          </div>
        )}

        {activeSection === 'questions' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <nav aria-label="Interview questions" className="space-y-2 lg:col-span-4">
              {evaluations.length === 0 ? (
                <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 text-sm text-muted">No evaluated answers are available.</div>
              ) : evaluations.map((evaluation, index) => {
                const isActive = activeEvaluation?.id === evaluation.id;
                const score = questionScore(evaluation.evaluation.scores);
                return (
                  <button
                    key={evaluation.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveQuestionIndex(evaluation.questionIndex)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${isActive ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface)]' : 'border-[var(--ca-border)] bg-[var(--ca-surface)] hover:border-[var(--ca-border-strong)]'}`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium uppercase tracking-wide text-muted">Question {index + 1}</span>
                      <span className="text-sm font-semibold tabular-nums text-primary">{score.toFixed(1)}<span className="font-normal text-muted">/10</span></span>
                    </div>
                    <span className="line-clamp-2 text-sm font-medium leading-relaxed text-primary">{evaluation.questionText}</span>
                  </button>
                );
              })}
            </nav>

            {activeEvaluation && (
              <article className="space-y-4 lg:col-span-8">
                <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="mb-2 text-sm font-medium text-muted">Question {activeEvaluationPosition + 1} · {activeEvaluation.phase}</div>
                      <h2 className="text-xl font-semibold leading-snug text-primary">{activeEvaluation.questionText}</h2>
                    </div>
                    <div className="rounded-xl bg-[var(--ca-surface-muted)] px-4 py-2 text-lg font-semibold tabular-nums text-primary">
                      {questionScore(activeEvaluation.evaluation.scores).toFixed(1)}<span className="text-sm font-normal text-muted">/10</span>
                    </div>
                  </div>
                  <RubricBars scores={activeEvaluation.evaluation.scores} />
                </section>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6">
                    <h3 className="mb-3 text-base font-semibold text-emerald-400">Strengths</h3>
                    <ul className="list-disc space-y-2 pl-5 text-sm text-secondary">
                      {activeEvaluation.evaluation.strengths.map((strength, index) => <li key={index}>{strength}</li>)}
                    </ul>
                  </section>
                  <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6">
                    <h3 className="mb-3 text-base font-semibold text-amber-400">Gaps</h3>
                    {activeEvaluation.evaluation.gaps.length > 0 ? (
                      <ul className="list-disc space-y-2 pl-5 text-sm text-secondary">
                        {activeEvaluation.evaluation.gaps.map((gap, index) => <li key={index}>{gap}</li>)}
                      </ul>
                    ) : <p className="text-sm text-secondary">No specific gaps were recorded.</p>}
                  </section>
                </div>

                {activeEvaluation.evaluation.evidence_quotes.length > 0 && (
                  <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6">
                    <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-primary"><Quote size={17} />Answer evidence</h3>
                    <div className="space-y-3">
                      {activeEvaluation.evaluation.evidence_quotes.map((quote, index) => (
                        <blockquote key={index} className="border-l-2 border-[var(--ca-accent-solid)] pl-4 text-sm italic leading-relaxed text-secondary">“{quote}”</blockquote>
                      ))}
                    </div>
                  </section>
                )}

                <details className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6">
                  <summary className="cursor-pointer text-base font-semibold text-primary">View stronger sample answer</summary>
                  <p className="mt-4 text-sm leading-relaxed text-secondary">{activeEvaluation.evaluation.improved_answer}</p>
                </details>
              </article>
            )}
          </div>
        )}

        {activeSection === 'transcript' && (
          <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-5 lg:p-8">
            <h2 className="mb-5 text-lg font-semibold text-primary">Interview transcript</h2>
            {messages.length === 0 ? (
              <p className="text-sm text-muted">No transcript is available for this interview.</p>
            ) : (
              <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-2">
                {messages.map((message) => (
                  <div key={message.id} className={`max-w-5xl ${message.role === 'interviewer' ? 'mr-auto' : 'ml-auto'}`}>
                    <div className={`mb-1.5 text-sm font-medium ${message.role === 'interviewer' ? 'text-[var(--ca-accent-solid)]' : 'text-muted'}`}>
                      {message.role === 'interviewer' ? 'Interviewer' : 'You'}
                    </div>
                    <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-5 py-4 text-sm leading-relaxed text-secondary">{message.content}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeSection === 'feedback' && (
          <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8">
            <h2 className="mb-2 text-lg font-semibold text-primary">Share feedback</h2>
            {report.userFeedback ? (
              <p className="text-sm text-emerald-400">Thanks, your feedback has been saved.</p>
            ) : (
              <form onSubmit={handleFeedbackSubmit} className="space-y-5 text-sm">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <label className="block space-y-2">
                    <span className="font-medium text-secondary">How realistic did the interview feel? (1–5)</span>
                    <select value={realism} onChange={(e) => setRealism(Number(e.target.value))} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary">
                      {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="font-medium text-secondary">How useful was the feedback? (1–5)</span>
                    <select value={usefulness} onChange={(e) => setUsefulness(Number(e.target.value))} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary">
                      {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="font-medium text-secondary">Would you use this before a real interview?</span>
                    <select value={wouldUseAgain} onChange={(e) => setWouldUseAgain(e.target.value as 'yes' | 'maybe' | 'no')} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary">
                      <option value="yes">Yes</option>
                      <option value="maybe">Maybe</option>
                      <option value="no">No</option>
                    </select>
                  </label>
                </div>
                <label className="block space-y-2">
                  <span className="font-medium text-secondary">What was confusing or frustrating?</span>
                  <input type="text" value={confusingPart} onChange={(e) => setConfusingPart(e.target.value)} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary" />
                </label>
                <label className="block space-y-2">
                  <span className="font-medium text-secondary">What feature would you like next?</span>
                  <input type="text" value={wantedNext} onChange={(e) => setWantedNext(e.target.value)} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary" />
                </label>
                <button
                  type="submit"
                  disabled={savingFeedback}
                  className="rounded-xl px-5 py-3 text-sm font-medium text-white disabled:opacity-50"
                  style={{ backgroundColor: 'var(--ca-accent-solid)' }}
                >
                  {savingFeedback ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </form>
            )}
          </section>
        )}
      </section>
    </div>
  );
}
