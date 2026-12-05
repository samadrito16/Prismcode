import type { HeapObject, InferredStructure, TraceStep, VariableValue } from '../../types/scrubber';

const isList = (object?: HeapObject) => object?.type === 'list' || object?.type === 'tuple';
export function structureOf(object: HeapObject, heap: TraceStep['heap']): InferredStructure | undefined {
  if (isList(object)) {
    return object.items?.length && object.items.every(item => item.refId && isList(heap[item.refId])) ? 'matrix' : 'array';
  }
  if (object.fields?.val && object.fields.left && object.fields.right) return 'binary_tree';
  if (object.fields?.val && object.fields.next) return 'linked_list';
  if (adjacencyEntries(object).length && adjacencyEntries(object).every(([, value]) => value.refId && isList(heap[value.refId]))) {
    return 'graph';
  }
}

export function adjacencyEntries(object: HeapObject): [VariableValue, VariableValue][] {
  if (object.type === 'map' || object.type === 'dict') return object.entries?.map(({ key, value }) => [key, value]) ?? [];
  if (object.type === 'object') return Object.entries(object.fields ?? {}).map(([key, value]) => [{ type: 'str', value: key }, value]);
  return [];
}

export function sameTraceValue(before: unknown, after: unknown) {
  return JSON.stringify(before) === JSON.stringify(after);
}

export function decorateTraceStep(step: TraceStep, previous?: TraceStep): TraceStep {
  const sameFrame = previous?.callStack[previous.callStack.length - 1]?.frameId === step.callStack[step.callStack.length - 1]?.frameId;
  const objects = Object.values(step.heap);
  const structures = objects.map(object => structureOf(object, step.heap));
  return {
    ...step,
    changedVariables: previous ? Object.keys(step.variables).filter(name => !sameFrame
      || !sameTraceValue(previous.variables[name], step.variables[name])) : [],
    changedHeapIds: previous ? objects.filter(object => !sameTraceValue(previous.heap[object.id], object)).map(object => object.id) : [],
    inferredStructure: structures.find(value => value && value !== 'array') ?? structures.find(value => value === 'array'),
  };
}

export function displayTraceValue(value?: VariableValue) {
  if (!value) return '—';
  if (value.refId) return value.preview || value.refId;
  if (value.type === 'str') return JSON.stringify(value.value);
  if (value.type === 'None') return 'None';
  return String(value.value);
}
