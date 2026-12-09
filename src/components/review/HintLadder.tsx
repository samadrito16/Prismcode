import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileCode2,
  Lightbulb,
  Lock,
} from 'lucide-react';
import { PlantedBug } from '../../types/review';

interface HintLadderProps {
  plantedBugs: PlantedBug[];
  hintsUsed: Record<string, number>;
  onUseHint: (bugId: string, level: number) => void;
  onJumpToFile?: (filename: string, line: number) => void;
}

export default function HintLadder({
  plantedBugs,
  hintsUsed,
  onUseHint,
  onJumpToFile,
}: HintLadderProps) {
  const [expandedBugId, setExpandedBugId] = useState<string | null>(() =>
    plantedBugs.length === 1 ? plantedBugs[0].bug_id : null,
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20">
          <Lightbulb size={14} strokeWidth={1.5} />
        </div>
        <div>
          <h4 className="text-xs font-medium text-primary">Progressive Investigation Hints</h4>
          <p className="text-xs text-muted">
            Unlock hints step by step without spoiling the root cause.
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {plantedBugs.map((bug, index) => {
          const currentLevel = hintsUsed[bug.bug_id] || 0;
          const isExpanded = expandedBugId === bug.bug_id;

          return (
            <div
              key={bug.bug_id}
              className="rounded-xl border p-3.5 space-y-3 transition-colors"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedBugId(isExpanded ? null : bug.bug_id)}
                  aria-expanded={isExpanded}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-muted border border-[var(--ca-border)] tabular-nums shrink-0">
                    Flaw #{index + 1}
                  </span>
                  <span className="truncate text-xs font-medium text-primary">
                    {bug.type}
                  </span>
                  {currentLevel > 0 && (
                    <span className="font-mono text-[11px] text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 tabular-nums shrink-0">
                      {currentLevel}/3
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onJumpToFile ? (
                    <button
                      type="button"
                      onClick={() => onJumpToFile(bug.file, 1)}
                      title={`Open ${bug.file}`}
                      className="apple-press inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] text-muted hover:text-primary hover:bg-[var(--ca-surface)]"
                    >
                      <FileCode2 size={11} strokeWidth={1.5} />
                      <span className="max-w-[110px] truncate">{bug.file}</span>
                    </button>
                  ) : (
                    <span className="font-mono text-[11px] text-muted">{bug.file}</span>
                  )}

                  <button
                    type="button"
                    onClick={() => setExpandedBugId(isExpanded ? null : bug.bug_id)}
                    aria-label={isExpanded ? `Collapse flaw ${index + 1}` : `Expand flaw ${index + 1}`}
                    className="rounded p-1 text-muted hover:text-primary"
                  >
                    {isExpanded ? <ChevronUp size={14} strokeWidth={1.5} /> : <ChevronDown size={14} strokeWidth={1.5} />}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="pt-2.5 border-t space-y-2.5" style={{ borderColor: 'var(--ca-border)' }}>
                  {/* Hint 1: Guiding Question */}
                  <div className="text-xs space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium text-muted">
                      <span>Level 1: Conceptual Scent</span>
                      {currentLevel >= 1 ? (
                        <span className="text-emerald-500">Unlocked</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUseHint(bug.bug_id, 1)}
                          className="apple-press text-amber-500 hover:underline inline-flex items-center gap-1"
                        >
                          <Lock size={12} strokeWidth={1.5} /> Unlock Hint 1
                        </button>
                      )}
                    </div>
                    {currentLevel >= 1 ? (
                      <p className="text-primary bg-[var(--ca-surface)] border border-[var(--ca-border)] p-2.5 rounded-lg leading-relaxed">
                        {bug.hint_level_1}
                      </p>
                    ) : (
                      <div className="h-8 rounded-lg bg-[var(--ca-surface)] border border-dashed border-[var(--ca-border)] flex items-center justify-center text-xs text-muted/70">
                        Locked hint
                      </div>
                    )}
                  </div>

                  {/* Hint 2: Location Pointer */}
                  <div className="text-xs space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium text-muted">
                      <span>Level 2: Scope &amp; Boundary</span>
                      {currentLevel >= 2 ? (
                        <span className="text-emerald-500">Unlocked</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUseHint(bug.bug_id, 2)}
                          className="apple-press text-amber-500 hover:underline inline-flex items-center gap-1 disabled:opacity-45"
                          disabled={currentLevel < 1}
                        >
                          <Lock size={12} strokeWidth={1.5} /> Unlock Hint 2
                        </button>
                      )}
                    </div>
                    {currentLevel >= 2 ? (
                      <p className="text-primary bg-[var(--ca-surface)] border border-[var(--ca-border)] p-2.5 rounded-lg leading-relaxed">
                        {bug.hint_level_2}
                      </p>
                    ) : (
                      <div className="h-8 rounded-lg bg-[var(--ca-surface)] border border-dashed border-[var(--ca-border)] flex items-center justify-center text-xs text-muted/70">
                        {currentLevel < 1 ? 'Unlock Level 1 first' : 'Locked hint'}
                      </div>
                    )}
                  </div>

                  {/* Hint 3: Root Cause Invariant */}
                  <div className="text-xs space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium text-muted">
                      <span>Level 3: Root Cause Mechanism</span>
                      {currentLevel >= 3 ? (
                        <span className="text-emerald-500">Unlocked</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUseHint(bug.bug_id, 3)}
                          className="apple-press text-rose-500 hover:underline inline-flex items-center gap-1 disabled:opacity-45"
                          disabled={currentLevel < 2}
                        >
                          <Lock size={12} strokeWidth={1.5} /> Reveal Root Cause
                        </button>
                      )}
                    </div>
                    {currentLevel >= 3 ? (
                      <p className="text-primary bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-lg leading-relaxed">
                        {bug.hint_level_3}
                      </p>
                    ) : (
                      <div className="h-8 rounded-lg bg-[var(--ca-surface)] border border-dashed border-[var(--ca-border)] flex items-center justify-center text-xs text-muted/70">
                        {currentLevel < 2 ? 'Unlock Level 2 first' : 'Locked hint'}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
