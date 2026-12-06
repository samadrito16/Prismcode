export interface ParsedInputArg {
  name?: string;
  jsonLiteral: string;
  rawValue: unknown;
}

export interface ParsedTestInput {
  args: ParsedInputArg[];
  kwargs: Record<string, unknown>;
  isNamed: boolean;
  isJsonArgArray?: boolean;
  isRawStdinOnly: boolean;
  stdinLines: string;
}

export function toCamelCaseKey(key: string): string {
  return key.replace(/_([a-zA-Z0-9])/g, (_m, ch: string) => ch.toUpperCase());
}

export function toSnakeCaseKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/__+/g, '_')
    .toLowerCase();
}

/**
 * Splits a raw test-case input string on top-level commas or newlines,
 * respecting nested brackets/parens/braces and single/double-quoted strings.
 */
export function splitTopLevelInputParts(raw: string): string[] {
  const parts: string[] = [];
  let bracketDepth = 0;
  let braceDepth = 0;
  let parenDepth = 0;
  let quoteChar: '"' | "'" | null = null;
  let escaped = false;
  let start = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (quoteChar) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quoteChar) {
        quoteChar = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quoteChar = ch;
    } else if (ch === '[') {
      bracketDepth += 1;
    } else if (ch === ']' && bracketDepth > 0) {
      bracketDepth -= 1;
    } else if (ch === '{') {
      braceDepth += 1;
    } else if (ch === '}' && braceDepth > 0) {
      braceDepth -= 1;
    } else if (ch === '(') {
      parenDepth += 1;
    } else if (ch === ')' && parenDepth > 0) {
      parenDepth -= 1;
    } else if (
      bracketDepth === 0 &&
      braceDepth === 0 &&
      parenDepth === 0 &&
      (ch === ',' || ch === '\n' || ch === '\r')
    ) {
      const slice = raw.slice(start, i).trim();
      if (slice) parts.push(slice);
      start = i + 1;
    }
  }

  const tail = raw.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

/**
 * Converts a Python/JS-ish literal token (single quotes, True/False/None, tuples)
 * into a parsed JS value and canonical RFC-8259 JSON string.
 */
export function parseFlexibleLiteral(token: string): { value: unknown; jsonLiteral: string; parsedAsStructured: boolean } {
  const trimmed = token.trim();
  if (!trimmed) {
    return { value: '', jsonLiteral: '""', parsedAsStructured: false };
  }

  // 1. Fast path: already valid JSON
  try {
    const parsed = JSON.parse(trimmed);
    return { value: parsed, jsonLiteral: JSON.stringify(parsed), parsedAsStructured: true };
  } catch {
    // Continue to relaxed literal normalization
  }

  // 2. Python boolean / null literals
  if (trimmed === 'True') return { value: true, jsonLiteral: 'true', parsedAsStructured: true };
  if (trimmed === 'False') return { value: false, jsonLiteral: 'false', parsedAsStructured: true };
  if (trimmed === 'None' || trimmed === 'undefined' || trimmed === 'nil') {
    return { value: null, jsonLiteral: 'null', parsedAsStructured: true };
  }

  // 3. Single-quoted string literal: 'abc'
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    const inner = trimmed.slice(1, -1).replace(/\\'/g, "'");
    return { value: inner, jsonLiteral: JSON.stringify(inner), parsedAsStructured: true };
  }

  // 4. Tuple syntax: (1, 2, 3) -> [1, 2, 3]
  if (trimmed.length >= 2 && trimmed.startsWith('(') && trimmed.endsWith(')')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return { value: [], jsonLiteral: '[]', parsedAsStructured: true };
    const items = splitTopLevelInputParts(inner).map((part) => parseFlexibleLiteral(part).value);
    return { value: items, jsonLiteral: JSON.stringify(items), parsedAsStructured: true };
  }

  // 5. Relaxed array / object with single quotes or Python literals: ['a', 'b'], [True, None]
  if (
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('{') && trimmed.endsWith('}'))
  ) {
    const normalized = normalizeRelaxedJsonText(trimmed);
    try {
      const parsed = JSON.parse(normalized);
      return { value: parsed, jsonLiteral: JSON.stringify(parsed), parsedAsStructured: true };
    } catch {
      // Fall through if not JSON-like
    }
  }

  // 6. Plain unquoted string/token fallback
  return { value: trimmed, jsonLiteral: JSON.stringify(trimmed), parsedAsStructured: false };
}

function normalizeRelaxedJsonText(raw: string): string {
  let out = '';
  let quoteChar: '"' | "'" | null = null;
  let escaped = false;
  let tokenBuf = '';

  const flushToken = () => {
    if (!tokenBuf) return;
    if (tokenBuf === 'True') out += 'true';
    else if (tokenBuf === 'False') out += 'false';
    else if (tokenBuf === 'None' || tokenBuf === 'undefined' || tokenBuf === 'nil') out += 'null';
    else out += tokenBuf;
    tokenBuf = '';
  };

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (quoteChar) {
      if (escaped) {
        escaped = false;
        if (quoteChar === "'" && ch === "'") {
          out += "'";
        } else {
          out += '\\' + ch;
        }
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === quoteChar) {
        out += '"';
        quoteChar = null;
        continue;
      }
      if (quoteChar === "'" && ch === '"') {
        out += '\\"';
        continue;
      }
      out += ch;
      continue;
    }

    if (ch === '"' || ch === "'") {
      flushToken();
      quoteChar = ch;
      out += '"';
      continue;
    }

    if (/[A-Za-z0-9_]/.test(ch)) {
      tokenBuf += ch;
    } else {
      flushToken();
      out += ch;
    }
  }
  flushToken();
  return out;
}

const NAMED_ASSIGNMENT_RE = /^([a-zA-Z_$][\w$]*)\s*=\s*([\s\S]+)$/;

/**
 * Parses a raw test case input into structured arguments, normalized kwargs
 * (with snake_case <-> camelCase aliases), and normalized stdin lines.
 */
export function parseTestCaseInput(rawInput: string | undefined): ParsedTestInput {
  const raw = (rawInput ?? '').replace(/\r\n/g, '\n').trim();
  if (!raw) {
    return { args: [], kwargs: {}, isNamed: false, isRawStdinOnly: false, stdinLines: '' };
  }

  // First check top-level parts (comma or newline separated)
  const parts = splitTopLevelInputParts(raw);
  const allNamed = parts.length > 0 && parts.every((p) => NAMED_ASSIGNMENT_RE.test(p));

  if (allNamed) {
    const args: ParsedInputArg[] = [];
    const kwargs: Record<string, unknown> = {};
    for (const part of parts) {
      const match = part.match(NAMED_ASSIGNMENT_RE);
      if (!match) continue;
      const key = match[1];
      const valText = match[2].trim();
      const { value, jsonLiteral } = parseFlexibleLiteral(valText);
      args.push({ name: key, jsonLiteral, rawValue: value });
      kwargs[key] = value;
      const camel = toCamelCaseKey(key);
      const snake = toSnakeCaseKey(key);
      if (!(camel in kwargs)) kwargs[camel] = value;
      if (!(snake in kwargs)) kwargs[snake] = value;
    }
    return {
      args,
      kwargs,
      isNamed: true,
      isRawStdinOnly: false,
      stdinLines: args.map((a) => a.jsonLiteral).join('\n'),
    };
  }

  // Single valid JSON expression: arrays represent positional argument tuples (e.g. "[[1,2], 3]"),
  // scalars/objects represent a single argument.
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const args: ParsedInputArg[] = parsed.map((item) => ({
        jsonLiteral: JSON.stringify(item),
        rawValue: item,
      }));
      return {
        args,
        kwargs: {},
        isNamed: false,
        isJsonArgArray: true,
        isRawStdinOnly: false,
        stdinLines: args.map((a) => a.jsonLiteral).join('\n'),
      };
    }
    const jsonLiteral = JSON.stringify(parsed);
    return {
      args: [{ jsonLiteral, rawValue: parsed }],
      kwargs: {},
      isNamed: false,
      isRawStdinOnly: false,
      stdinLines: jsonLiteral,
    };
  } catch {
    // Continue to multi-part unnamed / raw stdin detection
  }

  // Multi-part unnamed structured args (e.g. "[2, 7, 11, 15]\n9" or "[2, 7, 11, 15], 9")
  if (parts.length > 1) {
    const parsedParts = parts.map((part) => ({
      part,
      ...parseFlexibleLiteral(part),
    }));
    const allStructured = parsedParts.every((p) => p.parsedAsStructured);
    if (allStructured) {
      const args: ParsedInputArg[] = parsedParts.map((p) => ({
        jsonLiteral: p.jsonLiteral,
        rawValue: p.value,
      }));
      return {
        args,
        kwargs: {},
        isNamed: false,
        isRawStdinOnly: false,
        stdinLines: args.map((a) => a.jsonLiteral).join('\n'),
      };
    }
  }

  // Single relaxed literal (e.g. "'abc'", "True", "(1, 2)", "['a', 'b']")
  const single = parseFlexibleLiteral(raw);
  if (single.parsedAsStructured) {
    return {
      args: [{ jsonLiteral: single.jsonLiteral, rawValue: single.value }],
      kwargs: {},
      isNamed: false,
      isRawStdinOnly: false,
      stdinLines: single.jsonLiteral,
    };
  }

  // Raw plain-text stdin (e.g. "5\n1 2 3 4 5")
  return {
    args: [{ jsonLiteral: JSON.stringify(raw), rawValue: raw }],
    kwargs: {},
    isNamed: false,
    isRawStdinOnly: true,
    stdinLines: raw,
  };
}
