import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';

export type ConfirmDialogTone = 'danger' | 'warning' | 'primary';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  tone?: ConfirmDialogTone;
  confirmLabel?: string;
  cancelLabel?: string;
  secondaryLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  onSecondary?: () => void;
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export default function ConfirmDialog({
  open,
  title,
  description,
  tone = 'primary',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  secondaryLabel,
  onConfirm,
  onCancel,
  onSecondary,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => {
      confirmButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onCancel]);

  const iconStyle = tone === 'danger'
    ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
    : tone === 'warning'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
      : '';

  const confirmClass = tone === 'danger'
    ? 'confirm-danger apple-press inline-flex min-h-9 items-center justify-center rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-rose-700'
    : tone === 'warning'
      ? 'apple-press inline-flex min-h-9 items-center justify-center rounded-xl bg-amber-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-amber-700'
      : 'btn-primary py-2 text-xs';

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            key="confirm-dialog-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.15, ease: EASE_OUT } }}
            exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[3px] dark:bg-black/60"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) onCancel();
            }}
          >
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={descriptionId}
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: 4, scale: 0.96, transition: { duration: 0.14, ease: EASE_OUT } }}
              className="panel-card w-full max-w-md p-5 sm:p-6 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`.trim()}
                  style={
                    tone === 'primary'
                      ? {
                          backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 12%, transparent)',
                          color: 'var(--ca-accent-solid)',
                        }
                      : undefined
                  }
                  aria-hidden="true"
                >
                  {tone === 'primary' ? <Info size={18} /> : <AlertTriangle size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 id={titleId} className="font-display text-base font-semibold text-primary">
                    {title}
                  </h3>
                  <div id={descriptionId} className="mt-1.5 text-xs leading-5 text-muted">
                    {description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCancel}
                  aria-label="Close dialog"
                  className="apple-press rounded-lg p-1.5 text-muted transition-colors hover:bg-[var(--ca-surface-muted)] hover:text-primary"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                <button type="button" onClick={onCancel} className="btn-secondary py-2 text-xs">
                  {cancelLabel}
                </button>
                {secondaryLabel && onSecondary && (
                  <button
                    type="button"
                    onClick={onSecondary}
                    className="btn-secondary py-2 text-xs text-rose-600 dark:text-rose-400"
                  >
                    {secondaryLabel}
                  </button>
                )}
                <button ref={confirmButtonRef} type="button" onClick={onConfirm} className={confirmClass}>
                  {confirmLabel}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
