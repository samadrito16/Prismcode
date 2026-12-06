import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import type { IntuitionSnapshot, ProblemEditorial } from '../types';
import { VisualMemoryHeap } from './scrubber/VisualMemoryHeap';
import type { TraceStep } from '../types/scrubber';

export default function IntuitionWalkthrough({ editorial, problemId }: {
  editorial: ProblemEditorial;
  problemId: string;
}) {
  const walkthrough = editorial.intuitionWalkthrough;
  const [approach, setApproach] = useState<'bruteForce' | 'optimal'>('bruteForce');
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    setApproach('bruteForce');
    setStepIndex(0);
  }, [problemId]);

  const current = walkthrough?.[approach];
  const snapshot = current?.steps[stepIndex];
  const trace = useMemo(() => snapshot ? toTraceStep(snapshot, stepIndex) : null, [snapshot, stepIndex]);

  if (!walkthrough || !current || !snapshot || !trace) return null;

  const switchApproach = (next: 'bruteForce' | 'optimal') => {
    setApproach(next);
    setStepIndex(0);
  };

  return (
    <section className="workspace-editorial-card space-y-3" aria-label="Brute Force to Optimal Walkthrough">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-muted" />
          <h3 className="text-xs font-medium text-primary">Brute Force → Optimal Walkthrough</h3>
        </div>
        <div className="flex gap-1 rounded-lg bg-[var(--ca-surface-muted)] p-1" role="group" aria-label="Choose an approach">
          <button type="button" onClick={() => switchApproach('bruteForce')} aria-pressed={approach === 'bruteForce'}
            className={`rounded-md px-2.5 py-1.5 text-xs ${approach === 'bruteForce' ? 'bg-[var(--ca-surface)] text-primary' : 'text-muted'}`}>
            Brute force
          </button>
          <button type="button" onClick={() => switchApproach('optimal')} aria-pressed={approach === 'optimal'}
            className={`rounded-md px-2.5 py-1.5 text-xs ${approach === 'optimal' ? 'bg-[var(--ca-surface)] text-primary' : 'text-muted'}`}>
            Optimal
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
        <span className="tag-pill">{current.timeComplexity}</span>
        <span className="tag-pill">Space {current.spaceComplexity}</span>
        <span className="text-muted">{current.title}</span>
      </div>
      <p className="text-xs leading-5 text-secondary">{current.summary}</p>

      <div className="rounded-xl border p-3" style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface-muted)' }}>
        <VisualMemoryHeap currentStep={trace} />
        <p className="mt-3 text-xs leading-5 text-secondary" aria-live="polite">{snapshot.explanation}</p>
      </div>

      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setStepIndex(index => Math.max(0, index - 1))} disabled={stepIndex === 0}
          className="btn-secondary inline-flex items-center gap-1.5 py-1.5 px-2.5 text-xs disabled:opacity-50">
          <ArrowLeft size={13} /> Previous
        </button>
        <input aria-label="Walkthrough step" type="range" min={0} max={current.steps.length - 1} value={stepIndex}
          onChange={event => setStepIndex(Number(event.target.value))} className="min-w-24 flex-1 accent-[var(--ca-accent-solid)]" />
        <span className="font-mono text-xs text-muted tabular-nums">{stepIndex + 1} / {current.steps.length}</span>
        <button type="button" onClick={() => setStepIndex(index => Math.min(current.steps.length - 1, index + 1))}
          disabled={stepIndex === current.steps.length - 1} className="btn-secondary inline-flex items-center gap-1.5 py-1.5 px-2.5 text-xs disabled:opacity-50">
          Next <ArrowRight size={13} />
        </button>
      </div>
    </section>
  );
}

function toTraceStep(snapshot: IntuitionSnapshot, stepIndex: number): TraceStep {
  const heapId = 'walkthrough-input';
  const pointers = Object.entries(snapshot.pointers ?? {}).map(([name, index]) => ({ name, index, targetHeapId: heapId }));
  const variables = Object.fromEntries(Object.entries(snapshot.variables ?? {}).map(([name, value]) => [name, {
    type: value === null ? 'null' : typeof value,
    value,
  }]));

  return {
    stepNumber: stepIndex + 1,
    line: stepIndex + 1,
    event: 'line',
    funcName: 'walkthrough',
    callStack: [],
    variables,
    heap: { [heapId]: {
      id: heapId,
      type: 'list',
      length: snapshot.values.length,
      items: snapshot.values.map(value => ({ type: value === null ? 'null' : typeof value, value })),
    } },
    pointers,
    stdout: '',
    changedHeapIds: [heapId],
    changedVariables: Object.keys(variables),
  };
}
