import { useRef, useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import { AiMarkdown } from './AiMarkdown';

interface DraftHint {
  level: number;
  body: string;
  reviewedBy: string | null;
}

export default function AdminHintReview() {
  const [input, setInput] = useState('');
  const [problemId, setProblemId] = useState('');
  const [hints, setHints] = useState<DraftHint[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<AbortController>();

  async function load(event: FormEvent) {
    event.preventDefault();
    const nextId = input.trim();
    if (!nextId || busy) return;
    setBusy(true);
    setMessage('');
    setProblemId('');
    setHints([]);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const results = await apiRequest<DraftHint[]>('/admin/ai/hints/' + encodeURIComponent(nextId), { signal: controller.signal });
      setProblemId(nextId);
      setHints(results);
      if (results.length === 0) setMessage('No generated hints found for this problem.');
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'Could not load hints.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function approve(hint: DraftHint) {
    setBusy(true);
    setMessage('');
    try {
      await apiRequest('/admin/ai/hints/' + encodeURIComponent(problemId) + '/approve', {
        method: 'POST', body: JSON.stringify({ level: hint.level, body: hint.body }),
      });
      setHints(current => current.map(item => item.level === hint.level ? { ...item, reviewedBy: 'approved' } : item));
      setMessage('Hint approved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not approve the hint.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="panel-card space-y-4 p-4">
      <summary className="cursor-pointer text-sm font-bold text-primary">Review generated AI hints</summary>
      <form className="flex flex-wrap items-end gap-2" onSubmit={load}>
        <label className="text-xs font-semibold text-muted">
          Problem ID
          <input value={input} onChange={event => setInput(event.target.value)} maxLength={120}
            className="mt-1 block rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm text-primary" />
        </label>
        <button type="submit" className="btn-secondary text-xs" disabled={busy || !input.trim()}>Load ladder</button>
      </form>
      {message && <p className="text-sm text-muted" role="status">{message}</p>}
      {hints.length > 0 && <h3 className="text-sm font-bold text-primary">{problemId}</h3>}
      {hints.map(hint => (
        <article key={hint.level} className="space-y-2 rounded-lg border border-[var(--ca-border)] p-3">
          <h4 className="text-xs font-bold text-primary">L{hint.level}</h4>
          <AiMarkdown text={hint.body} />
          {hint.reviewedBy ? <p className="text-xs text-muted">Approved</p> :
            <button type="button" className="btn-secondary text-xs" disabled={busy} onClick={() => void approve(hint)}>Approve L{hint.level}</button>}
        </article>
      ))}
    </details>
  );
}
