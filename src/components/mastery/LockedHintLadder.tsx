import React from 'react';
import { Key, Lock, Unlock } from 'lucide-react';

interface LockedHintLadderProps {
  hints: string[];
  hintsUnlocked: number;
  onUnlockHint: () => void;
}

export default function LockedHintLadder({
  hints,
  hintsUnlocked,
  onUnlockHint,
}: LockedHintLadderProps) {
  if (!hints || hints.length === 0) return null;

  return (
    <div
      className="panel-card p-6 border transition-colors"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 mb-4" style={{ borderColor: 'var(--ca-border)' }}>
        <div>
          <h3 className="text-sm font-medium text-primary">
            Progressive hints
          </h3>
          <p className="text-xs text-muted mt-1">
            Unlock hints one step at a time.
          </p>
        </div>

        <div className="text-xs font-mono text-muted tabular-nums">
          {hintsUnlocked} / {hints.length} unlocked
        </div>
      </div>

      <div className="space-y-3">
        {hints.map((hint, idx) => {
          const isUnlocked = idx < hintsUnlocked;
          const isNextToUnlock = idx === hintsUnlocked;

          if (isUnlocked) {
            return (
              <div
                key={idx}
                className="p-4 rounded-lg border text-xs text-primary space-y-1.5"
                style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
              >
                <div className="flex items-center gap-2 font-medium text-primary">
                  <Unlock size={14} strokeWidth={1.5} className="text-muted" />
                  <span>Hint {idx + 1}</span>
                </div>
                <p className="text-secondary leading-relaxed pl-6">{hint}</p>
              </div>
            );
          }

          if (isNextToUnlock) {
            return (
              <div
                key={idx}
                className="p-4 rounded-lg border border-dashed flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--ca-border)' }}
              >
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Lock size={14} strokeWidth={1.5} />
                  <span>Hint {idx + 1}</span>
                </div>
                <button
                  type="button"
                  onClick={onUnlockHint}
                  className="btn-secondary h-8 px-3 text-xs font-medium gap-1.5"
                >
                  <Key size={14} strokeWidth={1.5} />
                  Unlock hint
                </button>
              </div>
            );
          }

          return (
            <div
              key={idx}
              className="p-3 rounded-lg border text-xs text-muted flex items-center gap-2 opacity-60"
              style={{ borderColor: 'var(--ca-border)' }}
            >
              <Lock size={14} strokeWidth={1.5} />
              <span>Hint {idx + 1}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
