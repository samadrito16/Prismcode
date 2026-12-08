import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Flag, FlaskConical, GitCompare, Lock, MessageSquare, Square, ThumbsDown, ThumbsUp } from 'lucide-react';
import ConfirmDialog from '../ui/ConfirmDialog';
import { AiMarkdown } from './AiMarkdown';
import { AiInteractiveCards } from './AiInteractiveCards';
import { useAi } from '../../context/AiContext';
import {
  getHintLadder, sendCoachFeedback, streamCoach,
  type CoachMode, type CoachResult, type FeedbackRating, type HintLadder, type HintLevel,
  type StudioFile, type StudioTask,
} from '../../services/aiService';
import {
  AiCreditsPill,
  AiHeaderIcon,
  AiMaskedNotice,
  AiStreamingBadge,
  AiThinkingIndicator,
} from './AiUiPrimitives';

const STEPS = ['Clarify', 'Nudge', 'Approach', 'Outline', 'Solution'] as const;
const REVIEW_STEPS = ['Clarify', 'Region', 'Locate', 'Outline'] as const;

interface Turn {
  id: number;
  prompt: string;
  mode: CoachMode;
  sourceCode: string;
  sourceFiles?: StudioFile[];
  language: string;
  draft: string;
  response?: CoachResult;
  error?: string;
  rating?: FeedbackRating;
}

interface Props {
  problemId: string;
  language: string;
  code: string;
  variant?: 'workspace' | 'mastery' | 'masteryDrill' | 'masteryCode' | 'review' | 'practical';
  files?: StudioFile[];
  showBenchmark?: boolean;
  drillLine?: number;
  applyingEditsDisabled?: boolean;
  failure?: string;
  progressVersion?: number;
  trace?: { code: string; summary: string };
  traceRequested?: boolean;
  onTraceRequestHandled?: () => void;
  onApplyCode?: (code: string) => void;
  onApplyEdits?: (files: StudioFile[]) => void;
  onUndoCode?: () => void;
  canUndoCode?: boolean;
  onJumpToTraceStep?: (stepIndex: number | undefined, line: number) => void;
  onLoadCounterexample?: (input: string, expected: string, runTrace?: boolean) => void;
}

function previewEdit(before: string, after: string) {
  const oldLines = before.split(/\r?\n/);
  const newLines = after.split(/\r?\n/);
  let start = 0;
  while (start < Math.min(oldLines.length, newLines.length) && oldLines[start] === newLines[start]) start++;
  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (oldEnd > start && newEnd > start && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  return [
    ...oldLines.slice(start, oldEnd).map(line => '- ' + line),
    ...newLines.slice(start, newEnd).map(line => '+ ' + line),
  ].join('\n');
}

export function AiCoachPanel(props: Props) {
  const { isProctoredRoute } = useAi();
  return isProctoredRoute ? null : <CoachPanel {...props} />;
}

function CoachPanel({
  problemId, language, code, failure, progressVersion, trace, traceRequested, onTraceRequestHandled,
  onApplyCode, onApplyEdits, onUndoCode, canUndoCode, onJumpToTraceStep, onLoadCounterexample,
  variant = 'workspace', files, showBenchmark, drillLine, applyingEditsDisabled,
}: Props) {
  const mastery = variant === 'mastery' || variant === 'masteryDrill' || variant === 'masteryCode';
  const coachMode: CoachMode = mastery ? 'mastery' : variant === 'review' ? 'find_bug'
    : variant === 'practical' ? 'role_specific' : 'learn';
  const steps = variant === 'review' ? REVIEW_STEPS : mastery ? STEPS.slice(0, 4) : STEPS;
  const { status, statusError, canUseMode, refreshStatus } = useAi();
  const [ladder, setLadder] = useState<HintLadder>();
  const [loadError, setLoadError] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [assistOpen, setAssistOpen] = useState(false);
  const [preview, setPreview] = useState<Turn>();
  const [flagTurn, setFlagTurn] = useState<Turn>();
  const [flagReason, setFlagReason] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const request = useRef<AbortController>();
  const refresh = useRef<AbortController>();
  const endOfChat = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    refresh.current?.abort();
    const controller = new AbortController();
    refresh.current = controller;
    try {
      const next = await getHintLadder(problemId, controller.signal);
      if (controller.signal.aborted) return;
      setLadder(next);
      setLoadError('');
    } catch {
      if (!controller.signal.aborted) setLoadError('The hint ladder could not be loaded.');
    }
  }, [problemId]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => {
      refresh.current?.abort();
      window.clearInterval(timer);
    };
  }, [load, progressVersion]);

  useEffect(() => () => {
    request.current?.abort();
    request.current = undefined;
  }, []);

  useEffect(() => {
    if (turns.length) endOfChat.current?.scrollIntoView?.({ block: 'nearest' });
  }, [turns.length]);

  function updateTurn(id: number, changes: Partial<Turn>) {
    setTurns(current => current.map(turn => turn.id === id ? { ...turn, ...changes } : turn));
  }

  const ask = useCallback(async (
    mode: CoachMode, prompt: string, level?: HintLevel, assisted = false, useCode = true, studioTask?: StudioTask,
  ) => {
    if (request.current || !prompt.trim()) return;
    const storedHint = (mode === 'learn' || mode === 'mastery') && !useCode && !assisted && studioTask !== 'clue'
      ? ladder?.hints.find(hint => hint.level === level) : undefined;
    if (!storedHint && !canUseMode(mode)) return;
    const controller = new AbortController();
    request.current = controller;
    const id = ++sequence.current;
    const sourceCode = mode === 'explain_trace' ? trace?.code || '' : code;
    setBusy(true);
    setTurns(current => [...current, { id, mode, prompt, sourceCode, sourceFiles: files, language, draft: '' }]);

    if (storedHint && level !== undefined && ladder) {
      updateTurn(id, { response: {
        text: storedHint.body, ok: true, verified: null, cacheStatus: 'pregenerated',
        effectiveHintLevel: level, allowedHintLevel: ladder.allowedHintLevel, isAssisted: false, maskedSecrets: [],
      } });
      setBusy(false);
      request.current = undefined;
      return;
    }

    try {
      const history = useCode && mode === coachMode && !studioTask ? turns
        .filter(turn => turn.mode === mode && turn.response?.ok && turn.response.effectiveHintLevel <= (level ?? 1))
        .slice(-2).flatMap(turn => [
          { role: 'user' as const, content: turn.prompt.slice(0, 4096) },
          { role: 'assistant' as const, content: (turn.response?.text ?? '').slice(0, 4096) },
        ]) : undefined;
      let streamedText = '';
      const response = await streamCoach(mode, {
        problemId, language: mode === 'explain_trace' ? 'python' : language, prompt,
        requestedHintLevel: level, confirmAssistedReveal: assisted || undefined,
        code: useCode && sourceCode ? sourceCode : undefined,
        logs: (mode === 'explain_trace' ? trace?.summary : useCode ? failure : undefined)?.slice(0, 4000),
        studioTask, drillLine: studioTask === 'drill' ? drillLine : undefined, files, history,
      }, controller.signal, delta => {
        streamedText += delta;
        updateTurn(id, { draft: streamedText });
      });
      if (!controller.signal.aborted) updateTurn(id, { response });
    } catch (error) {
      updateTurn(id, {
        draft: '',
        error: controller.signal.aborted ? 'Request stopped.' : error instanceof Error ? error.message : 'Coaching request failed.',
      });
    } finally {
      if (request.current === controller) {
        request.current = undefined;
        setBusy(false);
        void load();
        void refreshStatus();
      }
    }
  }, [canUseMode, coachMode, code, drillLine, failure, files, ladder, language, load, problemId, refreshStatus, trace, turns]);

  useEffect(() => {
    if (!trace || !traceRequested || busy || !status) return;
    const timer = window.setTimeout(() => {
      onTraceRequestHandled?.();
      void ask('explain_trace', 'Explain the important changes in this Python trace.');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ask, busy, onTraceRequestHandled, status, trace, traceRequested]);

  function openHint(level: HintLevel) {
    if (level === 4 && (ladder?.allowedHintLevel ?? 1) < 4) {
      setAssistOpen(true);
      return;
    }
    const prompt = variant === 'review' ? [
      'Help me understand the expected behavior.',
      'Which region should I investigate?',
      'Help me locate the defect in the current files.',
      'Outline how to fix the defect and check the behavior.',
    ][level] : 'Show the ' + STEPS[level].toLowerCase() + '.';
    void ask(coachMode, prompt, level, false, variant === 'review', mastery ? 'hint' : undefined);
  }

  async function feedback(turn: Turn, rating: FeedbackRating, reason?: string) {
    setFeedbackBusy(true);
    setFeedbackError('');
    try {
      await sendCoachFeedback({ usageId: turn.response?.usageId, feature: turn.mode, problemId, rating, reason });
      updateTurn(turn.id, { rating });
      setFlagTurn(undefined);
    } catch {
      setFeedbackError('Feedback could not be sent. Please try again.');
    } finally {
      setFeedbackBusy(false);
    }
  }

  const locked = ladder?.allowedHintLevel ?? 1;
  const diagnosed = Boolean(ladder?.masteryDiagnosed);
  const currentLevel = Math.min(locked, 3) as HintLevel;
  const disabled = (mode: CoachMode) => !canUseMode(mode);
  const edits = preview?.response?.suggestedEdits;
  const sourceFiles = preview?.sourceFiles;
  const canApplyFiles = Boolean(edits?.length && sourceFiles && files && onApplyEdits
    && !applyingEditsDisabled && sourceFiles.length === files.length
    && sourceFiles.every((file, index) => file.path === files[index].path && file.content === files[index].content));
  const canApplyCode = Boolean(preview?.sourceCode === code && preview?.language === language && onApplyCode);
  const canApply = edits?.length ? canApplyFiles : canApplyCode;
  const title = variant === 'practical' ? 'AI Mentor' : 'AI Coach';

  return (
    <section aria-label={title} className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2.5 pb-1">
        <div className="flex items-center gap-2.5">
          <AiHeaderIcon>
            <MessageSquare size={16} strokeWidth={1.5} />
          </AiHeaderIcon>
          <div>
            <h2 className="text-sm font-medium tracking-tight text-primary">{title}</h2>
            <p className="text-xs text-muted">Guided reasoning &amp; minimal diffs</p>
          </div>
        </div>
        {status && (
          <AiCreditsPill remaining={status.credits.remaining} limit={status.credits.limit} />
        )}
      </header>

      {(loadError || statusError) && (
        <p className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 py-2 text-xs text-muted" role="status">
          {loadError || statusError}{' '}
          <button type="button" className="themed-link underline" onClick={() => { void load(); void refreshStatus(); }}>
            Retry
          </button>
        </p>
      )}
      {status && !status.liveAvailable && (
        <p className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 py-2 text-xs text-muted">
          Live coaching is paused. Reviewed hints remain free when available.
        </p>
      )}

      {(variant === 'workspace' || variant === 'mastery' || variant === 'review') && (
        <div
          className="rounded-2xl border p-4 space-y-2.5"
          style={{
            borderColor: 'var(--ca-border)',
            background: 'color-mix(in srgb, var(--ca-surface-muted) 65%, transparent)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-muted">Hint ladder</h3>
            {locked < 3 && (
              <span className="text-xs text-muted">
                {mastery && !diagnosed ? 'Complete clue diagnosis to unlock' : 'Unlocks with attempts'}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {steps.map((label, index) => {
              const level = index as HintLevel;
              const hasFreeHint = ladder?.hints.some(hint => hint.level === level);
              const isLocked = level > locked && level !== 4;
              return (
                <button
                  key={label}
                  type="button"
                  className="ai-action-chip"
                  onClick={() => openHint(level)}
                  disabled={busy || isLocked || (!hasFreeHint && disabled(coachMode))}
                  title={isLocked ? 'Unlocks with practice progress' : hasFreeHint ? 'Free reviewed hint' : undefined}
                >
                  {isLocked ? (
                    <Lock size={11} strokeWidth={1.75} className="text-muted" />
                  ) : hasFreeHint ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  ) : null}
                  <span>L{level} {label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5" aria-label="Coaching actions">
        {variant === 'workspace' && (
          <button type="button" className="ai-action-chip" disabled={busy || disabled('learn')} onClick={() => void ask('learn', 'Why does my code fail?', currentLevel)}>
            Why does my code fail?
          </button>
        )}
        {(variant === 'workspace' || variant === 'masteryCode') && (
          <button type="button" className="ai-action-chip" disabled={busy || disabled('fix') || !code.trim() || (mastery && !diagnosed)} onClick={() => void ask('fix', 'Find a minimal fix for my code.')}>
            <GitCompare size={12} strokeWidth={1.75} className="text-muted" />
            <span>Fix my code</span>
          </button>
        )}
        {variant === 'workspace' && (
          <button
            type="button"
            className="ai-action-chip"
            disabled={busy || disabled('counterexample') || !code.trim()}
            onClick={() => void ask('counterexample', 'Find a minimal failing edge-case counterexample for my code.')}
          >
            <FlaskConical size={12} strokeWidth={1.75} className="text-muted" />
            <span>Find counterexample</span>
          </button>
        )}
        {variant === 'mastery' && (
          <button type="button" className="ai-action-chip" disabled={busy || disabled('mastery')} onClick={() => void ask('mastery', 'Help me reason from the pattern clues.', 0, false, false, 'clue')}>
            Discuss the clues
          </button>
        )}
        {variant === 'masteryDrill' && (
          <button type="button" className="ai-action-chip" disabled={busy || disabled('mastery') || !diagnosed || !drillLine || !code.trim()} onClick={() => void ask('mastery', 'Give me feedback on my fill-in attempt.', 1, false, true, 'drill')}>
            Get drill feedback
          </button>
        )}
        {variant === 'masteryCode' && showBenchmark && (
          <button type="button" className="ai-action-chip" disabled={busy || disabled('mastery') || !diagnosed} onClick={() => void ask('mastery', 'How does my approach scale?', currentLevel, false, true, 'benchmark')}>
            Compare with scale benchmark
          </button>
        )}
        {variant === 'review' && (
          <button type="button" className="ai-action-chip" disabled={busy || disabled('repo_fix') || locked < 2 || !files?.length} onClick={() => void ask('repo_fix', 'Propose a minimal fix for the current project.', currentLevel)}>
            <GitCompare size={12} strokeWidth={1.75} className="text-muted" />
            <span>Request verified diff</span>
          </button>
        )}
        {variant === 'practical' && (
          <>
            <button type="button" className="ai-action-chip" disabled={busy || disabled('role_specific')} onClick={() => void ask('role_specific', 'Help me diagnose the current workspace behavior.', currentLevel)}>
              Diagnose workspace
            </button>
            <button type="button" className="ai-action-chip" disabled={busy || disabled('role_specific') || !files?.length} onClick={() => void ask('role_specific', 'Suggest a localized improvement to the current files.', currentLevel, false, true, 'patch')}>
              <GitCompare size={12} strokeWidth={1.75} className="text-muted" />
              <span>Suggest edits</span>
            </button>
          </>
        )}
        {trace && (
          <button type="button" className="ai-action-chip" disabled={busy || disabled('explain_trace')} onClick={() => void ask('explain_trace', 'Explain the important changes in this Python trace.')}>
            Explain trace
          </button>
        )}
        {locked === 4 && (
          <button type="button" className="ai-action-chip" disabled={busy || disabled('learn')} onClick={() => void ask('learn', 'Compare my approach with one alternative.', 4)}>
            Compare approaches
          </button>
        )}
      </div>

      {turns.length > 0 && (
        <div className="space-y-3">
          {turns.map(turn => (
            <div key={turn.id} className="space-y-2">
              <div className="flex justify-end">
                <p className="ai-user-bubble max-w-[88%] break-words rounded-2xl rounded-br-md px-3 py-2 text-xs font-medium shadow-xs">
                  {turn.prompt}
                </p>
              </div>

              <article
                className="min-w-0 space-y-2.5 rounded-2xl rounded-tl-md border p-4 shadow-xs"
                style={{
                  borderColor: 'var(--ca-border)',
                  background: 'color-mix(in srgb, var(--ca-surface-muted) 55%, var(--ca-surface))',
                }}
              >
                {turn.response ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                      <span className="text-muted">{turn.response.cacheStatus === 'pregenerated' ? 'Reviewed hint' : 'AI Coach'}</span>
                      {turn.response.verified === true && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-500">
                          <Check size={11} strokeWidth={2} /> Verified
                        </span>
                      )}
                      {turn.response.isAssisted && turn.response.effectiveHintLevel === 4 && (
                        <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-500">Assisted</span>
                      )}
                    </div>
                    {turn.response.maskedSecrets.length > 0 && <AiMaskedNotice />}
                    <AiMarkdown text={turn.response.text} />
                    <AiInteractiveCards
                      insights={turn.response.insights}
                      verifiedCode={turn.response.verified === true ? turn.response.suggestedCode : null}
                      sourceCode={turn.sourceCode}
                      canApplyCode={Boolean(turn.sourceCode === code && turn.language === language && onApplyCode)}
                      canUndoCode={canUndoCode}
                      language={language}
                      onLoadCounterexample={onLoadCounterexample}
                      onJumpToTraceStep={onJumpToTraceStep}
                      onApplyCode={onApplyCode}
                      onUndoCode={onUndoCode}
                    />
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {turn.response.verified === true && turn.response.suggestedCode && onApplyCode && (
                        <button
                          className="apple-press inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
                          style={{ background: 'var(--ca-accent-solid)', color: 'var(--ca-accent-text)' }}
                          type="button"
                          onClick={() => setPreview(turn)}
                        >
                          <GitCompare size={12} /> Preview fix
                        </button>
                      )}
                      {turn.response.suggestedEdits?.length && onApplyEdits && (variant === 'practical' || turn.response.verified === true) ? (
                        <button
                          className="apple-press inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
                          style={{ background: 'var(--ca-accent-solid)', color: 'var(--ca-accent-text)' }}
                          type="button"
                          onClick={() => setPreview(turn)}
                        >
                          <GitCompare size={12} /> Preview diff
                        </button>
                      ) : null}
                      {!turn.rating ? (
                        <>
                          <button className="ai-action-chip h-7 px-2.5" type="button" aria-label="Helpful" disabled={feedbackBusy} onClick={() => void feedback(turn, 'up')}>
                            <ThumbsUp size={12} />
                          </button>
                          <button className="ai-action-chip h-7 px-2.5" type="button" aria-label="Unhelpful" disabled={feedbackBusy} onClick={() => void feedback(turn, 'down')}>
                            <ThumbsDown size={12} />
                          </button>
                          <button className="ai-action-chip h-7 text-xs" type="button" onClick={() => { setFlagReason(''); setFeedbackError(''); setFlagTurn(turn); }}>
                            <Flag size={12} /> AI got it wrong
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-muted">Feedback sent</span>
                      )}
                    </div>
                  </>
                ) : turn.error ? (
                  <p className="text-xs text-rose-500" role="status">{turn.error}</p>
                ) : turn.draft ? (
                  <div className="space-y-1.5">
                    <AiMarkdown text={turn.draft} />
                    {busy && <AiStreamingBadge />}
                  </div>
                ) : (
                  <AiThinkingIndicator
                    state={turn.mode === 'fix' ? 'solving' : 'working'}
                    label={turn.mode === 'fix' ? 'Checking a patch' : 'Thinking'}
                  />
                )}
              </article>
            </div>
          ))}
        </div>
      )}
      <div ref={endOfChat} />

      <form
        className="ai-composer-box rounded-2xl border bg-[var(--ca-surface)] p-3 shadow-xs"
        onSubmit={event => {
          event.preventDefault();
          if (busy || disabled(coachMode) || !draft.trim()) return;
          void ask(coachMode, draft.trim(), currentLevel);
          setDraft('');
        }}
      >
        <textarea
          className="ai-composer-textarea w-full resize-none bg-transparent text-xs text-primary placeholder:text-muted focus:outline-none"
          aria-label="Ask the AI Coach"
          placeholder="Ask about this problem…"
          rows={2}
          maxLength={4096}
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (busy || disabled(coachMode) || !draft.trim()) return;
              void ask(coachMode, draft.trim(), currentLevel);
              setDraft('');
            }
          }}
        />
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-xs text-muted">Enter to send · Shift+Enter for new line</span>
          {busy ? (
            <button
              className="apple-press inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-2.5 text-xs font-medium text-primary"
              type="button"
              onClick={() => request.current?.abort()}
            >
              <Square size={10} className="fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              className="apple-press inline-flex h-7 w-7 items-center justify-center rounded-full transition-opacity disabled:opacity-35"
              style={{ background: 'var(--ca-accent-solid)', color: 'var(--ca-accent-text)' }}
              type="submit"
              aria-label="Send"
              disabled={busy || disabled(coachMode) || !draft.trim()}
            >
              <ArrowUp size={14} strokeWidth={2} />
            </button>
          )}
        </div>
      </form>
      {feedbackError && !flagTurn && <p role="alert" className="text-xs text-rose-500">{feedbackError}</p>}

      <ConfirmDialog
        open={assistOpen}
        title="Reveal an assisted solution?"
        tone="warning"
        confirmLabel="Reveal solution"
        description="Viewing a full solution before solving marks this problem as Assisted."
        onCancel={() => setAssistOpen(false)}
        onConfirm={() => { setAssistOpen(false); void ask('learn', 'Show the full solution.', 4, true, false); }}
      />
      <ConfirmDialog
        open={Boolean(preview)}
        title={edits?.length ? 'Review proposed changes' : 'Apply verified fix?'}
        confirmLabel={canApply ? edits?.length && variant === 'review' ? 'Apply verified diff and run tests' : 'Apply changes' : 'Close'}
        description={preview && (edits?.length
          ? <div className="space-y-2">
            {!canApply && <p>{applyingEditsDisabled ? 'Wait for the current test run to finish.' : 'The project changed. Request a new diff for the current files.'}</p>}
            {variant === 'practical' && <p>Run your workspace tests after applying these suggestions.</p>}
            <div className="max-h-64 space-y-2 overflow-auto">{edits.map(edit =>
              <div key={edit.path}><p className="font-semibold">{edit.path}</p><pre className="whitespace-pre text-xs">{previewEdit(edit.oldText, edit.newText)}</pre></div>)}</div>
          </div>
          : canApply
            ? <pre className="max-h-64 overflow-auto whitespace-pre text-xs">{previewEdit(preview.sourceCode, preview.response?.suggestedCode ?? '')}</pre>
            : 'The code or language changed after this fix was checked. Request a new fix for the current editor.')}
        onCancel={() => setPreview(undefined)}
        onConfirm={() => {
          if (canApplyFiles && files && edits) {
            const changes = new Map(edits.map(edit => [edit.path, edit]));
            if (edits.every(edit => files.some(file => file.path === edit.path && edit.oldText
              && file.content.includes(edit.oldText) && file.content.indexOf(edit.oldText) === file.content.lastIndexOf(edit.oldText)))) {
              onApplyEdits?.(files.map(file => {
                const edit = changes.get(file.path);
                return edit ? { ...file, content: file.content.replace(edit.oldText, () => edit.newText) } : file;
              }));
            }
          } else if (canApplyCode && preview?.response?.suggestedCode) {
            onApplyCode?.(preview.response.suggestedCode);
          }
          setPreview(undefined);
        }}
      />
      <ConfirmDialog
        open={Boolean(flagTurn)}
        title="Report a coaching response"
        confirmLabel={feedbackBusy ? 'Sending…' : 'Send report'}
        description={
          <label className="block text-sm">
            What did the coach get wrong? (Optional)
            <textarea
              className="mt-2 w-full rounded-lg border border-[var(--ca-border)] p-2"
              rows={3}
              maxLength={1000}
              value={flagReason}
              onChange={event => setFlagReason(event.target.value)}
            />
            {feedbackError && <span className="block text-xs text-rose-500" role="alert">{feedbackError}</span>}
          </label>
        }
        onCancel={() => setFlagTurn(undefined)}
        onConfirm={() => { if (flagTurn && !feedbackBusy) void feedback(flagTurn, 'flag', flagReason.trim() || undefined); }}
      />
    </section>
  );
}
