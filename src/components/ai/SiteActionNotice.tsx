import { useAi } from '../../context/AiContext';
import type { ActionSource } from '../../hooks/useSiteActions';

export function SiteActionNotice({ source }: { source: ActionSource }) {
  const ai = useAi() as ReturnType<typeof useAi> & {
    siteActions?: {
      receipt?: { source: ActionSource; text: string };
      proposal?: { source: ActionSource; action: { type: string } };
      run: (decision: 'confirm' | 'cancel', source: ActionSource, speak?: unknown) => void;
    };
    liveCoach: { speakSiteAction?: unknown };
  };
  const { siteActions, liveCoach } = ai;
  if (!siteActions) return null;
  const receipt = source === 'chat' && siteActions.receipt?.source === source ? siteActions.receipt : undefined;
  const confirm = siteActions.proposal?.source === source && siteActions.proposal.action.type === 'visibility';
  if (!receipt && !confirm) return null;
  const speak = source === 'live' ? liveCoach.speakSiteAction : undefined;
  return (
    <div className="mx-3 my-2 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-3 text-xs text-primary">
      {receipt && <p role="status">{receipt.text}</p>}
      {confirm && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className="ai-action-chip" onClick={() => siteActions.run('confirm', source, speak)}>Confirm</button>
          <button type="button" className="ai-action-chip" onClick={() => siteActions.run('cancel', source, speak)}>Cancel</button>
          {source === 'live' && <span className="text-muted">You can also say “yes” or “cancel”.</span>}
        </div>
      )}
    </div>
  );
}
