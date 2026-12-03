import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LoaderCircle, MessageSquare, Send, X } from 'lucide-react';
import { useAi, type DrawerLaunch } from '../../context/AiContext';
import { streamCoach, type CoachResult } from '../../services/aiService';
import { AiMarkdown } from './AiMarkdown';

type Mode = DrawerLaunch['mode'];
type Turn = { question: string; answer: string; sources?: CoachResult['sources']; redacted?: boolean; error?: boolean };
const localSource = /^\/(?:dashboard|problems|learning-paths|daily-challenges|progress|year|mastery|editor|review|role-specific|interview|placement|contests|leaderboard|settings|privacy|terms)$/;

export function GlobalAiDrawer() {
  const { drawerOpen, closeDrawer, drawerLaunch } = useAi();
  if (!drawerOpen) return null;
  return <Drawer launch={drawerLaunch} close={closeDrawer} />;
}

function Drawer({ launch, close }: { launch?: DrawerLaunch; close: () => void }) {
  const { status, statusError, canUseMode, refreshStatus, liveCoach } = useAi();
  const [mode, setMode] = useState<Mode>(launch?.mode ?? 'concept');
  const [question, setQuestion] = useState(launch?.question ?? '');
  const [study, setStudy] = useState(launch?.study);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState<Turn>();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const lastTurn = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController>();
  const allowed = mode === 'site_help' ? !status?.disabledModes.site_help : canUseMode('concept');

  useEffect(() => {
    const element = dialog.current;
    const focused = document.activeElement;
    element?.showModal();
    input.current?.focus();
    return () => {
      request.current?.abort();
      element?.close();
      if (focused instanceof HTMLElement && focused.isConnected) focused.focus();
    };
  }, []);
  useEffect(() => {
    if (turns.length || pending?.question || pending?.answer) {
      lastTurn.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [turns.length, pending?.question, pending?.answer]);

  function switchMode(next: Mode) {
    if (mode === next) return;
    request.current?.abort();
    request.current = undefined;
    setPending(undefined);
    setTurns([]);
    setMode(next);
    setQuestion('');
    setStudy(undefined);
    input.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || !allowed || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending({ question: trimmed, answer: '' });
    setQuestion('');
    try {
      const reply = await streamCoach(mode, { prompt: trimmed, logs: mode === 'concept' ? study?.summary : undefined },
        controller.signal, delta => {
          if (!controller.signal.aborted) setPending(current => current && ({ ...current, answer: current.answer + delta }));
        });
      if (!controller.signal.aborted) {
        setTurns(previous => [...previous.slice(-11), {
          question: trimmed, answer: reply.text, sources: reply.sources, redacted: reply.maskedSecrets.length > 0,
        }]);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setTurns(previous => [...previous.slice(-11), {
          question: trimmed, answer: error instanceof Error ? error.message : 'The request could not be completed.', error: true,
        }]);
      }
    } finally {
      if (request.current === controller) {
        request.current = undefined;
        setPending(undefined);
        if (mode === 'concept') void refreshStatus();
      }
    }
  }

  return (
    <dialog ref={dialog} id="global-ai-drawer" aria-labelledby="global-ai-title"
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-[32rem] border-l border-[var(--ca-border)] bg-[var(--ca-surface)] p-0 text-primary shadow-xl backdrop:bg-black/55"
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="flex h-full flex-col">
        <header className="space-y-4 border-b border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ca-surface)] text-primary"><MessageSquare size={18} strokeWidth={1.5} /></span>
              <div><h2 id="global-ai-title" className="font-medium text-primary">PrismCode AI</h2><p className="text-xs text-muted">Your coding and site guide</p></div>
            </div>
            <button type="button" className="btn-secondary" aria-label="Close AI drawer" onClick={close}><X size={16} strokeWidth={1.5} /></button>
          </div>
          <div className="flex flex-wrap items-center gap-2" aria-label="Coaching mode" role="group">
            <button type="button" aria-pressed={mode === 'concept'} className={mode === 'concept' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
              onClick={() => switchMode('concept')}>Concept Q&amp;A</button>
            <button type="button" aria-pressed={mode === 'site_help'} className={mode === 'site_help' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
              onClick={() => switchMode('site_help')}>Site Help</button>
            <button type="button" className="btn-secondary text-xs" onClick={() => { close(); liveCoach.show(); }}>Live Coach</button>
            <span className="ml-auto text-xs text-muted">{mode === 'site_help' ? 'Free' : status && `${status.credits.remaining} credits`}</span>
          </div>
          {study && <p className="text-xs text-muted">Using your {study.title} summary. <button type="button" className="themed-link underline"
            onClick={() => setStudy(undefined)}>Remove context</button></p>}
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite" aria-relevant="additions">
          {turns.length === 0 && !pending && <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-5">
            <p className="text-sm font-medium text-primary">{mode === 'concept' ? 'What would you like to learn?' : 'How can we help you find your way?'}</p>
            <p className="mt-2 text-sm leading-6 text-secondary">{mode === 'concept' ? 'Ask about a programming concept, data structure, or algorithm.' : 'Find a PrismCode feature or learn how it works.'}</p>
          </div>}
          {[...turns, ...(pending ? [pending] : [])].map((turn, index) => {
            const isStreaming = Boolean(pending && turn === pending);
            return (
              <article key={index} className="space-y-3 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4">
                <p className="text-xs font-medium text-muted">You</p>
                <h3 className="break-words text-sm font-semibold">{turn.question}</h3>
                <p className="border-t border-[var(--ca-border)] pt-3 text-xs font-medium text-muted">PrismCode AI</p>
                {turn.error ? <p role="alert" className="text-sm text-rose-500">{turn.answer}</p>
                  : turn.answer ? (
                    <div className="space-y-1.5">
                      <AiMarkdown text={turn.answer} />
                      {isStreaming && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status">
                          <span className="inline-block h-3 w-1.5 rounded-xs bg-current animate-pulse" aria-hidden="true" />
                          <span>Generating…</span>
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="inline-flex items-center gap-2 text-xs text-muted" role="status">
                      <LoaderCircle size={14} className="animate-spin shrink-0" />
                      <span>{mode === 'site_help' ? 'Searching PrismCode docs' : 'Thinking'}</span>
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        <span className="h-1 w-1 rounded-full bg-current animate-pulse" />
                        <span className="h-1 w-1 rounded-full bg-current animate-pulse [animation-delay:150ms]" />
                        <span className="h-1 w-1 rounded-full bg-current animate-pulse [animation-delay:300ms]" />
                      </span>
                    </p>
                  )}
                {turn.redacted && <p className="text-xs text-muted">Sensitive data was masked.</p>}
                {turn.sources?.filter(source => localSource.test(source.path)).map(source => (
                  <Link key={source.path} to={source.path} onClick={close} className="themed-link block text-sm underline">{source.title}</Link>
                ))}
              </article>
            );
          })}
          <div ref={lastTurn} />
        </div>
        <form className="space-y-3 border-t border-[var(--ca-border)] bg-[var(--ca-surface)] p-5" onSubmit={submit}>
          {mode === 'concept' && !allowed && <p className="text-xs text-muted">{statusError || (status?.credits.limit === 0
            ? 'Sign in for Concept Q&A. Site Help is available to everyone.'
            : status ? 'Concept Q&A is currently unavailable for this account.' : 'Checking AI availability…')}</p>}
          {mode === 'site_help' && !allowed && <p className="text-xs text-muted">Site Help is temporarily paused.</p>}
          <label htmlFor="global-ai-question" className="sr-only">Your question</label>
          <textarea id="global-ai-question" ref={input} rows={3} maxLength={1000} value={question}
            onChange={event => setQuestion(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void submit(event);
              }
            }}
            placeholder={mode === 'concept' ? 'How does binary search work?' : 'Where can I find my daily challenge?'}
            className="w-full rounded-lg border border-[var(--ca-border)] bg-[var(--ca-canvas)] p-2 text-sm" />
          <div className="flex items-center justify-between gap-2">
            {pending
              ? <button className="btn-secondary text-xs" type="button" onClick={() => {
                request.current?.abort();
                request.current = undefined;
                setQuestion(pending.question);
                setPending(undefined);
                if (mode === 'concept') void refreshStatus();
              }}>Stop</button>
              : <button className="btn-primary text-xs" type="submit" disabled={!allowed || !question.trim()}><Send size={14} /> Send</button>}
            <span className="text-xs text-muted">Enter to send · Shift+Enter for new line</span>
          </div>
        </form>
      </div>
    </dialog>
  );
}
