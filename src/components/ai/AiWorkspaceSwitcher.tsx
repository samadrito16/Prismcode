import { Mic } from 'lucide-react';
import { motion } from 'motion/react';
import type { DrawerLaunch } from '../../context/AiContext';

type Mode = DrawerLaunch['mode'] | 'live';

const PILL_TRANSITION = { type: 'spring' as const, stiffness: 520, damping: 38 };

export function AiWorkspaceSwitcher({
  mode,
  onChange,
  layoutId = 'ai-workspace-pill',
}: {
  mode: Mode;
  onChange: (mode: Mode) => void;
  layoutId?: string;
}) {
  return (
    <div className="apple-segmented grid-cols-3 w-full" aria-label="AI workspace mode" role="group">
      <button
        type="button"
        aria-pressed={mode === 'concept'}
        className="apple-segmented-btn !bg-transparent !shadow-none"
        onClick={() => onChange('concept')}
      >
        {mode === 'concept' && (
          <motion.span
            layoutId={layoutId}
            transition={PILL_TRANSITION}
            aria-hidden="true"
            className="apple-segmented-pill pointer-events-none absolute inset-0 rounded-[8px]"
          />
        )}
        <span className="relative z-10">Ask</span>
      </button>

      <button
        type="button"
        aria-pressed={mode === 'site_help'}
        className="apple-segmented-btn !bg-transparent !shadow-none"
        onClick={() => onChange('site_help')}
      >
        {mode === 'site_help' && (
          <motion.span
            layoutId={layoutId}
            transition={PILL_TRANSITION}
            aria-hidden="true"
            className="apple-segmented-pill pointer-events-none absolute inset-0 rounded-[8px]"
          />
        )}
        <span className="relative z-10">Guide</span>
      </button>

      <button
        type="button"
        aria-pressed={mode === 'live'}
        className="apple-segmented-btn !bg-transparent !shadow-none"
        title="Live voice & screen coach (Alt+Shift+L)"
        onClick={() => onChange('live')}
      >
        {mode === 'live' && (
          <motion.span
            layoutId={layoutId}
            transition={PILL_TRANSITION}
            aria-hidden="true"
            className="apple-segmented-pill pointer-events-none absolute inset-0 rounded-[8px]"
          />
        )}
        <span className="relative z-10 inline-flex items-center gap-[5px]">
          <Mic size={12} strokeWidth={1.75} aria-hidden="true" />
          <span>Live</span>
          <kbd aria-hidden="true" className="ca-kbd ml-0.5 hidden sm:inline text-xs opacity-75">⌥⇧L</kbd>
        </span>
      </button>
    </div>
  );
}
