import {
  cValueCodec,
  cppValueCodec,
  goValueCodec,
  javaValueCodec,
  rustValueCodec,
} from './valueCodecs.js';
import {
  parseTestCaseInput,
  toCamelCaseKey,
  toSnakeCaseKey,
} from './inputParser.js';
import {
  SENTINEL_START,
  SENTINEL_END,
  SENTINEL_CASE_START,
  SENTINEL_CASE_END,
  SENTINEL_ERROR_START,
  SENTINEL_ERROR_END,
  SENTINEL_CASE_DELIMITER,
  SENTINEL_RUNTIME,
  type TestCaseInput,
} from './types.js';

function resolveHintName(candidates: string[], hint?: string): string | undefined {
  if (candidates.length === 0) return undefined;
  if (hint) {
    const exact = candidates.find((c) => c === hint);
    if (exact) return exact;
    const camel = toCamelCaseKey(hint);
    const snake = toSnakeCaseKey(hint);
    const matched = candidates.find((c) => c === camel || c === snake || c.toLowerCase() === hint.toLowerCase());
    if (matched) return matched;
  }
  return candidates.at(-1);
}

function normalizeCasesForCompiledStdin(testCases: TestCaseInput[]): TestCaseInput[] {
  return testCases.map((tc) => {
    const parsed = parseTestCaseInput(tc.input);
    if (parsed.isRawStdinOnly || parsed.args.length === 0) {
      return tc;
    }
    return {
      ...tc,
      input: parsed.args.map((arg) => arg.jsonLiteral).join(', '),
    };
  });
}

function projectStdinCases(testCases: TestCaseInput[]): TestCaseInput[] {
  return testCases.map((tc) => {
    const parsed = parseTestCaseInput(tc.input);
    return {
      ...tc,
      input: parsed.stdinLines,
    };
  });
}

export interface HarnessResult {
  code: string;
  stdin: string;
}

export interface BatchHarnessOptions {
  earlyExit?: boolean;
  orderInvariant?: boolean;
  functionNameHint?: string;
  measureDuration?: boolean;
  preserveNullReturn?: boolean;
}

/**
 * Serializes test cases into line-delimited format for languages without a built-in JSON parser (e.g. Java, C++, C, Go, Rust).
 */
function formatDelimitedCasesStdin(testCases: TestCaseInput[]): string {
  return testCases
    .map((tc) => `${SENTINEL_CASE_DELIMITER} ${tc.caseNumber}\n${tc.input}`)
    .join('\n');
}

function splitTopLevelParams(rawParams: string): string[] {
  const parts: string[] = [];
  let angleDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let start = 0;

  for (let i = 0; i < rawParams.length; i += 1) {
    const ch = rawParams[i];
    if (ch === '<') angleDepth += 1;
    else if (ch === '>' && angleDepth > 0) angleDepth -= 1;
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;
    else if (ch === ',' && angleDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
      const part = rawParams.slice(start, i).trim();
      if (part) parts.push(part);
      start = i + 1;
    }
  }
  const tail = rawParams.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

// --- C Signature Analysis ---

type CParamKind =
  | 'int'
  | 'long'
  | 'double'
  | 'bool'
  | 'char'
  | 'string'
  | 'int_array'
  | 'char_array'
  | 'string_array'
  | 'opt_int_array'
  | 'int_matrix'
  | 'char_matrix'
  | 'out_size'
  | 'out_col_sizes';

interface CLogicalParam {
  kind: CParamKind;
  name: string;
}

interface CSigInfo {
  fnName: string;
  returnType: string;
  hasReturnSize: boolean;
  hasReturnColSizes: boolean;
  params: CLogicalParam[];
}

function stripCCommentsAndDirectives(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/^\s*#[^\n]*/gm, ' ');
}

function normalizeCType(rawType: string): string {
  return rawType
    .replace(/\b(?:const|static|inline|unsigned|signed)\b/g, ' ')
    .replace(/\s*\*\s*/g, '*')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitCTypeAndName(paramDecl: string): { type: string; name: string } | null {
  const cleaned = paramDecl.trim();
  if (!cleaned || cleaned === 'void') return null;
  const match = cleaned.match(/^(.+?)([A-Za-z_]\w*)$/);
  if (!match) return null;
  return {
    type: normalizeCType(match[1]),
    name: match[2],
  };
}

function parseCEntrySignature(userCode: string, hint?: string): CSigInfo | null {
  const cleaned = stripCCommentsAndDirectives(userCode);
  const fnRegex = /(?:^|[;{}])\s*([A-Za-z_][\w\s\*]*?)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g;
  const ignoredNames = new Set(['main', 'if', 'for', 'while', 'switch', 'else', 'sizeof']);

  const matches: Array<{ returnType: string; fnName: string; rawParams: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = fnRegex.exec(cleaned)) !== null) {
    const fnName = match[2].trim();
    if (ignoredNames.has(fnName)) continue;
    matches.push({
      returnType: normalizeCType(match[1]),
      fnName,
      rawParams: match[3].trim(),
    });
  }

  if (matches.length === 0) return null;
  const chosenName = resolveHintName(matches.map((m) => m.fnName), hint);
  const chosen = matches.find((m) => m.fnName === chosenName) ?? matches[0];

  const rawList = splitTopLevelParams(chosen.rawParams)
    .map(splitCTypeAndName)
    .filter((item): item is { type: string; name: string } => item !== null);

  const logical: CLogicalParam[] = [];
  let hasReturnSize = false;
  let hasReturnColSizes = false;

  for (let i = 0; i < rawList.length; i += 1) {
    const cur = rawList[i];
    const next1 = rawList[i + 1];
    const next2 = rawList[i + 2];

    if (cur.type === 'int*' && /returnSize/i.test(cur.name)) {
      hasReturnSize = true;
      logical.push({ kind: 'out_size', name: cur.name });
      continue;
    }
    if (cur.type === 'int**' && /returnCol(?:umn)?Sizes?/i.test(cur.name)) {
      hasReturnColSizes = true;
      logical.push({ kind: 'out_col_sizes', name: cur.name });
      continue;
    }
    if (
      cur.type === 'int**' &&
      next1?.type === 'int' &&
      /Size$/i.test(next1.name) &&
      next2?.type === 'int*' &&
      /ColSize/i.test(next2.name)
    ) {
      logical.push({ kind: 'int_matrix', name: cur.name });
      i += 2;
      continue;
    }
    if (
      cur.type === 'char**' &&
      next1?.type === 'int' &&
      /Size$/i.test(next1.name) &&
      next2?.type === 'int*' &&
      /ColSize/i.test(next2.name)
    ) {
      logical.push({ kind: 'char_matrix', name: cur.name });
      i += 2;
      continue;
    }
    if (cur.type === 'char**' && next1?.type === 'int' && /Size$/i.test(next1.name)) {
      logical.push({ kind: 'string_array', name: cur.name });
      i += 1;
      continue;
    }
    if (cur.type === 'OptionalInt*' && next1?.type === 'int' && /Size$/i.test(next1.name)) {
      logical.push({ kind: 'opt_int_array', name: cur.name });
      i += 1;
      continue;
    }
    if (cur.type === 'int*' && next1?.type === 'int' && /Size$/i.test(next1.name)) {
      logical.push({ kind: 'int_array', name: cur.name });
      i += 1;
      continue;
    }
    if (cur.type === 'char*' && next1?.type === 'int' && /Size$/i.test(next1.name)) {
      logical.push({ kind: 'char_array', name: cur.name });
      i += 1;
      continue;
    }
    if (cur.type === 'char*') {
      logical.push({ kind: 'string', name: cur.name });
    } else if (cur.type === 'char') {
      logical.push({ kind: 'char', name: cur.name });
    } else if (cur.type === 'bool' || cur.type === '_Bool') {
      logical.push({ kind: 'bool', name: cur.name });
    } else if (cur.type === 'double' || cur.type === 'float') {
      logical.push({ kind: 'double', name: cur.name });
    } else if (cur.type.includes('long')) {
      logical.push({ kind: 'long', name: cur.name });
    } else {
      logical.push({ kind: 'int', name: cur.name });
    }
  }

  return {
    fnName: chosen.fnName,
    returnType: chosen.returnType,
    hasReturnSize,
    hasReturnColSizes,
    params: logical,
  };
}

function buildCInvocationBlock(sig: CSigInfo | null): string {
  if (!sig) {
    return `
        printf("${SENTINEL_ERROR_START}\\nCould not find a valid C solution function to execute.\\n${SENTINEL_ERROR_END}\\n");
        ca_free_tokens(tokens, tokenCount);
        return false;
    `;
  }

  const inputParams = sig.params.filter((p) => p.kind !== 'out_size' && p.kind !== 'out_col_sizes');
  const declarations: string[] = [];
  const callArgs: string[] = [];
  let tokenIdx = 0;

  for (let idx = 0; idx < sig.params.length; idx += 1) {
    const p = sig.params[idx];
    if (p.kind === 'out_size') {
      callArgs.push('&ca_retSize');
      continue;
    }
    if (p.kind === 'out_col_sizes') {
      callArgs.push('&ca_retColSizes');
      continue;
    }

    const tExpr = `tokens[${tokenIdx}]`;
    tokenIdx += 1;
    const varName = `ca_arg_${idx}`;

    switch (p.kind) {
      case 'int':
        declarations.push(`int ${varName} = ca_parse_int(${tExpr});`);
        callArgs.push(varName);
        break;
      case 'long':
        declarations.push(`long long ${varName} = ca_parse_long(${tExpr});`);
        callArgs.push(varName);
        break;
      case 'double':
        declarations.push(`double ${varName} = ca_parse_double(${tExpr});`);
        callArgs.push(varName);
        break;
      case 'bool':
        declarations.push(`bool ${varName} = ca_parse_bool(${tExpr});`);
        callArgs.push(varName);
        break;
      case 'char':
        declarations.push(`char ${varName} = ca_parse_char(${tExpr});`);
        callArgs.push(varName);
        break;
      case 'string':
        declarations.push(`char* ${varName} = ca_parse_string(${tExpr});`);
        callArgs.push(varName);
        break;
      case 'int_array':
        declarations.push(`int ${varName}_sz = 0; int* ${varName} = ca_parse_int_array(${tExpr}, &${varName}_sz);`);
        callArgs.push(varName, `${varName}_sz`);
        break;
      case 'char_array':
        declarations.push(`int ${varName}_sz = 0; char* ${varName} = ca_parse_char_array(${tExpr}, &${varName}_sz);`);
        callArgs.push(varName, `${varName}_sz`);
        break;
      case 'string_array':
        declarations.push(`int ${varName}_sz = 0; char** ${varName} = ca_parse_string_array(${tExpr}, &${varName}_sz);`);
        callArgs.push(varName, `${varName}_sz`);
        break;
      case 'opt_int_array':
        declarations.push(`int ${varName}_sz = 0; OptionalInt* ${varName} = ca_parse_opt_int_array(${tExpr}, &${varName}_sz);`);
        callArgs.push(varName, `${varName}_sz`);
        break;
      case 'int_matrix':
        declarations.push(
          `int ${varName}_rows = 0; int* ${varName}_cols = NULL; int** ${varName} = ca_parse_int_matrix(${tExpr}, &${varName}_rows, &${varName}_cols);`,
        );
        callArgs.push(varName, `${varName}_rows`, `${varName}_cols`);
        break;
      case 'char_matrix':
        declarations.push(
          `int ${varName}_rows = 0; int* ${varName}_cols = NULL; char** ${varName} = ca_parse_char_matrix(${tExpr}, &${varName}_rows, &${varName}_cols);`,
        );
        callArgs.push(varName, `${varName}_rows`, `${varName}_cols`);
        break;
    }
  }

  let printResultStmt = '';
  const ret = sig.returnType;
  if (ret === 'void') {
    const first = inputParams[0];
    if (first?.kind === 'int_array') printResultStmt = `ca_print_int_array(ca_arg_0, ca_arg_0_sz);`;
    else if (first?.kind === 'char_array') printResultStmt = `ca_print_char_array(ca_arg_0, ca_arg_0_sz);`;
    else if (first?.kind === 'string_array') printResultStmt = `ca_print_string_array(ca_arg_0, ca_arg_0_sz);`;
    else if (first?.kind === 'opt_int_array') printResultStmt = `ca_print_opt_int_array(ca_arg_0, ca_arg_0_sz);`;
    else if (first?.kind === 'int_matrix') printResultStmt = `ca_print_int_matrix(ca_arg_0, ca_arg_0_rows, ca_arg_0_cols);`;
    else if (first?.kind === 'string') printResultStmt = `ca_print_json_string(ca_arg_0);`;
    else printResultStmt = `printf("null");`;
  } else if (ret === 'int**') {
    printResultStmt = `ca_print_int_matrix(ca_res, ca_retSize, ca_retColSizes);`;
  } else if (ret === 'int*') {
    printResultStmt = `ca_print_int_array(ca_res, ca_retSize);`;
  } else if (ret === 'char**') {
    printResultStmt = `ca_print_string_array(ca_res, ca_retSize);`;
  } else if (ret === 'OptionalInt*') {
    printResultStmt = `ca_print_opt_int_array(ca_res, ca_retSize);`;
  } else if (ret === 'char*' && sig.hasReturnSize) {
    printResultStmt = `ca_print_char_array(ca_res, ca_retSize);`;
  } else if (ret === 'char*') {
    printResultStmt = `ca_print_json_string(ca_res);`;
  } else if (ret === 'char') {
    printResultStmt = `char ca_cbuf[2] = { ca_res, '\\0' }; ca_print_json_string(ca_cbuf);`;
  } else if (ret === 'bool' || ret === '_Bool') {
    printResultStmt = `printf("%s", ca_res ? "true" : "false");`;
  } else if (ret === 'double' || ret === 'float') {
    printResultStmt = `if (ca_res == 0.0) printf("0"); else printf("%.10g", ca_res);`;
  } else if (ret.includes('long')) {
    printResultStmt = `printf("%lld", (long long)ca_res);`;
  } else {
    printResultStmt = `printf("%d", ca_res);`;
  }

  return `
        if (tokenCount != ${inputParams.length}) {
            printf("${SENTINEL_ERROR_START}\\nWrong number of arguments\\n${SENTINEL_ERROR_END}\\n");
            ca_free_tokens(tokens, tokenCount);
            return false;
        }
        int ca_retSize = 0;
        int* ca_retColSizes = NULL;
        ${declarations.join('\n        ')}
        ${ret === 'void' ? `${sig.fnName}(${callArgs.join(', ')});` : `${ret} ca_res = ${sig.fnName}(${callArgs.join(', ')});`}
        fflush(stdout);
        printf("\\n${SENTINEL_START}\\n");
        ${printResultStmt}
        printf("\\n${SENTINEL_END}\\n");
        ca_free_tokens(tokens, tokenCount);
        return true;
  `;
}

// --- Go Source Preparation ---

function prepareGoUserSource(userCode: string, hint?: string): {
  userImports: string;
  userBody: string;
  entryFn: string | null;
} {
  let body = userCode.replace(/^\s*package\s+[A-Za-z_]\w*\s*;?\r?\n?/m, '');
  const importBlocks: string[] = [];

  // Extract grouped `import ( ... )` blocks
  body = body.replace(/^\s*import\s*\(([\s\S]*?)\)\s*;?\r?\n?/gm, (_m, inner: string) => {
    importBlocks.push(`import (\n${inner}\n)`);
    return '';
  });

  // Extract single-line `import ... "..."` declarations
  body = body.replace(/^\s*import\s+(?:[A-Za-z_.]\w*\s+)?"[^"]+"\s*;?\r?\n?/gm, (full) => {
    importBlocks.push(full.trim());
    return '';
  });

  const fnMatches = [...body.matchAll(/^\s*func\s+([A-Za-z_]\w*)\s*\(/gm)]
    .map((m) => m[1])
    .filter((name) => name !== 'main');
  const entryFn = resolveHintName(fnMatches, hint) ?? null;

  return {
    userImports: importBlocks.join('\n'),
    userBody: body.trim(),
    entryFn,
  };
}

// --- Rust Signature Analysis ---

interface RustParam {
  passMode: 'owned' | 'ref' | 'mut_ref' | 'str_ref' | 'slice_ref' | 'mut_slice_ref';
  parseType: string;
}

interface RustSigInfo {
  fnName: string;
  params: RustParam[];
  inImplSolution: boolean;
  isUnitReturn: boolean;
}

function parseRustEntrySignature(userCode: string, hint?: string): RustSigInfo | null {
  const inImplSolution = /\bimpl\s+Solution\b/.test(userCode);
  const fnRegex = /^\s*(?:pub\s+)?fn\s+([A-Za-z_]\w*)\s*(?:<[^>]*>)?\s*\(([^)]*)\)\s*(->\s*([^{]+))?\s*\{/gm;
  const candidates: Array<{ fnName: string; rawParams: string; isUnitReturn: boolean }> = [];
  let match: RegExpExecArray | null;
  while ((match = fnRegex.exec(userCode)) !== null) {
    const fnName = match[1];
    if (fnName === 'main') continue;
    const retText = (match[4] || '').trim();
    const isUnitReturn = !match[3] || retText === '()';
    candidates.push({ fnName, rawParams: match[2].trim(), isUnitReturn });
  }
  if (candidates.length === 0) return null;
  const chosenName = resolveHintName(candidates.map((c) => c.fnName), hint);
  const chosen = candidates.find((c) => c.fnName === chosenName) ?? candidates[0];

  const params: RustParam[] = splitTopLevelParams(chosen.rawParams)
    .filter((decl) => decl !== 'self' && decl !== '&self' && decl !== '&mut self')
    .map((decl) => {
    const colonIdx = decl.indexOf(':');
    const rawType = colonIdx >= 0 ? decl.slice(colonIdx + 1).trim() : 'i32';
    const compact = rawType.replace(/\s+/g, ' ').trim();
    if (compact === '&str') {
      return { passMode: 'str_ref', parseType: 'String' };
    }
    const mutSliceMatch = compact.match(/^&mut\s*\[(.+)\]$/);
    if (mutSliceMatch) {
      return { passMode: 'mut_slice_ref', parseType: `Vec<${mutSliceMatch[1].trim()}>` };
    }
    const sliceMatch = compact.match(/^&\s*\[(.+)\]$/);
    if (sliceMatch) {
      return { passMode: 'slice_ref', parseType: `Vec<${sliceMatch[1].trim()}>` };
    }
    if (compact.startsWith('&mut ')) {
      return { passMode: 'mut_ref', parseType: compact.slice(5).trim() };
    }
    if (compact.startsWith('&')) {
      return { passMode: 'ref', parseType: compact.slice(1).trim() };
    }
    return { passMode: 'owned', parseType: compact };
  });

  return { fnName: chosen.fnName, params, inImplSolution, isUnitReturn: chosen.isUnitReturn };
}

function buildRustInvocationBlock(sig: RustSigInfo | null): string {
  if (!sig) {
    return `
        println!("${SENTINEL_ERROR_START}\\nCould not find a valid Rust solution function to execute.\\n${SENTINEL_ERROR_END}");
        return false;
    `;
  }

  const argBindings: string[] = [];
  const callArgs: string[] = [];

  for (let i = 0; i < sig.params.length; i += 1) {
    const p = sig.params[i];
    const varName = `__ca_arg_${i}`;
    argBindings.push(
      `let ${p.passMode === 'mut_ref' || p.passMode === 'mut_slice_ref' ? 'mut ' : ''}${varName} = match __ca_codec::parse::<${p.parseType}>(&tokens[${i}]) {
            Ok(v) => v,
            Err(e) => {
                println!("${SENTINEL_ERROR_START}\\n{}\\n${SENTINEL_ERROR_END}", e);
                return false;
            }
        };`,
    );
    if (p.passMode === 'mut_ref' || p.passMode === 'mut_slice_ref') {
      callArgs.push(`&mut ${varName}`);
    } else if (p.passMode === 'ref' || p.passMode === 'str_ref' || p.passMode === 'slice_ref') {
      callArgs.push(`&${varName}`);
    } else {
      callArgs.push(varName);
    }
  }

  return `
        if tokens.len() != ${sig.params.length} {
            println!("${SENTINEL_ERROR_START}\\nWrong number of arguments\\n${SENTINEL_ERROR_END}");
            return false;
        }
        ${argBindings.join('\n        ')}
        let __ca_panic_cell = std::sync::Arc::new(std::sync::Mutex::new(None::<String>));
        let __ca_panic_hook_cell = std::sync::Arc::clone(&__ca_panic_cell);
        let __ca_prev_hook = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            if let Ok(mut guard) = __ca_panic_hook_cell.lock() {
                *guard = Some(info.to_string());
            }
        }));
        let __ca_outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            ${sig.inImplSolution ? `Solution::${sig.fnName}` : sig.fnName}(${callArgs.join(', ')})
        }));
        std::panic::set_hook(__ca_prev_hook);

        match __ca_outcome {
            Ok(__ca_res) => {
                let _ = std::io::Write::flush(&mut std::io::stdout());
                let __ca_serialized = ${sig.isUnitReturn && sig.params.length > 0 ? '__ca_codec::write(&__ca_arg_0)' : '__ca_codec::write(&__ca_res)'};
                println!("\\n${SENTINEL_START}\\n{}\\n${SENTINEL_END}", __ca_serialized);
                true
            }
            Err(_) => {
                let __ca_msg = __ca_panic_cell
                    .lock()
                    .ok()
                    .and_then(|g| g.clone())
                    .unwrap_or_else(|| "Runtime panic".to_string());
                println!("\\n${SENTINEL_ERROR_START}\\n{}\\n${SENTINEL_ERROR_END}", __ca_msg);
                false
            }
        }
  `;
}

/**
 * Builds execution source code with driver harnesses for Python, JavaScript, TypeScript,
 * Java, C++, C, Go, Rust, and SQL, supporting multi-testcase batch execution in a SINGLE container invocation.
 */
export function buildBatchExecutionSource(
  language: string,
  userCode: string,
  testCases: TestCaseInput[],
  options: BatchHarnessOptions = {},
): HarnessResult {
  const lang = language.toLowerCase().trim();
  const trimmed = userCode.trim();
  const cases = testCases.length > 0 ? testCases : [{ caseNumber: 1, input: '', expected: '' }];

  // 1. Python Batch Driver Harness
  if (lang === 'python' || lang === 'python_pandas') {
    const usesStdinMain =
      trimmed.includes('sys.stdin') ||
      /\binput\s*\(/.test(trimmed) ||
      /if\s+__name__\s*==\s*['"]__main__['"]/.test(trimmed);

    const stdinPayload = JSON.stringify({
      earlyExit: Boolean(options.earlyExit),
      cases: cases.map((c) => {
        const parsed = parseTestCaseInput(c.input);
        return {
          caseNumber: c.caseNumber,
          input: c.input,
          parsedArgs: parsed.args.map((a) => a.rawValue),
          parsedKwargs: parsed.isNamed ? parsed.kwargs : undefined,
          isJsonArgArray: parsed.isJsonArgArray || undefined,
          stdinLines: parsed.stdinLines,
          expected: options.earlyExit ? c.expected : undefined,
        };
      }),
    });

    const pythonUserSection = usesStdinMain
      ? `_CA_USER_SOURCE = ${JSON.stringify(trimmed)}`
      : trimmed;

    const pythonExecBlock = usesStdinMain
      ? `
            real_stdin = sys.stdin
            sys.stdin = io.StringIO(tc.get("stdinLines", c_input))
            try:
                ns = {"__name__": "__main__"}
                ${options.measureDuration ? 'case_start = time.perf_counter()' : ''}
                exec(compile(_CA_USER_SOURCE, "<solution>", "exec"), ns)
                if "main" in ns and callable(ns["main"]) and "if __name__" not in _CA_USER_SOURCE:
                    try:
                        if len(inspect.signature(ns["main"]).parameters) == 0:
                            ns["main"]()
                    except Exception:
                        pass
            finally:
                sys.stdin = real_stdin
            res = None
      `
      : `
            args, kwargs = _parse_py_input(tc)

            fn = None
            if has_solution_class:
                try:
                    sol = globals()['Solution']()
                    methods = [m for m in dir(sol) if not m.startswith('_') and callable(getattr(sol, m))]
                    for cand in candidates:
                        if hasattr(sol, cand) and callable(getattr(sol, cand)):
                            fn = getattr(sol, cand)
                            break
                    if fn is None and methods:
                        fn = getattr(sol, methods[-1])
                except Exception:
                    pass

            if fn is None:
                for cand in candidates:
                    if cand in globals() and callable(globals()[cand]):
                        fn = globals()[cand]
                        break

            if fn is None:
                reserved = {'sys', 'json', 're', 'inspect', 'io', 'time', 'ast', '_to_camel', '_to_snake', '_parse_py_input', '_run_batch_driver', 'Solution'}
                user_fns = [val for name, val in list(globals().items())
                            if callable(val) and not name.startswith('_') and name not in reserved]
                if user_fns:
                    fn = user_fns[-1]

            if fn is None:
                raise RuntimeError("Could not find a valid solution method or function to execute.")

            sig = inspect.signature(fn)
            param_names = list(sig.parameters.keys())
            if param_names and param_names[0] == 'self':
                param_names = param_names[1:]

            ${options.measureDuration ? 'case_start = time.perf_counter()' : ''}
            first_arg_ref = None
            if kwargs:
                norm_kwargs = {}
                for k, v in kwargs.items():
                    norm_kwargs[k] = v
                    norm_kwargs[_to_camel(k)] = v
                    norm_kwargs[_to_snake(k)] = v
                call_args = []
                for p in param_names:
                    if p in norm_kwargs:
                        call_args.append(norm_kwargs[p])
                    elif _to_camel(p) in norm_kwargs:
                        call_args.append(norm_kwargs[_to_camel(p)])
                    elif _to_snake(p) in norm_kwargs:
                        call_args.append(norm_kwargs[_to_snake(p)])
                if len(call_args) == len(param_names):
                    first_arg_ref = call_args[0] if call_args else None
                    res = fn(*call_args)
                else:
                    vals = list(kwargs.values())
                    first_arg_ref = vals[0] if vals else None
                    res = fn(*vals)
            elif args is not None:
                if tc.get("isJsonArgArray") and len(param_names) == 1 and len(args) != 1:
                    first_arg_ref = args
                    res = fn(args)
                elif len(args) > 0:
                    first_arg_ref = args[0]
                    res = fn(*args)
                else:
                    res = fn()
            else:
                res = fn()
      `;

    const pythonHarness = `
# -*- coding: utf-8 -*-
import sys, json, re, inspect, io, time, ast

${pythonUserSection}

def _to_camel(key):
    return re.sub(r'_([a-zA-Z0-9])', lambda m: m.group(1).upper(), key)

def _to_snake(key):
    s = re.sub(r'([a-z0-9])([A-Z])', r'\\1_\\2', key)
    return re.sub(r'__+', '_', s).lower()

def _parse_py_input(tc):
    if isinstance(tc.get("parsedKwargs"), dict):
        return [], tc["parsedKwargs"]
    if isinstance(tc.get("parsedArgs"), list):
        return tc["parsedArgs"], {}
    raw = tc.get("input", "")
    if not raw:
        return [], {}
    raw = raw.strip()

    try:
        data = json.loads(raw)
        return [data], {}
    except Exception:
        pass

    parts = re.split(r',\\s*(?=[a-zA-Z_]\\w*\\s*=)', raw)
    is_named = any(re.match(r'^[a-zA-Z_]\\w*\\s*=', p) for p in parts)
    if is_named:
        scope = {}
        for p in parts:
            idx = p.find('=')
            if idx != -1:
                k = p[:idx].strip()
                v_str = p[idx+1:].strip()
                try:
                    scope[k] = json.loads(v_str)
                except Exception:
                    try:
                        scope[k] = ast.literal_eval(v_str)
                    except (ValueError, SyntaxError):
                        scope[k] = v_str
        return [], scope

    return [raw], {}

def _run_batch_driver():
    raw_all = sys.stdin.read().strip()
    try:
        batch_payload = json.loads(raw_all)
    except Exception:
        batch_payload = {"earlyExit": False, "cases": [{"caseNumber": 1, "input": raw_all}]}

    early_exit = bool(batch_payload.get("earlyExit", False))
    test_cases = batch_payload.get("cases", [])

    hint = ${JSON.stringify(options.functionNameHint || '')}
    candidates = [
        hint, _to_snake(hint) if hint else '', _to_camel(hint) if hint else '',
        'two_sum', 'twoSum', 'is_valid', 'isValid',
        'length_of_longest_substring', 'lengthOfLongestSubstring',
        'max_area', 'maxArea', 'find_median_sorted_arrays',
        'findMedianSortedArrays', 'solution', 'solve'
    ]
    candidates = [c for c in dict.fromkeys(candidates) if c]

    has_solution_class = 'Solution' in globals() and isinstance(globals()['Solution'], type)

    for tc in test_cases:
        c_num = tc.get("caseNumber", 1)
        c_input = tc.get("input", "")

        user_stdout_buffer = io.StringIO()
        real_stdout = sys.stdout
        sys.stdout = user_stdout_buffer

        ${options.measureDuration ? "case_start = None" : ""}
        failed = False
        err_msg = ""
        res = None
        first_arg_ref = None

        try:
            ${pythonExecBlock}
        except Exception as e:
            failed = True
            import traceback
            err_msg = traceback.format_exc()
        finally:
            ${options.measureDuration ? 'case_finish = time.perf_counter()' : ''}
            sys.stdout = real_stdout
            user_logs = user_stdout_buffer.getvalue()

        sys.stdout.write(f"${SENTINEL_CASE_START} {c_num}\\n")
        if user_logs and not (${usesStdinMain ? 'True' : 'False'} or (res is None and user_logs.strip())):
            sys.stdout.write(user_logs)
            if not user_logs.endswith('\\n'):
                sys.stdout.write('\\n')

        if failed:
            sys.stdout.write("${SENTINEL_ERROR_START}\\n")
            sys.stdout.write(err_msg.strip() if err_msg else "Runtime Error")
            sys.stdout.write("\\n${SENTINEL_ERROR_END}\\n")
        else:
            sys.stdout.write("${SENTINEL_START}\\n")
            if res is None and user_logs.strip():
                sys.stdout.write(user_logs.strip())
            elif res is None and isinstance(first_arg_ref, (list, dict)) and not ${options.preserveNullReturn ? 'True' : 'False'}:
                sys.stdout.write(json.dumps(first_arg_ref, separators=(',', ':')))
            elif isinstance(res, bool):
                sys.stdout.write("true" if res else "false")
            elif res is None:
                sys.stdout.write("null")
            else:
                try:
                    sys.stdout.write(json.dumps(res, separators=(',', ':')))
                except Exception:
                    sys.stdout.write(str(res))
            sys.stdout.write("\\n${SENTINEL_END}\\n")

        ${options.measureDuration ? `if not failed and case_start is not None:\n            sys.stdout.write(f"${SENTINEL_RUNTIME} {(case_finish - case_start) * 1000:.9f}\\n")` : ""}
        sys.stdout.write(f"${SENTINEL_CASE_END} {c_num}\\n")

        if failed and early_exit:
            break

if __name__ == '__main__':
    _run_batch_driver()
`;
    return { code: pythonHarness, stdin: stdinPayload };
  }

  // 2. JavaScript Batch Driver Harness
  if (lang === 'javascript' || lang === 'node' || lang === 'js') {
    const usesStdinMain =
      trimmed.includes('readFileSync(0') ||
      trimmed.includes('process.stdin') ||
      (trimmed.includes('fs') && trimmed.includes('readFileSync'));

    const stdinPayload = JSON.stringify({
      earlyExit: Boolean(options.earlyExit),
      cases: cases.map((c) => {
        const parsed = parseTestCaseInput(c.input);
        return {
          caseNumber: c.caseNumber,
          input: c.input,
          parsedArgs: parsed.args.map((a) => a.rawValue),
          parsedKwargs: parsed.isNamed ? parsed.kwargs : undefined,
          isJsonArgArray: parsed.isJsonArgArray || undefined,
          stdinLines: parsed.stdinLines,
          expected: options.earlyExit ? c.expected : undefined,
        };
      }),
    });

    const jsUserSection = usesStdinMain
      ? `const __caUserSrc = ${JSON.stringify(trimmed)};`
      : trimmed;

    const jsExecBlock = usesStdinMain
      ? `
      const caseStdin = typeof tc.stdinLines === 'string' ? tc.stdinLines : cInput;
      const mockFs = Object.assign({}, fs, {
        readFileSync: function(fd, enc) {
          if (fd === 0 || fd === '/dev/stdin') return enc ? caseStdin : Buffer.from(caseStdin);
          return fs.readFileSync(fd, enc);
        }
      });
      const mockRequire = function(mod) { return mod === 'fs' ? mockFs : require(mod); };
      const mockProcess = Object.assign({}, process, {
        stdin: Object.assign({}, process.stdin, { read: () => caseStdin }),
        stdout: { write: (chunk) => { caseLogs.push(String(chunk).replace(/\\n$/, '')); return true; } }
      });
      const runner = new Function('require', 'process', 'console', __caUserSrc);
      ${options.measureDuration ? 'caseStart = performance.now();' : ''}
      runner(mockRequire, mockProcess, console);
      ${options.measureDuration ? 'caseDuration = performance.now() - caseStart;' : ''}
      `
      : `
      const { args, kwargs } = parseInput(tc);

      let fn = null;
      const toCamel = (k) => k.replace(/_([a-zA-Z0-9])/g, (_, ch) => ch.toUpperCase());
      const toSnake = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/__+/g, '_').toLowerCase();
      const hint = ${JSON.stringify(options.functionNameHint || '')};
      const candidates = Array.from(new Set([
        hint, hint ? toCamel(hint) : '', hint ? toSnake(hint) : '',
        'twoSum', 'two_sum', 'isValid', 'is_valid',
        'lengthOfLongestSubstring', 'maxArea', 'findMedianSortedArrays',
        'solution', 'solve'
      ].filter(Boolean)));

      if (typeof Solution === 'function') {
        try {
          const inst = new Solution();
          const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(inst)).filter(m => m !== 'constructor');
          for (const cand of candidates) {
            if (typeof inst[cand] === 'function') {
              fn = inst[cand].bind(inst);
              break;
            }
          }
          if (!fn && methods.length > 0) {
            fn = inst[methods[methods.length - 1]].bind(inst);
          }
        } catch (_) {}
      }

      if (!fn) {
        for (const name of candidates) {
          try {
            const cand = eval('typeof ' + name + ' === "function" ? ' + name + ' : null');
            if (cand) { fn = cand; break; }
          } catch (_) {}
        }
      }

      if (!fn) {
        const fnRegex = /(?:function\\s+([a-zA-Z_$][\\w$]*)|(?:const|let|var)\\s+([a-zA-Z_$][\\w$]*)\\s*=\\s*(?:function|\\([^)]*\\)\\s*=>|[a-zA-Z_$][\\w$]*\\s*=>))/g;
        let match;
        const found = [];
        while ((match = fnRegex.exec(${JSON.stringify(trimmed)})) !== null) {
          const declaredName = match[1] || match[2];
          if (declaredName && declaredName !== 'require' && declaredName !== 'parseInput') {
            found.push(declaredName);
          }
        }
        for (let i = found.length - 1; i >= 0; i--) {
          try {
            const cand = eval('typeof ' + found[i] + ' === "function" ? ' + found[i] + ' : null');
            if (cand) { fn = cand; break; }
          } catch (_) {}
        }
      }

      if (!fn) throw new Error("Could not find a valid solution function or class method.");

      ${options.measureDuration ? 'caseStart = performance.now();' : ''}
      const parsedArgsArr = Array.isArray(args) ? args : [];
      const paramNamesForArgs = extractParamNames(fn);
      if (kwargs && Object.keys(kwargs).length > 0) {
        const normKw = {};
        for (const [k, v] of Object.entries(kwargs)) {
          normKw[k] = v;
          normKw[toCamel(k)] = v;
          normKw[toSnake(k)] = v;
        }
        if (paramNamesForArgs.length > 0 && paramNamesForArgs.every(p => Object.prototype.hasOwnProperty.call(normKw, p))) {
          const callArgs = paramNamesForArgs.map(p => normKw[p]);
          firstArgRef = callArgs[0];
          result = fn(...callArgs);
        } else {
          const vals = Object.values(kwargs);
          firstArgRef = vals[0];
          result = fn(...vals);
        }
      } else if (tc.isJsonArgArray && paramNamesForArgs.length === 1 && parsedArgsArr.length !== 1) {
        firstArgRef = parsedArgsArr;
        result = fn(parsedArgsArr);
      } else if (parsedArgsArr.length > 0) {
        firstArgRef = parsedArgsArr[0];
        result = fn(...parsedArgsArr);
      } else {
        result = fn();
      }
      ${options.measureDuration ? "caseDuration = performance.now() - caseStart;" : ""}
      `;

    const jsHarness = `
${jsUserSection}

(function() {
  const fs = require('fs');

  function extractParamNames(fn) {
    const src = fn.toString().replace(/\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*/g, '');
    const open = src.indexOf('(');
    if (open === -1) return [];
    let depth = 0, end = -1;
    for (let i = open; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end === -1) return [];
    const inner = src.slice(open + 1, end).trim();
    if (!inner) return [];
    const names = [];
    let pDepth = 0, bDepth = 0, cDepth = 0, start = 0;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === '(') pDepth++;
      else if (ch === ')') pDepth--;
      else if (ch === '[') bDepth++;
      else if (ch === ']') bDepth--;
      else if (ch === '{') cDepth++;
      else if (ch === '}') cDepth--;
      else if (ch === ',' && pDepth === 0 && bDepth === 0 && cDepth === 0) {
        const name = inner.slice(start, i).trim().replace(/^\\.\\.\\./, '').split(/[\\s:=]/)[0];
        if (name) names.push(name);
        start = i + 1;
      }
    }
    const tail = inner.slice(start).trim().replace(/^\\.\\.\\./, '').split(/[\\s:=]/)[0];
    if (tail) names.push(tail);
    return names;
  }

  function parseInput(tc) {
    if (tc && tc.parsedKwargs && typeof tc.parsedKwargs === 'object') {
      return { args: [], kwargs: tc.parsedKwargs };
    }
    if (tc && Array.isArray(tc.parsedArgs)) {
      return { args: tc.parsedArgs, kwargs: {} };
    }
    let raw = tc && tc.input ? String(tc.input).trim() : '';
    if (!raw) return { args: [], kwargs: {} };

    try {
      const parsed = JSON.parse(raw);
      return { args: [parsed], kwargs: {} };
    } catch (_) {}

    const parts = raw.split(/,\\s*(?=[a-zA-Z_$][\\w$]*\\s*=)/);
    const isNamed = parts.some(p => /^[a-zA-Z_$][\\w$]*\\s*=/.test(p));
    if (isNamed) {
      const kwargs = {};
      for (const p of parts) {
        const idx = p.indexOf('=');
        if (idx !== -1) {
          const k = p.slice(0, idx).trim();
          const v = p.slice(idx + 1).trim();
          try { kwargs[k] = JSON.parse(v); } catch { kwargs[k] = v; }
        }
      }
      return { args: [], kwargs };
    }
    return { args: [raw], kwargs: {} };
  }

  let rawAll = '';
  try { rawAll = fs.readFileSync(0, 'utf-8').trim(); } catch (_) {}

  let batchPayload;
  try {
    batchPayload = JSON.parse(rawAll);
  } catch (_) {
    batchPayload = { earlyExit: false, cases: [{ caseNumber: 1, input: rawAll }] };
  }

  const earlyExit = Boolean(batchPayload.earlyExit);
  const testCases = Array.isArray(batchPayload.cases) ? batchPayload.cases : [];

  for (const tc of testCases) {
    const cNum = tc.caseNumber ?? 1;
    const cInput = tc.input ?? '';
    const caseLogs = [];

    console.log = function(...args) {
      caseLogs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
    };
    console.warn = console.log;
    console.error = console.log;

    let failed = false;
    let errMsg = '';
    let result = undefined;
    let firstArgRef = undefined;
    ${options.measureDuration ? 'let caseStart = 0, caseDuration = 0;' : ''}

    try {
      ${jsExecBlock}
    } catch (err) {
      failed = true;
      errMsg = err && err.stack ? err.stack : String(err);
    }

    process.stdout.write("${SENTINEL_CASE_START} " + cNum + "\\n");
    const stdoutIsResult = ${usesStdinMain ? 'true' : 'false'} || (result === undefined && caseLogs.length > 0 && !(Array.isArray(firstArgRef) || (firstArgRef && typeof firstArgRef === 'object')));
    if (caseLogs.length > 0 && !stdoutIsResult) {
      process.stdout.write(caseLogs.join('\\n') + '\\n');
    }

    if (failed) {
      process.stdout.write("${SENTINEL_ERROR_START}\\n");
      process.stdout.write(errMsg + "\\n");
      process.stdout.write("${SENTINEL_ERROR_END}\\n");
    } else {
      process.stdout.write("${SENTINEL_START}\\n");
      if (stdoutIsResult) {
        process.stdout.write(caseLogs.join('\\n'));
      } else if (result === undefined && (Array.isArray(firstArgRef) || (firstArgRef && typeof firstArgRef === 'object'))) {
        process.stdout.write(JSON.stringify(firstArgRef));
      } else if (result === undefined) {
        process.stdout.write("null");
      } else {
        process.stdout.write(JSON.stringify(result));
      }
      process.stdout.write("\\n${SENTINEL_END}\\n");
    }

    ${options.measureDuration ? `if (!failed) process.stdout.write("${SENTINEL_RUNTIME} " + caseDuration.toFixed(9) + "\\n");` : ""}
    process.stdout.write("${SENTINEL_CASE_END} " + cNum + "\\n");

    if (failed && earlyExit) {
      break;
    }
  }
})();
`;
    return { code: jsHarness, stdin: stdinPayload };
  }

  // 2b. TypeScript (Deno 2.9.7 / TypeScript) Batch Driver Harness
  if (lang === 'typescript' || lang === 'ts') {
    const usesStdinMain =
      trimmed.includes('Deno.stdin') ||
      trimmed.includes('readFileSync(0') ||
      trimmed.includes('process.stdin');

    const stdinPayload = JSON.stringify({
      earlyExit: Boolean(options.earlyExit),
      cases: cases.map((c) => {
        const parsed = parseTestCaseInput(c.input);
        return {
          caseNumber: c.caseNumber,
          input: c.input,
          parsedArgs: parsed.args.map((a) => a.rawValue),
          parsedKwargs: parsed.isNamed ? parsed.kwargs : undefined,
          isJsonArgArray: parsed.isJsonArgArray || undefined,
          stdinLines: parsed.stdinLines,
          expected: options.earlyExit ? c.expected : undefined,
        };
      }),
    });

    let tsImports = '';
    let tsBody = trimmed;
    if (usesStdinMain) {
      tsBody = trimmed.replace(/^\s*import\s+[\s\S]*?;\s*$/gm, (m) => {
        tsImports += m + '\n';
        return '';
      });
    }

    const tsUserSection = usesStdinMain ? tsImports : trimmed;
    const tsExecBlock = usesStdinMain
      ? `
      const caseStdin = typeof tc.stdinLines === 'string' ? tc.stdinLines : cInput;
      const stdinBytes = new TextEncoder().encode(caseStdin);
      let stdinOffset = 0;
      const scopedDeno = {
        stdin: {
          readSync(buf: Uint8Array): number | null {
            if (stdinOffset >= stdinBytes.length) return null;
            const n = Math.min(buf.length, stdinBytes.length - stdinOffset);
            buf.set(stdinBytes.subarray(stdinOffset, stdinOffset + n), 0);
            stdinOffset += n;
            return n;
          },
        },
        stdout: {
          writeSync(buf: Uint8Array): number {
            caseLogs.push(new TextDecoder().decode(buf).replace(/\\n$/, ''));
            return buf.length;
          },
        },
      };
      const scopedProc = {
        stdin: { read: () => caseStdin },
        stdout: { write: (chunk: unknown) => { caseLogs.push(String(chunk).replace(/\\n$/, '')); return true; } },
      };
      ${options.measureDuration ? "caseStart = performance.now();" : ""}
      ((Deno: any, process: any) => {
        ${tsBody}
      })(scopedDeno, scopedProc);
      ${options.measureDuration ? "caseDuration = performance.now() - caseStart;" : ""}
      `
      : `
      const { args, kwargs } = __caParseInput(tc);
      let fn: ((...fnArgs: unknown[]) => unknown) | null = null;
      const hint = ${JSON.stringify(options.functionNameHint || '')};

      const candidates = Array.from(new Set([
        hint,
        hint ? __caToCamel(hint) : '',
        hint ? __caToSnake(hint) : '',
        'twoSum', 'two_sum', 'isValid', 'is_valid',
        'lengthOfLongestSubstring', 'maxArea', 'findMedianSortedArrays',
        'solution', 'solve',
      ].filter(Boolean)));

      for (const name of candidates) {
        try {
          const cand = eval('typeof ' + name + ' === "function" ? ' + name + ' : null');
          if (typeof cand === 'function') {
            fn = cand as (...fnArgs: unknown[]) => unknown;
            break;
          }
        } catch (_) {}
      }

      if (!fn) {
        try {
          const SolCtor = eval('typeof Solution === "function" ? Solution : null');
          if (typeof SolCtor === 'function') {
            const inst = new SolCtor();
            const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(inst)).filter((m) => m !== 'constructor');
            for (const cand of candidates) {
              if (typeof inst[cand] === 'function') {
                fn = inst[cand].bind(inst);
                break;
              }
            }
            if (!fn && methods.length > 0 && typeof inst[methods[methods.length - 1]] === 'function') {
              fn = inst[methods[methods.length - 1]].bind(inst);
            }
          }
        } catch (_) {}
      }

      if (!fn) {
        const fnRegex = /(?:function\\s+([a-zA-Z_$][\\w$]*)|(?:const|let|var)\\s+([a-zA-Z_$][\\w$]*)\\s*=\\s*(?:async\\s+)?(?:function|\\([^)]*\\)(?:\\s*:\\s*[^=]+)?\\s*=>|[a-zA-Z_$][\\w$]*\\s*=>))/g;
        let m: RegExpExecArray | null;
        const found: string[] = [];
        while ((m = fnRegex.exec(${JSON.stringify(trimmed)})) !== null) {
          const declared = m[1] || m[2];
          if (declared && !declared.startsWith('__ca')) {
            found.push(declared);
          }
        }
        for (let i = found.length - 1; i >= 0; i -= 1) {
          try {
            const cand = eval('typeof ' + found[i] + ' === "function" ? ' + found[i] + ' : null');
            if (typeof cand === 'function') {
              fn = cand as (...fnArgs: unknown[]) => unknown;
              break;
            }
          } catch (_) {}
        }
      }

      if (!fn) {
        throw new Error('Could not find a valid TypeScript solution function.');
      }

      ${options.measureDuration ? "caseStart = performance.now();" : ""}
      const kwEntries = Object.entries(kwargs);
      const paramNamesForArgs = __caExtractParamNames(fn);
      if (kwEntries.length > 0) {
        const normalizedKwargs: Record<string, unknown> = {};
        for (const [k, v] of kwEntries) {
          normalizedKwargs[k] = v;
          normalizedKwargs[__caToCamel(k)] = v;
          normalizedKwargs[__caToSnake(k)] = v;
        }
        if (paramNamesForArgs.length > 0 && paramNamesForArgs.every((p) => Object.prototype.hasOwnProperty.call(normalizedKwargs, p))) {
          const callArgs = paramNamesForArgs.map((p) => normalizedKwargs[p]);
          firstArgRef = callArgs[0];
          result = fn(...callArgs);
        } else {
          const vals = Object.values(kwargs);
          firstArgRef = vals[0];
          result = fn(...vals);
        }
      } else if (tc.isJsonArgArray && paramNamesForArgs.length === 1 && args.length !== 1) {
        firstArgRef = args;
        result = fn(args);
      } else if (args.length > 0) {
        firstArgRef = args[0];
        result = fn(...args);
      } else {
        result = fn();
      }
      ${options.measureDuration ? "caseDuration = performance.now() - caseStart;" : ""}
      `;

    const tsHarness = `
${tsUserSection}

(() => {
  const __caReadStdin = (): string => {
    const denoApi = (globalThis as Record<string, any>).Deno;
    if (denoApi?.stdin?.readSync) {
      const chunks: Uint8Array[] = [];
      let total = 0;
      const buf = new Uint8Array(65536);
      while (true) {
        const n: number | null = denoApi.stdin.readSync(buf);
        if (n === null || n === 0) break;
        const copy = buf.slice(0, n);
        chunks.push(copy);
        total += n;
      }
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }
      return new TextDecoder().decode(merged);
    }
    const req = (globalThis as Record<string, any>).require;
    if (typeof req === 'function') {
      return String(req('fs').readFileSync(0, 'utf-8'));
    }
    return '';
  };

  const __caWriteStdout = (text: string): void => {
    const denoApi = (globalThis as Record<string, any>).Deno;
    if (denoApi?.stdout?.writeSync) {
      const bytes = new TextEncoder().encode(text);
      let written = 0;
      while (written < bytes.length) {
        written += denoApi.stdout.writeSync(bytes.subarray(written));
      }
      return;
    }
    const proc = (globalThis as Record<string, any>).process;
    if (proc?.stdout?.write) {
      proc.stdout.write(text);
    }
  };

  const __caSplitTopLevel = (raw: string): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let quoted = false;
    let escaped = false;
    let start = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const c = raw[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (c === '\\\\') escaped = true;
        else if (c === '"') quoted = false;
      } else if (c === '"') {
        quoted = true;
      } else if (c === '[' || c === '{') {
        depth += 1;
      } else if (c === ']' || c === '}') {
        depth -= 1;
      } else if (c === ',' && depth === 0) {
        parts.push(raw.slice(start, i).trim());
        start = i + 1;
      }
    }
    if (start < raw.length) parts.push(raw.slice(start).trim());
    return parts;
  };

  const __caToCamel = (key: string): string =>
    key.replace(/_([a-zA-Z0-9])/g, (_m, ch: string) => ch.toUpperCase());

  const __caToSnake = (key: string): string =>
    key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/__+/g, '_').toLowerCase();

  const __caExtractParamNames = (fn: (...args: unknown[]) => unknown): string[] => {
    const src = fn.toString().replace(/\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*/g, '');
    const open = src.indexOf('(');
    if (open === -1) return [];
    let depth = 0, end = -1;
    for (let i = open; i < src.length; i += 1) {
      if (src[i] === '(') depth += 1;
      else if (src[i] === ')') { depth -= 1; if (depth === 0) { end = i; break; } }
    }
    if (end === -1) return [];
    const inner = src.slice(open + 1, end).trim();
    if (!inner) return [];
    const names: string[] = [];
    let pDepth = 0, bDepth = 0, cDepth = 0, start = 0;
    for (let i = 0; i < inner.length; i += 1) {
      const ch = inner[i];
      if (ch === '(') pDepth += 1;
      else if (ch === ')') pDepth -= 1;
      else if (ch === '[') bDepth += 1;
      else if (ch === ']') bDepth -= 1;
      else if (ch === '{') cDepth += 1;
      else if (ch === '}') cDepth -= 1;
      else if (ch === ',' && pDepth === 0 && bDepth === 0 && cDepth === 0) {
        const name = inner.slice(start, i).trim().replace(/^\\.\\.\\./, '').split(/[\\s:=?]/)[0];
        if (name) names.push(name);
        start = i + 1;
      }
    }
    const tail = inner.slice(start).trim().replace(/^\\.\\.\\./, '').split(/[\\s:=?]/)[0];
    if (tail) names.push(tail);
    return names;
  };

  const __caParseInput = (tc: { input?: string; parsedArgs?: unknown[]; parsedKwargs?: Record<string, unknown> }): { args: unknown[]; kwargs: Record<string, unknown> } => {
    if (tc?.parsedKwargs && typeof tc.parsedKwargs === 'object') {
      return { args: [], kwargs: tc.parsedKwargs };
    }
    if (Array.isArray(tc?.parsedArgs)) {
      return { args: tc.parsedArgs, kwargs: {} };
    }
    const raw = (tc?.input ?? '').trim();
    if (!raw) return { args: [], kwargs: {} };

    try {
      const parsed = JSON.parse(raw);
      return { args: [parsed], kwargs: {} };
    } catch (_) {}

    const parts = __caSplitTopLevel(raw);
    const isNamed = parts.some((p) => /^[a-zA-Z_$][\\w$]*\\s*=/.test(p));
    if (isNamed) {
      const kwargs: Record<string, unknown> = {};
      for (const p of parts) {
        const eq = p.indexOf('=');
        if (eq !== -1) {
          const k = p.slice(0, eq).trim();
          const v = p.slice(eq + 1).trim();
          try {
            kwargs[k] = JSON.parse(v);
          } catch (_) {
            kwargs[k] = v;
          }
        }
      }
      return { args: [], kwargs };
    }
    return { args: [raw], kwargs: {} };
  };

  let rawAll = '';
  try {
    rawAll = __caReadStdin().trim();
  } catch (_) {}

  let batchPayload: { earlyExit?: boolean; cases?: Array<{ caseNumber?: number; input?: string; parsedArgs?: unknown[]; parsedKwargs?: Record<string, unknown>; isJsonArgArray?: boolean; stdinLines?: string }> };
  try {
    batchPayload = JSON.parse(rawAll);
  } catch (_) {
    batchPayload = { earlyExit: false, cases: [{ caseNumber: 1, input: rawAll }] };
  }

  const earlyExit = Boolean(batchPayload.earlyExit);
  const testCases = Array.isArray(batchPayload.cases) ? batchPayload.cases : [];

  for (const tc of testCases) {
    const cNum = tc.caseNumber ?? 1;
    const cInput = tc.input ?? '';
    const caseLogs: string[] = [];

    const origLog = console.log;
    const origWarn = console.warn;
    const origError = console.error;
    const captureLog = (...logArgs: unknown[]) => {
      caseLogs.push(
        logArgs
          .map((a) => (typeof a === 'object' && a !== null ? JSON.stringify(a) : String(a)))
          .join(' '),
      );
    };
    console.log = captureLog;
    console.warn = captureLog;
    console.error = captureLog;

    let failed = false;
    let errMsg = '';
    let result: unknown = undefined;
    let firstArgRef: unknown = undefined;
    ${options.measureDuration ? "let caseStart = 0, caseDuration = 0;" : ""}

    try {
      ${tsExecBlock}
    } catch (err) {
      failed = true;
      errMsg = err instanceof Error ? (err.stack || err.message) : String(err);
    } finally {
      console.log = origLog;
      console.warn = origWarn;
      console.error = origError;
    }

    __caWriteStdout("${SENTINEL_CASE_START} " + cNum + "\\n");
    const stdoutIsResult = ${usesStdinMain ? 'true' : 'false'} || (result === undefined && caseLogs.length > 0 && !(Array.isArray(firstArgRef) || (firstArgRef !== null && typeof firstArgRef === 'object')));
    if (caseLogs.length > 0 && !stdoutIsResult) {
      __caWriteStdout(caseLogs.join('\\n') + '\\n');
    }

    if (failed) {
      __caWriteStdout("${SENTINEL_ERROR_START}\\n" + errMsg + "\\n${SENTINEL_ERROR_END}\\n");
    } else {
      const serialized = stdoutIsResult
        ? caseLogs.join('\\n')
        : result === undefined && (Array.isArray(firstArgRef) || (firstArgRef !== null && typeof firstArgRef === 'object'))
        ? JSON.stringify(firstArgRef)
        : result === undefined
        ? 'null'
        : JSON.stringify(result);
      __caWriteStdout("${SENTINEL_START}\\n" + serialized + "\\n${SENTINEL_END}\\n");
    }

    ${options.measureDuration ? `if (!failed) __caWriteStdout("${SENTINEL_RUNTIME} " + caseDuration.toFixed(9) + "\\n");` : ""}
    __caWriteStdout("${SENTINEL_CASE_END} " + cNum + "\\n");

    if (failed && earlyExit) {
      break;
    }
  }
})();
`;
    return { code: tsHarness, stdin: stdinPayload };
  }

  // 3. Java Batch Driver Harness
  if (lang === 'java') {
    const hasMain = /\bpublic\s+static\s+void\s+main\s*\(/.test(trimmed);
    const stdinCases = hasMain ? projectStdinCases(cases) : normalizeCasesForCompiledStdin(cases);
    const stdinPayload = formatDelimitedCasesStdin(stdinCases);

    let javaUserCode = trimmed;
    if (hasMain) {
      javaUserCode = javaUserCode.replace(/\bpublic\s+class\s+Main\b/g, 'class CaUserMain').replace(/\bclass\s+Main\b/g, 'class CaUserMain');
    } else if (!/\bclass\s+Solution\b/.test(javaUserCode)) {
      const javaImports: string[] = [];
      const body = javaUserCode.replace(/^\s*import\s+[^;]+;\s*$/gm, (m) => {
        javaImports.push(m.trim());
        return '';
      });
      javaUserCode = `${javaImports.join('\n')}\nclass Solution {\n${body}\n}`;
    }

    const javaCaseRunner = hasMain
      ? `
    private static boolean executeCase(Method target, int caseNum, String raw) {
        ByteArrayOutputStream userLogStream = new ByteArrayOutputStream();
        PrintStream originalOut = System.out;
        InputStream originalIn = System.in;
        System.setOut(new PrintStream(userLogStream));
        System.setIn(new ByteArrayInputStream(raw.getBytes(java.nio.charset.StandardCharsets.UTF_8)));

        boolean failed = false;
        String errMsg = "";

        try {
            target.setAccessible(true);
            target.invoke(null, (Object) new String[0]);
        } catch (InvocationTargetException ite) {
            failed = true;
            Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
            errMsg = cause.toString();
        } catch (Exception ex) {
            failed = true;
            errMsg = ex.toString();
        } finally {
            System.setOut(originalOut);
            System.setIn(originalIn);
        }

        System.out.println("${SENTINEL_CASE_START} " + caseNum);
        String userLogs = userLogStream.toString().trim();
        if (failed) {
            System.out.println("${SENTINEL_ERROR_START}");
            System.out.println(errMsg);
            System.out.println("${SENTINEL_ERROR_END}");
        } else {
            System.out.println("${SENTINEL_START}");
            System.out.println(userLogs);
            System.out.println("${SENTINEL_END}");
        }
        System.out.println("${SENTINEL_CASE_END} " + caseNum);
        return !failed;
    }

    private static Method resolveTarget() {
        Class<?>[] candidates = new Class<?>[]{ CaUserMain.class, Solution.class };
        for (Class<?> cls : candidates) {
            try {
                return cls.getDeclaredMethod("main", String[].class);
            } catch (Throwable ignored) {}
        }
        throw new RuntimeException("No main(String[] args) method found.");
    }
      `
      : `
    private static boolean executeCase(Method target, int caseNum, String raw) {
        ByteArrayOutputStream userLogStream = new ByteArrayOutputStream();
        PrintStream originalOut = System.out;
        System.setOut(new PrintStream(userLogStream));

        boolean failed = false;
        String errMsg = "";
        Object res = null;
        Object firstArgRef = null;

        try {
            Solution sol = new Solution();
            Type[] paramTypes = target.getGenericParameterTypes();
            Object[] callArgs = new Object[paramTypes.length];

            List<String> rawTokens = splitTokens(raw);
            for (int i = 0; i < rawTokens.size(); i++) {
                String token = rawTokens.get(i);
                int equals = token.indexOf('=');
                if (equals >= 0 && token.substring(0, equals).trim().matches("[a-zA-Z_][a-zA-Z_0-9]*")) {
                    rawTokens.set(i, token.substring(equals + 1).trim());
                }
            }
            if (rawTokens.size() != paramTypes.length) throw new IllegalArgumentException("Wrong number of arguments");
            for (int i = 0; i < paramTypes.length; i++) {
                String t = i < rawTokens.size() ? rawTokens.get(i) : "";
                callArgs[i] = parseToken(t, paramTypes[i]);
            }
            if (callArgs.length > 0) firstArgRef = callArgs[0];

            target.setAccessible(true);
            Object receiver = Modifier.isStatic(target.getModifiers()) ? null : sol;
            res = target.invoke(receiver, callArgs);
            if (target.getReturnType() == void.class) {
                if (firstArgRef != null) res = firstArgRef;
            }
        } catch (InvocationTargetException ite) {
            failed = true;
            Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
            errMsg = cause.toString();
        } catch (Exception ex) {
            failed = true;
            errMsg = ex.toString();
        } finally {
            System.setOut(originalOut);
        }

        System.out.println("${SENTINEL_CASE_START} " + caseNum);
        String userLogs = userLogStream.toString();
        boolean stdoutIsResult = !failed && target.getReturnType() == void.class && firstArgRef == null && !userLogs.trim().isEmpty();
        if (!userLogs.isEmpty() && !stdoutIsResult) {
            System.out.print(userLogs);
            if (!userLogs.endsWith("\\n")) System.out.println();
        }

        if (failed) {
            System.out.println("${SENTINEL_ERROR_START}");
            System.out.println(errMsg);
            System.out.println("${SENTINEL_ERROR_END}");
        } else {
            System.out.println("${SENTINEL_START}");
            System.out.println(stdoutIsResult ? userLogs.trim() : serializeResult(res));
            System.out.println("${SENTINEL_END}");
        }
        System.out.println("${SENTINEL_CASE_END} " + caseNum);

        return !failed;
    }

    private static Method resolveTarget() {
        Method[] methods = Solution.class.getDeclaredMethods();
        Method target = null;
        String hint = ${JSON.stringify(options.functionNameHint || '')};
        String hintCamel = ${JSON.stringify(options.functionNameHint ? toCamelCaseKey(options.functionNameHint) : '')};
        String hintSnake = ${JSON.stringify(options.functionNameHint ? toSnakeCaseKey(options.functionNameHint) : '')};
        for (Method m : methods) {
            String n = m.getName();
            if (!hint.isEmpty() && (n.equals(hint) || n.equals(hintCamel) || n.equals(hintSnake) || n.equalsIgnoreCase(hint))) {
                target = m;
                break;
            }
        }
        if (target == null) {
            for (Method m : methods) {
                if (Modifier.isPublic(m.getModifiers()) && !m.getName().equals("main")) {
                    target = m;
                }
            }
        }
        if (target == null && methods.length > 0) target = methods[methods.length - 1];
        if (target == null) throw new RuntimeException("No callable method found on class Solution.");
        return target;
    }
      `;

    const javaHarness = `
import java.io.*;
import java.util.*;
import java.lang.reflect.*;

${javaUserCode}

${hasMain ? 'class CaUserMainPlaceholder {}' : ''}

public class Main {
    ${javaValueCodec}
    ${javaCaseRunner}

    public static void main(String[] args) {
        try {
            Method target = resolveTarget();

            BufferedReader reader = new BufferedReader(new InputStreamReader(System.in));
            String line;
            int currentCaseNum = 1;
            StringBuilder currentCaseInput = new StringBuilder();
            boolean hasCase = false;
            boolean earlyExit = ${Boolean(options.earlyExit)};

            while ((line = reader.readLine()) != null) {
                if (line.startsWith("${SENTINEL_CASE_DELIMITER}")) {
                    if (hasCase) {
                        boolean ok = executeCase(target, currentCaseNum, currentCaseInput.toString().trim());
                        if (!ok && earlyExit) return;
                        currentCaseInput = new StringBuilder();
                    }
                    String numStr = line.substring(${SENTINEL_CASE_DELIMITER.length}).trim();
                    try { currentCaseNum = Integer.parseInt(numStr); } catch (Exception e) { currentCaseNum = 1; }
                    hasCase = true;
                } else {
                    currentCaseInput.append(line).append("\\n");
                }
            }

            if (hasCase) {
                executeCase(target, currentCaseNum, currentCaseInput.toString().trim());
            } else if (currentCaseInput.length() > 0) {
                executeCase(target, 1, currentCaseInput.toString().trim());
            }
        } catch (Exception ex) {
            System.err.println(ex.toString());
            System.exit(1);
        }
    }
}
`;
    return { code: javaHarness, stdin: stdinPayload };
  }

  // 4. C++ Batch Driver Harness
  if (lang === 'cpp' || lang === 'c++') {
    const hasMain = /\b(?:int|void)\s+main\s*\(/.test(trimmed);
    const stdinCases = hasMain ? projectStdinCases(cases) : normalizeCasesForCompiledStdin(cases);
    const stdinPayload = formatDelimitedCasesStdin(stdinCases);

    if (hasMain) {
      const cppMainHarness = `
#include <iostream>
#include <sstream>
#include <string>
#include <cstdio>
#ifdef __unix__
#include <unistd.h>
#endif

#define main __ca_user_main
${trimmed}
#undef main

int main() {
    std::string line;
    int currentCaseNum = 1;
    std::string currentCaseInput;
    bool hasCase = false;
    bool earlyExit = ${Boolean(options.earlyExit)};

    auto runMainCase = [](int caseNum, const std::string& raw) -> bool {
        std::cout << "${SENTINEL_CASE_START} " << caseNum << "\\n";
        std::cout.flush();
        std::string outStr;
        bool passed = true;
        std::istringstream iss(raw);
        std::ostringstream oss;
        auto* oldCin = std::cin.rdbuf(iss.rdbuf());
        auto* oldCout = std::cout.rdbuf(oss.rdbuf());
#ifdef __unix__
        int savedIn = dup(STDIN_FILENO);
        FILE* tmpIn = tmpfile();
        if (tmpIn) {
            if (!raw.empty()) fwrite(raw.data(), 1, raw.size(), tmpIn);
            rewind(tmpIn);
            dup2(fileno(tmpIn), STDIN_FILENO);
        }
#endif
        try {
            __ca_user_main();
        } catch (const std::exception& e) {
            passed = false;
            outStr = e.what();
        }
#ifdef __unix__
        if (tmpIn) {
            dup2(savedIn, STDIN_FILENO);
            close(savedIn);
            fclose(tmpIn);
        }
#endif
        std::cin.rdbuf(oldCin);
        std::cout.rdbuf(oldCout);
        if (passed) {
            outStr = oss.str();
            while (!outStr.empty() && (outStr.back() == '\\n' || outStr.back() == '\\r')) outStr.pop_back();
            std::cout << "${SENTINEL_START}\\n" << outStr << "\\n${SENTINEL_END}\\n";
        } else {
            std::cout << "${SENTINEL_ERROR_START}\\n" << outStr << "\\n${SENTINEL_ERROR_END}\\n";
        }
        std::cout << "${SENTINEL_CASE_END} " << caseNum << "\\n";
        return passed;
    };

    while (std::getline(std::cin, line)) {
        if (line.rfind("${SENTINEL_CASE_DELIMITER}", 0) == 0) {
            if (hasCase) {
                bool ok = runMainCase(currentCaseNum, currentCaseInput);
                if (!ok && earlyExit) return 0;
                currentCaseInput.clear();
            }
            try { currentCaseNum = std::stoi(line.substr(${SENTINEL_CASE_DELIMITER.length})); } catch (...) { currentCaseNum = 1; }
            hasCase = true;
        } else {
            currentCaseInput += line + "\\n";
        }
    }
    if (hasCase) runMainCase(currentCaseNum, currentCaseInput);
    else if (!currentCaseInput.empty()) runMainCase(1, currentCaseInput);
    return 0;
}
`;
      return { code: cppMainHarness, stdin: stdinPayload };
    }

    const hasClassSolution = /\bclass\s+Solution\b/.test(trimmed);
    const fnMatches = [...trimmed.matchAll(/^\s*[\w:<>&*\s]+?\s+([A-Za-z_]\w*)\s*\([^\n;]*\)\s*\{/gm)]
      .map((m) => m[1])
      .filter((name) => name !== 'main' && name !== 'if' && name !== 'for' && name !== 'while' && name !== 'switch');
    const method = resolveHintName(fnMatches, options.functionNameHint) || options.functionNameHint;
    const cppDispatchBody = method && /^[a-zA-Z_]\w*$/.test(method)
      ? (hasClassSolution
        ? 'Solution sol;\n            CodeArenaHelper::invoke(sol, &Solution::' + method + ', tokens);'
        : 'CodeArenaHelper::invokeFree(&' + method + ', tokens);')
      : 'throw std::invalid_argument("No Solution entry point found");';

    const cppHarness = `
#include <iostream>
#include <vector>
#include <string>
#include <sstream>
#include <algorithm>
#include <map>
#include <set>
#include <cctype>
#include <iomanip>
#include <optional>
#include <tuple>
#include <type_traits>

${trimmed}

namespace CodeArenaHelper {
    static std::string trim(const std::string& str) {
        size_t first = str.find_first_not_of(" \\t\\n\\r");
        if (first == std::string::npos) return "";
        size_t last = str.find_last_not_of(" \\t\\n\\r");
        return str.substr(first, (last - first + 1));
    }

    ${cppValueCodec}
}

int main() {
    std::string line;
    int currentCaseNum = 1;
    std::string currentCaseInput = "";
    bool hasCase = false;
    bool earlyExit = ${Boolean(options.earlyExit)};

    auto runCase = [](int caseNum, const std::string& raw) -> bool {
        std::string rawInput = CodeArenaHelper::trim(raw);
        auto tokens = CodeArenaHelper::split(rawInput);
        for (auto& token : tokens) {
            size_t eq = token.find('=');
            if (eq != std::string::npos && token.find('"') > eq && token.find('[') > eq) {
                token = CodeArenaHelper::trim(token.substr(eq + 1));
            }
        }

        std::cout << "${SENTINEL_CASE_START} " << caseNum << "\\n";
        bool passed = true;
        try {
            std::cout << "${SENTINEL_START}\\n";
            ${cppDispatchBody}
            std::cout << "${SENTINEL_END}\\n";
        } catch (const std::exception& e) {
            passed = false;
            std::cout << "${SENTINEL_ERROR_START}\\n" << e.what() << "\\n${SENTINEL_ERROR_END}\\n";
        }
        std::cout << "${SENTINEL_CASE_END} " << caseNum << "\\n";
        return passed;
    };

    while (std::getline(std::cin, line)) {
        if (line.rfind("${SENTINEL_CASE_DELIMITER}", 0) == 0) {
            if (hasCase) {
                bool ok = runCase(currentCaseNum, currentCaseInput);
                if (!ok && earlyExit) return 0;
                currentCaseInput = "";
            }
            try {
                currentCaseNum = std::stoi(line.substr(${SENTINEL_CASE_DELIMITER.length}));
            } catch (...) {
                currentCaseNum = 1;
            }
            hasCase = true;
        } else {
            currentCaseInput += line + " ";
        }
    }

    if (hasCase) {
        runCase(currentCaseNum, currentCaseInput);
    } else if (!currentCaseInput.empty()) {
        runCase(1, currentCaseInput);
    }

    return 0;
}
`;
    return { code: cppHarness, stdin: stdinPayload };
  }

  // 4b. C (GCC 15) Batch Driver Harness
  if (lang === 'c' || lang === 'gcc') {
    const hasMain = /\b(?:int|void)\s+main\s*\(/.test(trimmed);
    const stdinCases = hasMain ? projectStdinCases(cases) : normalizeCasesForCompiledStdin(cases);
    const stdinPayload = formatDelimitedCasesStdin(stdinCases);

    if (hasMain) {
      const cMainHarness = `
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>
#ifdef __unix__
#include <unistd.h>
#endif

#define main __ca_user_main
${trimmed}
#undef main

static char* ca_read_all_stdin_main(void) {
    size_t cap = 4096, len = 0;
    char* buf = (char*)malloc(cap);
    if (!buf) return NULL;
    size_t n;
    while ((n = fread(buf + len, 1, cap - len - 1, stdin)) > 0) {
        len += n;
        if (cap - len - 1 < 1024) { cap *= 2; buf = (char*)realloc(buf, cap); }
    }
    buf[len] = '\\0';
    return buf;
}

static void ca_run_main_case(int caseNum, const char* raw) {
    printf("${SENTINEL_CASE_START} %d\\n", caseNum);
    fflush(stdout);
    printf("${SENTINEL_START}\\n");
    fflush(stdout);
#ifdef __unix__
    int savedIn = dup(STDIN_FILENO);
    FILE* tmpIn = tmpfile();
    if (tmpIn) {
        fwrite(raw, 1, strlen(raw), tmpIn);
        rewind(tmpIn);
        dup2(fileno(tmpIn), STDIN_FILENO);
    }
#endif
    __ca_user_main();
    fflush(stdout);
#ifdef __unix__
    if (tmpIn) {
        dup2(savedIn, STDIN_FILENO);
        close(savedIn);
        fclose(tmpIn);
    }
#endif
    printf("\\n${SENTINEL_END}\\n${SENTINEL_CASE_END} %d\\n", caseNum);
    fflush(stdout);
}

int main(void) {
    char* all = ca_read_all_stdin_main();
    if (!all) return 1;
    const char* delim = "${SENTINEL_CASE_DELIMITER}";
    size_t delimLen = strlen(delim);
    int currentCaseNum = 1;
    bool hasCase = false;
    size_t cap = 1024, len = 0;
    char* caseBuf = (char*)malloc(cap);
    caseBuf[0] = '\\0';
    char* cursor = all;
    while (*cursor) {
        char* nl = strchr(cursor, '\\n');
        size_t lineLen = nl ? (size_t)(nl - cursor) : strlen(cursor);
        if (lineLen >= delimLen && strncmp(cursor, delim, delimLen) == 0) {
            if (hasCase) ca_run_main_case(currentCaseNum, caseBuf);
            currentCaseNum = atoi(cursor + delimLen);
            if (currentCaseNum <= 0) currentCaseNum = 1;
            hasCase = true;
            len = 0;
            caseBuf[0] = '\\0';
        } else {
            if (len + lineLen + 2 >= cap) { while (len + lineLen + 2 >= cap) cap *= 2; caseBuf = (char*)realloc(caseBuf, cap); }
            if (lineLen > 0) { memcpy(caseBuf + len, cursor, lineLen); len += lineLen; }
            caseBuf[len++] = '\\n';
            caseBuf[len] = '\\0';
        }
        if (!nl) break;
        cursor = nl + 1;
    }
    if (hasCase) ca_run_main_case(currentCaseNum, caseBuf);
    else if (len > 0) ca_run_main_case(1, caseBuf);
    free(caseBuf);
    free(all);
    return 0;
}
`;
      return { code: cMainHarness, stdin: stdinPayload };
    }

    const sig = parseCEntrySignature(trimmed, options.functionNameHint);
    const invocationBody = buildCInvocationBlock(sig);

    const cHarness = `
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>
#include <stdint.h>
#include <limits.h>
#include <ctype.h>
#include <math.h>

#ifndef OPTIONAL_INT_DEFINED
#define OPTIONAL_INT_DEFINED
typedef struct {
    bool hasValue;
    int value;
} OptionalInt;
#endif

${trimmed}

${cValueCodec}

static char* ca_read_all_stdin(void) {
    size_t cap = 4096;
    size_t len = 0;
    char* buf = (char*)malloc(cap);
    if (!buf) return NULL;
    size_t n;
    while ((n = fread(buf + len, 1, cap - len - 1, stdin)) > 0) {
        len += n;
        if (cap - len - 1 < 1024) {
            cap *= 2;
            buf = (char*)realloc(buf, cap);
            if (!buf) return NULL;
        }
    }
    buf[len] = '\\0';
    return buf;
}

static bool ca_run_case(int caseNum, const char* raw) {
    printf("${SENTINEL_CASE_START} %d\\n", caseNum);
    fflush(stdout);

    int tokenCount = 0;
    char** tokens = ca_split_top_level(raw, &tokenCount);
    bool ok = false;
    {
        ${invocationBody}
    }
}

int main(void) {
    char* all = ca_read_all_stdin();
    if (!all) return 1;

    const char* delim = "${SENTINEL_CASE_DELIMITER}";
    size_t delimLen = strlen(delim);
    bool earlyExit = ${Boolean(options.earlyExit)};

    int currentCaseNum = 1;
    bool hasCase = false;
    size_t caseCap = 1024;
    size_t caseLen = 0;
    char* caseBuf = (char*)malloc(caseCap);
    caseBuf[0] = '\\0';

    char* cursor = all;
    while (*cursor) {
        char* nl = strchr(cursor, '\\n');
        size_t lineLen = nl ? (size_t)(nl - cursor) : strlen(cursor);
        if (lineLen > 0 && cursor[lineLen - 1] == '\\r') lineLen--;

        if (lineLen >= delimLen && strncmp(cursor, delim, delimLen) == 0) {
            if (hasCase) {
                bool ok = ca_run_case(currentCaseNum, caseBuf);
                printf("${SENTINEL_CASE_END} %d\\n", currentCaseNum);
                fflush(stdout);
                if (!ok && earlyExit) {
                    free(caseBuf);
                    free(all);
                    return 0;
                }
            }
            char* numBuf = ca_strdup_slice(cursor + delimLen, lineLen - delimLen);
            currentCaseNum = atoi(numBuf);
            if (currentCaseNum <= 0) currentCaseNum = 1;
            free(numBuf);
            hasCase = true;
            caseLen = 0;
            caseBuf[0] = '\\0';
        } else {
            if (caseLen + lineLen + 2 >= caseCap) {
                while (caseLen + lineLen + 2 >= caseCap) caseCap *= 2;
                caseBuf = (char*)realloc(caseBuf, caseCap);
            }
            if (lineLen > 0) {
                memcpy(caseBuf + caseLen, cursor, lineLen);
                caseLen += lineLen;
            }
            caseBuf[caseLen++] = ' ';
            caseBuf[caseLen] = '\\0';
        }

        if (!nl) break;
        cursor = nl + 1;
    }

    if (hasCase) {
        ca_run_case(currentCaseNum, caseBuf);
        printf("${SENTINEL_CASE_END} %d\\n", currentCaseNum);
        fflush(stdout);
    } else if (caseLen > 0) {
        ca_run_case(1, caseBuf);
        printf("${SENTINEL_CASE_END} 1\\n");
        fflush(stdout);
    }

    free(caseBuf);
    free(all);
    return 0;
}
`;
    return { code: cHarness, stdin: stdinPayload };
  }

  // 4c. Go (Go 1.26) Batch Driver Harness
  if (lang === 'go' || lang === 'golang') {
    const hasMain = /\bfunc\s+main\s*\(/.test(trimmed);
    const stdinCases = hasMain ? projectStdinCases(cases) : normalizeCasesForCompiledStdin(cases);
    const stdinPayload = formatDelimitedCasesStdin(stdinCases);
    const prepared = prepareGoUserSource(trimmed, options.functionNameHint);

    if (hasMain) {
      const goUserBody = prepared.userBody.replace(/\bfunc\s+main\s*\(/g, 'func __caUserMain(');
      const goMainHarness = `
package main

${prepared.userImports}

import (
	__caBufio "bufio"
	__caFmt "fmt"
	__caIo "io"
	__caOs "os"
	__caStrconv "strconv"
	__caStrings "strings"
)

${goUserBody}

func caRunMainCase(caseNum int, raw string) bool {
	__caFmt.Printf("${SENTINEL_CASE_START} %d\\n", caseNum)
	oldIn := __caOs.Stdin
	oldOut := __caOs.Stdout
	inR, inW, _ := __caOs.Pipe()
	outR, outW, _ := __caOs.Pipe()
	_, _ = inW.WriteString(raw)
	_ = inW.Close()
	__caOs.Stdin = inR
	__caOs.Stdout = outW
	__caUserMain()
	_ = outW.Close()
	__caOs.Stdin = oldIn
	__caOs.Stdout = oldOut
	_ = inR.Close()
	outBytes, _ := __caIo.ReadAll(outR)
	_ = outR.Close()
	__caFmt.Printf("${SENTINEL_START}\\n%s\\n${SENTINEL_END}\\n", __caStrings.TrimSpace(string(outBytes)))
	__caFmt.Printf("${SENTINEL_CASE_END} %d\\n", caseNum)
	return true
}

func main() {
	reader := __caBufio.NewReaderSize(__caOs.Stdin, 65536)
	currentCaseNum := 1
	var currentInput __caStrings.Builder
	hasCase := false
	for {
		line, err := reader.ReadString('\\n')
		if len(line) > 0 {
			clean := __caStrings.TrimRight(line, "\\r\\n")
			if __caStrings.HasPrefix(clean, "${SENTINEL_CASE_DELIMITER}") {
				if hasCase {
					caRunMainCase(currentCaseNum, currentInput.String())
					currentInput.Reset()
				}
				if parsedNum, convErr := __caStrconv.Atoi(__caStrings.TrimSpace(clean[${SENTINEL_CASE_DELIMITER.length}:])); convErr == nil {
					currentCaseNum = parsedNum
				} else {
					currentCaseNum = 1
				}
				hasCase = true
			} else {
				currentInput.WriteString(clean)
				currentInput.WriteByte('\\n')
			}
		}
		if err != nil {
			break
		}
	}
	if hasCase {
		caRunMainCase(currentCaseNum, currentInput.String())
	} else if currentInput.Len() > 0 {
		caRunMainCase(1, currentInput.String())
	}
}
`;
      return { code: goMainHarness, stdin: stdinPayload };
    }

    const goInvokeBody = prepared.entryFn
      ? `
	fnVal := __caReflect.ValueOf(${prepared.entryFn})
	fnType := fnVal.Type()
	if len(tokens) != fnType.NumIn() {
		__caFmt.Printf("${SENTINEL_ERROR_START}\\nWrong number of arguments: expected %d, got %d\\n${SENTINEL_ERROR_END}\\n", fnType.NumIn(), len(tokens))
		__caFmt.Printf("${SENTINEL_CASE_END} %d\\n", caseNum)
		return false
	}
	callArgs := make([]__caReflect.Value, fnType.NumIn())
	for i := 0; i < fnType.NumIn(); i++ {
		parsed, err := caParseValue(tokens[i], fnType.In(i))
		if err != nil {
			__caFmt.Printf("${SENTINEL_ERROR_START}\\n%s\\n${SENTINEL_ERROR_END}\\n", err.Error())
			__caFmt.Printf("${SENTINEL_CASE_END} %d\\n", caseNum)
			return false
		}
		callArgs[i] = parsed
	}
	var outs []__caReflect.Value
	var panicErr string
	func() {
		defer func() {
			if r := recover(); r != nil {
				panicErr = __caFmt.Sprintf("Runtime panic: %v", r)
			}
		}()
		outs = fnVal.Call(callArgs)
	}()
	if panicErr != "" {
		__caFmt.Printf("\\n${SENTINEL_ERROR_START}\\n%s\\n${SENTINEL_ERROR_END}\\n", panicErr)
		__caFmt.Printf("${SENTINEL_CASE_END} %d\\n", caseNum)
		return false
	}
	serialized := "null"
	if len(outs) > 0 {
		serialized = caSerializeValue(outs[0])
	} else if len(callArgs) > 0 {
		serialized = caSerializeValue(callArgs[0])
	}
	__caFmt.Printf("\\n${SENTINEL_START}\\n%s\\n${SENTINEL_END}\\n", serialized)
	__caFmt.Printf("${SENTINEL_CASE_END} %d\\n", caseNum)
	return true
`
      : `
	__caFmt.Printf("${SENTINEL_ERROR_START}\\nCould not find a valid Go solution function to execute.\\n${SENTINEL_ERROR_END}\\n")
	__caFmt.Printf("${SENTINEL_CASE_END} %d\\n", caseNum)
	return false
`;

    const goHarness = `
package main

${prepared.userImports}

import (
	__caBufio "bufio"
	__caBytes "bytes"
	__caJson "encoding/json"
	__caFmt "fmt"
	__caOs "os"
	__caReflect "reflect"
	__caStrconv "strconv"
	__caStrings "strings"
)

${prepared.userBody}

${goValueCodec}

func caRunCase(caseNum int, raw string) bool {
	__caFmt.Printf("${SENTINEL_CASE_START} %d\\n", caseNum)
	tokens := caSplitTokens(raw)
	${goInvokeBody}
}

func main() {
	reader := __caBufio.NewReaderSize(__caOs.Stdin, 65536)
	currentCaseNum := 1
	var currentInput __caStrings.Builder
	hasCase := false
	earlyExit := ${Boolean(options.earlyExit)}

	for {
		line, err := reader.ReadString('\\n')
		if len(line) > 0 {
			clean := __caStrings.TrimRight(line, "\\r\\n")
			if __caStrings.HasPrefix(clean, "${SENTINEL_CASE_DELIMITER}") {
				if hasCase {
					ok := caRunCase(currentCaseNum, currentInput.String())
					if !ok && earlyExit {
						return
					}
					currentInput.Reset()
				}
				numPart := __caStrings.TrimSpace(clean[${SENTINEL_CASE_DELIMITER.length}:])
				if parsedNum, convErr := __caStrconv.Atoi(numPart); convErr == nil {
					currentCaseNum = parsedNum
				} else {
					currentCaseNum = 1
				}
				hasCase = true
			} else {
				currentInput.WriteString(clean)
				currentInput.WriteByte(' ')
			}
		}
		if err != nil {
			break
		}
	}

	if hasCase {
		caRunCase(currentCaseNum, currentInput.String())
	} else if currentInput.Len() > 0 {
		caRunCase(1, currentInput.String())
	}
}
`;
    return { code: goHarness, stdin: stdinPayload };
  }

  // 4d. Rust (Rust 1.93) Batch Driver Harness
  if (lang === 'rust' || lang === 'rs') {
    if (/\bfn\s+main\s*\(/.test(trimmed)) {
      return { code: userCode, stdin: projectStdinCases(cases).map((c) => c.input).join('\n') };
    }

    const stdinPayload = formatDelimitedCasesStdin(normalizeCasesForCompiledStdin(cases));
    const sig = parseRustEntrySignature(trimmed, options.functionNameHint);
    const invocationBody = buildRustInvocationBlock(sig);
    const needsSolutionStruct = sig?.inImplSolution && !/\bstruct\s+Solution\b/.test(trimmed);

    const rustHarness = `
#![allow(non_snake_case, unused_imports, dead_code, unused_variables, unused_mut)]

${needsSolutionStruct ? 'struct Solution;\n' : ''}${trimmed}

${rustValueCodec}

fn ca_run_case(case_num: i64, raw: &str) -> bool {
    println!("${SENTINEL_CASE_START} {}", case_num);
    let _ = std::io::Write::flush(&mut std::io::stdout());
    let tokens = __ca_codec::split_tokens(raw);
    let ok = {
        ${invocationBody}
    };
    println!("${SENTINEL_CASE_END} {}", case_num);
    let _ = std::io::Write::flush(&mut std::io::stdout());
    ok
}

fn main() {
    use std::io::Read;
    let mut raw_all = String::new();
    let _ = std::io::stdin().read_to_string(&mut raw_all);

    let delim = "${SENTINEL_CASE_DELIMITER}";
    let early_exit = ${Boolean(options.earlyExit)};
    let mut current_case_num: i64 = 1;
    let mut current_input = String::new();
    let mut has_case = false;

    for line in raw_all.lines() {
        if let Some(rest) = line.strip_prefix(delim) {
            if has_case {
                let ok = ca_run_case(current_case_num, &current_input);
                if !ok && early_exit {
                    return;
                }
                current_input.clear();
            }
            current_case_num = rest.trim().parse::<i64>().unwrap_or(1);
            has_case = true;
        } else {
            current_input.push_str(line);
            current_input.push(' ');
        }
    }

    if has_case {
        ca_run_case(current_case_num, &current_input);
    } else if !current_input.trim().is_empty() {
        ca_run_case(1, &current_input);
    }
}
`;
    return { code: rustHarness, stdin: stdinPayload };
  }

  // 5. SQL Batch Driver Harness (SQLite 3 / DuckDB)
  if (lang === 'sql' || lang === 'sqlite' || lang === 'duckdb') {
    let script = `.mode list\n.separator |\n.nullvalue null\n`;
    for (const c of cases) {
      if (c.input && c.input.trim()) {
        const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)/gi;
        let m: RegExpExecArray | null;
        while ((m = tableRegex.exec(c.input)) !== null) {
          script += `DROP TABLE IF EXISTS ${m[1]};\n`;
        }
      }
      script += `\n.print ${SENTINEL_CASE_START} ${c.caseNumber}\n.print ${SENTINEL_START}\n`;
      if (c.input && c.input.trim()) {
        script += `${c.input.trim()}\n`;
      }
      script += `${trimmed}${trimmed.endsWith(';') ? '' : ';'}\n`;
      script += `.print ${SENTINEL_END}\n.print ${SENTINEL_CASE_END} ${c.caseNumber}\n`;
    }
    return { code: script, stdin: '' };
  }

  // Fallback for other languages
  return {
    code: userCode,
    stdin: cases.map((c) => c.input).join('\n'),
  };
}

/**
 * Backward-compatible single-input execution source builder.
 */
export function buildExecutionSource(
  language: string,
  userCode: string,
  input: string,
  functionNameHint?: string,
): HarnessResult {
  return buildBatchExecutionSource(
    language,
    userCode,
    [{ caseNumber: 1, input, expected: '' }],
    { functionNameHint }
  );
}
