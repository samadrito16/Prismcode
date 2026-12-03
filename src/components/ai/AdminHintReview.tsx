import { useState, type FormEvent } from 'react';
import { BookOpenCheck, RefreshCw } from 'lucide-react';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { adminAiService, type HintDraft } from '../../services/adminAiService';
import ConfirmDialog from '../ui/ConfirmDialog';
import { AiMarkdown } from './AiMarkdown';

export default function AdminHintReview() {
  const [input, setInput] = useState('');
  const [problemId, setProblemId] = useState('');
  const [confirm, setConfirm] = useState<HintDraft>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const queue = useAsyncResource(adminAiService.hints, []);
  const ladder = useAsyncResource(async signal => {
    if (!problemId) return null;
    const [hints, question] = await Promise.all([adminAiService.ladder(problemId, signal), adminAiService.question(problemId, signal)]);
    return { hints, question };
  }, null, [problemId]);

  function openLadder(id: string) {
    setInput(id);
    setNotice(undefined);
    if (problemId === id) ladder.retry();
    else setProblemId(id);
  }

  function load(event: FormEvent) {
    event.preventDefault();
    if (input.trim() && !busy) openLadder(input.trim());
  }

  async function approve(hint: HintDraft) {
    setConfirm(undefined);
    setBusy(true);
    setNotice(undefined);
    try {
      await adminAiService.approve(problemId, hint);
      setNotice({ text: 'Level ' + hint.level + ' approved for eligible learners.' });
      ladder.retry();
      queue.retry();
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Could not approve this hint.', error: true });
    } finally { setBusy(false); }
  }

  return <section aria-labelledby="ai-hints-title" className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 id="ai-hints-title" className="flex items-center gap-2 text-sm font-semibold"><BookOpenCheck size={16} strokeWidth={1.5} /> Generated hints</h3>
        <p className="mt-1 text-xs text-muted">Compare the draft with its question before approving it for learners.</p>
      </div>
      <button type="button" className="btn-secondary text-xs" onClick={queue.retry} disabled={busy}><RefreshCw size={13} /> Refresh queue</button>
    </div>
    <div className="grid gap-4 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
      <div className="space-y-3">
        <form className="space-y-2" onSubmit={load}>
          <label className="block text-xs font-semibold text-muted">Problem ID
            <input value={input} onChange={event => setInput(event.target.value)} maxLength={120}
              className="mt-1 block w-full rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm text-primary" />
          </label>
          <button type="submit" className="btn-secondary text-xs" disabled={busy || !input.trim()}>Load ladder</button>
        </form>
        {queue.error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{queue.error}</p>}
        {queue.status === 'loading' && <p className="text-xs text-muted" role="status">Loading pending hints…</p>}
        {queue.status === 'ready' && (queue.data.length === 0
          ? <p className="text-sm text-muted">No hints pending review.</p>
          : <ul aria-label="Pending hint ladders" className="max-h-96 space-y-2 overflow-auto pr-1">
            {queue.data.map(row => <li key={row.problemId}>
              <button type="button" aria-pressed={problemId === row.problemId} disabled={busy} onClick={() => openLadder(row.problemId)}
                className="w-full rounded-lg border border-[var(--ca-border)] p-3 text-left hover:bg-[var(--ca-surface-muted)] aria-pressed:border-[var(--ca-accent)]">
                <span className="block text-sm font-semibold">{row.title}</span>
                <span className="block text-xs capitalize text-muted">{row.owner} · {row.pending} pending</span>
              </button>
            </li>)}
          </ul>)}
      </div>
      <div className="min-w-0 space-y-3">
        {notice && <p className={notice.error ? 'text-sm text-rose-600 dark:text-rose-300' : 'text-sm text-muted'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
        {ladder.error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{ladder.error}</p>}
        {problemId && ladder.status === 'loading' && <p className="text-sm text-muted" role="status">Loading ladder…</p>}
        {ladder.status === 'ready' && ladder.data && <>
          <details className="rounded-lg border border-[var(--ca-border)] p-3">
            <summary className="cursor-pointer text-sm font-semibold">{ladder.data.question.title}</summary>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{ladder.data.question.statement}</p>
            {ladder.data.question.constraints.length > 0 && <ul className="mt-2 list-disc ps-5 text-xs text-muted">
              {ladder.data.question.constraints.map(constraint => <li key={constraint}>{constraint}</li>)}
            </ul>}
            {ladder.data.question.examples.map(({ input, output }, index) => <div key={index} className="mt-2 space-y-1 text-xs text-muted">
              <div>Input <code className="whitespace-pre-wrap break-all">{input}</code></div>
              <div>Expected output <code className="whitespace-pre-wrap break-all">{output}</code></div>
            </div>)}
          </details>
          {!ladder.data.hints.length && <p className="text-sm text-muted">No generated hints found for this problem.</p>}
          {ladder.data.hints.map(hint => <article key={hint.level} className="space-y-2 rounded-lg border border-[var(--ca-border)] p-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold">Level {hint.level}</h4>
              <span className="text-xs text-muted">{hint.reviewedBy ? 'Approved' : 'Pending review'}</span>
            </div>
            <AiMarkdown text={hint.body} />
            {!hint.reviewedBy && <button type="button" className="btn-secondary text-xs" disabled={busy}
              onClick={() => setConfirm(hint)}>Review approval for L{hint.level}</button>}
          </article>)}
        </>}
      </div>
    </div>
    <ConfirmDialog open={Boolean(confirm)} title={`Approve level ${confirm?.level ?? ''}?`} confirmLabel="Check and approve"
      description="Confirm that the draft is accurate and appropriate for its hint level. The server will run the publication checks before making it available."
      onCancel={() => setConfirm(undefined)} onConfirm={() => { if (confirm) void approve(confirm); }} />
  </section>;
}
