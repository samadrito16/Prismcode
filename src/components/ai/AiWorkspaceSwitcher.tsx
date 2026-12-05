import { Mic } from 'lucide-react';
import type { DrawerLaunch } from '../../context/AiContext';

type Mode = DrawerLaunch['mode'] | 'live';

export function AiWorkspaceSwitcher({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div className="apple-segmented grid-cols-3 w-full" aria-label="AI workspace mode" role="group">
      <button type="button" aria-pressed={mode === 'concept'} className="apple-segmented-btn"
        onClick={() => onChange('concept')}>Ask</button>
      <button type="button" aria-pressed={mode === 'site_help'} className="apple-segmented-btn"
        onClick={() => onChange('site_help')}>Guide</button>
      <button type="button" aria-pressed={mode === 'live'} className="apple-segmented-btn"
        title="Live voice & screen coach (Alt+Shift+L)" onClick={() => onChange('live')}>
        <Mic size={12} strokeWidth={1.75} aria-hidden="true" />
        <span>Live</span>
        <kbd aria-hidden="true" className="ca-kbd ml-0.5 hidden sm:inline text-[10px] opacity-75">⌥⇧L</kbd>
      </button>
    </div>
  );
}
