import { Mic, MicOff, Monitor, MonitorOff, PhoneOff } from 'lucide-react';
import { useAi } from '../../context/AiContext';

export function LiveCoachFloatingBar() {
  const { liveCoach: live } = useAi();
  if (live.open || live.phase !== 'ready' || live.locked) return null;
  return <aside aria-label="Active Live Coach" className="fixed bottom-5 right-4 z-50 flex items-center gap-1 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-1.5 shadow-lg">
    <button type="button" className="btn-secondary text-xs" onClick={live.reopen}>{live.debrief ? 'Live Debrief' : 'Live Coach'}</button>
    <button type="button" className="btn-secondary" aria-label={live.muted ? 'Unmute' : 'Mute'} onClick={live.toggleMute}>
      {live.muted ? <MicOff size={14} /> : <Mic size={14} />}
    </button>
    <button type="button" className="btn-secondary" aria-label={live.screen ? 'Stop sharing' : 'Share screen'}
      disabled={live.screenPending} onClick={() => void live.toggleScreen()}>
      {live.screen ? <MonitorOff size={14} /> : <Monitor size={14} />}
    </button>
    <button type="button" className="btn-secondary" aria-label="End Live" onClick={() => live.stop()}><PhoneOff size={14} /></button>
  </aside>;
}
