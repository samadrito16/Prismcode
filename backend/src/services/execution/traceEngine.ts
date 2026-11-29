import { getCompilerId } from '../languageRegistry.js';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { executeCode } from './engine.js';
import { generatePythonTracerScript } from './tracer/pythonTracer.js';
import type { ExecutionTraceResult } from './tracer/types.js';

export interface TraceExecutionOptions {
  code: string;
  language?: string;
  input?: string;
  functionNameHint?: string;
  problemId?: string;
  maxSteps?: number;
}

const variable = z.object({ type: z.string(), value: z.unknown(), refId: z.string().optional(), preview: z.string().optional() });
const traceOutput = z.object({
  success: z.boolean(), error: z.string().nullable().optional(), finalResult: variable.nullable().optional(),
  steps: z.array(z.object({
    stepNumber: z.number(), line: z.number(), event: z.enum(['line', 'call', 'return', 'exception']), funcName: z.string(),
    callStack: z.array(z.object({ frameId: z.string(), funcName: z.string(), line: z.number() })),
    variables: z.record(variable),
    heap: z.record(z.object({
      id: z.string(), type: z.enum(['list', 'tuple', 'dict', 'set', 'object']),
      items: z.array(variable).optional(), entries: z.array(z.object({ key: variable, value: variable })).optional(),
      fields: z.record(variable).optional(), length: z.number().optional(), size: z.number().optional(),
      className: z.string().optional(),
    })),
    pointers: z.array(z.object({ name: z.string(), index: z.number(), targetHeapId: z.string() })),
    stdout: z.string(), returnValue: variable.optional(), exception: z.string().optional(),
  })).max(500),
  totalSteps: z.number().int().nonnegative(), truncated: z.boolean(),
});

/**
 * Executes user code with deterministic runtime tracing (Python Tutor style).
 * Captures discrete line-by-line frames, variables, call stacks, and heap memory.
 */
export async function executeTrace(
  options: TraceExecutionOptions,
  execute: typeof executeCode = executeCode,
): Promise<ExecutionTraceResult> {
  const language = (options.language || 'python').toLowerCase().trim();

  if (language !== 'python' && language !== 'py' && language !== 'python3') {
    return {
      success: false,
      error: `Visual step-through scrubber currently supports Python 3. Selected language: ${language}`,
      steps: [],
      totalSteps: 0,
      truncated: false,
      code: options.code,
    };
  }

  const compilerId = getCompilerId('python');
  const traceId = randomBytes(16).toString('hex');
  const startDelimiter = '__PRISMCODE_TRACE_' + traceId + '_START__';
  const endDelimiter = '__PRISMCODE_TRACE_' + traceId + '_END__';
  const tracerScript = generatePythonTracerScript(
    options.code,
    options.input || '',
    {
      maxSteps: options.maxSteps || 400,
      functionNameHint: options.functionNameHint,
      problemId: options.problemId,
    }
  ).replace('TRACE_START_DELIMITER = "__PRISMCODE_TRACE_START__"', 'TRACE_START_DELIMITER = "' + startDelimiter + '"')
    .replace('TRACE_END_DELIMITER = "__PRISMCODE_TRACE_END__"', 'TRACE_END_DELIMITER = "' + endDelimiter + '"');

  try {
    const runResult = await execute('python', compilerId, tracerScript, '', true);

    const stdout = runResult.stdout || '';
    const startIndex = stdout.indexOf(startDelimiter);
    const endIndex = stdout.indexOf(endDelimiter);

    if (runResult.exitCode === 0 && startIndex >= 0 && endIndex > startIndex && endIndex - startIndex <= 4_000_000
      && stdout.lastIndexOf(startDelimiter) === startIndex && stdout.lastIndexOf(endDelimiter) === endIndex) {
      const rawJson = stdout
        .substring(startIndex + startDelimiter.length, endIndex)
        .trim();
      return { ...traceOutput.parse(JSON.parse(rawJson)), code: options.code, runtimeMs: runResult.runtimeMs };
    }

    // If delimiters were missing, examine stderr or stdout for syntax/compilation issues
    const errText = runResult.stderr || stdout;
    return {
      success: false,
      error: errText.trim().slice(0, 1200) || 'Trace execution did not produce valid step output.',
      steps: [],
      totalSteps: 0,
      truncated: false,
      code: options.code,
      runtimeMs: runResult.runtimeMs,
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof z.ZodError || err instanceof SyntaxError
        ? 'Trace execution returned an invalid step report.'
        : (err instanceof Error ? err.message : String(err)).slice(0, 1200),
      steps: [],
      totalSteps: 0,
      truncated: false,
      code: options.code,
    };
  }
}
