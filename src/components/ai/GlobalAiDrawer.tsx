import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, ArrowUpRight, LoaderCircle, MessageSquare, Mic, MicOff, Search, ShieldCheck, Square } from 'lucide-react';
import { useAi, type DrawerLaunch } from '../../context/AiContext';
import { useLearningPaths, useProblems } from '../../hooks/useDataServices';
import { useSwipeSheet } from '../../hooks/useSwipeSheet';
import { useVoiceDictation } from '../../hooks/useVoiceDictation';
import {
  getAiAutocompleteSuggestions,
  isClearlyOffTopicQuery,
  type AiSuggestion,
} from '../../lib/aiAutocompleteSuggestions';
import { requestTopicSuggestions, streamCoach, type CoachResult } from '../../services/aiService';
import { AiMarkdown } from './AiMarkdown';
import {
  AiCloseButton,
  AiCreditsPill,
  AiHeaderIcon,
  AiMaskedNotice,
  AiStreamingBadge,
  AiThinkingIndicator,
} from './AiUiPrimitives';

type Mode = DrawerLaunch['mode'];
type Turn = { question: string; answer: string; sources?: CoachResult['sources']; redacted?: boolean; error?: boolean };
const localSource = /^\/(?:dashboard|problems|learning-paths|daily-challenges|progress|year|mastery|editor|review|role-specific|interview|placement|contests|leaderboard|settings|privacy|terms)$/;

const STARTER_PROMPTS: Record<Mode, string[]> = {
  concept: [
    'When should I use two pointers vs sliding window?',
    'Explain binary search loop invariants',
  ],
  site_help: [
    'Where can I find my daily challenge?',
    'How do Live credits work?',
  ],
};

export function GlobalAiDrawer() {
  const { drawerOpen, closeDrawer, drawerLaunch } = useAi();
  if (!drawerOpen) return null;
  return <Drawer launch={drawerLaunch} close={closeDrawer} />;
}

function Drawer({ launch, close }: { launch?: DrawerLaunch; close: () => void }) {
  const { status, statusError, canUseMode, refreshStatus, liveCoach } = useAi();
  const { data: problems } = useProblems();
  const { data: learningPaths } = useLearningPaths();
  const [mode, setMode] = useState<Mode>(launch?.mode ?? 'concept');
  const [question, setQuestion] = useState(launch?.question ?? '');
  const [study, setStudy] = useState(launch?.study);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState<Turn>();
  const [aiSuggestions, setAiSuggestions] = useState<AiSuggestion[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [serverOffTopic, setServerOffTopic] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const lastTurn = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController>();
  const allowed = mode === 'site_help' ? !status?.disabledModes.site_help : canUseMode('concept');

  const voice = useVoiceDictation({
    onTranscript: (fullText) => setQuestion(fullText),
  });

  function handleClose() {
    voice.stop();
    close();
  }

  const { dragHandlers, sheetStyle } = useSwipeSheet(handleClose);

  const clientOffTopic = isClearlyOffTopicQuery(question);
  const offTopicBlocked = clientOffTopic || serverOffTopic;

  const localSuggestions = useMemo(
    () =>
      getAiAutocompleteSuggestions({
        mode,
        query: question,
        problems,
        learningPaths,
        limit: 5,
      }),
    [learningPaths, mode, problems, question],
  );

  useEffect(() => {
    const trimmed = question.trim();
    setServerOffTopic(false);
    if (!allowed || trimmed.length < 2 || isClearlyOffTopicQuery(trimmed)) {
      setAiSuggestions([]);
      setSuggestLoading(false);
      return;
    }

    const controller = new AbortController();
    setSuggestLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await requestTopicSuggestions({ mode, query: trimmed }, controller.signal);
        if (controller.signal.aborted) return;
        if (!res.onTopic) {
          setServerOffTopic(true);
          setAiSuggestions([]);
        } else {
          setServerOffTopic(false);
          setAiSuggestions(res.suggestions);
        }
      } catch {
        if (!controller.signal.aborted) {
          setAiSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSuggestLoading(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [allowed, mode, question]);

  const suggestions = useMemo(() => {
    if (offTopicBlocked) return [];
    const merged: AiSuggestion[] = [];
    const seen = new Set<string>();
    for (const item of [...aiSuggestions, ...localSuggestions]) {
      const key = item.label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
      if (merged.length >= 5) break;
    }
    return merged;
  }, [aiSuggestions, localSuggestions, offTopicBlocked]);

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
    voice.stop();
    voice.clearError();
    request.current?.abort();
    request.current = undefined;
    setPending(undefined);
    setTurns([]);
    setMode(next);
    setQuestion('');
    setStudy(undefined);
    input.current?.focus();
  }

  async function sendPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || !allowed || request.current || voice.listening || voice.processing) return;
    voice.stop();
    voice.clearError();
    const controller = new AbortController();
    request.current = controller;
    setPending({ question: trimmed, answer: '' });
    setQuestion('');
    try {
      const reply = await streamCoach(
        mode,
        { prompt: trimmed, logs: mode === 'concept' ? study?.summary : undefined,
          history: turns.slice(-4).map(turn => ({ role: 'user' as const, content: turn.question })) },
        controller.signal,
        delta => {
          if (!controller.signal.aborted) {
            setPending(current => current && ({ ...current, answer: current.answer + delta }));
          }
        },
      );
      if (!controller.signal.aborted) {
        setTurns(previous => [
          ...previous.slice(-11),
          {
            question: trimmed,
            answer: reply.text,
            sources: reply.sources,
            redacted: reply.maskedSecrets.length > 0,
          },
        ]);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setTurns(previous => [
          ...previous.slice(-11),
          {
            question: trimmed,
            answer: error instanceof Error ? error.message : 'The request could not be completed.',
            error: true,
          },
        ]);
      }
    } finally {
      if (request.current === controller) {
        request.current = undefined;
        setPending(undefined);
        if (mode === 'concept') void refreshStatus();
      }
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void sendPrompt(question);
  }

  const showIntroAutocomplete =
    turns.length === 0 && !pending && (suggestions.length > 0 || suggestLoading || offTopicBlocked);
  const showFollowupAutocomplete =
    (turns.length > 0 || Boolean(pending)) && suggestions.length > 0 && !offTopicBlocked;

  return (
    <dialog
      ref={dialog}
      id="global-ai-drawer"
      aria-labelledby="global-ai-title"
      data-swipe-sheet="true"
      style={sheetStyle}
      className="apple-sheet-dialog apple-glass-sheet apple-sheet-enter fixed inset-y-3 right-3 z-[60] m-0 ml-auto h-[calc(100dvh-24px)] max-h-none w-[calc(100vw-24px)] max-w-[29rem] overflow-hidden rounded-2xl p-0 text-primary"
      onCancel={event => {
        event.preventDefault();
        handleClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div className="flex h-full flex-col">
        <header
          {...dragHandlers}
          className="apple-sheet-chrome sticky top-0 z-10 cursor-grab active:cursor-grabbing space-y-3 border-b border-[var(--ca-border)] px-5 py-4 touch-pan-y select-none"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <AiHeaderIcon>
                <MessageSquare size={16} strokeWidth={1.5} />
              </AiHeaderIcon>
              <div className="min-w-0">
                <h2 id="global-ai-title" className="truncate text-sm font-medium tracking-tight text-primary">
                  PrismCode AI
                </h2>
                <p className="truncate text-xs text-muted">Your coding and site guide</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <AiCreditsPill
                label={mode === 'site_help' ? 'Free' : status ? `${status.credits.remaining} credits` : undefined}
              />
              <AiCloseButton onClick={handleClose} label="Close AI drawer" />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="apple-segmented grid-cols-3 w-full" aria-label="AI workspace mode" role="group">
              <button
                type="button"
                aria-pressed={mode === 'concept'}
                className="apple-segmented-btn"
                onClick={() => switchMode('concept')}
              >
                Ask
              </button>
              <button
                type="button"
                aria-pressed={mode === 'site_help'}
                className="apple-segmented-btn"
                onClick={() => switchMode('site_help')}
              >
                Guide
              </button>
              <button
                type="button"
                aria-pressed={false}
                className="apple-segmented-btn"
                title="Live voice & screen coach (Alt+Shift+L)"
                onClick={() => {
                  handleClose();
                  liveCoach.show();
                }}
              >
                <Mic size={12} strokeWidth={1.75} />
                <span>Live</span>
                <kbd className="ca-kbd ml-0.5 hidden sm:inline text-[10px] opacity-75">⌥⇧L</kbd>
              </button>
            </div>
          </div>

          {study && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)]/80 px-3 py-1.5 text-xs">
              <span className="truncate text-secondary">
                Context: <strong className="font-medium text-primary">{study.title}</strong>
              </span>
              <button
                type="button"
                className="shrink-0 font-medium text-muted hover:text-primary underline"
                onClick={() => setStudy(undefined)}
              >
                Clear
              </button>
            </div>
          )}
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4" aria-live="polite" aria-relevant="additions">
          {turns.length === 0 && !pending && (
            <div className="space-y-3 pt-1">
              <div
                className="rounded-2xl border p-5"
                style={{
                  borderColor: 'var(--ca-border)',
                  background: 'color-mix(in srgb, var(--ca-surface-muted) 65%, transparent)',
                }}
              >
                <p className="text-sm font-semibold tracking-tight text-primary">
                  {mode === 'concept' ? 'What would you like to learn?' : 'How can we help you find your way?'}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-secondary">
                  {mode === 'concept'
                    ? 'Ask about a programming concept, data structure, complexity trade-off, or algorithm.'
                    : 'Find a PrismCode feature, workspace shortcut, or learn how platform tools work.'}
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {STARTER_PROMPTS[mode].map(sample => (
                    <button
                      key={sample}
                      type="button"
                      disabled={!allowed}
                      onClick={() => void sendPrompt(sample)}
                      className="ai-action-chip text-left h-auto py-1.5"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>

              {showIntroAutocomplete && (
                offTopicBlocked ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-2xl border p-4 text-xs text-secondary"
                    style={{
                      borderColor: 'var(--ca-border)',
                      background: 'var(--ca-surface)',
                    }}
                  >
                    <ShieldCheck size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-muted" />
                    <span>
                      PrismCode AI only suggests and answers computer science, coding, and platform topics.
                    </span>
                  </div>
                ) : (
                  <div
                    role="region"
                    aria-label="Search suggestions"
                    className="rounded-2xl border p-2 shadow-xs"
                    style={{
                      borderColor: 'var(--ca-border)',
                      background: 'var(--ca-surface)',
                    }}
                  >
                    <div className="flex items-center justify-between px-2.5 py-1">
                      <p className="text-xs font-medium text-muted">Suggestions</p>
                      {suggestLoading && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                          <LoaderCircle size={12} className="animate-spin" />
                          <span>Finding CS topics…</span>
                        </span>
                      )}
                    </div>
                    {suggestions.length > 0 && (
                      <ul className="space-y-0.5">
                        {suggestions.map(item => (
                          <li key={item.id}>
                            <button
                              type="button"
                              disabled={!allowed}
                              onClick={() => void sendPrompt(item.prompt)}
                              className="apple-press flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--ca-surface-muted)] disabled:opacity-50"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <Search size={13} strokeWidth={1.5} className="shrink-0 text-muted" />
                                <span className="truncate font-medium text-primary">{item.label}</span>
                              </span>
                              <span className="shrink-0 rounded-md border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-1.5 py-0.5 text-xs font-medium text-muted">
                                {item.category}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              )}
            </div>
          )}

          {[...turns, ...(pending ? [pending] : [])].map((turn, index) => {
            const isStreaming = Boolean(pending && turn === pending);
            return (
              <div key={index} className="space-y-2.5">
                <div className="flex justify-end">
                  <div className="ai-user-bubble max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-xs font-medium leading-relaxed shadow-xs">
                    <p className="break-words">{turn.question}</p>
                  </div>
                </div>

                <article
                  className="space-y-2.5 rounded-2xl rounded-tl-md border p-4 shadow-xs"
                  style={{
                    borderColor: 'var(--ca-border)',
                    background: 'color-mix(in srgb, var(--ca-surface-muted) 55%, var(--ca-surface))',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium tracking-tight text-muted">PrismCode AI</span>
                    {isStreaming && turn.answer && <AiStreamingBadge />}
                  </div>

                  {turn.error ? (
                    <p role="alert" className="text-xs text-rose-500">{turn.answer}</p>
                  ) : turn.answer ? (
                    <AiMarkdown text={turn.answer} />
                  ) : (
                    <AiThinkingIndicator label={mode === 'site_help' ? 'Searching PrismCode docs' : 'Thinking'} />
                  )}

                  {turn.redacted && <AiMaskedNotice />}

                  {Boolean(turn.sources?.filter(source => localSource.test(source.path)).length) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {turn.sources
                        ?.filter(source => localSource.test(source.path))
                        .map(source => (
                          <Link
                            key={source.path}
                            to={source.path}
                            onClick={handleClose}
                            className="ai-action-chip text-xs"
                          >
                            <span>{source.title}</span>
                            <ArrowUpRight size={12} strokeWidth={1.5} className="text-muted" />
                          </Link>
                        ))}
                    </div>
                  )}
                </article>
              </div>
            );
          })}
          <div ref={lastTurn} />
        </div>

        <form
          className="apple-sheet-chrome space-y-2.5 border-t border-[var(--ca-border)] px-5 py-4"
          onSubmit={submit}
        >
          {showFollowupAutocomplete && (
            <div
              role="region"
              aria-label="Quick suggestions"
              className="flex flex-wrap gap-1.5"
            >
              {suggestions.slice(0, 3).map(item => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!allowed}
                  onClick={() => void sendPrompt(item.prompt)}
                  className="ai-action-chip h-auto py-1 text-xs"
                >
                  <Search size={11} strokeWidth={1.5} className="text-muted" />
                  <span className="truncate max-w-44">{item.label}</span>
                </button>
              ))}
            </div>
          )}

          {mode === 'concept' && !allowed && (
            <p className="text-xs text-muted">
              {statusError ||
                (status?.credits.limit === 0
                  ? 'Sign in for Ask mode. Guide is available to everyone.'
                  : status
                  ? 'Ask mode is currently unavailable for this account.'
                  : 'Checking AI availability…')}
            </p>
          )}
          {mode === 'site_help' && !allowed && (
            <p className="text-xs text-muted">Guide is temporarily paused.</p>
          )}
          {voice.error && (
            <p role="status" className="text-xs text-rose-500">
              {voice.error}
            </p>
          )}

          <div className="ai-composer-box ai-composer-box--beam relative rounded-2xl border bg-[var(--ca-surface)] p-3 shadow-xs">
            <label htmlFor="global-ai-question" className="sr-only">Your question</label>
            <textarea
              id="global-ai-question"
              ref={input}
              rows={2}
              maxLength={1000}
              readOnly={voice.listening || voice.processing}
              value={question}
              onChange={event => {
                if (voice.error) voice.clearError();
                setQuestion(event.target.value);
              }}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void sendPrompt(question);
                }
              }}
              placeholder={
                voice.listening
                  ? 'Listening… speak your question'
                  : mode === 'concept'
                  ? 'How does binary search work?'
                  : 'Where can I find my daily challenge?'
              }
              className="ai-composer-textarea w-full resize-none bg-transparent pr-2 text-sm text-primary placeholder:text-muted focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-xs text-muted">
                {voice.processing ? 'Transcribing…' : voice.listening ? 'Listening… click mic to stop' : 'Enter to send · Shift+Enter for new line'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => voice.toggle(question)}
                  disabled={!voice.isSupported || !status?.credits.limit || voice.processing || Boolean(pending)}
                  aria-pressed={voice.listening}
                  aria-label={voice.listening ? 'Stop voice input' : 'Start voice input'}
                  title={
                    !voice.isSupported
                      ? 'Voice dictation is not supported in this browser'
                      : voice.listening
                      ? 'Stop listening'
                      : 'Voice input'
                  }
                  className={`apple-press inline-flex h-8 items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                    voice.listening
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                      : 'border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-secondary hover:text-primary'
                  }`}
                >
                  {voice.listening ? <MicOff size={14} strokeWidth={1.75} /> : <Mic size={14} strokeWidth={1.75} />}
                  {voice.listening && <span>Listening</span>}
                </button>

                {pending ? (
                  <button
                    type="button"
                    aria-label="Stop response"
                    onClick={() => {
                      request.current?.abort();
                      request.current = undefined;
                      setQuestion(pending.question);
                      setPending(undefined);
                      if (mode === 'concept') void refreshStatus();
                    }}
                    className="apple-press inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 text-xs font-medium text-primary"
                  >
                    <Square size={10} className="fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    aria-label="Send"
                    disabled={!allowed || !question.trim() || voice.listening || voice.processing}
                    className="apple-press inline-flex h-8 w-8 items-center justify-center rounded-full transition-opacity disabled:opacity-35"
                    style={{
                      background: 'var(--ca-accent-solid)',
                      color: 'var(--ca-accent-text)',
                    }}
                  >
                    <ArrowUp size={15} strokeWidth={2} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </form>
      </div>
    </dialog>
  );
}
