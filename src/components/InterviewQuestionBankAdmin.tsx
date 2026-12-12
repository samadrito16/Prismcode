import { useEffect, useState, type FormEvent } from 'react';
import {
  questionBankApi, questionDifficulties, questionFocuses, questionLevels,
  questionPhases, questionRoles, type QuestionDraft, type ReviewDraft,
} from '../lib/interview/questionBankApi';

const initialReview = (suggestion: QuestionDraft): ReviewDraft => ({
  question: suggestion.question, role: suggestion.role, topic: suggestion.topic,
  level: 'mid', focus: 'technical', phase: 'technical_depth', difficulty: 'medium',
  objective: '', strongSignals: [], clarifyProbe: '', deepenProbe: '', identityReviewed: false,
});

const tagOptions = {
  role: questionRoles, level: questionLevels, focus: questionFocuses,
  phase: questionPhases, difficulty: questionDifficulties,
};

export default function InterviewQuestionBankAdmin() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Awaited<ReturnType<typeof questionBankApi.listForReview>>>();
  const [review, setReview] = useState<{ id: string; draft: ReviewDraft }>();
  const [signals, setSignals] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    questionBankApi.listForReview().then(result => {
      if (active) { setData(result); setError(''); }
    }).catch(caught => {
      if (active) setError(caught instanceof Error ? caught.message : 'Could not load the review queue.');
    });
    return () => { active = false; };
  }, [open]);

  const update = async (operation: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await operation();
      setReview(undefined);
      setData(await questionBankApi.listForReview());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update the question bank.');
    } finally { setBusy(false); }
  };

  function change<K extends keyof ReviewDraft>(field: K, value: ReviewDraft[K]) {
    setReview(current => current ? { ...current, draft: { ...current.draft, [field]: value } } : current);
  }

  const publish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!review) return;
    void update(() => questionBankApi.approve(review.id, {
      ...review.draft,
      strongSignals: signals.split('\n').map(value => value.trim()).filter(Boolean),
    }));
  };

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-5">
      <h2 className="text-lg font-semibold text-primary">Interview question bank</h2>
      <button type="button" className="form-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide question review' : 'Open question review'}
      </button>
      {open && <div className="space-y-4 text-sm">
        {error && <p role="alert" className="text-rose-400">{error}</p>}
        {!data && !error && <p role="status">Loading question review…</p>}
        {data && <>
          <h3 className="font-semibold">Pending suggestions</h3>
          {data.suggestions.length === 0 && <p className="text-muted">No suggestions awaiting review.</p>}
          {data.suggestions.map(item => <article key={item.id} className="space-y-2 rounded-xl border border-[var(--ca-border)] p-3">
            <p>{item.question}</p>
            <p className="text-muted">{item.role} · {item.topic}</p>
            <div className="flex gap-4">
              <button type="button" disabled={busy} className="underline" onClick={() => { setSignals(''); setReview({ id: item.id, draft: initialReview(item) }); }}>Review question</button>
              <button type="button" disabled={busy} className="underline" onClick={() => void update(() => questionBankApi.reject(item.id))}>Reject suggestion</button>
            </div>
            {review?.id === item.id && (
              <form onSubmit={publish} className="space-y-3">
                <label className="block">Question to publish
                  <textarea required minLength={5} maxLength={220} value={review.draft.question} onChange={event => change('question', event.target.value)} className="form-input w-full" />
                </label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {Object.entries(tagOptions).map(([key, values]) => {
                    const field = key as keyof typeof tagOptions;
                    return <label key={field} className="capitalize">{field}
                      <select className="form-input w-full" value={review.draft[field]} onChange={event => change(field, event.target.value as ReviewDraft[typeof field])}>
                        {values.map(value => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}
                      </select>
                    </label>;
                  })}
                  <label>Topic
                    <input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={60} value={review.draft.topic} onChange={event => change('topic', event.target.value)} className="form-input w-full" />
                  </label>
                </div>
                <label className="block">What this question assesses
                  <input required minLength={8} maxLength={220} value={review.draft.objective} onChange={event => change('objective', event.target.value)} className="form-input w-full" />
                </label>
                <label className="block">Strong answer signals (one per line, up to four)
                  <textarea required rows={3} value={signals} onChange={event => setSignals(event.target.value)} className="form-input w-full" />
                </label>
                <label className="block">Clarification probe
                  <input required minLength={5} maxLength={180} value={review.draft.clarifyProbe} onChange={event => change('clarifyProbe', event.target.value)} className="form-input w-full" />
                </label>
                <label className="block">Deeper follow-up
                  <input required minLength={5} maxLength={180} value={review.draft.deepenProbe} onChange={event => change('deepenProbe', event.target.value)} className="form-input w-full" />
                </label>
                <label className="flex items-start gap-2">
                  <input type="checkbox" required checked={review.draft.identityReviewed} onChange={event => change('identityReviewed', event.target.checked)} />
                  I removed identifying details and proprietary wording.
                </label>
                <div className="flex gap-4">
                  <button type="submit" disabled={busy} className="form-button">Approve and publish</button>
                  <button type="button" disabled={busy} onClick={() => setReview(undefined)}>Cancel review</button>
                </div>
              </form>
            )}
          </article>)}
          <h3 className="font-semibold">Published community questions</h3>
          {data.published.length === 0 && <p className="text-muted">No community questions published.</p>}
          {data.published.map(item => <article key={item.id} className="rounded-xl border border-[var(--ca-border)] p-3">
            <p>{item.question}</p>
            {item.archived ? <span className="text-muted">Archived</span> : (
              <button type="button" disabled={busy} className="underline" onClick={() => void update(() => questionBankApi.archive(item.id))}>Archive question</button>
            )}
          </article>)}
        </>}
      </div>}
    </section>
  );
}
