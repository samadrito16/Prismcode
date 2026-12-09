import { useEffect } from 'react';
import { Award, FileCode2, Wrench, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ReviewScenario } from '../../types/review';

interface ReferenceFixModalProps {
  open: boolean;
  scenario: ReviewScenario;
  onClose: () => void;
  onJumpToLine: (filename: string, line: number) => void;
  onApplyReferenceFix: () => void;
}

const MODAL_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];

export default function ReferenceFixModal({
  open,
  scenario,
  onClose,
  onJumpToLine,
  onApplyReferenceFix,
}: ReferenceFixModalProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reference-fix-title"
          >
            <motion.button
              type="button"
              aria-label="Close reference fix dialog"
              onClick={onClose}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.16, ease: MODAL_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.12, ease: MODAL_EASE } }}
              className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.18, ease: MODAL_EASE } }}
              exit={{ opacity: 0, scale: 0.96, y: 4, transition: { duration: 0.14, ease: MODAL_EASE } }}
              className="apple-glass-sheet relative z-10 flex max-h-[min(82vh,680px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
              style={{ borderColor: 'var(--ca-border-strong)' }}
            >
              {/* Header */}
              <div
                className="flex items-center justify-between gap-3 border-b px-5 py-3.5"
                style={{ borderColor: 'var(--ca-border)' }}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-lg border"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 12%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 26%, transparent)',
                      color: 'var(--ca-accent-solid)',
                    }}
                  >
                    <Award size={16} strokeWidth={1.5} />
                  </div>
                  <div>
                    <h2 id="reference-fix-title" className="text-sm font-medium text-primary">
                      Staff Engineer Reference Fix
                    </h2>
                    <p className="text-xs text-muted">
                      Root-cause breakdown &amp; canonical multi-file patch
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close reference fix"
                  className="apple-press flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-primary"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
                <div
                  className="rounded-xl border p-4 text-xs leading-6 text-primary whitespace-pre-wrap"
                  style={{
                    borderColor: 'var(--ca-border)',
                    background: 'var(--ca-surface-muted)',
                  }}
                >
                  {scenario.reference_review}
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-medium text-muted">
                    Root causes addressed ({scenario.planted_bugs.length})
                  </h3>
                  <div className="space-y-2">
                    {scenario.planted_bugs.map((bug) => (
                      <div
                        key={bug.bug_id}
                        className="rounded-xl border p-3.5 text-xs space-y-1.5"
                        style={{
                          borderColor: 'var(--ca-border)',
                          background: 'var(--ca-surface-muted)',
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-primary">{bug.title}</span>
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToLine(bug.file, bug.line_range[0]);
                              onClose();
                            }}
                            title={`Jump to ${bug.file} line ${bug.line_range[0]}`}
                            className="apple-press inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs tabular-nums transition-colors hover:border-[var(--ca-accent-solid)]"
                            style={{
                              borderColor: 'var(--ca-border)',
                              background: 'var(--ca-surface)',
                              color: 'var(--ca-accent-solid)',
                            }}
                          >
                            <FileCode2 size={12} strokeWidth={1.5} />
                            <span>
                              {bug.file}:L{bug.line_range[0]}
                              {bug.line_range[1] !== bug.line_range[0] ? `-L${bug.line_range[1]}` : ''}
                            </span>
                          </button>
                        </div>
                        <p className="text-xs text-secondary leading-relaxed">{bug.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div
                className="flex flex-wrap items-center justify-end gap-2.5 border-t px-5 py-3"
                style={{ borderColor: 'var(--ca-border)' }}
              >
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary apple-press h-8 px-3 text-xs font-medium"
                >
                  Close
                </button>
                {scenario.testSuite?.solutionFiles && (
                  <button
                    type="button"
                    onClick={onApplyReferenceFix}
                    className="btn-primary apple-press h-8 px-3.5 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Wrench size={13} strokeWidth={1.5} />
                    <span>Apply Patch to Editor</span>
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
