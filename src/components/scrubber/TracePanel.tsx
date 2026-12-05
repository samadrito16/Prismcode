import React, { useCallback, useEffect, useState } from 'react';
import { Play, Loader2, MessageSquare, Terminal, Info, RefreshCw } from 'lucide-react';
import { VisualScrubber } from './VisualScrubber';
import { VisualMemoryHeap } from './VisualMemoryHeap';
import { decorateTraceStep } from './traceStructures';
import { supportsVisualTrace } from '../../services/clientExecution/jsTraceRunner';
import { CallStackInspector } from './CallStackInspector';
import { useVisualScrubber } from '../../hooks/useVisualScrubber';
import type { ExecutionTraceResult, TraceStep } from '../../types/scrubber';

const EMPTY_STEPS: TraceStep[] = [];

interface TracePanelProps {
  language: string;
  traceResult: ExecutionTraceResult | null;
  isLoading: boolean;
  onRunTrace: (customInput?: string) => void;
  defaultInput?: string;
  replayInput?: string;
  onActiveLineChange?: (line: number | null) => void;
  onExplainTrace?: () => void;
}

export const TracePanel: React.FC<TracePanelProps> = ({
  language,
  traceResult,
  isLoading,
  onRunTrace,
  defaultInput = '',
  replayInput,
  onActiveLineChange,
  onExplainTrace,
}) => {
  const [customInput, setCustomInput] = useState<string>(defaultInput);
  const [showInputConfig, setShowInputConfig] = useState<boolean>(false);

  const [inputEdited, setInputEdited] = useState(false);
  useEffect(() => {
    setCustomInput(replayInput ?? defaultInput);
    setInputEdited(replayInput !== undefined);
    if (replayInput !== undefined) setShowInputConfig(true);
  }, [defaultInput, replayInput]);
  const steps = traceResult?.steps ?? EMPTY_STEPS;
  const supported = supportsVisualTrace(language);

  const handleStepChange = useCallback((step: TraceStep | null) => {
    if (step && typeof step.line === 'number') {
      onActiveLineChange?.(step.line);
    } else {
      onActiveLineChange?.(null);
    }
  }, [onActiveLineChange]);

  const scrubber = useVisualScrubber({
    steps,
    onStepChange: handleStepChange,
  });

  const previous = scrubber.currentIndex > 0 ? steps[scrubber.currentIndex - 1] : undefined;
  const active = scrubber.currentStep ? decorateTraceStep(scrubber.currentStep, previous) : null;
  const label = ({ python: 'Python 3', javascript: 'JavaScript', typescript: 'TypeScript' } as Record<string, string>)[language];

  return (
    <div className="space-y-4">
      <div
        className="p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--ca-surface)',
          borderColor: 'var(--ca-border)',
        }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium text-primary flex items-center gap-1.5">
              <Terminal size={16} strokeWidth={1.5} className="text-muted" />
              Visual execution scrubber
            </h3>
            {label && <span className="tag-pill">{label}</span>}
          </div>
          <p className="text-xs text-muted">
            {supported ? 'Step through pointer positions, heap changes, and call stacks.' : 'Select Python, JavaScript, or TypeScript to trace execution.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onExplainTrace && steps.length > 0 && (
            <button type="button" className="btn-secondary text-xs" disabled={isLoading} onClick={onExplainTrace}>
              <MessageSquare size={14} strokeWidth={1.5} /> Explain trace
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowInputConfig((prev) => !prev)}
            className="btn-secondary text-xs"
          >
            {showInputConfig ? 'Hide input' : 'Edit input'}
          </button>
          <button
            type="button"
            onClick={() => onRunTrace(inputEdited ? customInput : undefined)}
            disabled={isLoading || !supported}
            className="btn-primary text-xs"
          >
            {isLoading ? (
              <>
                <Loader2 size={14} strokeWidth={1.5} className="animate-spin" />
                Tracing…
              </>
            ) : (
              <>
                <Play size={14} strokeWidth={1.5} />
                Trace execution
              </>
            )}
          </button>
        </div>
      </div>

      {showInputConfig && (
        <div
          className="p-3 rounded-xl border space-y-2 text-xs"
          style={{
            backgroundColor: 'var(--ca-surface-muted)',
            borderColor: 'var(--ca-border)',
          }}
        >
          <div className="flex items-center justify-between text-muted">
            <span className="font-medium text-primary">Test case input (parameters / JSON):</span>
            <button
              type="button"
              onClick={() => { setCustomInput(defaultInput); setInputEdited(false); }}
              className="inline-flex items-center gap-1 text-xs hover:text-primary"
            >
              <RefreshCw size={12} strokeWidth={1.5} /> Reset to example
            </button>
          </div>
          <input
            type="text"
            value={customInput}
            aria-label="Test case input"
            onChange={(e) => { setCustomInput(e.target.value); setInputEdited(true); }}
            placeholder="e.g. nums = [2, 7, 11, 15], target = 9"
            className="w-full px-3 py-2 rounded-lg font-mono text-xs border text-primary focus:outline-hidden"
            style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}
          />
        </div>
      )}

      {traceResult && !traceResult.success && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs space-y-1">
          <div className="font-medium flex items-center gap-1.5">
            <Info size={16} strokeWidth={1.5} /> Trace execution encountered an issue
          </div>
          <div className="font-mono text-xs whitespace-pre-wrap">{traceResult.error}</div>
        </div>
      )}

      {traceResult?.truncated && <p role="status" className="text-xs text-amber-500">Trace stopped at its step limit.</p>}

      {steps.length > 0 && (
        <VisualScrubber
          currentIndex={scrubber.currentIndex}
          totalSteps={scrubber.totalSteps}
          currentStep={active}
          isPlaying={scrubber.isPlaying}
          playbackSpeed={scrubber.playbackSpeed}
          canStepForward={scrubber.canStepForward}
          canStepBackward={scrubber.canStepBackward}
          onStepForward={scrubber.stepForward}
          onStepBackward={scrubber.stepBackward}
          onGoToStart={scrubber.goToStart}
          onGoToEnd={scrubber.goToEnd}
          onSeek={scrubber.seek}
          onTogglePlay={scrubber.togglePlay}
          onSetPlaybackSpeed={scrubber.setPlaybackSpeed}
        />
      )}

      {active && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <VisualMemoryHeap currentStep={scrubber.currentStep} />
          </div>

          <div className="space-y-4">
            <CallStackInspector
              callStack={active.callStack}
              currentLine={active.line}
            />

            {active.stdout && (
              <div
                className="p-3 rounded-xl border space-y-1.5"
                style={{
                  backgroundColor: 'var(--ca-surface-muted)',
                  borderColor: 'var(--ca-border)',
                }}
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <Terminal size={14} strokeWidth={1.5} />
                  <span>Program output (stdout)</span>
                </div>
                <pre className="p-2.5 rounded-lg font-mono text-xs text-emerald-600 dark:text-emerald-400 whitespace-pre-wrap overflow-x-auto max-h-32 border" style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}>
                  {active.stdout}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {!traceResult && !isLoading && (
        <div
          className="p-8 rounded-2xl border text-center space-y-3"
          style={{
            backgroundColor: 'var(--ca-surface)',
            borderColor: 'var(--ca-border)',
          }}
        >
          <div
            className="w-10 h-10 rounded-lg border text-muted flex items-center justify-center mx-auto"
            style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
          >
            <Terminal size={18} strokeWidth={1.5} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h4 className="text-sm font-medium text-primary">Line-by-line execution scrubber</h4>
            <p className="text-xs text-muted leading-5">
              Select Trace execution to record step-by-step memory snapshots, pointer updates, and call frames.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
