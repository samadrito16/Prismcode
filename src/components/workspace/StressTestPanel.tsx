import { Activity, Beaker, Loader2 } from 'lucide-react';
import type { ComplexityProfile, Counterexample, ScalePoint, StressReport } from '../../../backend/src/shared/stressTester/types';

interface StressTestPanelProps {
  report: StressReport | null;
  profile: ComplexityProfile | null;
  busy: 'stress' | 'profile' | null;
  error: string;
  canDebug: boolean;
  canRun: boolean;
  onStress: () => void;
  onProfile: () => void;
  onSave: (failure: Counterexample) => void;
  onDebug: (failure: Counterexample) => void;
}

const number = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 3 });
function ScalingCurve({ points }: { points: ScalePoint[] }) {
  if (!points.length) return null;
  const width = 575, height = 220, left = 62, right = 25, top = 20, bottom = 46;
  const maxX = Math.max(...points.map(point => point.size));
  const maxY = Math.max(0.00001, ...points.map(point => point.runtimeMs)) * 1.06;
  const x = (n: number) => left + n / maxX * (width - left - right);
  const y = (ms: number) => height - bottom - ms / maxY * (height - top - bottom);
  const marks = [0, 0.25, 0.5, 0.75, 1].map(fraction => maxY * fraction);
  const hasSteps = points.some(row => row.operations !== undefined);
  return <div className="space-y-2">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Measured runtime in milliseconds by input size"
      className="w-full max-w-3xl text-primary">
      {marks.map(ms => <g key={ms}>
        <line x1={left} x2={width - right} y1={y(ms)} y2={y(ms)} stroke="var(--ca-border)" />
        <text x={left - 7} y={y(ms) + 4} textAnchor="end" fontSize="11" fill="currentColor">{number.format(ms)}</text>
      </g>)}
      <text transform="translate(14 106) rotate(-90)" textAnchor="middle" fontSize="11" fill="currentColor">Runtime (ms)</text>
      <text x={(left + width - right) / 2} y={height - 6} textAnchor="middle" fontSize="11" fill="currentColor">Input size (N)</text>
      {[0, 0.25, 0.5, 0.75, 1].map(fraction => <text key={fraction} x={x(maxX * fraction)} y={height - bottom + 17}
        textAnchor="middle" fontSize="11" fill="currentColor">{number.format(Math.round(maxX * fraction))}</text>)}
      <polyline points={points.map(point => `${x(point.size)},${y(point.runtimeMs)}`).join(' ')} fill="none"
        stroke="var(--ca-accent-solid)" strokeWidth="2.5" />
      {points.map(point => <circle key={point.size} cx={x(point.size)} cy={y(point.runtimeMs)} r="4" fill="var(--ca-accent-solid)">
        <title>{`N = ${point.size}, ${number.format(point.runtimeMs)} ms`}</title>
      </circle>)}
    </svg>
    <details>
      <summary className="cursor-pointer text-muted">Measurements</summary>
      <table className="mt-2 w-full max-w-md text-left tabular-nums">
        <thead><tr><th scope="col">Input size</th><th scope="col">Runtime (ms)</th>
          {hasSteps && <th scope="col">Trace steps</th>}</tr></thead>
        <tbody>{points.map(point => <tr key={point.size}>
          <td>{point.size}</td><td>{number.format(point.runtimeMs)}</td>
          {hasSteps && <td>{point.operations ?? '—'}</td>}
        </tr>)}</tbody>
      </table>
    </details>
  </div>;
}

function OutputDifference({ value, other }: { value: string; other: string }) {
  let start = 0, end = 0;
  const limit = Math.min(value.length, other.length);
  while (start < limit && value[start] === other[start]) start++;
  while (end < limit - start && value[value.length - 1 - end] === other[other.length - 1 - end]) end++;
  const changed = value.slice(start, value.length - end);
  return <>{value.slice(0, start)}{changed && <mark className="rounded bg-amber-500/20 px-0.5 text-inherit">{changed}</mark>}
    {end > 0 && value.slice(-end)}</>;
}

export function StressTestPanel({ report, profile, busy, error, canDebug, canRun, onStress, onProfile, onSave, onDebug }: StressTestPanelProps) {
  const failure = report?.failingCase;
  const outputClass = 'max-h-40 overflow-auto rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 font-mono whitespace-pre-wrap break-all';
  return <section aria-label="Stress & Complexity" className="space-y-4 text-xs">
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn-primary text-xs" disabled={Boolean(busy) || !canRun} onClick={onStress}>
        {busy === 'stress' ? <Loader2 size={15} className="animate-spin" /> : <Beaker size={15} />}
        {busy === 'stress' ? 'Finding counterexample…' : 'Find Counterexample'}
      </button>
      <button type="button" className="btn-secondary text-xs" disabled={Boolean(busy) || !canRun} onClick={onProfile}>
        {busy === 'profile' ? <Loader2 size={15} className="animate-spin" /> : <Activity size={15} />}
        {busy === 'profile' ? 'Measuring scaling…' : 'Measure Scaling (O(N))'}
      </button>
    </div>
    {error && <p role="alert" className="text-rose-500">{error}</p>}
    {!report && !profile && !busy && !error && (
      <p className="text-muted">Compare your solution against a reference on generated inputs, or measure how its runtime grows.</p>
    )}
    {report && <section aria-label="Counterexample results" className="space-y-3">
      <p role="status" className="text-muted">{report.casesTested} cases compared
        {report.shrinkChecks > 0 && ` · ${report.shrinkChecks} reductions tested`} · {report.elapsedMs} ms</p>
      {failure ? <>
        <h3 className="text-sm font-medium text-primary">Smallest failing input found</h3>
        <pre aria-label="Failing input" className={outputClass}>{failure.input}</pre>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1"><h4 className="font-medium text-primary">Expected output</h4>
            <pre className={outputClass}><OutputDifference value={failure.expected} other={failure.actual} /></pre></div>
          <div className="space-y-1"><h4 className="font-medium text-primary">Your output</h4>
            <pre className={outputClass + ' text-rose-500'}><OutputDifference value={failure.actual} other={failure.expected} /></pre></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary text-xs" onClick={() => onSave(failure)}>Save to Custom Cases</button>
          {canDebug && <button type="button" className="btn-secondary text-xs" onClick={() => onDebug(failure)}>Debug in Scrubber</button>}
        </div>
      </> : <h3 className="text-sm font-medium text-primary">No difference found in these cases</h3>}
    </section>}
    {profile && <section aria-label="Scaling results" className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div><span className="text-muted">Estimated growth </span><strong>{profile.estimate?.complexity ?? 'Inconclusive'}</strong></div>
        {profile.targetComplexity && <div><span className="text-muted">Reference target </span><strong>{profile.targetComplexity}</strong></div>}
      </div>
      {profile.estimate && <p className="text-muted">Fit from {profile.estimate.basis === 'operations' ? 'trace steps' : 'observed runtime'}
        {profile.estimate.lowConfidence && ' · Low confidence'} · R² {profile.estimate.rSquared.toFixed(2)}</p>}
      <ScalingCurve points={profile.points} />
    </section>}
  </section>;
}
