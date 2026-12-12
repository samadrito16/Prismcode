import type { InterviewPracticeSignal } from '../../types/interview';

interface InterviewPracticeSignalsPanelProps {
  enabled?: boolean;
  signals?: InterviewPracticeSignal[];
}

function timeLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString();
}

export default function InterviewPracticeSignalsPanel({ enabled, signals }: InterviewPracticeSignalsPanelProps) {
  if (enabled === undefined) return null;

  return (
    <section className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 lg:p-8" aria-labelledby="practice-signals-heading">
      <div className="mb-4">
        <h2 id="practice-signals-heading" className="text-lg font-semibold text-primary">Speech timing practice signals</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Session-relative observations from speech timing and captions. They can reflect normal differences in how people speak and are not evidence of misconduct or a score.
        </p>
      </div>
      {!enabled ? (
        <p className="text-sm text-secondary">You did not enable these observations for this session.</p>
      ) : signals?.length ? (
        <div className="space-y-4">
          {signals.map((signal, index) => (
            <article key={`${signal.type}-${index}`} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4">
              <h3 className="text-sm font-semibold text-primary">{signal.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-secondary">{signal.summary}</p>
              <p className="mt-2 text-xs text-muted">Rule used: {signal.threshold}</p>
              {'medianLatencyMs' in signal ? (
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                  <div><dt className="text-muted">Median response time</dt><dd className="font-medium text-primary">{Math.round(signal.medianLatencyMs)} ms</dd></div>
                  <div><dt className="text-muted">Median deviation</dt><dd className="font-medium text-primary">{Math.round(signal.medianAbsoluteDeviationMs)} ms</dd></div>
                  <div><dt className="text-muted">Total range</dt><dd className="font-medium text-primary">{Math.round(signal.rangeMs)} ms</dd></div>
                </dl>
              ) : (
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                  <div><dt className="text-muted">Measure</dt><dd className="font-medium text-primary">{signal.metric === 'words_per_minute' ? 'Words per minute' : 'Pause share'}</dd></div>
                  <div><dt className="text-muted">First three answers</dt><dd className="font-medium text-primary">{signal.metric === 'pause_share' ? `${Math.round(signal.baseline * 100)}%` : Math.round(signal.baseline)}</dd></div>
                  <div><dt className="text-muted">Last three answers</dt><dd className="font-medium text-primary">{signal.metric === 'pause_share' ? `${Math.round(signal.observed * 100)}%` : Math.round(signal.observed)} · {Math.round(signal.changePercent)}% change</dd></div>
                </dl>
              )}
              <ol className="mt-3 max-h-64 space-y-2 overflow-y-auto border-t pt-3" style={{ borderColor: 'var(--ca-border)' }}>
                {signal.evidence.map((point) => (
                  <li key={`${point.answerNumber}-${point.timestamp}`} className="rounded-lg bg-[var(--ca-surface)] p-3">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                      <span>Answer {point.answerNumber}</span>
                      <span>{signal.type === 'response_timing_consistency'
                        ? `${Math.round(point.value)} ms response time`
                        : signal.metric === 'pause_share' ? `${Math.round(point.value * 100)}% pause share` : `${Math.round(point.value)} words/min`}</span>
                      <time dateTime={new Date(point.timestamp).toISOString()}>{timeLabel(point.timestamp)}</time>
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-secondary">{point.excerpt}</p>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      ) : (
        <p className="text-sm text-secondary">No observations met the listed thresholds. Too few usable answers can also mean there is not enough data to show a signal.</p>
      )}
    </section>
  );
}
