import { Mic } from 'lucide-react';
import { useAi } from '../../context/AiContext';
import type { LiveDebriefScope, LivePageContext } from '../../hooks/useLiveCoach';

export function LiveDebriefButton({ scope, page }: { scope: LiveDebriefScope; page?: LivePageContext }) {
  const { liveCoach } = useAi();
  return <button type="button" className="btn-secondary my-2 text-xs" aria-haspopup="dialog"
    onClick={() => liveCoach.show({ debriefScope: scope, problemId: page?.problemId, page })}>
    <Mic size={14} /> Debrief Live
  </button>;
}
