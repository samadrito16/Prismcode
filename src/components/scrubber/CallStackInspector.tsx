import React from 'react';
import { GitCommit, CornerDownRight } from 'lucide-react';
import type { StackFrame } from '../../types/scrubber';

interface CallStackInspectorProps {
  callStack: StackFrame[];
  currentLine: number;
}

export const CallStackInspector: React.FC<CallStackInspectorProps> = ({
  callStack,
  currentLine,
}) => {
  if (!callStack || callStack.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
          <GitCommit size={16} strokeWidth={1.5} className="text-muted" />
          <span>Call stack (depth: {callStack.length})</span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 font-mono">
        {callStack.map((frame, idx) => {
          const isTopFrame = idx === callStack.length - 1;
          const lineToShow = isTopFrame ? currentLine : frame.line;

          return (
            <div
              key={`${frame.frameId}_${idx}`}
              className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                isTopFrame ? 'text-primary' : 'text-muted'
              }`}
              style={{
                borderColor: isTopFrame ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
                backgroundColor: isTopFrame ? 'var(--ca-surface-muted)' : 'var(--ca-surface)',
              }}
            >
              <div className="flex items-center gap-2">
                {isTopFrame ? (
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--ca-accent-solid)' }} />
                ) : (
                  <CornerDownRight size={14} strokeWidth={1.5} className="text-muted ml-1" />
                )}
                <span className="font-medium">
                  {frame.funcName}()
                </span>
                {isTopFrame && (
                  <span className="tag-pill">
                    Active
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 text-xs tabular-nums">
                <span className="text-muted">line:</span>
                <span className="font-medium text-primary">{lineToShow}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
