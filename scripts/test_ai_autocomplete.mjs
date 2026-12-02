import assert from 'node:assert/strict';
import { attachAiInlineAutocomplete } from '../src/lib/aiAutocomplete.ts';

function createModel(value, language = 'python') {
  let version = 1;
  const position = (offset) => {
    const lines = value.slice(0, offset).split('\n');
    return { lineNumber: lines.length, column: lines.at(-1).length + 1 };
  };
  const offset = ({ lineNumber, column }) => value.split('\n').slice(0, lineNumber - 1)
    .reduce((total, line) => total + line.length + 1, column - 1);
  return {
    uri: new URL('file:///main.' + language),
    getLanguageId: () => language,
    getOffsetAt: offset,
    getPositionAt: position,
    getValueLength: () => value.length,
    getValueInRange: ({ start, end }) => value.slice(offset(start), offset(end)),
    getVersionId: () => version,
    isDisposed: () => false,
    replace(code) {
      value = code;
      version++;
    },
    end: () => position(value.length),
  };
}

function event() {
  const handlers = new Set();
  return {
    subscribe(handler) {
      handlers.add(handler);
      return { dispose: () => handlers.delete(handler) };
    },
    fire: (arg) => [...handlers].forEach(handler => handler(arg)),
  };
}

function createEditor(model) {
  const dispose = event();
  const blur = event();
  const contentChange = event();
  const triggered = [];
  return {
    triggered,
    getModel: () => model,
    getOption: () => false,
    hasTextFocus: () => true,
    onDidDispose: dispose.subscribe,
    onDidChangeModel: event().subscribe,
    onDidChangeModelLanguage: event().subscribe,
    onDidBlurEditorText: blur.subscribe,
    onDidChangeModelContent: contentChange.subscribe,
    getAction: (id) => ({ run: () => triggered.push(id) }),
    emitContentChange: (text) => contentChange.fire({ changes: [{ text }] }),
    dispose: dispose.fire,
    blur: blur.fire,
  };
}

function cancellation() {
  const changed = event();
  let cancelled = false;
  return {
    get isCancellationRequested() { return cancelled; },
    onCancellationRequested: changed.subscribe,
    cancel() {
      cancelled = true;
      changed.fire();
    },
  };
}

const providers = new Map();
const monaco = {
  Range: { fromPositions: (start, end = start) => ({ start, end }) },
  editor: { EditorOption: { readOnly: 1 } },
  languages: {
    InlineCompletionTriggerKind: { Explicit: 0, Automatic: 1 },
    registerInlineCompletionsProvider(language, provider) {
      assert.ok(!providers.has(language));
      providers.set(language, provider);
      return { dispose: () => providers.delete(language) };
    },
  },
};
const run = (model, triggerKind = 0, token = cancellation(), extra = {}) =>
  providers.get(model.getLanguageId()).provideInlineCompletions(model, model.end(), {
    includeInlineCompletions: true, triggerKind, ...extra,
  }, token);

const inputs = [];
const statuses = [];
let complete = async () => ({ completion: 'n):\n    return n * 2', cached: false });
const request = (input, signal) => {
  inputs.push(input);
  return complete(signal);
};
const firstModel = createModel('def twice(');
const first = createEditor(firstModel);
const second = createEditor(createModel('def twice('));
const context = {
  completionStyle: 'smart', enabled: true, autoContinue: true, fileName: 'main.py', onStatus: value => statuses.push(value),
};
const detach = attachAiInlineAutocomplete(first, monaco, ['python', 'javascript'], () => context, request);
attachAiInlineAutocomplete(second, monaco, ['python'], () => ({ ...context, enabled: false }), request);
assert.equal(providers.size, 2);
assert.deepEqual((await run(second.getModel())).items, []);
assert.deepEqual((await run(createModel('def unknown('))).items, []);
assert.equal(inputs.length, 0);

const result = await run(firstModel, 0, cancellation(), { selectedSuggestionInfo: { text: 'def' } });
assert.equal(result.items[0].insertText, 'n):\n    return n * 2');
assert.deepEqual(result.items[0].range, { start: firstModel.end(), end: firstModel.end() });
assert.equal(result.enableForwardStability, true);
assert.equal(inputs[0].triggerKind, 'explicit');
assert.equal(inputs[0].fileName, 'main.py');

first.emitContentChange('n):\n    return n * 2');
await new Promise(resolve => setTimeout(resolve, 60));
assert.deepEqual(first.triggered, ['editor.action.inlineSuggest.trigger']);

firstModel.replace('def twice(n');
assert.equal((await run(firstModel, 1)).items[0].insertText, '):\n    return n * 2');
assert.equal(inputs.length, 1);

context.completionStyle = 'single_line';
firstModel.replace('def twice(');
assert.equal((await run(firstModel)).items[0].insertText, 'n):');
assert.equal(inputs[1].completionStyle, 'single_line');
context.enabled = false;
assert.deepEqual((await run(firstModel)).items, []);
context.enabled = true;

firstModel.replace('total = ');
const debounceStarted = Date.now();
const debounced = run(firstModel, 1);
assert.equal(inputs.length, 2);
await debounced;
assert.ok(Date.now() - debounceStarted >= 70 && Date.now() - debounceStarted < 350);
assert.equal(inputs[2].triggerKind, 'automatic');

// Speculative forward-typing reuses the in-flight request instead of aborting & restarting
context.completionStyle = 'smart';
let resolveSpeculative;
let speculativeCalls = 0;
complete = () => {
  speculativeCalls++;
  return new Promise(resolve => { resolveSpeculative = resolve; });
};
firstModel.replace('def merge');
const tok1 = cancellation();
const req1 = run(firstModel, 0, tok1);
await new Promise(resolve => setTimeout(resolve, 10));
tok1.cancel();
firstModel.replace('def merge_sort');
const req2 = run(firstModel, 1);
assert.equal(speculativeCalls, 1, 'Forward typing reuses in-flight request without restarting');
resolveSpeculative({ completion: '_sort(arr):\n    return arr', cached: false });
assert.equal((await req2).items[0].insertText, '(arr):\n    return arr');
assert.deepEqual((await req1).items, []);
complete = async () => ({ completion: 'n):\n    return n * 2', cached: false });

firstModel.replace('other = ');
const cancelled = cancellation();
const cancelledResult = run(firstModel, 1, cancelled);
cancelled.cancel();
assert.deepEqual((await cancelledResult).items, []);
assert.equal(inputs.length, 4);

let aborted = false;
complete = signal => new Promise((_, reject) => signal.addEventListener('abort', () => {
  aborted = true;
  reject(signal.reason);
}, { once: true }));
const active = run(firstModel);
first.blur();
assert.deepEqual((await active).items, []);
assert.equal(aborted, true);
assert.equal(statuses.at(-1), 'idle');

complete = async () => { throw Object.assign(new Error('Wait'), { status: 429 }); };
assert.deepEqual((await run(firstModel)).items, []);
assert.equal(statuses.at(-1), 'rate_limited');
const countAfterRateLimit = inputs.length;
await run(firstModel);
assert.equal(inputs.length, countAfterRateLimit);

first.dispose();
assert.deepEqual([...providers.keys()], ['python']);
second.dispose();
detach();
assert.equal(providers.size, 0);
console.log('AI autocomplete frontend tests passed.');
