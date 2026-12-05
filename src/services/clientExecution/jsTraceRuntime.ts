import type { ExecutionTraceResult, HeapObject, PointerMarker, StackFrame, TraceStep, VariableValue } from '../../types/scrubber';

type Frame = StackFrame;
type ReadScope = () => [string, () => unknown][];
type Program = (runtime: ReturnType<typeof createRuntime>, root: Frame) => Promise<unknown>;

export async function executeTraceProgram(
  program: Program, code: string, limit: number, stop: (result: ExecutionTraceResult) => void,
  makeRuntime = createRuntime,
): Promise<ExecutionTraceResult> {
  const started = performance.now();
  const steps: TraceStep[] = [];
  let output = '';
  const safeString = (value: unknown) => {
    try { return String(value).slice(0, 400); } catch { return '<unavailable>'; }
  };
  const log = (...values: unknown[]) => {
    const line = values.map(value => {
      try { return JSON.stringify(value)?.slice(0, 400) ?? safeString(value); }
      catch { return safeString(value); }
    }).join(' ');
    output = (output + line + '\n').slice(-2000);
  };
  console.log = console.info = console.warn = console.error = log;
  const result = (success: boolean, truncated: boolean, error?: string, finalResult?: VariableValue): ExecutionTraceResult => ({
    success, truncated, error, finalResult, steps, totalSteps: steps.length, code,
    runtimeMs: Math.round(performance.now() - started),
  });
  const runtime = makeRuntime(steps, () => output, safeString, limit, () => {
    stop(result(true, true));
    throw new Error('Trace reached its step limit.');
  });
  const root = runtime.enter(undefined, '<main>', 1);
  try {
    const returned = await program(runtime, root);
    const finalResult = runtime.captureResult(returned);
    return result(true, false, undefined, finalResult);
  } catch (error) {
    const message = safeString(error);
    runtime.uncaught(root, error);
    return result(false, false, message);
  }
}

function createRuntime(
  steps: TraceStep[], getOutput: () => string, safeString: (value: unknown) => string,
  limit: number, truncate: () => never,
) {
  const ids = new WeakMap<object, string>();
  const stack: Frame[] = [];
  let nextHeap = 1, nextFrame = 1;
  let lastError: unknown;
  let lastContext: { frame: Frame; read: ReadScope; line: number; stack: Frame[] } | undefined;
  const listTypes = new Set(['list', 'tuple']);
  const pointerNames = new Set(['i', 'j', 'left', 'right', 'low', 'high', 'mid', 'slow', 'fast', 'start', 'end', 'idx', 'index', 'ptr', 'row', 'col']);
  const enter = (_parent: Frame | undefined, funcName: string, line: number) => {
    const frame = { frameId: String(nextFrame++), funcName, line };
    stack.push(frame);
    return frame;
  };
  const leave = (frame: Frame) => {
    const index = stack.lastIndexOf(frame);
    if (index !== -1) stack.splice(index, 1);
  };
  function snapshot() {
    const heap: Record<string, HeapObject> = Object.create(null);
    const references = new Map<string, VariableValue>();
    let objectCount = 0;
    const capture = (value: unknown, depth = 0): VariableValue => {
      if (value === null) return { type: 'null', value: null };
      if (typeof value === 'string') return { type: 'str', value: value.slice(0, 300) };
      if (typeof value === 'number' || typeof value === 'boolean') return { type: typeof value, value };
      if (typeof value === 'function') return { type: 'function', value: value.name || '<anonymous>' };
      if (typeof value !== 'object') return { type: typeof value, value: safeString(value) };
      let id = ids.get(value);
      if (!id) { id = 'h' + nextHeap++; ids.set(value, id); }
      const ref = { type: 'ref', refId: id, preview: id };
      const existing = references.get(id);
      if (existing) return { ...existing };
      if (depth > 12 || objectCount >= 90) return ref;
      references.set(id, ref);
      objectCount++;
      const nested = (item: unknown) => capture(item, depth + 1);
      const record: HeapObject = { id, type: 'object' };
      heap[id] = record;
      try {
        if (Array.isArray(value)) {
          record.type = 'list';
          record.length = value.length;
          record.items = Array.from({ length: Math.min(40, value.length) }, (_, index) =>
            nested(Object.getOwnPropertyDescriptor(value, String(index))?.value));
          ref.preview = '[' + record.items.slice(0, 8).map(item => item.preview ?? safeString(item.value)).join(', ')
            + (record.length > 8 ? ', …' : '') + ']';
        } else if (value instanceof Map) {
          record.type = 'map';
          record.size = value.size;
          record.entries = [];
          for (const [key, item] of Map.prototype.entries.call(value)) {
            if (record.entries.length === 40) break;
            record.entries.push({ key: nested(key), value: nested(item) });
          }
        } else if (value instanceof Set) {
          record.type = 'set';
          record.size = value.size;
          record.items = [];
          for (const item of Set.prototype.values.call(value)) {
            if (record.items.length === 40) break;
            record.items.push(nested(item));
          }
        } else {
          const fields: Record<string, VariableValue> = Object.create(null);
          for (const key of Object.keys(value).slice(0, 40)) {
            const descriptor = Object.getOwnPropertyDescriptor(value, key);
            fields[key] = descriptor && 'value' in descriptor ? nested(descriptor.value) : { type: 'accessor', value: '<accessor>' };
          }
          record.fields = fields;
        }
      } catch {
        record.fields = { unavailable: { type: 'unknown', value: '<unavailable>' } };
      }
      return ref;
    };
    return { capture, heap };
  }
  function line(frame: Frame, number: number, read: ReadScope) {
    frame.line = number;
    const index = stack.indexOf(frame);
    const callStack = (index < 0 ? [...stack, frame] : stack.slice(0, index + 1)).map(item => ({ ...item }));
    lastContext = { frame, read, line: number, stack: callStack };
    return callStack;
  }
  function step(frame: Frame, number: number, event: TraceStep['event'], read: ReadScope, returned?: unknown) {
    if (steps.length >= limit) truncate();
    record(frame, number, event, read, line(frame, number, read), returned);
  }
  function record(frame: Frame, line: number, event: TraceStep['event'], read: ReadScope, callStack: StackFrame[], returned?: unknown) {
    const { capture, heap } = snapshot();
    const variables: Record<string, VariableValue> = Object.create(null);
    for (const [name, getter] of read().slice(-80)) {
      try { variables[name] = capture(getter()); } catch { /* A lexical binding may be in its temporal dead zone. */ }
    }
    const returnValue = event === 'return' ? capture(returned) : undefined;
    const pointers: PointerMarker[] = [];
    for (const object of Object.values(heap)) {
      if (!listTypes.has(object.type)) continue;
      for (const [name, marker] of Object.entries(variables)) {
        if (pointerNames.has(name.toLowerCase()) && Number.isInteger(marker.value)
          && marker.value >= 0 && marker.value < (object.length ?? 0)) {
          pointers.push({ name, index: marker.value, targetHeapId: object.id });
        }
      }
    }
    steps.push({ stepNumber: steps.length + 1, line, event, funcName: frame.funcName,
      callStack, variables, heap, pointers, stdout: getOutput(), returnValue,
      exception: event === 'exception' ? safeString(returned) : undefined });
    if (steps.length >= limit) truncate();
  }
  return {
    enter, leave, line, step,
    value(frame: Frame, line: number, event: TraceStep['event'], read: ReadScope, value: unknown) {
      if (event === 'exception') lastError = value;
      step(frame, line, event, read, value);
      return value;
    },
    captureResult(value: unknown) { return snapshot().capture(value); },
    uncaught(root: Frame, error: unknown) {
      if (steps[steps.length - 1]?.event === 'exception' && Object.is(error, lastError)) return;
      if (steps.length >= limit) return;
      const context = lastContext ?? { frame: root, line: 1, read: () => [], stack: [root] };
      record(context.frame, context.line, 'exception', context.read, context.stack, error);
    },
  };
}

export function traceRuntimeSource() {
  return { factory: createRuntime.toString(), execute: executeTraceProgram.toString() };
}
