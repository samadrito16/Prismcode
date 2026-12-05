import type { editor, IRange } from 'monaco-editor';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDebugTag, getCommentPrefix, LiveEditorEffects, stripDebugTag } from './liveEditorEffects';

class Range implements IRange {
  constructor(public startLineNumber: number, public startColumn: number, public endLineNumber: number, public endColumn: number) {}

  static fromPositions(start: { lineNumber: number; column: number }, end = start) {
    return new Range(start.lineNumber, start.column, end.lineNumber, end.column);
  }

  getStartPosition() { return { lineNumber: this.startLineNumber, column: this.startColumn }; }
}

function testEditor(code: string, tokenize = true) {
  let source = code;
  let undoSource = source;
  let version = 1;
  let undoVersion = version;
  let group = false;
  let nextDecoration = 1;
  const decorations = new Map<string, { start: number; end: number; options: editor.IModelDecorationOptions }>();
  const getOffsetAt = ({ lineNumber, column }: { lineNumber: number; column: number }) =>
    source.split('\n').slice(0, lineNumber - 1).reduce((offset, line) => offset + line.length + 1, 0) + column - 1;
  const getPositionAt = (offset: number) => {
    const lines = source.slice(0, offset).split('\n');
    return { lineNumber: lines.length, column: lines[lines.length - 1].length + 1 };
  };
  const offsets = (range: IRange) => [getOffsetAt({ lineNumber: range.startLineNumber, column: range.startColumn }),
    getOffsetAt({ lineNumber: range.endLineNumber, column: range.endColumn })];
  const model = {
    getValue: () => source,
    getLineCount: () => source.split('\n').length,
    getLineContent: (line: number) => source.split('\n')[line - 1],
    getLineMaxColumn: (line: number) => source.split('\n')[line - 1].length + 1,
    getValueInRange: (range: IRange) => source.slice(...offsets(range)),
    getFullModelRange: () => Range.fromPositions(getPositionAt(0), getPositionAt(source.length)),
    getAlternativeVersionId: () => version,
    getPositionAt,
    getOffsetAt,
    getLanguageId: () => 'python',
    getEOL: () => '\n',
    isDisposed: () => false,
    onDidChangeContent: () => ({ dispose: () => {} }),
    undo: vi.fn(() => { source = undoSource; version = undoVersion; }),
    pushStackElement: () => { group = false; },
    pushEditOperations: vi.fn((_selection, changes: { range: IRange; text: string }[]) => {
      if (!group) {
        undoSource = source;
        undoVersion = version;
        group = true;
      }
      for (const { start, end, text } of changes.map(change => {
        const [start, end] = offsets(change.range);
        return { start, end, text: change.text };
      }).sort((a, b) => b.start - a.start)) {
        const difference = text.length - (end - start);
        for (const decoration of decorations.values()) {
          if (decoration.start >= end) {
            decoration.start += difference;
            decoration.end += difference;
          }
        }
        source = source.slice(0, start) + text + source.slice(end);
      }
      version++;
    }),
    deltaDecorations: (old: string[], added: editor.IModelDeltaDecoration[]) => {
      old.forEach(id => decorations.delete(id));
      return added.map(({ range, options }) => {
        const id = String(nextDecoration++);
        const [start, end] = offsets(range);
        decorations.set(id, { start, end, options });
        return id;
      });
    },
    getDecorationRange: (id: string) => {
      const decoration = decorations.get(id);
      return decoration && Range.fromPositions(getPositionAt(decoration.start), getPositionAt(decoration.end));
    },
  };
  const effects = new LiveEditorEffects(
    { getSelections: () => null, revealLineInCenterIfOutsideViewport: vi.fn() } as unknown as editor.IStandaloneCodeEditor,
    { Range, editor: {
      TrackedRangeStickiness: { NeverGrowsWhenTypingAtEdges: 1 },
      tokenize: (value: string) => value.split('\n').map(line => !tokenize || !line.includes('#') ? []
        : [{ offset: line.indexOf('#'), type: 'comment.python' }]),
    } } as unknown as typeof import('monaco-editor'),
    model as unknown as editor.ITextModel,
    () => {},
  );
  return { model, effects, decorations };
}

const bad = { lineNumber: 2, severity: 'error', comment: 'The name b is undefined.' } as const;

describe('live editor effects', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('formats supported comment styles and strips only a tracked tag', () => {
    expect(getCommentPrefix('python')).toBe('#');
    for (const language of ['javascript', 'typescript', 'java', 'c', 'cpp', 'go', 'rust']) {
      expect(getCommentPrefix(language)).toBe('//');
    }
    const tag = formatDebugTag('python', 'No such name.\nCheck spelling.');
    expect(tag).toBe('  # [AI]: No such name. Check spelling.');
    const manual = 'print(n)  # [AI]: user-written';
    expect(stripDebugTag(manual)).toBe(manual);
    expect(stripDebugTag(manual + tag, tag)).toBe(manual);
  });

  it('annotates Python lines, rewrites multiple ranges with a green flash, and reverts the edit', async () => {
    const { effects, model, decorations } = testEditor('a = 2\nprint(b)\nprint(a)  # keep');
    const annotate = effects.debug([bad], 'python', new AbortController().signal);
    await vi.runAllTimersAsync();
    expect(await annotate).toBe(1);
    expect(model.getValue()).toContain('print(b)  # [AI]: The name b is undefined.');
    expect([...decorations.values()].some(({ options }) => options.className === 'ai-error-line-decoration')).toBe(true);
    const afterDebug = model.getValue();

    const rewrite = effects.rewrite([
      { startLine: 1, endLine: 1, oldText: 'a = 2', newText: 'a = 4\nc = 6', explanation: 'Set the values.' },
      { startLine: 2, endLine: 2, oldText: afterDebug.split('\n')[1], newText: 'print(a + c)', explanation: 'Use the assigned names.' },
    ], new AbortController().signal);
    await vi.advanceTimersByTimeAsync(400);
    expect(await rewrite).toBe(2);
    expect(model.getValue()).toBe('a = 4\nc = 6\nprint(a + c)\nprint(a)  # keep');
    expect(effects.trackedMarkers).toEqual([]);
    expect([...decorations.values()].filter(({ options }) => options.className === 'ai-rewritten-line-decoration')).toHaveLength(2);
    expect(effects.revert()).toBe(true);
    expect(model.getValue()).toBe(afterDebug);
    expect(effects.trackedMarkers).toEqual([{ lineNumber: 2, severity: 'error' }]);
    effects.clear();
    expect(model.getValue()).toBe('a = 2\nprint(b)\nprint(a)  # keep');
    expect(effects.trackedMarkers).toEqual([]);
  });

  it('shows a virtual annotation when the line cannot safely take a real comment', async () => {
    const { effects, model, decorations } = testEditor('value = (\nx + 1)  # learner comment', false);
    const annotate = effects.debug([bad], 'python', new AbortController().signal);
    await vi.runAllTimersAsync();
    await annotate;
    expect(model.getValue()).toBe('value = (\nx + 1)  # learner comment');
    expect([...decorations.values()].some(({ options }) => options.after?.content?.startsWith('  # [AI]:'))).toBe(true);
    effects.clear();
    expect(decorations.size).toBe(0);
  });

  it('keeps inline reasons after a successful run and retires the revert button', async () => {
    const original = 'const total = count - 1;\nconst items = list[-1];\nlog(total, items);';
    const updated = 'const total = count;\nconst items = list[0];\nlog(total, items);';
    const { effects, decorations, model } = testEditor(original);
    const rewrite = effects.rewrite([{
      startLine: 1, endLine: 3, oldText: original, newText: updated, explanation: 'Fix the count and access.',
      lineNotes: [
        { lineNumber: 1, comment: 'Subtracting one undercounted the items. Use the full count.' },
        { lineNumber: 2, comment: 'The negative index missed the first item. Index zero selects it.' },
      ],
    }], new AbortController().signal, 'javascript');
    await vi.runAllTimersAsync();
    await rewrite;
    const annotations = () => [...decorations.values()].flatMap(({ options }) =>
      options.after?.inlineClassName === 'ai-rewrite-comment' ? [options.after.content] : []);
    expect(annotations()).toEqual([
      '  // [AI]: Subtracting one undercounted the items. Use the full count.',
      '  // [AI]: The negative index missed the first item. Index zero selects it.',
    ]);
    expect(effects.canRevert).toBe(true);
    effects.completeRun(true);
    expect(effects.canRevert).toBe(false);
    expect(annotations()).toHaveLength(2);
    expect(model.getValue()).toBe(updated);
  });

  it('aborts a partial rewrite and rolls back the undo group', async () => {
    const { effects, model } = testEditor('print(b)');
    const controller = new AbortController();
    const rewrite = effects.rewrite([{
      startLine: 1, endLine: 1, oldText: 'print(b)', newText: 'print("different text")', explanation: 'Print a string.',
    }], controller.signal);
    const rejected = expect(rewrite).rejects.toMatchObject({ name: 'AbortError' });
    expect(model.getValue()).not.toBe('print(b)');
    controller.abort();
    await rejected;
    expect(model.getValue()).toBe('print(b)');
    expect(model.undo).toHaveBeenCalledOnce();
  });
});
