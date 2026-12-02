import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, MessageSquare } from 'lucide-react';
import { useAi } from '../../context/AiContext';
import { streamCoach, type CoachRequest, type CoachResult } from '../../services/aiService';
import ConfirmDialog from '../ui/ConfirmDialog';
import { AiMarkdown } from './AiMarkdown';

type Scope =
  | { roundId: string }
  | { assessmentId: string; completionReceipt: string }
  | { contestId: string; problemId?: string };

type Props = {
  title: string;
  actions: Array<{ label: string; prompt: string; patch?: boolean }>;
  code?: string;
  language?: string;
  logs?: string;
  onApply?: (code: string) => void;
} & (
  | { mode: 'editor' | 'placement_practice' | 'explain_trace'; scope?: never }
  | { mode: 'debrief'; scope: Scope }
);

export function FocusedAiCoach(props: Props) {
  const { isProctoredRoute } = useAi();
  if (isProctoredRoute && props.mode !== 'debrief') return null;
  return <CoachRequestPanel {...props} />;
}

export function AiCoachDisclosure({ label, ...props }: Props & { label: string }) {
  const [opened, setOpened] = useState(false);
  return <details onToggle={event => setOpened(event.currentTarget.open)}>
    <summary className="cursor-pointer text-xs font-semibold themed-link">{label}</summary>
    {opened && <FocusedAiCoach {...props} />}
  </details>;
}

function CoachRequestPanel({ mode, scope, title, actions, code, language, logs, onApply }: Props) {
  const { canUseMode, refreshStatus, status, statusError } = useAi();
  const scorecard = mode === 'debrief' ? true : undefined;
  const [response, setResponse] = useState<CoachResult>();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [source, setSource] = useState<{ code?: string; language?: string }>();
  const request = useRef<AbortController>();

  useEffect(() => { void refreshStatus(scorecard); }, [refreshStatus, scorecard]);
  useEffect(() => () => request.current?.abort(), []);

  async function ask(action: Props['actions'][number]) {
    if (request.current || !canUseMode(mode, scorecard)) return;
    if (action.patch && (!code?.trim() || code.length > 24_576)) {
      setError('A diff requires a nonempty editor with at most 24,576 characters.');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setDraft('');
    setError('');
    setResponse(undefined);
    setSource({ code, language });
    const input: CoachRequest = {
      ...scope, prompt: action.prompt, language, code: code?.slice(0, 24_576),
      logs: logs && logs.length > 8_192 ? logs.slice(0, 3000) + '\n…\n' + logs.slice(-5000) : logs,
      studioTask: action.patch ? 'patch' : undefined,
    };
    try {
      const result = await streamCoach(mode, input, controller.signal, chunk => {
        if (!controller.signal.aborted) setDraft(value => value + chunk);
      });
      if (!controller.signal.aborted) setResponse(result);
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Coaching request failed.');
      setDraft('');
    } finally {
      request.current = undefined;
      setBusy(false);
      void refreshStatus(scorecard);
    }
  }

  const edit = onApply && response?.suggestedEdits?.[0];
  const canApply = Boolean(edit && source?.code === code && source?.language === language && code?.includes(edit.oldText));
  return (
    <section aria-label={title} aria-busy={busy} className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-medium text-primary"><MessageSquare size={16} strokeWidth={1.5} className="text-muted" /> {title}</h2>
      {status && <p className="text-xs text-muted">{status.credits.remaining} / {status.credits.limit} credits</p>}
      {statusError && <p className="text-xs text-muted">{statusError} <button type="button" className="themed-link underline"
        onClick={() => void refreshStatus(scorecard)}>Retry</button></p>}
      {status && !canUseMode(mode, scorecard) && <p className="text-xs text-muted">Live coaching is unavailable for this action.</p>}
      <div className="flex flex-wrap gap-2">
        {actions.map(action => <button key={action.label} type="button" className="btn-secondary text-xs"
          disabled={busy || !canUseMode(mode, scorecard)} onClick={() => void ask(action)}>{action.label}</button>)}
        {busy && <button type="button" className="btn-secondary text-xs" onClick={() => request.current?.abort()}>Stop</button>}
      </div>
      {busy && !draft && (
        <p role="status" className="inline-flex items-center gap-2 text-xs text-muted">
          <LoaderCircle size={14} className="animate-spin shrink-0" />
          <span>Thinking</span>
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <span className="h-1 w-1 rounded-full bg-current animate-pulse" />
            <span className="h-1 w-1 rounded-full bg-current animate-pulse [animation-delay:150ms]" />
            <span className="h-1 w-1 rounded-full bg-current animate-pulse [animation-delay:300ms]" />
          </span>
        </p>
      )}
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      {(response?.text || draft) && (
        <div className="space-y-1.5">
          <AiMarkdown text={response?.text ?? draft} />
          {busy && draft && !response && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status">
              <span className="inline-block h-3 w-1.5 rounded-xs bg-current animate-pulse" aria-hidden="true" />
              <span>Generating…</span>
            </span>
          )}
        </div>
      )}
      {Boolean(response?.maskedSecrets.length) && <p className="text-xs text-muted">Sensitive data was masked.</p>}
      {edit && <button type="button" className="btn-secondary text-xs" onClick={() => setPreview(true)}>Preview suggested diff</button>}
      <ConfirmDialog open={preview} title="Review suggested edit" confirmLabel={canApply ? 'Apply edit' : 'Close'}
        description={canApply && edit ? <div className="space-y-2"><p>Run your code to check this suggestion.</p>
          <pre className="max-h-48 overflow-auto whitespace-pre text-xs">{[
            ...edit.oldText.split('\n').map(line => '- ' + line),
            ...edit.newText.split('\n').map(line => '+ ' + line),
          ].join('\n')}</pre>
        </div> : 'The editor changed. Request a new diff for the current code.'}
        onCancel={() => setPreview(false)} onConfirm={() => {
          if (canApply && code && edit) onApply?.(code.replace(edit.oldText, () => edit.newText));
          setPreview(false);
        }} />
    </section>
  );
}
