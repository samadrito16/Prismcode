import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  createInteractiveInterview, getInterviewOptions, interviewUrl, listInteractiveInterviews,
} from '../../services/interactiveInterviewService';
import { INTERACTIVE_CODING_PRESET, type InteractiveKind, type InterviewOptions, type InterviewSummary } from '../../../backend/src/shared/interview/types';

export function InteractiveInterviewLaunch({ kind }: { kind: InteractiveKind }) {
  const navigate = useNavigate();
  const { user, status } = useAuth();
  const [options, setOptions] = useState<InterviewOptions>();
  const [sessions, setSessions] = useState<InterviewSummary[]>([]);
  const [selected, setSelected] = useState('');
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState('');
  const design = kind === 'system_design';
  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();
    Promise.all([getInterviewOptions(controller.signal), listInteractiveInterviews(controller.signal)])
      .then(([choices, history]) => { if (!controller.signal.aborted) { setOptions(choices); setSessions(history); } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [user?.id]);
  const choices = design ? options?.design : options?.coding;
  const activeId = selected || choices?.[0]?.id;
  const prompt = options?.design.find(item => item.id === activeId);

  async function launch() {
    if (launching || !activeId) return;
    setLaunching(true);
    setError('');
    try {
      const session = await createInteractiveInterview(design ? { kind, presetId: activeId }
        : { kind, presetId: INTERACTIVE_CODING_PRESET, problemId: activeId });
      navigate(interviewUrl(kind, session.id));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not start the interview.');
    } finally { setLaunching(false); }
  }

  return <section className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
    <div className="surface-card space-y-5 rounded-2xl border border-[var(--ca-border)] p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-medium text-primary">{design ? 'System Design Studio' : 'Interactive AI Coding Interview'}</h1>
        <p className="text-sm text-muted">{design
          ? 'Build an architecture, explain your trade-offs, and get feedback on five design skills.'
          : 'Work through a coding problem while an AI interviewer asks about your reasoning and edge cases.'}</p>
      </div>
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      {status === 'loading' ? <p role="status" className="text-sm text-muted">Checking your session…</p>
        : !user ? <Link to="/login" state={{ from: { pathname: '/interview' } }} className="btn-primary inline-flex">Sign in to start</Link>
        : !choices ? !error && <p role="status" className="text-sm text-muted">Loading prompts…</p> : <>
          <label className="block space-y-1 text-sm">
            <span className="text-muted">{design ? 'Design prompt' : 'Coding problem'}</span>
            <select value={activeId} onChange={event => setSelected(event.target.value)}
              className="block w-full rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] p-2.5 text-primary">
              {choices.map(item => <option key={item.id} value={item.id}>{item.title}{'difficulty' in item ? ' · ' + item.difficulty : ''}</option>)}
            </select>
          </label>
          {prompt && <div className="space-y-2 text-sm">
            <p className="text-primary">{prompt.brief}</p>
            <ul className="list-disc space-y-1 pl-5 text-muted">{prompt.targets.map(target => <li key={target}>{target}</li>)}</ul>
          </div>}
          <button type="button" className="btn-primary" disabled={launching || !activeId} onClick={() => void launch()}>
            {launching ? 'Starting…' : 'Start interactive interview'}
          </button>
        </>}
    </div>
    <aside className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6">
      <h2 className="text-sm font-medium text-primary">Your sessions</h2>
      <ul className="mt-3 divide-y divide-[var(--ca-border)]">
        {sessions.filter(session => session.kind === kind).map(session => {
          const title = (design ? options?.design.find(item => item.id === session.presetId)
            : options?.coding.find(item => item.id === session.problemId))?.title ?? 'Interview session';
          return <li key={session.id}>
            <Link className="flex justify-between gap-3 py-3 text-sm text-primary" to={interviewUrl(kind, session.id)}>
              <span>{title}</span><span className="shrink-0 text-muted">{session.status === 'active' ? 'Resume' : 'Scorecard'}</span>
            </Link>
          </li>;
        })}
      </ul>
      {!sessions.some(item => item.kind === kind) && <p className="mt-3 text-sm text-muted">No saved sessions yet.</p>}
    </aside>
  </section>;
}
