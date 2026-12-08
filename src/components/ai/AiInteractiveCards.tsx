import { Check, FlaskConical, Gauge, GitCompare, Play, RotateCcw, Terminal } from 'lucide-react';
import type {
  AiComplexityComparison,
  AiCounterexampleInsight,
  AiStructuredInsights,
  AiTraceMarker,
} from '../../services/aiService';

interface InteractiveCardsProps {
  insights?: AiStructuredInsights;
  verifiedCode?: string | null;
  sourceCode?: string;
  canApplyCode?: boolean;
  canUndoCode?: boolean;
  language?: string;
  onLoadCounterexample?: (input: string, expected: string, runTrace?: boolean) => void;
  onJumpToTraceStep?: (stepIndex: number | undefined, line: number) => void;
  onApplyCode?: (code: string) => void;
  onUndoCode?: () => void;
}

function estimateScaleRatio(bigO: string): number {
  const normalized = bigO.toLowerCase().replace(/\s+/g, '');
  if (normalized.includes('2^n') || normalized.includes('n!')) return 96;
  if (normalized.includes('n^2') || normalized.includes('n²') || normalized.includes('n*m')) return 80;
  if (normalized.includes('nlogn')) return 44;
  if (normalized.includes('o(n)') || normalized.includes('o(v+e)')) return 26;
  if (normalized.includes('log')) return 14;
  return 10;
}

function buildCompactDiffLines(before: string, after: string) {
  const oldLines = before.split(/\r?\n/);
  const newLines = after.split(/\r?\n/);
  let start = 0;
  while (start < Math.min(oldLines.length, newLines.length) && oldLines[start] === newLines[start]) start++;
  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (oldEnd > start && newEnd > start && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  return {
    removed: oldLines.slice(start, oldEnd).slice(0, 6),
    added: newLines.slice(start, newEnd).slice(0, 6),
    startLine: start + 1,
  };
}

export function CounterexampleCard({
  counterexample,
  language,
  onLoadCounterexample,
}: {
  counterexample: AiCounterexampleInsight;
  language?: string;
  onLoadCounterexample?: (input: string, expected: string, runTrace?: boolean) => void;
}) {
  return (
    <div className="ai-insight-card overflow-hidden" data-testid="ai-counterexample-card">
      <div className="ai-insight-card-header">
        <div className="flex items-center gap-2 text-xs font-medium text-primary">
          <FlaskConical size={14} strokeWidth={1.5} className="text-muted" />
          <span>Verified counterexample</span>
        </div>
        {counterexample.verified && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-500">
            <Check size={11} strokeWidth={2} /> Sandbox
          </span>
        )}
      </div>

      <div className="space-y-3 p-3 text-xs">
        <div className="space-y-1">
          <span className="text-xs font-medium text-muted">Minimal failing input</span>
          <pre className="overflow-x-auto rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 font-mono text-xs text-primary">
            {counterexample.input}
          </pre>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2">
            <p className="text-xs font-medium text-emerald-500">Expected</p>
            <p className="mt-1 break-all font-mono text-xs text-primary">{counterexample.expected}</p>
          </div>
          <div className="rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2">
            <p className="text-xs font-medium text-rose-500">Your output</p>
            <p className="mt-1 break-all font-mono text-xs text-primary">{counterexample.actual}</p>
          </div>
        </div>

        {Boolean(counterexample.dryRunRows?.length) && (
          <div className="overflow-x-auto rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--ca-border)] text-muted">
                  <th className="px-2.5 py-1.5 font-medium">Step</th>
                  <th className="px-2.5 py-1.5 font-medium">State</th>
                </tr>
              </thead>
              <tbody>
                {counterexample.dryRunRows?.map((row, index) => (
                  <tr key={index} className="border-b border-[var(--ca-border)] last:border-b-0">
                    <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-secondary">{row.step}</td>
                    <td className="px-2.5 py-1.5 font-mono text-primary">
                      <span>{row.state}</span>
                      {row.note && <span className="ml-2 font-sans text-muted">{row.note}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {onLoadCounterexample && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              className="ai-action-chip"
              onClick={() => onLoadCounterexample(counterexample.input, counterexample.expected, false)}
            >
              <Play size={12} strokeWidth={1.75} className="text-muted" />
              <span>Load test case</span>
            </button>
            {language === 'python' && (
              <button
                type="button"
                className="ai-action-chip"
                onClick={() => onLoadCounterexample(counterexample.input, counterexample.expected, true)}
              >
                <Terminal size={12} strokeWidth={1.75} className="text-muted" />
                <span>Trace this input</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function TraceJumpCard({
  markers,
  onJumpToTraceStep,
}: {
  markers: AiTraceMarker[];
  onJumpToTraceStep: (stepIndex: number | undefined, line: number) => void;
}) {
  if (!markers.length) return null;
  return (
    <div className="ai-insight-card p-3 space-y-2" data-testid="ai-trace-jump-card">
      <div className="flex items-center gap-2 text-xs font-medium text-secondary">
        <Terminal size={14} strokeWidth={1.5} className="text-muted" />
        <span>Jump to execution point</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {markers.map((marker, index) => (
          <button
            key={`${marker.line}-${marker.stepIndex ?? index}`}
            type="button"
            className="ai-action-chip font-mono tabular-nums"
            onClick={() => onJumpToTraceStep(marker.stepIndex, marker.line)}
          >
            <span>{marker.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ComplexityScaleCard({ comparison }: { comparison: AiComplexityComparison }) {
  const firstRatio = estimateScaleRatio(comparison.userBigO);
  const secondRatio = estimateScaleRatio(comparison.targetBigO);
  return (
    <div className="ai-insight-card p-3 space-y-2.5" data-testid="ai-complexity-card">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-2 font-medium text-secondary">
          <Gauge size={14} strokeWidth={1.5} className="text-muted" />
          <span>Complexity scaling</span>
        </span>
        <span className="font-mono text-xs text-muted tabular-nums">N = 10⁴ benchmark</span>
      </div>
      <div className="space-y-2 text-xs">
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span className="text-secondary">{comparison.userBigO}</span>
            <span className="text-muted">Baseline</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--ca-surface-muted)]">
            <div className="h-full rounded-full bg-amber-500/80" style={{ width: `${firstRatio}%` }} />
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span className="text-primary font-medium">{comparison.targetBigO}</span>
            <span className="text-emerald-500">Target</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--ca-surface-muted)]">
            <div className="h-full rounded-full bg-emerald-500/80" style={{ width: `${secondRatio}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function InlineDiffCard({
  sourceCode,
  verifiedCode,
  canApplyCode,
  canUndoCode,
  onApplyCode,
  onUndoCode,
}: {
  sourceCode: string;
  verifiedCode: string;
  canApplyCode: boolean;
  canUndoCode?: boolean;
  onApplyCode?: (code: string) => void;
  onUndoCode?: () => void;
}) {
  const diff = buildCompactDiffLines(sourceCode, verifiedCode);
  if (!diff.removed.length && !diff.added.length) return null;

  return (
    <div className="ai-insight-card overflow-hidden" data-testid="ai-inline-diff-card">
      <div className="ai-insight-card-header">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-primary">
          <GitCompare size={14} strokeWidth={1.5} className="text-muted" />
          <span>Verified minimal diff · Line {diff.startLine}</span>
        </span>
        <div className="flex items-center gap-1.5">
          {canUndoCode && onUndoCode && (
            <button type="button" className="ai-action-chip h-7 px-2.5" onClick={onUndoCode}>
              <RotateCcw size={12} strokeWidth={1.5} />
              <span>Undo</span>
            </button>
          )}
          {canApplyCode && onApplyCode && (
            <button
              type="button"
              className="apple-press inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium"
              style={{ background: 'var(--ca-accent-solid)', color: 'var(--ca-accent-text)' }}
              onClick={() => onApplyCode(verifiedCode)}
            >
              <Check size={12} strokeWidth={2} />
              <span>Apply fix</span>
            </button>
          )}
        </div>
      </div>
      <pre className="overflow-x-auto p-2.5 font-mono text-xs leading-5">
        {diff.removed.map((line, i) => (
          <div key={`r-${i}`} className="ai-diff-line-del rounded px-2">- {line}</div>
        ))}
        {diff.added.map((line, i) => (
          <div key={`a-${i}`} className="ai-diff-line-add rounded px-2">+ {line}</div>
        ))}
      </pre>
    </div>
  );
}

export function AiInteractiveCards({
  insights,
  verifiedCode,
  sourceCode,
  canApplyCode,
  canUndoCode,
  language,
  onLoadCounterexample,
  onJumpToTraceStep,
  onApplyCode,
  onUndoCode,
}: InteractiveCardsProps) {
  if (!insights && !verifiedCode) return null;
  return (
    <div className="space-y-2.5 pt-1">
      {insights?.counterexample && (
        <CounterexampleCard
          counterexample={insights.counterexample}
          language={language}
          onLoadCounterexample={onLoadCounterexample}
        />
      )}
      {insights?.traceMarkers?.length && onJumpToTraceStep ? (
        <TraceJumpCard markers={insights.traceMarkers} onJumpToTraceStep={onJumpToTraceStep} />
      ) : null}
      {insights?.complexityComparison && (
        <ComplexityScaleCard comparison={insights.complexityComparison} />
      )}
      {verifiedCode && sourceCode !== undefined && (
        <InlineDiffCard
          sourceCode={sourceCode}
          verifiedCode={verifiedCode}
          canApplyCode={Boolean(canApplyCode)}
          canUndoCode={canUndoCode}
          onApplyCode={onApplyCode}
          onUndoCode={onUndoCode}
        />
      )}
    </div>
  );
}
