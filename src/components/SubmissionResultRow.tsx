import { AlertTriangle, CheckCircle2, Clock, Cpu, History, XCircle } from 'lucide-react';
import type { SubmissionRecord } from '../types';

export function SubmissionResultRow({ submission }: { submission: SubmissionRecord }) {
  const isAccepted = submission.outcome === 'accepted';
  const isTle = submission.outcome === 'tle';
  const isWa = submission.outcome === 'wrong_answer';

  return (
    <div
      className="flex flex-col gap-2 rounded-xl border p-3 text-xs transition-colors"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isAccepted ? (
            <span className="flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 size={14} strokeWidth={1.5} />
              Accepted
            </span>
          ) : isTle ? (
            <span className="flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
              <AlertTriangle size={14} strokeWidth={1.5} />
              Time Limit Exceeded
            </span>
          ) : isWa ? (
            <span className="flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <XCircle size={14} strokeWidth={1.5} />
              Wrong Answer
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <XCircle size={14} strokeWidth={1.5} />
              Runtime Error
            </span>
          )}

          <span className="tag-pill">
            {submission.language}
          </span>
        </div>

        <time className="font-mono text-xs text-muted tabular-nums" dateTime={submission.timestamp}>
          {new Date(submission.timestamp).toLocaleDateString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </time>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
        {submission.runtimeMs !== undefined && (
          <span className="flex items-center gap-1 font-mono tabular-nums">
            <Clock size={14} strokeWidth={1.5} className="text-muted" />
            {submission.runtimeMs} ms
          </span>
        )}
        {submission.memoryMb !== undefined && (
          <span className="flex items-center gap-1 font-mono tabular-nums">
            <Cpu size={14} strokeWidth={1.5} className="text-muted" />
            {submission.memoryMb} MB
          </span>
        )}
        {submission.source && (
          <span className="tag-pill">
            {submission.source === 'onlinecompiler' ? 'OnlineCompiler' : submission.source === 'judge' ? 'Judge' : submission.source}
          </span>
        )}
      </div>
    </div>
  );
}

export function SubmissionsEmptyState({
  problemTitle,
  markedSolvedLocally,
}: {
  problemTitle: string;
  markedSolvedLocally: boolean;
}) {
  return (
    <div className="workspace-tab-empty-card">
      <div className="workspace-empty-icon"><History size={18} strokeWidth={1.5} /></div>
      <h2 className="mt-3 text-sm font-medium text-primary">No verified submissions yet</h2>
      <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted">
        Submission records for <strong className="font-medium text-primary">{problemTitle}</strong> appear here after running against the execution engine.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-xs font-medium text-muted">
        {['Verdict', 'Language', 'Runtime (ms)', 'Memory (MB)', 'Submitted date'].map((field) => (
          <span key={field} className="tag-pill">
            {field}
          </span>
        ))}
      </div>
      {markedSolvedLocally && (
        <p className="mt-4 rounded-lg border px-3 py-2 text-xs text-muted" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
          Local progress note: marked solved in this browser without an execution-verified submission.
        </p>
      )}
    </div>
  );
}
