import React, { useState, useEffect, useRef } from 'react';
import { Check, Save } from 'lucide-react';

interface MistakeNoteBoxProps {
  initialNote: string;
  onSaveNote: (note: string) => void;
}

export default function MistakeNoteBox({
  initialNote,
  onSaveNote,
}: MistakeNoteBoxProps) {
  const [note, setNote] = useState(initialNote || '');
  const [isSaved, setIsSaved] = useState(true);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setNote(initialNote || '');
  }, [initialNote]);

  function handleChange(val: string) {
    setNote(val);
    setIsSaved(false);

    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }

    timerRef.current = window.setTimeout(() => {
      onSaveNote(val);
      setIsSaved(true);
    }, 800);
  }

  function handleManualSave() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    onSaveNote(note);
    setIsSaved(true);
  }

  return (
    <div
      className="panel-card p-6 border transition-colors"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 mb-4" style={{ borderColor: 'var(--ca-border)' }}>
        <div>
          <h3 className="text-sm font-medium text-primary">
            Notes
          </h3>
          <p className="text-xs text-muted mt-1">
            Boundary conditions and edge cases to remember.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isSaved ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted">
              <Check size={14} strokeWidth={1.5} className="text-emerald-500" />
              Saved
            </span>
          ) : (
            <span className="text-xs text-muted">
              Saving…
            </span>
          )}
          <button
            type="button"
            onClick={handleManualSave}
            className="btn-secondary h-8 px-3 text-xs font-medium gap-1.5"
          >
            <Save size={14} strokeWidth={1.5} />
            Save
          </button>
        </div>
      </div>

      <textarea
        rows={6}
        value={note}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Note boundary invariants, pitfalls, or pointer update rules…"
        className="w-full rounded-lg border p-3 text-xs leading-relaxed outline-hidden focus:ring-2 focus:ring-black/15 dark:focus:ring-white/15 transition-colors resize-y"
        style={{
          borderColor: 'var(--ca-border)',
          background: 'var(--ca-surface-muted)',
          color: 'var(--ca-text)',
        }}
      />
    </div>
  );
}
