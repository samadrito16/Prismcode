import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface FocusGuardBannerProps {
  tabSwitches: number;
  onDismiss: () => void;
}

export default function FocusGuardBanner({
  tabSwitches,
  onDismiss,
}: FocusGuardBannerProps) {
  if (tabSwitches <= 0) return null;

  const isLastWarning = tabSwitches === 3;

  return (
    <div
      className={`w-full border-b px-4 py-2.5 text-xs flex items-center justify-between select-none ${
        isLastWarning
          ? 'bg-rose-500/15 border-rose-500/30 text-rose-400 font-medium'
          : 'bg-amber-500/10 border-amber-500/25 text-amber-500'
      }`}
    >
      <div className="flex items-center gap-2">
        <AlertTriangle size={16} strokeWidth={1.5} className="shrink-0" />
        <span>
          <span className="font-medium">Proctoring alert:</span> Tab switch <span className="font-medium tabular-nums">{tabSwitches} of 4</span> detected. In live technical interviews, switching screens is monitored. Switching tabs 4 times automatically submits your interview.
        </span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="p-1 rounded-lg hover:bg-white/10 transition-colors shrink-0 ml-2"
        aria-label="Dismiss alert"
      >
        <X size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
}
