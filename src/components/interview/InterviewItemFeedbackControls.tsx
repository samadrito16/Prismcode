import { Flag, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { InterviewItemFeedback } from '../../lib/mockInterviewApi';

type Props = {
  label: string;
  feedback?: InterviewItemFeedback;
  disabled?: boolean;
  onChange: (patch: { vote?: 'up' | 'down' | null; unrealistic?: boolean }) => void;
};

export default function InterviewItemFeedbackControls({ label, feedback, disabled, onChange }: Props) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label={`${label} feedback`}>
      <span className="mr-1 text-xs text-muted">Helpful?</span>
      <button
        type="button"
        aria-label={`Thumbs up for ${label}`}
        aria-pressed={feedback?.vote === 'up'}
        disabled={disabled}
        onClick={() => onChange({ vote: feedback?.vote === 'up' ? null : 'up' })}
        className={`rounded-md p-1.5 transition-colors disabled:opacity-50 ${feedback?.vote === 'up' ? 'bg-emerald-500/15 text-emerald-400' : 'text-muted hover:bg-[var(--ca-surface-muted)] hover:text-primary'}`}
      >
        <ThumbsUp size={14} />
      </button>
      <button
        type="button"
        aria-label={`Thumbs down for ${label}`}
        aria-pressed={feedback?.vote === 'down'}
        disabled={disabled}
        onClick={() => onChange({ vote: feedback?.vote === 'down' ? null : 'down' })}
        className={`rounded-md p-1.5 transition-colors disabled:opacity-50 ${feedback?.vote === 'down' ? 'bg-rose-500/15 text-rose-400' : 'text-muted hover:bg-[var(--ca-surface-muted)] hover:text-primary'}`}
      >
        <ThumbsDown size={14} />
      </button>
      <button
        type="button"
        aria-label={`${feedback?.unrealistic ? 'Unflag unrealistic' : 'Flag as unrealistic'}: ${label}`}
        aria-pressed={feedback?.unrealistic ?? false}
        disabled={disabled}
        onClick={() => onChange({ unrealistic: !(feedback?.unrealistic ?? false) })}
        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors disabled:opacity-50 ${feedback?.unrealistic ? 'bg-amber-500/15 text-amber-300' : 'text-muted hover:bg-[var(--ca-surface-muted)] hover:text-primary'}`}
      >
        <Flag size={13} />
        {feedback?.unrealistic ? 'Flagged unrealistic' : 'This felt unrealistic'}
      </button>
    </div>
  );
}
