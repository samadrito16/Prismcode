import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Flag, LoaderCircle, MessageSquare, Send, ThumbsDown, ThumbsUp } from 'lucide-react';
import ConfirmDialog from '../ui/ConfirmDialog';
import { AiMarkdown } from './AiMarkdown';
import { useAi } from '../../context/AiContext';
import {
  getHintLadder, sendCoachFeedback, streamCoach,
  type CoachMode, type CoachResult, type FeedbackRating, type HintLadder, type HintLevel,
  type StudioFile, type StudioTask,
} from '../../services/aiService';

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
  onApplyCode, onApplyEdits, variant = 'workspace', files, showBenchmark, drillLine, applyingEditsDisabled,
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
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-medium text-primary">
          <MessageSquare size={16} strokeWidth={1.5} className="text-muted" /> {title}
        </h2>
        {status && (
          <span className="rounded-md border border-[var(--ca-border)] px-2.5 py-1 font-mono text-xs text-muted tabular-nums">
            {status.credits.remaining} / {status.credits.limit} credits
          </span>
        )}
      </header>

      {(loadError || statusError) && <p className="text-xs text-muted" role="status">{loadError || statusError} <button type="button" className="themed-link underline" onClick={() => { void load(); void refreshStatus(); }}>Retry</button></p>}
      {status && !status.liveAvailable && <p className="text-xs text-muted">Live coaching is paused. Reviewed hints are free when available.</p>}

      {(variant === 'workspace' || variant === 'mastery' || variant === 'review') && <div>
        <h3 className="mb-2 text-xs font-medium text-primary">Hint ladder</h3>
        <div className="flex flex-wrap gap-1.5">
          {steps.map((label, index) => {
            const level = index as HintLevel;
            const hasFreeHint = ladder?.hints.some(hint => hint.level === level);
            return <button key={label} type="button" className="btn-secondary text-xs" onClick={() => openHint(level)}
              disabled={busy || (level > locked && level !== 4) || (!hasFreeHint && disabled(coachMode))}
              title={level > locked && level !== 4 ? 'Unlocks with practice progress' : hasFreeHint ? 'Free reviewed hint' : undefined}>
              L{level} {label}
            </button>;
          })}
        </div>
        {locked < 3 && <p className="mt-1.5 text-xs text-muted">{mastery && !diagnosed
          ? 'Complete the clue diagnosis to unlock more hints.'
          : 'More hints unlock as you work and submit attempts.'}</p>}
      </div>}

      <div className="flex flex-wrap gap-1.5" aria-label="Coaching actions">
        {variant === 'workspace' && <button type="button" className="btn-secondary text-xs" disabled={busy || disabled('learn')} onClick={() => void ask('learn', 'Why does my code fail?', currentLevel)}>Why does my code fail?</button>}
        {(variant === 'workspace' || variant === 'masteryCode') && <button type="button" className="btn-secondary text-xs"
          disabled={busy || disabled('fix') || !code.trim() || (mastery && !diagnosed)}
          onClick={() => void ask('fix', 'Find a minimal fix for my code.')}>Fix my code</button>}
        {variant === 'mastery' && <button type="button" className="btn-secondary text-xs" disabled={busy || disabled('mastery')}
          onClick={() => void ask('mastery', 'Help me reason from the pattern clues.', 0, false, false, 'clue')}>Discuss the clues</button>}
        {variant === 'masteryDrill' && <button type="button" className="btn-secondary text-xs"
          disabled={busy || disabled('mastery') || !diagnosed || !drillLine || !code.trim()}
          onClick={() => void ask('mastery', 'Give me feedback on my fill-in attempt.', 1, false, true, 'drill')}>Get drill feedback</button>}
        {variant === 'masteryCode' && showBenchmark && <button type="button" className="btn-secondary text-xs"
          disabled={busy || disabled('mastery') || !diagnosed}
          onClick={() => void ask('mastery', 'How does my approach scale?', currentLevel, false, true, 'benchmark')}>Compare with scale benchmark</button>}
        {variant === 'review' && <button type="button" className="btn-secondary text-xs"
          disabled={busy || disabled('repo_fix') || locked < 2 || !files?.length}
          onClick={() => void ask('repo_fix', 'Propose a minimal fix for the current project.', currentLevel)}>Request verified diff</button>}
        {variant === 'practical' && <>
          <button type="button" className="btn-secondary text-xs" disabled={busy || disabled('role_specific')}
            onClick={() => void ask('role_specific', 'Help me diagnose the current workspace behavior.', currentLevel)}>Diagnose workspace</button>
          <button type="button" className="btn-secondary text-xs" disabled={busy || disabled('role_specific') || !files?.length}
            onClick={() => void ask('role_specific', 'Suggest a localized improvement to the current files.', currentLevel, false, true, 'patch')}>Suggest edits</button>
        </>}
        {trace && <button type="button" className="btn-secondary text-xs" disabled={busy || disabled('explain_trace')} onClick={() => void ask('explain_trace', 'Explain the important changes in this Python trace.')}>Explain trace</button>}
        {locked === 4 && <button type="button" className="btn-secondary text-xs" disabled={busy || disabled('learn')} onClick={() => void ask('learn', 'Compare my approach with one alternative.', 4)}>Compare approaches</button>}
      </div>

      {turns.map(turn => (
        <article key={turn.id} className="min-w-0 space-y-2 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-3">
          <p className="break-words text-xs font-semibold text-muted">{turn.prompt}</p>
          {turn.response ? <>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="text-muted">{turn.response.cacheStatus === 'pregenerated' ? 'Reviewed hint' : 'AI coach'}</span>
              {turn.response.verified === true && <span className="inline-flex items-center gap-1 text-emerald-500"><Check size={13} /> Verified</span>}
              {turn.response.isAssisted && turn.response.effectiveHintLevel === 4 && <span className="text-amber-500">Assisted</span>}
            </div>
            {turn.response.maskedSecrets.length > 0 && <p className="text-xs text-muted">Sensitive data was masked before sending to AI.</p>}
            <AiMarkdown text={turn.response.text} />
            <div className="flex flex-wrap gap-1.5">
              {turn.response.verified === true && turn.response.suggestedCode && onApplyCode && <button className="btn-secondary text-xs" type="button" onClick={() => setPreview(turn)}>Preview fix</button>}
              {turn.response.suggestedEdits?.length && onApplyEdits && (variant === 'practical' || turn.response.verified === true)
                ? <button className="btn-secondary text-xs" type="button" onClick={() => setPreview(turn)}>Preview diff</button> : null}
              {!turn.rating ? <>
                <button className="btn-secondary text-xs" type="button" aria-label="Helpful" disabled={feedbackBusy} onClick={() => void feedback(turn, 'up')}><ThumbsUp size={13} /></button>
                <button className="btn-secondary text-xs" type="button" aria-label="Unhelpful" disabled={feedbackBusy} onClick={() => void feedback(turn, 'down')}><ThumbsDown size={13} /></button>
                <button className="btn-secondary text-xs" type="button" onClick={() => { setFlagReason(''); setFeedbackError(''); setFlagTurn(turn); }}><Flag size={13} /> AI got it wrong</button>
              </> : <span className="text-xs text-muted">Feedback sent.</span>}
            </div>
          </> : turn.error ? <p className="text-sm text-rose-500" role="status">{turn.error}</p> :
            turn.draft ? (
              <div className="space-y-1.5">
                <AiMarkdown text={turn.draft} />
                {busy && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status">
                    <span className="inline-block h-3 w-1.5 rounded-xs bg-current animate-pulse" aria-hidden="true" />
                    <span>Generating…</span>
                  </span>
                )}
              </div>
            ) :
            <p className="flex items-center gap-2 text-xs text-muted" role="status"><LoaderCircle size={14} className="animate-spin" /> <span>{turn.mode === 'fix' ? 'Checking a patch' : 'Thinking'}</span><span className="inline-flex items-center gap-1" aria-hidden="true"><span className="h-1 w-1 rounded-full bg-current animate-pulse" /><span className="h-1 w-1 rounded-full bg-current animate-pulse [animation-delay:150ms]" /><span className="h-1 w-1 rounded-full bg-current animate-pulse [animation-delay:300ms]" /></span></p>}
        </article>
      ))}
      <div ref={endOfChat} />

      <form className="space-y-2" onSubmit={event => {
        event.preventDefault();
        if (busy || disabled(coachMode) || !draft.trim()) return;
        void ask(coachMode, draft.trim(), currentLevel);
        setDraft('');
      }}>
        <textarea className="w-full rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] p-2 text-sm text-primary"
          aria-label="Ask the AI Coach" placeholder="Ask about this problem…" rows={2} maxLength={4096}
          value={draft} onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (busy || disabled(coachMode) || !draft.trim()) return;
              void ask(coachMode, draft.trim(), currentLevel);
              setDraft('');
            }
          }} />
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-2">
            <button className="btn-primary text-xs" type="submit" disabled={busy || disabled(coachMode) || !draft.trim()}><Send size={13} /> Send</button>
            {busy && <button className="btn-secondary text-xs" type="button" onClick={() => request.current?.abort()}>Stop</button>}
          </div>
          <span className="text-xs text-muted">Enter to send · Shift+Enter for new line</span>
        </div>
      </form>
      {feedbackError && !flagTurn && <p role="alert" className="text-xs text-rose-500">{feedbackError}</p>}

      <ConfirmDialog open={assistOpen} title="Reveal an assisted solution?" tone="warning" confirmLabel="Reveal solution"
        description="Viewing a full solution before solving marks this problem as Assisted."
        onCancel={() => setAssistOpen(false)}
        onConfirm={() => { setAssistOpen(false); void ask('learn', 'Show the full solution.', 4, true, false); }} />
      <ConfirmDialog open={Boolean(preview)} title={edits?.length ? 'Review proposed changes' : 'Apply verified fix?'}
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
        onCancel={() => setPreview(undefined)} onConfirm={() => {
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
        }} />
      <ConfirmDialog open={Boolean(flagTurn)} title="Report a coaching response" confirmLabel={feedbackBusy ? 'Sending…' : 'Send report'}
        description={<label className="block text-sm">What did the coach get wrong? (Optional)
          <textarea className="mt-2 w-full rounded-lg border border-[var(--ca-border)] p-2" rows={3} maxLength={1000}
            value={flagReason} onChange={event => setFlagReason(event.target.value)} />
          {feedbackError && <span className="block text-xs text-rose-500" role="alert">{feedbackError}</span>}
        </label>}
        onCancel={() => setFlagTurn(undefined)}
        onConfirm={() => { if (flagTurn && !feedbackBusy) void feedback(flagTurn, 'flag', flagReason.trim() || undefined); }} />
    </section>
  );
}
