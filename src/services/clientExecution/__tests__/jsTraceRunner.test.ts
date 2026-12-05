// @vitest-environment node
import { expect, test } from 'vitest';
import { prepareJsTrace } from '../jsTraceInstrument';
import { executeTraceProgram } from '../jsTraceRuntime';
import { decorateTraceStep, structureOf } from '../../../components/scrubber/traceStructures';
import type { ExecutionTraceResult, TraceRequestOptions } from '../../../types/scrubber';

async function record(options: TraceRequestOptions, limit = 400) {
  const original = { log: console.log, info: console.info, warn: console.warn, error: console.error };
  const { code, args, argsName, runtimeName, rootName } = await prepareJsTrace(options);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  let stopped: ExecutionTraceResult | undefined;
  try {
    const run = new AsyncFunction(runtimeName, rootName, argsName, '"use strict";\n' + code);
    const result = await executeTraceProgram((runtime, root) => run(runtime, root, args),
      options.code, limit, partial => { stopped = partial; });
    return stopped ?? result;
  } finally {
    Object.assign(console, original);
  }
}

test('captures loop bindings, nested calls, mutable arrays, pointers and return values', async () => {
  const result = await record({
    language: 'javascript', functionNameHint: 'solve', input: 'nums = [4,9], target = 5',
    code: [
      'const increment = n => ({ value: n + 1 });',
      'function solve(nums, target) {',
      '  for (let i = 0; i < nums.length; i++) {',
      '    nums[i] = increment(nums[i]).value;',
      '    if (nums[i] === target) console.log(i);',
      '  }',
      '  return nums;',
      '}',
    ].join('\n'),
  });
  expect(result, result.error ?? '').toMatchObject({ success: true, truncated: false, finalResult: { type: 'ref' } });
  expect(result.steps).toContainEqual(expect.objectContaining({ event: 'call', line: 1, funcName: 'increment',
    callStack: expect.arrayContaining([expect.objectContaining({ funcName: 'solve', line: 4 })]) }));
  const changed = result.steps.map((step, i) => decorateTraceStep(step, result.steps[i - 1]))
    .find(step => step.line === 5 && step.pointers.some(pointer => pointer.name === 'i' && pointer.index === 0));
  expect(changed?.changedHeapIds).toContain(changed?.variables.nums.refId);
  expect(result.steps[result.steps.length - 1]).toMatchObject({ event: 'return', line: 7, stdout: '0\n',
    returnValue: { preview: '[5, 10]' } });
});

test('maps TypeScript code back to the original source and captures recursion and exceptions', async () => {
  const code = [
    'interface Input { n: number }',
    '',
    'export function solve(n: number): number {',
    '  if (n < 0) throw new Error("negative");',
    '  if (n < 2) return n;',
    '  return solve(n - 1) + solve(n - 2);',
    '}',
  ].join('\n');
  const result = await record({ code, language: 'typescript', input: '[4]' });
  expect(result, result.error ?? '').toMatchObject({ success: true, finalResult: { value: 3 } });
  expect(result.steps.filter(step => step.event === 'call').every(step => step.line === 3)).toBe(true);
  const calls = result.steps.filter(step => step.event === 'call');
  expect(calls.some(step => step.callStack.filter(frame => frame.funcName === 'solve').length >= 3)).toBe(true);
  const failure = await record({ code, language: 'typescript', input: '[-1]' });
  expect(failure).toMatchObject({ success: false, error: expect.stringContaining('negative') });
  expect(failure.steps[failure.steps.length - 1]).toMatchObject({ event: 'exception', line: 4 });
});

test('records class methods, desugared TypeScript and structural heap objects', async () => {
  const trace = await record({ language: 'typescript', functionNameHint: 'solve', code: [
    'enum State { Active = 1 }',
    'class Solution {',
    '  solve() {',
    '    const matrix = [[1, 2], [3, 4]];',
    '    const head: {val: number; next: object | null} = {val: 7, next: null};',
    '    head.next = head;',
    '    const tree = {val: 2, left: {val: 1, left: null, right: null}, right: null};',
    '    const adjacency = new Map([["a", ["b"]], ["b", []]]);',
    '    const visited = new Set(["a"]);',
    '    return State.Active;',
    '  }',
    '}',
  ].join('\n') });
  expect(trace, trace.error ?? '').toMatchObject({ success: true, finalResult: { value: 1 } });
  const step = trace.steps[trace.steps.length - 1];
  const heapFor = (name: string) => step.heap[step.variables[name].refId!];
  expect(structureOf(heapFor('matrix'), step.heap)).toBe('matrix');
  expect(structureOf(heapFor('head'), step.heap)).toBe('linked_list');
  expect(structureOf(heapFor('tree'), step.heap)).toBe('binary_tree');
  expect(structureOf(heapFor('adjacency'), step.heap)).toBe('graph');
  expect(heapFor('head').fields?.next.refId).toBe(heapFor('head').id);
  expect(heapFor('visited').type).toBe('set');
});

test('interrupts empty loops at the step budget and retains the recorded frames', async () => {
  const trace = await record({ code: 'function solve() { while (true); }', language: 'javascript' }, 400);
  expect(trace).toMatchObject({ success: true, truncated: true, totalSteps: 400 });
  expect(trace.steps[399]).toMatchObject({ event: 'line', line: 1 });
});

test('does not evaluate test input and reports invalid source', async () => {
  const trace = await record({ code: 'function solve(a) { return a; }', input: 'a = doSomething()' });
  expect(trace.finalResult?.value).toBe('doSomething()');
  await expect(prepareJsTrace({ language: 'javascript', code: 'function {' })).rejects.toThrow(/Unexpected token/);
});
