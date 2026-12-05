export type InputValue = null | boolean | number | string | InputValue[];
export type InputArgs = Record<string, InputValue>;
export type InputKind = 'int' | 'int[]' | 'int[][]' | 'string' | 'string[]' | 'tree' | 'graph' | 'boolean';
type Range = { min: number; max: number };
type Field = { name: string; sample: InputValue; kind: InputKind; length?: Range; values?: Range; choices?: number[]; sorted?: boolean; distinct?: boolean };
export type InputSchema = { id: string; fields: Field[]; args: InputArgs; positional: boolean; constraints: string[] };
type ProblemInput = { id: string; constraints: string[]; examples: { input: string }[] };
type Pattern = 'minimum' | 'single' | 'same' | 'negative' | 'sorted' | 'reverse' | 'random';
export type GeneratedInput = { input: string; args: InputArgs; size: number; tier: 'boundary' | 'random' | 'scale' };
export const scaleSizes = [20, 100, 500, 2000, 8000] as const;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const array = (val: InputValue | undefined) => Array.isArray(val) ? val : [];
const int = (val: InputValue | undefined, fallback = 0) => typeof val === 'number' ? val : fallback;
const isTextMatrix = (field: Field) => Array.isArray(array(field.sample)[0]) && typeof array(array(field.sample)[0])[0] === 'string';

export function parseExample(input: string): { args: InputArgs; positional: boolean } | undefined {
  const text = input.trim();
  if (!text) return undefined;
  const named = /^\w+\s*=/.test(text);
  if (!named) {
    try {
      const value: InputValue = JSON.parse(text);
      return { args: Object.fromEntries((Array.isArray(value) ? value : [value]).map((arg, i) => [String(i), arg])), positional: true };
    } catch {
      return { args: { '0': text }, positional: true };
    }
  }
  const entries: [string, InputValue][] = [];
  const key = /,?\s*([\w$]+)\s*=\s*/y;
  let cursor = 0;
  while (cursor < text.length) {
    key.lastIndex = cursor;
    const match = key.exec(text);
    if (!match) return undefined;
    const start = key.lastIndex;
    let quote = '', depth = 0;
    cursor = start;
    for (; cursor < text.length; cursor++) {
      const ch = text[cursor];
      if (quote) {
        if (ch === '\\') cursor++;
        else if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'") quote = ch;
      else if ('[({'.includes(ch)) depth++;
      else if ('])}'.includes(ch)) depth--;
      else if (ch === ',' && depth === 0 && /^,\s*[\w$]+\s*=/.test(text.slice(cursor))) break;
    }
    const token = text.slice(start, cursor).trim();
    try { entries.push([match[1], JSON.parse(token)]); }
    catch { entries.push([match[1], token.replace(/^'(.*)'$/s, '$1')]); }
  }
  return { args: Object.fromEntries(entries), positional: false };
}

export function serializeInput(schema: InputSchema, args: InputArgs) {
  if (schema.positional) return JSON.stringify(schema.fields.map(field => args[field.name]));
  return schema.fields.map(field => field.name + ' = ' + JSON.stringify(args[field.name])).join(', ');
}

function literal(expression: string): number | undefined {
  const cleaned = expression.trim();
  const match = /^(-?)(?:(\d+)\s*\*\s*)?(\d+)(?:\s*\^\s*(\d+))?(?:\s*([+-])\s*(\d+))?$/.exec(cleaned);
  if (!match) return undefined;
  const value = (match[1] ? -1 : 1) * Number(match[2] ?? 1) * Number(match[3]) ** Number(match[4] ?? 1)
    + (match[5] === '-' ? -1 : 1) * Number(match[6] ?? 0);
  return Number.isSafeInteger(value) ? value : undefined;
}

function bounds(constraints: string[], matches: (term: string) => boolean): Range | undefined {
  let min: number | undefined, max: number | undefined;
  for (const constraint of constraints) {
    const parts = constraint.replace(/\.\s*$/, '').replace(/\u2264/g, '<=').split(/\s*(<=|<|==)\s*/);
    for (let i = 0; i < parts.length; i += 2) {
      if (!parts[i].split(/,\s*/).some(term => matches(term.trim()))) continue;
      if (min === undefined && parts[i - 1] && parts[i - 1] !== '==') {
        for (let j = i - 2; j >= 0; j -= 2) {
          const value = literal(parts[j]);
          if (value !== undefined) { min = value + (parts[j + 1] === '<' ? 1 : 0); break; }
        }
      }
      if (max === undefined && parts[i + 1] && parts[i + 1] !== '==') {
        for (let j = i + 2; j < parts.length; j += 2) {
          const value = literal(parts[j]);
          if (value !== undefined) { max = value - (parts[j - 1] === '<' ? 1 : 0); break; }
        }
      }
    }
  }
  return min === undefined && max === undefined ? undefined : { min: min ?? 0, max: max ?? 8000 };
}

function recognize(name: string, sample: InputValue, constraints: string[]): InputKind {
  if (typeof sample === 'boolean') return 'boolean';
  if (typeof sample === 'number') return 'int';
  if (typeof sample === 'string') return 'string';
  if (/^(tree|root|chart)$/.test(name) || /^[pq]$/.test(name) && Array.isArray(sample) && /nodes/.test(constraints.join(' '))) return 'tree';
  if (/^(edges|deps|trust|rooms|links|cables|conflicts|legs)$/.test(name)) return 'graph';
  if (array(sample).some(Array.isArray)) return 'int[][]';
  return typeof array(sample)[0] === 'string' ? 'string[]' : 'int[]';
}

export function inferInputSchema(problem: ProblemInput): InputSchema | undefined {
  const parsed = parseExample(problem.examples[0]?.input ?? '');
  if (!parsed) return undefined;
  const { constraints } = problem;
  const fields = Object.entries(parsed.args).map(([name, sample]): Field => {
    const kind = recognize(name, sample, constraints);
    const isMatrix = kind === 'int[][]' && !/interval|point/.test(name);
    const length = bounds(constraints, term => term === name + '.length'
      || kind === 'tree' && /^(number of )?nodes$/.test(term)
      || isMatrix && /^(m|n|rows|cols|columns)$/.test(term));
    const values = bounds(constraints, term => kind === 'int' ? term === name : term.startsWith(name + '[')
      || kind === 'tree' && /^(val|Node\.val)$/.test(term) || /^(digit|digit\[i\])$/.test(term) && /tape/.test(name));
    const choiceLine = constraints.find(line => line.includes(name + '[i]') && /(?:either | is |\{)[\d, ]+(?: or \d+|\})/.test(line));
    const choices = choiceLine && !choiceLine.includes('length') ? choiceLine.match(/\b\d+\b/g)?.map(Number) : undefined;
    const relevant = constraints.filter(line => line.includes(name) || isMatrix && /rows|columns/i.test(line));
    return {
      name, sample, kind, length, values, choices,
      sorted: name === 'nums' && problem.id === 'squares-of-sorted-array' || relevant.some(line => /\bsorted\b|strictly increasing/i.test(line)) && !relevant.some(line => /any order/i.test(line)),
      distinct: relevant.some(line => /\b(?:distinct|unique|strictly increasing)\b/i.test(line) && !line.includes('k <=')),
    };
  });
  return fields.length ? { id: problem.id, fields, ...parsed, constraints } : undefined;
}

function rng(seed: number) {
  let state = seed >>> 0;
  return (extent: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return extent > 0 ? Math.floor(state / 4294967296 * extent) : 0;
  };
}

function numerical(range: Range, pattern: Pattern, index: number, pick: (size: number) => number, scale: boolean) {
  const { min, max } = range;
  if (pattern === 'minimum') return min;
  if (pattern === 'single' || pattern === 'same') return clamp(0, min, max);
  if (pattern === 'negative') return clamp(-1 - index % 7, min, max);
  if (pattern === 'sorted') return clamp(Math.max(min, -8) + index, min, max);
  if (pattern === 'reverse') return clamp(Math.min(max, 30) - index, min, max);
  const low = Math.max(min, scale ? -10_000 : -20), high = Math.min(max, scale ? 10_000 : 25);
  return high < low ? min : low + pick(high - low + 1);
}

function text(field: Field, size: number, pattern: Pattern, pick: (max: number) => number) {
  const example = String(field.sample);
  const alphabet = /^\d+$/.test(example) ? /^[01]+$/.test(example) ? '01' : '0123456789'
    : /^[A-Z]+$/.test(example) ? 'ABCDEF' : example.includes('#') ? 'abc#' : 'abcde';
  return Array.from({ length: size }, (_, i) => alphabet[
    pattern === 'random' ? pick(alphabet.length) : pattern === 'reverse' ? alphabet.length - 1 - i % alphabet.length
      : pattern === 'sorted' ? Math.floor(i * alphabet.length / Math.max(1, size)) : 0
  ]).join('');
}

function normalizeFlat(items: InputValue[], field: Field) {
  const normalized = field.distinct ? [...new Set(items)] : items;
  return field.sorted ? normalized.sort((a, b) => typeof a === 'number' && typeof b === 'number'
    ? a - b : String(a).localeCompare(String(b))) : normalized;
}

function fieldValue(field: Field, requested: number, pattern: Pattern, pick: (max: number) => number, scale: boolean): InputValue {
  const { min, max } = field.length ?? { min: 1, max: 8000 };
  const size = clamp(requested, min, max);
  const values = field.values ?? { min: -30, max: 100 };
  const value = (i: number) => field.choices?.length
    ? field.choices[pattern === 'random' ? pick(field.choices.length) : i % field.choices.length]
    : numerical(values, pattern, i, pick, scale);
  if (field.kind === 'int') return field.values ? (scale ? clamp(requested, values.min, values.max) : value(0)) : field.sample;
  if (field.kind === 'boolean') return pattern === 'random' ? Boolean(pick(2)) : Boolean(field.sample);
  if (field.kind === 'string') return text(field, size, pattern, pick);
  if (field.kind === 'int[]') {
    if (field.distinct) {
      const count = Math.min(size, values.max - values.min + 1);
      const base = clamp(-Math.floor(count / 2), values.min, values.max - count + 1);
      const items = Array.from({ length: count }, (_, i) => base + i);
      if (!field.sorted && pattern === 'reverse') items.reverse();
      if (!field.sorted && pattern === 'random') shuffle(items, pick);
      return items;
    }
    return normalizeFlat(Array.from({ length: size }, (_, i) => value(i)), field);
  }
  if (field.kind === 'tree') return Array.from({ length: size }, (_, i) => value(i));
  if (field.kind === 'string[]') {
    const sample = array(field.sample).map(String);
    return Array.from({ length: size }, (_, i) => {
      if (field.name === 'chars') return text({ ...field, sample: sample.join('') }, 1, pattern, pick);
      return sample[pattern === 'random' ? pick(sample.length) : i % sample.length] ?? 'a';
    });
  }
  const sample = array(field.sample);
  const width = Math.max(1, array(sample[0]).length);
  if (/interval|point/.test(field.name)) {
    const range = /interval/.test(field.name) ? { min: Math.max(0, values.min), max: values.max } : values;
    return Array.from({ length: size }, (_, i) => {
      const left = numerical(range, pattern, i, pick, scale);
      return [left, /interval/.test(field.name) ? Math.max(left + 1, left + pick(8)) : value(i + 1)];
    });
  }
  if (field.kind === 'graph') return Array.from({ length: size }, (_, i) => width > 2 ? [i, i + 1, Math.abs(value(i))] : [i, i + 1]);
  const dimension = scale ? clamp(Math.round(Math.sqrt(requested)), min, max) : clamp(Math.round(Math.sqrt(size)), min, max);
  return Array.from({ length: dimension }, (_, i) => Array.from({ length: dimension }, (_, j) => isTextMatrix(field)
    ? String(Math.abs(value(i + j)) % 2) : value(i * dimension + j)));
}

function shuffle<T>(items: T[], pick: (max: number) => number) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function balancedTree(low: number, high: number) {
  const result: InputValue[] = [];
  const queue: [number, number][] = [[low, high]];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const [left, right] = queue[cursor];
    if (left > right) { result.push(null); continue; }
    const middle = Math.floor((left + right) / 2);
    result.push(middle);
    queue.push([left, middle - 1], [middle + 1, right]);
  }
  while (result.length && result[result.length - 1] === null) result.pop();
  return result;
}

function repair(schema: InputSchema, args: InputArgs, pick: (max: number) => number, size: number, scaling = false): InputArgs {
  const a = { ...args };
  const set = (key: string, val: InputValue) => { if (Object.prototype.hasOwnProperty.call(a, key)) a[key] = val; };
  const data = (key: string) => array(a[key]);
  const count = (key: string) => data(key).length;
  const number = (key: string, fallback = 0) => int(a[key], fallback);
  const id = schema.id;
  if (id === 'two-sum') {
    const nums = data('nums').map(value => clamp(Math.abs(int(value)), 0, 10_000));
    while (nums.length < 2) nums.push(0);
    nums[0] = -100_001; nums[nums.length - 1] = -100_000;
    set('nums', nums); set('target', -200_001);
  }
  if (id === 'spiral-matrix' && !scaling && Array.isArray(a.matrix) && a.matrix.length > 1 && pick(2) === 0) {
    set('matrix', data('matrix').map(row => array(row).slice(0, -1)));
  }
  if (id === 'search-a-2d-matrix-ii') {
    const rows = data('matrix');
    set('matrix', rows.map((row, i) => array(row).map((_, j) => i * Math.max(1, array(row).length) + j)));
  }
  if (id === 'min-falling-path-sum-grid' || id === 'rotate-image') {
    const matrix = data('matrix');
    const width = Math.min(matrix.length, ...matrix.map(row => array(row).length));
    set('matrix', matrix.slice(0, width).map(row => array(row).slice(0, width)));
  }
  if (id === 'triangle-min-path-sum') {
    const height = clamp(scaling ? Math.round(Math.sqrt(size * 2)) : size, 1, 200);
    set('triangle', Array.from({ length: height }, (_, i) => Array.from({ length: i + 1 }, () => pick(51) - 25)));
  }
  if (id === 'insert-interval') {
    let endpoint = 0;
    const length = Math.max(1, count('intervals'));
    const start = pick(5 * length);
    set('new_interval', [start, start + 1 + pick(10)]);
    set('intervals', data('intervals').map(() => {
      const start = endpoint + 1 + pick(3);
      endpoint = start + 1 + pick(4);
      return [start, endpoint];
    }));
  }
  if (id === 'merge-sorted-array-inplace') {
    const first = data('nums1').map(Number).sort((x, y) => x - y);
    const second = data('nums2').map(Number).sort((x, y) => x - y);
    set('m', first.length); set('n', second.length);
    set('nums1', [...first, ...second.map(() => 0)]); set('nums2', second);
  }
  if (id === 'word-pattern') {
    const pattern = String(a.pattern);
    set('s', Array.from(pattern, ch => pick(5) ? ['dog','cat','fish','bird','eel'][ch.charCodeAt(0) % 5] : 'fox').join(' '));
  }
  if (id === 'roman-to-integer') {
    let value = 1 + pick(3999);
    let numeral = '';
    for (const [amount, glyph] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']] as const) {
      while (value >= amount) { numeral += glyph; value -= amount; }
    }
    set('s', numeral);
  }
  if (id === 'basic-calculator-parentheses') {
    const terms = Math.max(1, Math.floor((size + 1) / 2));
    set('s', Array.from({ length: terms }, () => pick(10)).join('+'));
  }
  if (id === 'score-of-parentheses' || id === 'strip-outer-parentheses') {
    const pairs = clamp(Math.floor(size / 2), 1, id === 'score-of-parentheses' ? 25 : 4000);
    const depth = Math.min(pairs, 1 + pick(5));
    set('s', '('.repeat(depth) + ')'.repeat(depth) + '()'.repeat(pairs - depth));
  }
  if (id === 'minimum-remove-to-make-valid-parentheses') {
    set('s', Array.from({ length: Math.max(1, size) }, () => 'a(b)c)'[pick(6)]).join(''));
  }
  if (id === 'restore-valid-ip-addresses' || id === 'decode-ways') {
    set('s', Array.from({ length: clamp(size, 1, id === 'decode-ways' ? 100 : 20) }, () => String(pick(10))).join(''));
  }
  if (id === 'letter-combinations-of-a-phone-number') set('digits', Array.from(String(a.digits), () => String(2 + pick(8))).join(''));
  if (id === 'regular-expression-matching') {
    let regex = '';
    const limit = String(a.p).length;
    while (regex.length < limit) {
      regex += 'ab.'[pick(3)];
      if (regex.length < limit && pick(3) === 0) regex += '*';
    }
    set('p', regex);
  }
  if (id === 'interleaving-string' && pick(2)) set('s3', String(a.s1) + String(a.s2));
  if (id === 'add-binary' || id === 'multiply-strings') {
    for (const field of schema.fields) {
      const sample = String(a[field.name]);
      const digits = Array.from({ length: Math.max(1, sample.length) }, () => String(pick(id === 'add-binary' ? 2 : 10))).join('');
      set(field.name, digits.replace(/^0+(?=\d)/, ''));
    }
  }
  if (id === 'remove-k-digits') set('k', clamp(number('k', 1), 1, String(a.num).length));
  if (id === 'fruit-into-baskets') set('fruits', data('fruits').map(value => Math.abs(int(value)) % Math.max(1, count('fruits'))));
  if (id === 'boats-to-save-people') set('people', data('people').map(value => clamp(Math.abs(int(value)), 1, number('limit', 3))));
  if (id === 'find-peak-element') {
    let previous = Number.NaN;
    set('nums', data('nums').map(value => { previous = int(value) === previous ? previous + 1 : int(value); return previous; }));
  }
  if (id === 'valid-mountain-peak') {
    const n = Math.max(3, data('arr').length);
    const peak = 1 + pick(n - 2);
    const choice = pick(4);
    if (choice === 0) set('arr', Array.from({ length: n }, (_, i) => i));
    else if (choice === 1) set('arr', data('arr'));
    else set('arr', Array.from({ length: n }, (_, i) => i <= peak ? n - peak + i : n + peak - i));
  }
  if (id === 'single-element-in-a-sorted-array') {
    const n = Math.floor(count('nums') / 2);
    const solo = pick(n + 1);
    set('nums', Array.from({ length: n + 1 }, (_, i) => i === solo ? [i] : [i, i]).flat());
  }
  if (id === 'missing-sequence-number') {
    const missing = pick(count('nums') + 1);
    set('nums', shuffle(Array.from({ length: count('nums') + 1 }, (_, i) => i).filter(i => i !== missing), pick));
  }
  if (id === 'can-place-flowers-beds') {
    set('bed', data('bed').map((_, i) => i % 2 === 0 && pick(2) ? 1 : 0));
    set('n', clamp(number('n'), 0, count('bed')));
  }
  if (id === 'target-sum-ways') {
    const n = count('nums');
    set('nums', data('nums').map(value => clamp(int(value), 0, Math.floor(1000 / Math.max(1, n)))));
  }
  if (id === 'palindrome-linked-list' && pick(2)) {
    const items = data('values');
    set('values', items.map((value, i) => i < items.length / 2 ? value : items[items.length - i - 1]));
  }
  if (id === 'combination-sum-iv-ordered' || id === 'coin-change-ii') {
    const key = id === 'coin-change-ii' ? 'coins' : 'nums';
    set(key, data(key).map((_, i) => i + 1));
    if (id === 'combination-sum-iv-ordered') set('target', clamp(number('target'), 1, 20));
  }
  for (const [key, related] of [['k','points'], ['days','weights'], ['k','nums'], ['k','codes']] as const) {
    if (Array.isArray(a[related]) && typeof a[key] === 'number') {
      const limit = related === 'codes' ? new Set(data(related)).size : count(related);
      set(key, clamp(number(key), 1, Math.max(1, limit)));
    }
  }
  if (id === 'flood-fill') {
    set('sr', pick(count('image'))); set('sc', pick(array(data('image')[0]).length));
  }
  if (id === 'keys-and-rooms') {
    const n = Math.max(2, count('rooms'));
    set('rooms', Array.from({ length: n }, (_, i) => i + 1 < n && pick(5) ? [i + 1] : []));
  }
  if (id === 'town-judge-finder' || id === 'graph-path-existence') {
    const key = id === 'town-judge-finder' ? 'trust' : 'edges';
    const town = key === 'trust';
    const n = clamp(Math.max(count(key) + 1, 1), 1, town ? 1000 : 8000);
    set('n', n);
    const disconnected = pick(2) === 0;
    set(key, Array.from({ length: n - 1 }, (_, i) => town ? [i + 1, n] : [i, i + 1])
      .filter((_, i) => !disconnected || i !== Math.floor(n / 2) - 1));
    set('source', 0); set('destination', n - 1);
  }
  if (id === 'build-pipeline-cycle-check') {
    const n = clamp(count('deps') + 1, 1, 2000);
    set('num_pkgs', n);
    const deps = Array.from({ length: n - 1 }, (_, i) => [i + 1, i]);
    if (n > 1 && pick(2)) deps.push([0, n - 1]);
    set('deps', deps);
  }
  if (id === 'two-team-conflict-partition') {
    const n = clamp(count('conflicts'), 1, 200);
    const neighbors = Array.from({ length: n }, (_, i) => [i - 1, i + 1].filter(j => j >= 0 && j < n));
    if (n > 2 && pick(2)) { neighbors[0].push(2); neighbors[2].push(0); }
    set('conflicts', neighbors);
  }
  if (id === 'fiber-network-redundant-link') {
    const n = clamp(count('cables'), 3, 1000);
    const cables = Array.from({ length: n - 1 }, (_, i) => [i + 1, i + 2]);
    cables.push([1, n]);
    set('cables', shuffle(cables, pick));
  }
  if (id === 'mesh-broadcast-propagation-time' || id === 'airline-budget-k-layovers') {
    const mesh = id === 'mesh-broadcast-propagation-time';
    const key = mesh ? 'links' : 'legs';
    const n = clamp(count(key) + 1, 2, 100);
    const base = mesh ? 1 : 0;
    const edges = Array.from({ length: n - 1 }, (_, i) => [base + i, base + i + 1, 1 + pick(150)]);
    if (n > 2 && pick(2)) edges.push([base, base + n - 1, 1 + pick(150)]);
    set(key, edges); set('n', n);
    set('origin', 1 + pick(n)); set('src', 0); set('dst', n - 1); set('max_layovers', pick(n));
  }
  if (id === 'shipping-lane-convoy-clusters') {
    const n = Math.max(1, count('starts'));
    set('port_mile', 5 + 3 * n);
    set('starts', shuffle(Array.from({ length: n }, (_, i) => 3 * i + pick(3)), pick));
    set('speeds', Array.from({ length: n }, () => 1 + pick(12)));
  }
  if (id === 'metric-next-higher-lookup') {
    const series = shuffle(Array.from({ length: Math.max(1, count('series')) }, (_, i) => i - 7), pick);
    set('series', series);
    set('queries', shuffle([...series], pick).slice(0, clamp(count('queries'), 1, series.length)));
  }
  if (id === 'dna-primer-shared-backbone') {
    for (const key of ['strand_a', 'strand_b']) set(key, Array.from(String(a[key]), () => 'ACGT'[pick(4)]).join(''));
  }
  if (id === 'cli-filesystem-canonical-resolver') set('raw_path', '/' + String(a.raw_path).slice(1));
  if (id === 'lowest-common-ancestor-binary-tree') {
    const n = Math.max(2, count('tree'));
    set('tree', Array.from({ length: n }, (_, i) => i));
    set('p', pick(n)); set('q', (number('p') + 1 + pick(n - 1)) % n);
  }
  if (id === 'bst-range-sum-query' || id === 'bst-min-absolute-diff' || id === 'leaderboard-bst-kth-rank') {
    const key = id === 'leaderboard-bst-kth-rank' ? 'tree' : 'root';
    const countNodes = Math.max(id === 'bst-min-absolute-diff' ? 2 : 1, count(key));
    set(key, balancedTree(1, countNodes));
    set('low', 1); set('high', Math.max(1, Math.ceil(countNodes / 2))); set('k', clamp(number('k'), 1, countNodes));
  }
  if (id === 'validate-stack-push-pop') {
    const values = data('pushed').map((_, i) => i);
    set('pushed', values); set('popped', shuffle([...values], pick));
  }
  if (id === 'baseball-score-tracker' || id === 'spreadsheet-postfix-formula-engine') {
    const key = id === 'baseball-score-tracker' ? 'operations' : 'formula';
    const n = Math.max(1, count(key));
    const tokens = [String(pick(12) + 1)];
    while (tokens.length < n) {
      if (key === 'formula') {
        if (tokens.length + 1 >= n) break;
        tokens.push(String(pick(9) + 1), '+');
      } else tokens.push(pick(3) ? String(pick(9) + 1) : 'D');
    }
    set(key, tokens);
  }
  if (id === 'min-cost-to-cut-a-stick') {
    const n = Math.max(2, number('n'), count('cuts') + 1);
    set('n', n); set('cuts', data('cuts').map((_, i) => i + 1));
  }
  if (id === 'count-of-range-sum-mergesort' && number('lower') > number('upper')) set('upper', number('lower'));
  if (id === 'parity-check-unmatched-packet') {
    const n = Math.floor((count('log_ids') - 1) / 2);
    set('log_ids', shuffle([0, ...Array.from({ length: Math.max(n, 0) }, (_, i) => [i + 1, i + 1]).flat()], pick));
  }
  if (id === 'invoice-digit-stream-adder') {
    for (const key of ['tape_a', 'tape_b']) set(key, data(key).map((_, i) => i ? pick(10) : 1 + pick(9)));
  }
  if (id === 'log-archive-timestamp-lookup' || id === 'heartbeat-monitor-rolling-3sec') {
    const key = id === 'log-archive-timestamp-lookup' ? 'epochs' : 'beats';
    set(key, data(key).map((_, i) => i * 10));
  }
  return a;
}

function sizeOf(value: InputValue): number {
  if (typeof value === 'string') return value.length;
  if (!Array.isArray(value)) return 0;
  if (value.some(Array.isArray)) return value.reduce<number>((sum, item) => sum + sizeOf(item), 0);
  return value.filter(item => item !== null).length;
}

const scalarScale = new Set(['pascals-triangle', 'sqrt-x-integer', 'integer-to-roman', 'perfect-squares-min-sum', 'fibonacci-sequence-nth', 'generate-parentheses', 'ugly-number-factor-check', 'memory-page-alignment-check', 'hamming-active-flags-count', 'server-rack-nonattacking-sensors']);
function largestFieldSize(schema: InputSchema, args: InputArgs) {
  const collections = Math.max(0, ...Object.values(args).map(sizeOf));
  if (collections || !scalarScale.has(schema.id)) return collections;
  return Math.max(0, ...Object.values(args).filter((val): val is number => typeof val === 'number'));
}

export function inputWeight(args: InputArgs) {
  return Object.values(args).reduce<number>((total, value) => total + sizeOf(value), 0);
}

function generate(schema: InputSchema, size: number, pattern: Pattern, seed: number, tier: GeneratedInput['tier']): GeneratedInput {
  const pick = rng(seed);
  const scaling = tier === 'scale';
  const args = Object.fromEntries(schema.fields.map(field => [field.name,
    field.kind === 'int' && scaling && !scalarScale.has(schema.id) ? field.sample
      : fieldValue(field, size, pattern, pick, scaling)]));
  const repaired = repair(schema, args, pick, size, scaling);
  return { args: repaired, input: serializeInput(schema, repaired), size: largestFieldSize(schema, repaired), tier };
}

export function generateStressInputs(schema: InputSchema, seed = 1439, maxCases = 36): GeneratedInput[] {
  const boundary: readonly [number, Pattern][] = [[0, 'minimum'], [1, 'single'], [5,'same'], [7,'negative'], [8,'sorted'], [8,'reverse']];
  const pick = rng(seed);
  const cases = [
    ...boundary.map(([size, pattern], i) => generate(schema, size, pattern, 1439 + i, 'boundary')),
    ...Array.from({ length: 30 }, () => generate(schema, 2 + pick(14), 'random', pick(2 ** 31), 'random')),
  ];
  const unique = new Map<string, GeneratedInput>();
  for (const entry of cases) if (!unique.has(entry.input)) unique.set(entry.input, entry);
  return [...unique.values()].slice(0, maxCases);
}

export function generateScaleInputs(schema: InputSchema): GeneratedInput[] {
  const unique = new Map<number, GeneratedInput>();
  for (const size of scaleSizes) {
    const entry = generate(schema, size, 'random', 403, 'scale');
    if (entry.size > 0 && !unique.has(entry.size)) unique.set(entry.size, entry);
  }
  if (unique.size < 3) {
    const max = Math.max(1, ...unique.keys());
    for (const factor of [0.15, 0.35, 0.65]) {
      const n = Math.max(1, Math.round(max * factor));
      const entry = generate(schema, n, 'random', 403, 'scale');
      if (entry.size > 0 && !unique.has(entry.size)) unique.set(entry.size, entry);
    }
  }
  return [...unique.values()].sort((a, b) => a.size - b.size);
}

const structural = new Set(['merge-sorted-array-inplace', 'single-element-in-a-sorted-array', 'valid-mountain-peak',
  'triangle-min-path-sum', 'rotate-image', 'min-falling-path-sum-grid', 'search-a-2d-matrix-ii', 'flood-fill',
  'validate-stack-push-pop', 'score-of-parentheses', 'strip-outer-parentheses', 'roman-to-integer', 'basic-calculator-parentheses',
  'word-pattern', 'keys-and-rooms', 'town-judge-finder', 'graph-path-existence', 'bst-range-sum-query', 'bst-min-absolute-diff',
  'lowest-common-ancestor-binary-tree', 'parity-check-unmatched-packet', 'missing-sequence-number', 'baseball-score-tracker',
  'spreadsheet-postfix-formula-engine', 'leaderboard-bst-kth-rank', 'regular-expression-matching',
  'metric-next-higher-lookup', 'min-cost-to-cut-a-stick', 'build-pipeline-cycle-check', 'two-team-conflict-partition',
  'fiber-network-redundant-link', 'mesh-broadcast-propagation-time', 'airline-budget-k-layovers', 'shipping-lane-convoy-clusters']);

export function shrinkInputs(schema: InputSchema, current: GeneratedInput, granularity: number) {
  const candidates: GeneratedInput[] = [];
  const weight = inputWeight(current.args);
  const add = (args: InputArgs) => {
    const input = serializeInput(schema, args);
    if (inputWeight(args) < weight) candidates.push({ args, input, size: largestFieldSize(schema, args), tier: current.tier });
  };
  if (structural.has(schema.id)) {
    for (let divisor = 2; divisor <= granularity * 2; divisor *= 2) {
      const size = Math.max(1, Math.floor(current.size / divisor));
      add(generate(schema, size, 'random', 727, current.tier).args);
    }
    return candidates;
  }
  for (const field of schema.fields) {
    const value = current.args[field.name];
    if (field.kind === 'tree' || field.kind === 'graph' || typeof value !== 'string' && !Array.isArray(value)) continue;
    const min = field.length?.min ?? 1;
    if (value.length <= min) continue;
    const width = Math.max(1, Math.ceil(value.length / granularity));
    for (let i = 0; i < value.length; i += width) {
      const remaining = typeof value === 'string' ? value.slice(0, i) + value.slice(i + width)
        : [...value.slice(0, i), ...value.slice(i + width)];
      if (remaining.length < min) continue;
      if (schema.id === 'two-sum') {
        if (!array(remaining).includes(-100_001) || !array(remaining).includes(-100_000)) continue;
        add({ ...current.args, [field.name]: remaining });
      } else {
        add(repair(schema, { ...current.args, [field.name]: remaining }, rng(727), remaining.length));
      }
    }
  }
  return candidates;
}
