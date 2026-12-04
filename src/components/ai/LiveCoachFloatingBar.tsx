import { Mic, MicOff, Monitor, MonitorOff, PhoneOff } from 'lucide-react';
import { useAi } from '../../context/AiContext';

export function LiveCoachFloatingBar() {
  const { liveCoach: live } = useAi();
  if (live.open || live.phase !== 'ready' || live.locked) return null;
  return (
    <aside
      aria-label="Active Live Coach"
      className="apple-glass-pill fixed bottom-5 right-4 z-[55] flex items-center gap-1 rounded-full p-1.5"
    >
      <button
        type="button"
        onClick={live.reopen}
        className="apple-press inline-flex h-8 items-center gap-2 rounded-full px-3 text-xs font-semibold text-primary transition-colors hover:bg-[var(--ca-surface-muted)]"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
        <span>{live.debrief ? 'Live Debrief' : 'Live Coach'}</span>
        {live.thinking && <span role="status" className="text-muted">Thinking…</span>}
      </button>

      <button
        type="button"
        aria-label={live.muted ? 'Unmute' : 'Mute'}
        title={live.muted ? 'Unmute' : 'Mute'}
        onClick={live.toggleMute}
        className={`apple-press inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
          live.muted
            ? 'bg-rose-500/15 text-rose-500'
            : 'text-secondary hover:bg-[var(--ca-surface-muted)] hover:text-primary'
        }`}
      >
        {live.muted ? <MicOff size={14} /> : <Mic size={14} />}
      </button>

      <button
        type="button"
        aria-label={live.screen ? 'Stop sharing' : 'Share screen'}
        title={live.screen ? 'Stop sharing' : 'Share screen'}
        disabled={live.screenPending}
        onClick={() => void live.toggleScreen()}
        className={`apple-press inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors disabled:opacity-45 ${
          live.screen
            ? 'bg-[var(--ca-surface-muted)] text-primary'
            : 'text-secondary hover:bg-[var(--ca-surface-muted)] hover:text-primary'
        }`}
      >
        {live.screen ? <MonitorOff size={14} /> : <Monitor size={14} />}
      </button>

      <button
        type="button"
        aria-label="End Live"
        title="End Live"
        onClick={() => live.stop()}
        className="apple-press inline-flex h-8 w-8 items-center justify-center rounded-full text-rose-500 transition-colors hover:bg-rose-500/15"
      >
        <PhoneOff size={14} />
      </button>
    </aside>
  );
}
