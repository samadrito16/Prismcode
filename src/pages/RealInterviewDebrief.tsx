import React, { useEffect, useState } from 'react';
import { ArrowLeft, ClipboardList, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import HubHeader from '../components/ui/HubHeader';
import { mockInterviewApi, type StoredRealInterviewDebrief } from '../lib/mockInterviewApi';
import { questionBankApi, questionRoles, type QuestionDraft } from '../lib/interview/questionBankApi';

function formatInterviewDate(value: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function RealInterviewDebrief() {
  const navigate = useNavigate();
  const [debriefs, setDebriefs] = useState<StoredRealInterviewDebrief[]>([]);
  const [role, setRole] = useState('');
  const [company, setCompany] = useState('');
  const [interviewDate, setInterviewDate] = useState('');
  const [round, setRound] = useState('');
  const [questionsText, setQuestionsText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [suggestions, setSuggestions] = useState<Awaited<ReturnType<typeof questionBankApi.listMine>>['suggestions']>([]);
  const [draft, setDraft] = useState<(QuestionDraft & { debriefId: string; index: number }) | null>(null);
  const [questionBusy, setQuestionBusy] = useState(false);
  const [questionError, setQuestionError] = useState('');

  useEffect(() => {
    let active = true;
    mockInterviewApi.listDebriefs()
      .then(({ debriefs: items }) => { if (active) setDebriefs(items); })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Could not load your interview debriefs.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    void questionBankApi.listMine()
      .then(result => { if (active) setSuggestions(result.suggestions); })
      .catch(() => { if (active) setQuestionError('Could not load your pending suggestions.'); });
    return () => { active = false; };
  }, []);

  const updateSuggestion = async (action: () => Promise<void>) => {
    setQuestionError('');
    setQuestionBusy(true);
    try { await action(); }
    catch (caught) { setQuestionError(caught instanceof Error ? caught.message : 'Could not update the question suggestion.'); }
    finally { setQuestionBusy(false); }
  };

  const openDraft = (debriefId: string, index: number) => updateSuggestion(async () => {
    const { question } = await questionBankApi.preview(debriefId, index);
    setDraft({ debriefId, index, question, role: 'general', topic: '' });
  });

  const submitSuggestion = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    const { debriefId, index, ...question } = draft;
    void updateSuggestion(async () => {
      await questionBankApi.submit(debriefId, index, question);
      setDraft(null);
      setMessage('Your anonymized question was submitted for review.');
      setSuggestions((await questionBankApi.listMine()).suggestions);
    });
  };

  const submitDebrief = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    const questions = questionsText.split(/\r?\n+/).map((question) => question.trim()).filter(Boolean);
    if (!questions.length) {
      setError('Add at least one interview question, with one question per line.');
      return;
    }
    if (questions.length > 30 || questions.some((question) => question.length < 5 || question.length > 1200)) {
      setError('Add 1–30 questions. Each question must be 5–1,200 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await mockInterviewApi.createDebrief({
        ...(role.trim() ? { role: role.trim() } : {}),
        ...(company.trim() ? { company: company.trim() } : {}),
        ...(interviewDate ? { interviewDate } : {}),
        ...(round.trim() ? { round: round.trim() } : {}),
        questions,
      });
      setDebriefs((current) => [result.debrief, ...current]);
      setQuestionsText('');
      setMessage(result.analysisPending
        ? 'Your questions were saved. Prep guidance is pending; retry the update below when the AI service is available.'
        : 'Your questions were saved and your private prep guidance was updated.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save this debrief.');
    } finally {
      setSubmitting(false);
    }
  };

  const retryAnalysis = async (id: string) => {
    setRetryingId(id);
    setError('');
    setMessage('');
    try {
      const { debrief } = await mockInterviewApi.analyzeDebrief(id);
      setDebriefs((current) => current.map((item) => item.id === id ? debrief : item));
      setMessage('Prep guidance was updated from this debrief.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update prep guidance.');
    } finally {
      setRetryingId('');
    }
  };

  const deleteDebrief = async (id: string) => {
    setError('');
    try {
      await mockInterviewApi.deleteDebrief(id);
      setDebriefs((current) => current.filter((item) => item.id !== id));
      setSuggestions(current => current.filter(item => item.debriefId !== id));
      setDraft(current => current?.debriefId === id ? null : current);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete this debrief.');
    }
  };

  return (
    <div className="page-content w-full px-0 pb-10 pt-2 space-y-5">
      <HubHeader
        title="Post-interview debrief"
        description={<span className="text-base leading-relaxed">Record questions from a real interview. Your private question bank and prep guidance can shape future role-matched mock interviews.</span>}
        actions={(
          <button type="button" onClick={() => navigate('/mock-interview')} className="inline-flex items-center gap-2 rounded-xl border border-[var(--ca-border)] px-3.5 py-2 text-sm font-medium text-primary hover:border-[var(--ca-border-strong)]">
            <ArrowLeft size={16} /> Back to Mock Interview
          </button>
        )}
      />

      {error && <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-400">{error}</div>}
      {message && <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-400">{message}</div>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <form onSubmit={(event) => void submitDebrief(event)} className="xl:col-span-5 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-5 space-y-4 self-start">
          <div>
            <h2 className="text-lg font-semibold text-primary">What were you asked?</h2>
            <p className="mt-1 text-sm text-muted">Add the questions you remember, one per line. The AI uses them to suggest what to prepare next.</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium text-secondary">Role <span className="font-normal text-muted">(optional)</span>
              <input value={role} onChange={(event) => setRole(event.target.value)} maxLength={100} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary" />
            </label>
            <label className="space-y-1.5 text-sm font-medium text-secondary">Company <span className="font-normal text-muted">(optional)</span>
              <input value={company} onChange={(event) => setCompany(event.target.value)} maxLength={120} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary" />
            </label>
            <label className="space-y-1.5 text-sm font-medium text-secondary">Interview date <span className="font-normal text-muted">(optional)</span>
              <input type="date" value={interviewDate} onChange={(event) => setInterviewDate(event.target.value)} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary" />
            </label>
            <label className="space-y-1.5 text-sm font-medium text-secondary">Round <span className="font-normal text-muted">(optional)</span>
              <input value={round} onChange={(event) => setRound(event.target.value)} maxLength={100} placeholder="e.g. technical screen" className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary" />
            </label>
          </div>

          <label htmlFor="real-interview-questions" className="block space-y-1.5 text-sm font-medium text-secondary">Questions from the interview
            <textarea id="real-interview-questions" value={questionsText} onChange={(event) => setQuestionsText(event.target.value)} rows={8} maxLength={36000} placeholder={'How would you design a rate limiter?\nTell me about a difficult production issue you solved.'} className="w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-base text-primary" />
          </label>
          <p className="text-sm text-muted">Your debrief and questions are private to your account. They are not shared publicly.</p>
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60" style={{ backgroundColor: 'var(--ca-accent-solid)' }}>
            {submitting ? <Loader2 size={16} className="animate-spin" /> : <ClipboardList size={16} />}
            {submitting ? 'Saving debrief…' : 'Save Debrief & Update Prep'}
          </button>
        </form>

        <section aria-labelledby="real-question-bank-title" className="xl:col-span-7 space-y-4">
          <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-5">
            <h2 id="real-question-bank-title" className="text-lg font-semibold text-primary">Your real-question bank</h2>
            <p className="mt-1 text-sm text-muted">Questions are user-reported and kept private. Role-matched questions can be used as practice examples in future mock interviews.</p>
          </div>
          {questionError && <p role="alert" className="text-sm text-rose-400">{questionError}</p>}
          {loading ? (
            <div role="status" className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 text-sm text-muted">Loading your debriefs…</div>
          ) : debriefs.length === 0 ? (
            <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-8 text-center text-base text-muted">Your saved real interview questions will appear here.</div>
          ) : debriefs.map((debrief) => (
            <article key={debrief.id} className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-primary">{debrief.role || 'Interview debrief'}{debrief.company ? ` · ${debrief.company}` : ''}</h3>
                  <p className="mt-1 text-sm text-muted">{[debrief.round, formatInterviewDate(debrief.interviewDate)].filter(Boolean).join(' · ') || 'Real interview'}</p>
                </div>
                <button type="button" aria-label="Delete debrief" onClick={() => void deleteDebrief(debrief.id)} className="rounded-lg p-2 text-muted hover:bg-rose-500/10 hover:text-rose-400"><Trash2 size={16} /></button>
              </div>
              <ol className="list-decimal space-y-2 pl-5 text-sm text-secondary">
                {debrief.questions.map((question, index) => {
                  const pending = suggestions.find(item => item.debriefId === debrief.id && item.questionIndex === index);
                  return <li key={`${debrief.id}-${index}`}>
                    <p>{question}</p>
                    {pending ? (
                      <button type="button" disabled={questionBusy} className="mt-1 text-xs text-muted underline" onClick={() => void updateSuggestion(async () => {
                        await questionBankApi.withdraw(pending.id);
                        setSuggestions(current => current.filter(item => item.id !== pending.id));
                      })}>Withdraw pending suggestion</button>
                    ) : (
                      <button type="button" disabled={questionBusy} className="mt-1 text-xs text-muted underline" onClick={() => void openDraft(debrief.id, index)}>Suggest for the shared bank</button>
                    )}
                    {draft?.debriefId === debrief.id && draft.index === index && (
                      <form onSubmit={submitSuggestion} className="my-2 space-y-2 rounded-xl border border-[var(--ca-border)] p-3">
                        <p className="text-xs text-muted">Remove names, company details, and confidential wording. Reviewers only receive the draft and the two tags below.</p>
                        <label className="block">Anonymized question
                          <textarea required minLength={5} maxLength={220} rows={3} value={draft.question} onChange={event => setDraft({ ...draft, question: event.target.value })} className="form-input w-full" />
                        </label>
                        <label className="block">Suggested role
                          <select value={draft.role} onChange={event => setDraft({ ...draft, role: event.target.value as QuestionDraft['role'] })} className="form-input w-full">
                            {questionRoles.map(value => <option key={value} value={value}>{value}</option>)}
                          </select>
                        </label>
                        <label className="block">Suggested topic
                          <input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={60} placeholder="e.g. api-design" value={draft.topic} onChange={event => setDraft({ ...draft, topic: event.target.value.toLowerCase() })} className="form-input w-full" />
                        </label>
                        <div className="flex gap-3">
                          <button type="submit" disabled={questionBusy} className="rounded-lg border border-[var(--ca-border)] px-3 py-2">Submit for review</button>
                          <button type="button" disabled={questionBusy} onClick={() => setDraft(null)}>Cancel</button>
                        </div>
                      </form>
                    )}
                  </li>;
                })}
              </ol>
              {debrief.analysisStatus === 'pending' ? (
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-2">
                  <p className="text-sm text-secondary">Your questions are saved; prep analysis is still pending.</p>
                  <button type="button" disabled={retryingId === debrief.id} onClick={() => void retryAnalysis(debrief.id)} className="inline-flex items-center gap-2 rounded-lg border border-[var(--ca-border)] px-3 py-2 text-sm font-medium text-primary disabled:opacity-60">
                    {retryingId === debrief.id ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    Retry prep update
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 space-y-3">
                  <h4 className="text-sm font-semibold text-primary">Prep update</h4>
                  {debrief.focusAreas.length > 0 && <div className="flex flex-wrap gap-2">{debrief.focusAreas.map((focus) => <span key={focus} className="rounded-full border border-[var(--ca-border)] px-2.5 py-1 text-xs text-secondary">{focus}</span>)}</div>}
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-secondary">{debrief.prepGuidance}</p>
                </div>
              )}
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
