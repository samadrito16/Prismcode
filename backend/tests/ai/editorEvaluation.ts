import type { EngineRunResult } from '../../src/services/execution/types.js';

export function applyEditorRewrites(code: string, edits: ReadonlyArray<{
  startLine: number; endLine: number; oldText: string; newText: string;
}>): string {
  const lines = code.replace(/\r\n?/g, '\n').split('\n');
  for (const edit of [...edits].sort((a, b) => b.startLine - a.startLine)) {
    const count = edit.endLine - edit.startLine + 1;
    if (lines.slice(edit.startLine - 1, edit.endLine).join('\n') !== edit.oldText) {
      throw new Error('The rewrite does not match the fixture snapshot.');
    }
    lines.splice(edit.startLine - 1, count, ...edit.newText.split('\n'));
  }
  return lines.join('\n');
}

export async function scoreEditorProgram(
  code: string,
  checks: ReadonlyArray<{ stdin: string; stdout: string }>,
  run: (code: string, stdin: string) => Promise<Pick<EngineRunResult, 'stdout' | 'stderr' | 'exitCode'>>,
) {
  const verdicts = [];
  for (const { stdin, stdout } of checks) {
    const result = await run(code, stdin);
    verdicts.push(result.exitCode !== 0 || result.stderr.trim() ? 'execution-error'
      : normalizeOutput(result.stdout) === normalizeOutput(stdout) ? 'passed' : 'wrong-output');
  }
  return verdicts;
}

function normalizeOutput(output: string) {
  return output.replace(/\r\n/g, '\n').replace(/\n$/, '');
}
