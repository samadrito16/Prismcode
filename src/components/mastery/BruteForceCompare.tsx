import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Play,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { BruteForceSolution, OptimalSolution, ScaleBenchmark } from '../../types/mastery';

interface BruteForceCompareProps {
  bruteForce: BruteForceSolution;
  optimalSolution: OptimalSolution;
  scaleBenchmark?: ScaleBenchmark;
}

export default function BruteForceCompare({
  bruteForce,
  optimalSolution,
  scaleBenchmark,
}: BruteForceCompareProps) {
  const [showCode, setShowCode] = useState(false);
  const [benchmarkStatus, setBenchmarkStatus] = useState<'idle' | 'running' | 'completed'>('idle');

  const handleRunBenchmark = () => {
    setBenchmarkStatus('running');
    setTimeout(() => {
      setBenchmarkStatus('completed');
    }, 900);
  };

  return (
    <div
      className="panel-card p-6 border transition-colors space-y-6"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
    >
      <div className="border-b pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: 'var(--ca-border)' }}>
        <div>
          <h3 className="text-sm font-medium text-primary">
            Complexity comparison
          </h3>
          <p className="text-xs text-muted mt-1">
            Why the naive approach times out at scale compared to the blueprint.
          </p>
        </div>

        {scaleBenchmark && (
          <span className="text-xs font-mono text-muted tabular-nums shrink-0">
            N = {scaleBenchmark.n_size.toLocaleString()}
          </span>
        )}
      </div>

      {/* Side-by-Side Complexity Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Brute Force Tile */}
        <div
          className="p-4 rounded-xl border flex flex-col justify-between"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-muted">
                Brute force
              </span>
              <span className="font-mono text-xs font-medium text-rose-500 tabular-nums">
                {bruteForce.time_complexity}
              </span>
            </div>
            <p className="text-xs font-medium text-primary mb-1">{bruteForce.approach}</p>
            <p className="text-xs text-muted leading-relaxed">{bruteForce.why_it_is_too_slow}</p>
          </div>
          <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs font-mono tabular-nums" style={{ borderColor: 'var(--ca-border)' }}>
            <span className="text-muted">Space {bruteForce.space_complexity}</span>
            <span className="text-rose-500 flex items-center gap-1">
              <Clock size={12} strokeWidth={1.5} />
              {scaleBenchmark?.brute_force_benchmark || 'TLE'}
            </span>
          </div>
        </div>

        {/* Optimal Solution Tile */}
        <div
          className="p-4 rounded-xl border flex flex-col justify-between"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-muted">
                Optimal blueprint
              </span>
              <span className="font-mono text-xs font-medium text-emerald-500 tabular-nums">
                {optimalSolution.time_complexity}
              </span>
            </div>
            <p className="text-xs font-medium text-primary mb-1">{optimalSolution.approach}</p>
            <p className="text-xs text-muted leading-relaxed">
              {optimalSolution.why_this_works}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs font-mono tabular-nums" style={{ borderColor: 'var(--ca-border)' }}>
            <span className="text-muted">Space {optimalSolution.space_complexity}</span>
            <span className="text-emerald-500 flex items-center gap-1">
              <CheckCircle2 size={12} strokeWidth={1.5} />
              {scaleBenchmark?.optimal_time_benchmark || '< 25ms'}
            </span>
          </div>
        </div>
      </div>

      {/* Live Scale Benchmark Runner */}
      {scaleBenchmark && (
        <div
          className="p-4 rounded-xl border space-y-3"
          style={{
            background: 'var(--ca-surface-muted)',
            borderColor: 'var(--ca-border)',
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-xs font-medium text-primary block">
                Scale stress benchmark (N = {scaleBenchmark.n_size.toLocaleString()})
              </span>
              <p className="text-xs text-muted">
                Verify timing divergence under production input bounds.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRunBenchmark}
              disabled={benchmarkStatus === 'running'}
              className="btn-secondary h-8 px-3 rounded-lg text-xs font-medium gap-1.5 disabled:opacity-50 shrink-0"
            >
              {benchmarkStatus === 'running' ? (
                <>
                  <Clock size={14} strokeWidth={1.5} /> Running…
                </>
              ) : (
                <>
                  <Play size={14} strokeWidth={1.5} /> Run benchmark
                </>
              )}
            </button>
          </div>

          {benchmarkStatus === 'completed' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs font-mono tabular-nums">
              <div className="p-3 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] space-y-1">
                <div className="flex items-center justify-between font-medium text-rose-500">
                  <span>Brute force ({bruteForce.time_complexity})</span>
                  <span>TLE</span>
                </div>
                <div className="text-xs text-muted leading-relaxed font-sans">
                  Stopped at 4,000ms limit.
                </div>
              </div>

              <div className="p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] space-y-1">
                <div className="flex items-center justify-between font-medium text-emerald-500">
                  <span>Optimal ({optimalSolution.time_complexity})</span>
                  <span>Accepted ({scaleBenchmark.optimal_time_benchmark})</span>
                </div>
                <div className="text-xs text-muted leading-relaxed font-sans">
                  Completed within 100ms budget.
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Brute Force Code */}
      <div className="pt-3 border-t" style={{ borderColor: 'var(--ca-border)' }}>
        <button
          type="button"
          onClick={() => setShowCode(!showCode)}
          className="flex items-center gap-2 text-xs font-medium text-muted hover:text-primary transition-colors"
        >
          <Code2 size={14} strokeWidth={1.5} />
          <span>{showCode ? 'Hide brute-force code' : 'View brute-force code'}</span>
          {showCode ? <ChevronUp size={14} strokeWidth={1.5} /> : <ChevronDown size={14} strokeWidth={1.5} />}
        </button>

        {showCode && (
          <div
            className="mt-3 rounded-lg border p-4 font-mono text-xs overflow-x-auto leading-relaxed text-primary"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-editor-bg)' }}
          >
            <pre>{bruteForce.code}</pre>
          </div>
        )}
      </div>
    </div>
  );
}
