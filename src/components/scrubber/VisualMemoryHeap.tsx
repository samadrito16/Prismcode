import React from 'react';
import { Layers, Database, ArrowDown, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DataStructureCanvas } from './DataStructureCanvas';
import { displayTraceValue as renderValueString, sameTraceValue, structureOf } from './traceStructures';
import type { TraceStep } from '../../types/scrubber';

interface VisualMemoryHeapProps {
  currentStep: TraceStep | null;
  previousStep?: TraceStep;
}

const POINTER_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  i: { bg: 'bg-indigo-500/20', text: 'text-indigo-400', border: 'border-indigo-500/50' },
  j: { bg: 'bg-purple-500/20', text: 'text-purple-400', border: 'border-purple-500/50' },
  left: { bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/50' },
  right: { bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/50' },
  low: { bg: 'bg-teal-500/20', text: 'text-teal-400', border: 'border-teal-500/50' },
  high: { bg: 'bg-rose-500/20', text: 'text-rose-400', border: 'border-rose-500/50' },
  mid: { bg: 'bg-cyan-500/20', text: 'text-cyan-400', border: 'border-cyan-500/50' },
  slow: { bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/50' },
  fast: { bg: 'bg-fuchsia-500/20', text: 'text-fuchsia-400', border: 'border-fuchsia-500/50' },
};

function getPointerStyle(name: string) {
  const lower = name.toLowerCase();
  return (
    POINTER_COLORS[lower] || {
      bg: 'bg-neutral-500/20',
      text: 'text-neutral-300',
      border: 'border-neutral-500/40',
    }
  );
}

export const VisualMemoryHeap: React.FC<VisualMemoryHeapProps> = ({ currentStep, previousStep }) => {
  if (!currentStep) {
    return (
      <div className="p-4 text-center text-xs text-muted">
        No state available for the current execution step.
      </div>
    );
  }

  const { variables, heap, pointers, returnValue, exception, changedHeapIds, changedVariables } = currentStep;

  const localVars = Object.entries(variables);

  const heapObjects = Object.values(heap || {});
  const namedRoots = new Set([...Object.values(variables).map(value => value.refId), returnValue?.refId]);
  const nestedNodes = new Set<string>();
  for (const object of heapObjects) {
    const structure = structureOf(object, heap);
    const links = structure === 'binary_tree' ? ['left', 'right'] : structure === 'linked_list' ? ['next'] : [];
    for (const link of links) {
      const id = object.fields?.[link]?.refId;
      if (id && id !== object.id) nestedNodes.add(id);
    }
  }

  // Group pointers by heap object and index
  const pointersByHeapIndex: Record<string, Record<number, string[]>> = {};
  for (const ptr of pointers || []) {
    if (!pointersByHeapIndex[ptr.targetHeapId]) {
      pointersByHeapIndex[ptr.targetHeapId] = {};
    }
    if (!pointersByHeapIndex[ptr.targetHeapId][ptr.index]) {
      pointersByHeapIndex[ptr.targetHeapId][ptr.index] = [];
    }
    pointersByHeapIndex[ptr.targetHeapId][ptr.index].push(ptr.name);
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Return Value Callout */}
      {returnValue && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span className="font-semibold text-emerald-300">Return Value:</span>
          </div>
          <code className="font-mono text-sm px-2.5 py-1 rounded-sm bg-black/40 border border-emerald-500/20 text-emerald-300">
            {renderValueString(returnValue)}
          </code>
        </div>
      )}

      {/* Exception Banner */}
      {exception && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-rose-400">
          <AlertTriangle size={16} className="shrink-0" />
          <div className="font-mono text-xs">
            <strong className="text-rose-300">Runtime Exception:</strong> {exception}
          </div>
        </div>
      )}

      {heapObjects.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <Database size={14} strokeWidth={1.5} className="text-muted" />
            <span>Heap objects &amp; data structures ({heapObjects.length})</span>
          </div>

          <div className="space-y-3">
            {heapObjects.map((obj) => {
              const refVarNames = Object.entries(variables)
                .filter(([_, v]) => v.refId === obj.id)
                .map(([name]) => name);
              const label = refVarNames.length > 0 ? refVarNames.join(', ') : obj.id;

              const previous = previousStep?.heap[obj.id];
              const changed = changedHeapIds?.includes(obj.id);
              const structure = structureOf(obj, heap);
              const border = changed ? 'ring-1 ring-amber-400' : '';

              if (structure && structure !== 'array' && (namedRoots.has(obj.id) || !nestedNodes.has(obj.id))) {
                return <section key={obj.id} className={'p-3 rounded-xl border border-[var(--ca-border)] space-y-2 ' + border}>
                  <div className="font-mono font-medium">{label}{changed && <span className="ml-2 text-amber-500">Changed</span>}</div>
                  <DataStructureCanvas object={obj} step={currentStep} previous={previousStep} />
                </section>;
              }

              if (obj.type === 'list' || obj.type === 'tuple' || obj.type === 'set') {
                const items = obj.items || [];
                const objPointers = pointersByHeapIndex[obj.id] || {};

                return (
                  <div
                    key={obj.id}
                    className={'p-3 rounded-xl border space-y-2.5 ' + border}
                    style={{
                      backgroundColor: 'var(--ca-surface-muted)',
                      borderColor: 'var(--ca-border)',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-medium text-primary">{label}</span>
                        <span className="text-muted text-xs font-mono">
                          [{obj.type}, {obj.type === 'set' ? 'size=' + (obj.size ?? items.length) : 'len=' + obj.length}]
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto pb-1 pt-4">
                      <div className="flex items-end gap-1.5 min-w-max">
                        {items.map((item, idx) => {
                          const activePtrs = objPointers[idx] || [];
                          const changedCell = previousStep && !sameTraceValue(previous?.items?.[idx], item);

                          return (
                            <div key={idx} className="flex flex-col items-center">
                              <div className="h-6 flex items-center justify-center gap-1 mb-1">
                                {activePtrs.map((ptrName) => {
                                  const style = getPointerStyle(ptrName);
                                  return (
                                    <span
                                      key={ptrName}
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-mono font-medium border ${style.bg} ${style.text} ${style.border}`}
                                    >
                                      {ptrName}
                                      <ArrowDown size={10} strokeWidth={1.5} />
                                    </span>
                                  );
                                })}
                              </div>

                              <div
                                className={`w-12 h-12 rounded-lg flex items-center justify-center font-mono text-sm font-medium border transition-colors ${
                                  activePtrs.length > 0
                                    ? 'bg-indigo-500/15 border-indigo-500 text-primary'
                                    : 'text-primary'
                                } ${changedCell ? 'ring-2 ring-amber-400' : ''}`}
                                title={changedCell ? 'Changed cell' : undefined}
                                data-changed={changedCell || undefined}
                                style={activePtrs.length === 0 ? { borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' } : undefined}
                              >
                                {renderValueString(item)}
                              </div>

                              <span className="text-xs font-mono text-muted mt-1 tabular-nums">
                                {idx}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              }

              if (obj.type === 'dict' || obj.type === 'map' || obj.type === 'object') {
                const entries = obj.entries ?? Object.entries(obj.fields ?? {}).map(([key, value]) => ({ key: { type: 'field', value: key }, value }));
                const previousValue = (key: typeof entries[number]['key']) => obj.type === 'object'
                  ? previous?.fields?.[String(key.value)]
                  : previous?.entries?.find(entry => sameTraceValue(entry.key, key))?.value;
                return (
                  <div
                    key={obj.id}
                    className={'p-3 rounded-xl border space-y-2 ' + border}
                    style={{
                      backgroundColor: 'var(--ca-surface-muted)',
                      borderColor: 'var(--ca-border)',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-medium text-primary">{label}</span>
                        <span className="text-muted text-xs font-mono">
                          {obj.type} ({obj.size ?? entries.length})
                        </span>
                      </div>
                    </div>

                    {entries.length === 0 ? (
                      <div className="text-xs text-muted font-mono p-2">
                        Empty {obj.type}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                        {entries.map((entry, idx) => (
                          <div
                            key={idx}
                            className={'p-2 rounded-lg border flex items-center justify-between gap-2 font-mono text-xs ' +
                              (previousStep && !sameTraceValue(previousValue(entry.key), entry.value) ? 'ring-1 ring-amber-400' : '')}
                            style={{
                              backgroundColor: 'var(--ca-surface)',
                              borderColor: 'var(--ca-border)',
                            }}
                          >
                            <span className="text-secondary font-medium truncate">
                              {renderValueString(entry.key)}:
                            </span>
                            <span className="text-primary font-medium truncate">
                              {renderValueString(entry.value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              return null;
            })}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
          <Layers size={14} strokeWidth={1.5} className="text-muted" />
          <span>Local variables ({localVars.length})</span>
        </div>

        {localVars.length === 0 ? (
          <div className="text-xs text-muted font-mono p-2">
            No variables in the current scope.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {localVars.map(([varName, val]) => (
              <div
                key={varName}
                className={'p-2.5 rounded-xl border flex flex-col gap-0.5 font-mono ' +
                  (changedVariables?.includes(varName) ? 'ring-1 ring-amber-400' : '')}
                data-changed={changedVariables?.includes(varName) || undefined}
                style={{
                  backgroundColor: 'var(--ca-surface-muted)',
                  borderColor: 'var(--ca-border)',
                }}
              >
                <span className="text-xs text-muted font-medium">
                  {varName} ({val.type}){changedVariables?.includes(varName) && <span className="ml-1 text-amber-500">Changed</span>}
                </span>
                <span className="text-sm font-medium text-primary truncate">
                  {renderValueString(val)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
