import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { parseTestCaseInput } from '../src/services/execution/inputParser.js';
import { compareOutputs, parseBatchCasesOutput } from '../src/services/execution/outputNormalizer.js';
import { buildBatchExecutionSource } from '../src/services/execution/harnessBuilder.js';
import { findCatalogProblem, getEntryPoint } from '../src/data/questionCatalog.js';

const pythonBin = process.env.PRISMCODE_PYTHON || 'python';

function runJsBatch(code: string, cases: { caseNumber: number; input: string; expected: string }[], hint?: string) {
  const built = buildBatchExecutionSource('javascript', code, cases, { functionNameHint: hint });
  const proc = spawnSync(process.execPath, ['--input-type=commonjs', '-e', built.code], {
    input: built.stdin,
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  assert.equal(proc.status, 0, proc.stderr || proc.stdout);
  return parseBatchCasesOutput(proc.stdout);
}

function runPyBatch(code: string, cases: { caseNumber: number; input: string; expected: string }[], hint?: string) {
  const built = buildBatchExecutionSource('python', code, cases, { functionNameHint: hint });
  const proc = spawnSync(pythonBin, ['-c', built.code], {
    input: built.stdin,
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  assert.equal(proc.status, 0, proc.stderr || proc.stdout);
  return parseBatchCasesOutput(proc.stdout);
}

test('inputParser handles named snake_case/camelCase, quoted commas, multiline, Python literals, and raw stdin', () => {
  const named = parseTestCaseInput('intervals = [[1, 3], [6, 9]], new_interval = [2, 5]');
  assert.equal(named.isNamed, true);
  assert.equal(named.args.length, 2);
  assert.equal(named.args[1].jsonLiteral, '[2,5]');
  assert.deepEqual(named.kwargs.newInterval, [2, 5]);
  assert.deepEqual(named.kwargs.new_interval, [2, 5]);

  const quoted = parseTestCaseInput(`s = "a, b=1", t = 'x, y', flag = True, missing = None`);
  assert.equal(quoted.isNamed, true);
  assert.equal(quoted.args.length, 4);
  assert.equal(quoted.kwargs.s, 'a, b=1');
  assert.equal(quoted.kwargs.t, 'x, y');
  assert.equal(quoted.kwargs.flag, true);
  assert.equal(quoted.kwargs.missing, null);
  assert.equal(quoted.args[2].jsonLiteral, 'true');
  assert.equal(quoted.args[3].jsonLiteral, 'null');

  const multiline = parseTestCaseInput('[2, 7, 11, 15]\n9');
  assert.equal(multiline.isNamed, false);
  assert.equal(multiline.args.length, 2);
  assert.deepEqual(multiline.args[0].rawValue, [2, 7, 11, 15]);
  assert.equal(multiline.args[1].rawValue, 9);

  const rawStdin = parseTestCaseInput('5\n1 2 3 4 5');
  assert.equal(rawStdin.isRawStdinOnly, true);
  assert.equal(rawStdin.stdinLines, '5\n1 2 3 4 5');
});

test('outputNormalizer enforces strict order when orderInvariant=false and normalizes print styles', () => {
  assert.equal(compareOutputs('[0, 1]', '[1, 0]', false), false);
  assert.equal(compareOutputs('[0, 1]', '[1, 0]', true), true);
  assert.equal(compareOutputs('[1, 3, 12, 0, 0]', '[0, 1, 0, 3, 12]', false), false);

  assert.equal(compareOutputs('[1, 3, 12, 0, 0]', '1 3 12 0 0'), true);
  assert.equal(compareOutputs('[1, 3, 12, 0, 0]', '1\n3\n12\n0\n0'), true);
  assert.equal(compareOutputs('[0, 1]', '(0, 1)'), true);
  assert.equal(compareOutputs('[[1, 2], [3, 4]]', '1 2\n3 4'), true);
  assert.equal(compareOutputs('["a", "b"]', "['a', 'b']"), true);
  assert.equal(compareOutputs('"abc"', 'abc'), true);
  assert.equal(compareOutputs('"abc"', "'abc'"), true);
  assert.equal(compareOutputs('true', 'True'), true);
  assert.equal(compareOutputs('[[1.0, 2.0]]', '[[1.000001, 2]]'), true);
  assert.equal(compareOutputs('[]', ''), false);
  assert.equal(compareOutputs('[]', '[]'), true);
});

test('JavaScript harness maps snake_case test keys to camelCase params across catalog problems', () => {
  const insertProblem = findCatalogProblem('insert-interval')!;
  const insertCode = `
function insertInterval(intervals, newInterval) {
  const res = [];
  let i = 0;
  while (i < intervals.length && intervals[i][1] < newInterval[0]) res.push(intervals[i++]);
  while (i < intervals.length && intervals[i][0] <= newInterval[1]) {
    newInterval = [Math.min(newInterval[0], intervals[i][0]), Math.max(newInterval[1], intervals[i][1])];
    i++;
  }
  res.push(newInterval);
  while (i < intervals.length) res.push(intervals[i++]);
  return res;
}`;
  const out = runJsBatch(insertCode, insertProblem.testCases!, getEntryPoint(insertProblem, 'javascript'));
  for (const tc of insertProblem.testCases!) {
    const res = out.get(tc.caseNumber);
    assert.ok(res && !res.error, res?.error);
    assert.equal(compareOutputs(tc.expected, res.resultValue, Boolean(insertProblem.orderInvariant)), true);
  }
});

test('Python and JS harnesses support in-place void mutations, print-only functions, and custom 1-arg/multiline inputs', () => {
  const moveCases = [
    { caseNumber: 1, input: 'nums = [0, 1, 0, 3, 12]', expected: '[1, 3, 12, 0, 0]' },
    { caseNumber: 2, input: '[0, 0, 5]', expected: '[5, 0, 0]' },
  ];

  const pyInPlace = `
def move_zeroes(nums):
    w = 0
    for i in range(len(nums)):
        if nums[i] != 0:
            nums[w], nums[i] = nums[i], nums[w]
            w += 1
`;
  const pyOut = runPyBatch(pyInPlace, moveCases, 'move_zeroes');
  for (const tc of moveCases) {
    assert.equal(compareOutputs(tc.expected, pyOut.get(tc.caseNumber)?.resultValue), true);
  }

  const jsInPlace = `
function moveZeroes(nums) {
  let w = 0;
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] !== 0) {
      [nums[w], nums[i]] = [nums[i], nums[w]];
      w++;
    }
  }
}`;
  const jsOut = runJsBatch(jsInPlace, moveCases, 'moveZeroes');
  for (const tc of moveCases) {
    assert.equal(compareOutputs(tc.expected, jsOut.get(tc.caseNumber)?.resultValue), true);
  }

  const printOnlyCases = [
    { caseNumber: 1, input: '[2, 7, 11, 15]\n9', expected: '[0, 1]' },
    { caseNumber: 2, input: '[3, 2, 4]\n6', expected: '[1, 2]' },
  ];
  const pyPrintFn = `
def helper_ignore(x):
    return x

def two_sum(nums, target):
    seen = {}
    for i, n in enumerate(nums):
        if target - n in seen:
            print(f"{seen[target - n]} {i}")
            return
        seen[n] = i
`;
  const pyPrintOut = runPyBatch(pyPrintFn, printOnlyCases, 'two_sum');
  for (const tc of printOnlyCases) {
    assert.equal(compareOutputs(tc.expected, pyPrintOut.get(tc.caseNumber)?.resultValue), true);
  }
});

test('Python and JS harnesses isolate multi-case main()/stdin/print solutions in a single batch run', () => {
  const cases = [
    { caseNumber: 1, input: 'nums = [2, 7, 11, 15], target = 9', expected: '[0, 1]' },
    { caseNumber: 2, input: 'nums = [3, 2, 4], target = 6', expected: '[1, 2]' },
    { caseNumber: 3, input: 'nums = [3, 3], target = 6', expected: '[0, 1]' },
  ];

  const pyMain = `
import sys, json

def main():
    lines = sys.stdin.read().strip().splitlines()
    nums = json.loads(lines[0])
    target = json.loads(lines[1])
    seen = {}
    for i, n in enumerate(nums):
        if target - n in seen:
            print(seen[target - n], i)
            return
        seen[n] = i

if __name__ == '__main__':
    main()
`;
  const pyMainOut = runPyBatch(pyMain, cases);
  for (const tc of cases) {
    assert.equal(compareOutputs(tc.expected, pyMainOut.get(tc.caseNumber)?.resultValue), true);
  }

  const jsMain = `
const fs = require('fs');
const lines = fs.readFileSync(0, 'utf-8').trim().split('\\n');
const nums = JSON.parse(lines[0]);
const target = JSON.parse(lines[1]);
const seen = new Map();
for (let i = 0; i < nums.length; i++) {
  if (seen.has(target - nums[i])) {
    console.log(seen.get(target - nums[i]) + ' ' + i);
    break;
  }
  seen.set(nums[i], i);
}`;
  const jsMainOut = runJsBatch(jsMain, cases);
  for (const tc of cases) {
    assert.equal(compareOutputs(tc.expected, jsMainOut.get(tc.caseNumber)?.resultValue), true);
  }
});

test('Compiled language and TypeScript harnesses support void, free functions, impl Solution, and main()', () => {
  const cases = [
    { caseNumber: 1, input: 'intervals = [[1, 3], [6, 9]], new_interval = [2, 5]', expected: '[[1, 5], [6, 9]]' },
    { caseNumber: 2, input: 'intervals = [[1, 2]], new_interval = [4, 8]', expected: '[[1, 2], [4, 8]]' },
  ];

  const tsMain = buildBatchExecutionSource('typescript', `
const chunks: number[] = [];
const buf = new Uint8Array(1024);
const n = Deno.stdin.readSync(buf);
console.log(n);`, cases);
  assert.ok(!tsMain.code.includes("require('fs')"));
  assert.ok(tsMain.code.includes('scopedDeno'));

  const cppFree = buildBatchExecutionSource('cpp', `
vector<int> moveZeroes(vector<int>& nums) { return nums; }`, cases, { functionNameHint: 'moveZeroes' });
  assert.ok(cppFree.code.includes('invokeFree(&moveZeroes'));
  assert.ok(cppFree.stdin.includes('[[1,3],[6,9]], [2,5]'));

  const cppMain = buildBatchExecutionSource('cpp', `#include <iostream>\nint main() { return 0; }`, cases);
  assert.ok(cppMain.code.includes('__ca_user_main'));
  assert.ok(cppMain.stdin.includes('<<<__CODEARENA_CASE__>>> 2'));

  const javaMain = buildBatchExecutionSource('java', `public class Main { public static void main(String[] args) {} }`, cases);
  assert.ok(javaMain.code.includes('class CaUserMain'));
  assert.ok(javaMain.code.includes('System.setIn'));

  const cVoid = buildBatchExecutionSource('c', `void moveZeroes(int* nums, int numsSize) {}`, [{ caseNumber: 1, input: 'nums = [0,1,0]', expected: '[1,0,0]' }], { functionNameHint: 'moveZeroes' });
  assert.ok(cVoid.code.includes('ca_print_int_array(ca_arg_0, ca_arg_0_sz)'));

  const goMain = buildBatchExecutionSource('go', `package main\nfunc main() {}`, cases);
  assert.ok(goMain.code.includes('func __caUserMain('));

  const rustImpl = buildBatchExecutionSource('rust', `
impl Solution {
    pub fn move_zeroes(nums: &mut Vec<i32>) {}
}`, [{ caseNumber: 1, input: 'nums = [0,1,0]', expected: '[1,0,0]' }], { functionNameHint: 'moveZeroes' });
  assert.ok(rustImpl.code.includes('struct Solution;'));
  assert.ok(rustImpl.code.includes('Solution::move_zeroes'));
  assert.ok(rustImpl.code.includes('__ca_codec::write(&__ca_arg_0)'));
});
