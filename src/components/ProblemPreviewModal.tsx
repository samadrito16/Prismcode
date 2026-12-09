import { useEffect } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Folder,
  StickyNote,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DifficultyBadge } from '../pages/Dashboard';
import ProblemExamples from './ProblemExamples';
import type { Problem, ProblemCollection, ProblemNote } from '../types';

const DRAWER_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

interface ProblemPreviewModalProps {
  problem: Problem;
  solved: boolean;
  bookmarked: boolean;
  note?: ProblemNote;
  collections: ProblemCollection[];
  currentIndex: number;
  totalCount: number;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onToggleBookmark: () => void;
  onClose: () => void;
}

export default function ProblemPreviewModal({
  problem,
  solved,
  bookmarked,
  note,
  collections,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onToggleBookmark,
  onClose,
}: ProblemPreviewModalProps) {
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft' && onPrev) {
        onPrev();
      } else if (event.key === 'ArrowRight' && onNext) {
        onNext();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose, onPrev, onNext]);

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className="problem-preview-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`Preview ${problem.title}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16, ease: DRAWER_EASE }}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <motion.div
          className="problem-preview-drawer apple-glass-sheet"
          data-lenis-prevent
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.24, ease: DRAWER_EASE }}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor: 'var(--ca-border)' }}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <DifficultyBadge difficulty={problem.difficulty}/>
                {solved && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    <Check size={12} strokeWidth={1.75} /> Solved
                  </span>
                )}
                {problem.acceptance && problem.acceptance !== '—' && problem.acceptance !== '0%' && (
                  <span className="text-xs font-medium text-muted tabular-nums font-mono">{problem.acceptance} acceptance</span>
                )}
                <span className="text-xs text-muted tabular-nums font-mono">· {currentIndex + 1} of {totalCount}</span>
              </div>
              <h3 className="mt-2 font-display text-xl font-medium tracking-tight text-primary">{problem.title}</h3>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <div className="workspace-pager" aria-label="Browse filtered problems">
                <button
                  type="button"
                  onClick={() => onPrev?.()}
                  disabled={!onPrev}
                  className="workspace-pager-button apple-press"
                  aria-label="Previous problem in list"
                  title="Previous problem (←)"
                >
                  <ChevronLeft size={14}/>
                </button>
                <button
                  type="button"
                  onClick={() => onNext?.()}
                  disabled={!onNext}
                  className="workspace-pager-button apple-press"
                  aria-label="Next problem in list"
                  title="Next problem (→)"
                >
                  <ChevronRight size={14}/>
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="workspace-icon-button apple-press"
                aria-label="Close preview"
                title="Close (Esc)"
              >
                <X size={15}/>
              </button>
            </div>
          </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Topics & Collections */}
          <div className="flex flex-wrap items-center gap-1.5">
            {problem.topics.map((topic) => (
              <span key={topic} className="tag-pill">{topic}</span>
            ))}
            {collections.map((col) => (
              <span
                key={col.id}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium"
                style={{ background: 'color-mix(in srgb, var(--ca-accent-solid) 13%, var(--ca-surface))', color: 'var(--ca-accent-solid)' }}
              >
                <Folder size={11}/> {col.name}
              </span>
            ))}
          </div>

          <div>
            <p className="text-xs font-medium text-muted">Problem statement</p>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-primary">{problem.description}</p>
          </div>

          {note?.content.trim() && (
            <div className="rounded-xl border p-4" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
              <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                <StickyNote size={14} strokeWidth={1.5} className="text-muted" /> Your private note
              </div>
              <p className="mt-1.5 whitespace-pre-line text-xs leading-5 text-secondary">{note.content}</p>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted">Examples</p>
            <ProblemExamples examples={problem.examples} headingTag="p" showSampleLabel={false}/>
          </div>

          <div>
            <p className="text-xs font-medium text-muted">Constraints</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-5 text-muted">
              {problem.constraints.map((constraint) => (
                <li key={constraint}>{constraint}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t px-5 py-3" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleBookmark}
              aria-pressed={bookmarked}
              className={`study-action-btn apple-press h-9 px-3 ${bookmarked ? 'study-action-btn-bookmark' : ''}`}
            >
              <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'}/>
              <span>{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
            </button>
          </div>
          <Link to={`/workspace/${problem.id}`} onClick={onClose} className="btn-primary apple-press py-2 text-xs">
            Open in Workspace <ArrowRight size={14}/>
          </Link>
        </div>
        </motion.div>
      </motion.div>
    </MotionConfig>
  );
}
