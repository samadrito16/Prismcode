import { Mic, MicOff, Monitor, MonitorOff, PhoneOff } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ThinkingOrb } from 'thinking-orbs';
import { useAi } from '../../context/AiContext';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function LiveCoachFloatingBar() {
  const { liveCoach: live } = useAi();
  const visible = !live.open && live.phase === 'ready' && !live.locked;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {visible && (
          <motion.aside
            key="live-coach-floating-bar"
            aria-label="Active Live Coach"
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.18, delay: 0.04, ease: EASE_OUT },
            }}
            exit={{
              opacity: 0,
              y: 6,
              scale: 0.96,
              transition: { duration: 0.12, ease: EASE_OUT },
            }}
            className="apple-glass-pill fixed bottom-5 right-4 z-[55] flex items-center gap-1 rounded-full p-1.5"
          >
            <button
              type="button"
              onClick={live.reopen}
              className="apple-press inline-flex h-8 items-center gap-2 rounded-full px-3 text-xs font-semibold text-primary transition-colors hover:bg-[var(--ca-surface-muted)]"
            >
              {live.thinking ? (
                <ThinkingOrb state="working" size={20} theme="auto" aria-hidden="true" className="shrink-0" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              )}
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
          </motion.aside>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
