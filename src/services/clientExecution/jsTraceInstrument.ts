import { parse, type Node, type Program, type Pattern, type Token } from 'acorn';
import { TraceMap, originalPositionFor } from '@jridgewell/trace-mapping';
import type { TraceRequestOptions } from '../../types/scrubber';

type Ast = Node & { type: string; [key: string]: any };
type Scope = ReadonlySet<string>;
type Context = { names: Scope; frame: string };
const isFunction = (node: Ast) => /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type);
const isLoop = (node: Ast) => /^(ForStatement|ForInStatement|ForOfStatement|WhileStatement|DoWhileStatement)$/.test(node.type);

function bindings(pattern: Pattern | null): string[] {
  if (!pattern) return [];
  switch (pattern.type) {
    case 'Identifier': return [pattern.name];
    case 'AssignmentPattern': return bindings(pattern.left);
    case 'RestElement': return bindings(pattern.argument);
    case 'ArrayPattern': return pattern.elements.flatMap(bindings);
    case 'ObjectPattern': return pattern.properties.flatMap(item => bindings(item.type === 'RestElement' ? item.argument : item.value));
    default: return [];
  }
}

function declarationNames(node: Ast): string[] {
  if (node.type === 'VariableDeclaration') return node.declarations.flatMap((item: Ast) => bindings(item.id));
  if (node.type === 'ExportNamedDeclaration' && node.declaration) return declarationNames(node.declaration);
  if ((node.type === 'ClassDeclaration' || node.type === 'FunctionDeclaration') && node.id) return [node.id.name];
  return [];
}

function children(node: Ast): [string, Ast][] {
  return Object.entries(node).flatMap(([name, value]) => {
    if (Array.isArray(value)) return value.filter(item => item?.type).map(item => [name, item] as [string, Ast]);
    return value?.type ? [[name, value as Ast]] : [];
  });
}

function functionVars(node: Ast): string[] {
  if (isFunction(node) || node.type === 'ClassDeclaration' || node.type === 'ClassExpression') return [];
  if (node.type === 'VariableDeclaration' && node.kind === 'var') return declarationNames(node);
  return children(node).flatMap(([, child]) => functionVars(child));
}

function entryArgs(input: string, params: Ast[]): unknown[] {
  if (!input.trim()) return [];
  try {
    const result = JSON.parse(input);
    return Array.isArray(result) ? result : [result];
  } catch {
    // Named samples use JSON values. Parse their boundaries without evaluating user input.
  }
  const entries = new Map<string, unknown>();
  const pattern = /(?:^|,)\s*([\w$]+)\s*=\s*/y;
  let cursor = 0;
  while (cursor < input.length) {
    pattern.lastIndex = cursor;
    const match = pattern.exec(input);
    if (!match) return [input];
    const start = pattern.lastIndex;
    let depth = 0, quoted = false, escaped = false;
    cursor = start;
    for (; cursor < input.length; cursor++) {
      const char = input[cursor];
      if (quoted) {
        if (!escaped && char === '"') quoted = false;
        escaped = !escaped && char === '\\';
      } else if (char === '"') quoted = true;
      else if ('[{('.includes(char)) depth++;
      else if (']})'.includes(char)) depth--;
      else if (char === ',' && depth === 0) break;
    }
    const raw = input.slice(start, cursor).trim();
    try { entries.set(match[1], JSON.parse(raw)); } catch { entries.set(match[1], raw); }
  }
  return params.map((param, index) => {
    const name = param.type === 'Identifier' ? param.name : param.type === 'AssignmentPattern' ? param.left.name : undefined;
    return name && entries.has(name) ? entries.get(name) : [...entries.values()][index];
  });
}

export async function prepareJsTrace(options: TraceRequestOptions & { countOnly?: boolean }) {
  let source = options.code;
  let map: TraceMap | undefined;
  if (options.language === 'typescript') {
    const ts = await import('typescript');
    const output = ts.transpileModule(source, {
      fileName: 'solution.ts', reportDiagnostics: true,
      compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, sourceMap: true },
    });
    const error = output.diagnostics?.find(item => item.category === ts.DiagnosticCategory.Error);
    if (error) throw new Error(ts.flattenDiagnosticMessageText(error.messageText, '\n'));
    source = output.outputText;
    if (output.sourceMapText) map = new TraceMap(output.sourceMapText);
  }

  const tokens: Token[] = [];
  const program: Program = parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true, onToken: tokens });
  const statements = program.body as unknown as Ast[];
  const edits = new Map<number, string[]>();
  const removed = new Map<number, number>();
  const insert = (at: number, text: string) => {
    const previous = edits.get(at);
    if (previous) previous.push(text);
    else edits.set(at, [text]);
  };
  let prefix = '__scrubber';
  while (source.includes(prefix)) prefix += '_';
  let nextFrame = 0;
  const rt = prefix + 'Runtime';
  const rootFrame = prefix + 'Root';
  const argsName = prefix + 'Args';
  const line = (node: Ast, end = false) => {
    const pos = end ? node.loc!.end : node.loc!.start;
    return (map && originalPositionFor(map, { line: pos.line, column: pos.column }).line) ?? pos.line;
  };
  const scope = (names: Scope, more: string[]) => new Set([...names, ...more]);
  const reader = ({ names }: Context) => options.countOnly ? 'null' : '()=>[' + [...names].map(name => '[' + JSON.stringify(name) + ',()=>'+ name + ']').join(',') + ']';
  const step = (context: Context, node: Ast, end = false, event = 'line') =>
    rt + '.step(' + context.frame + ',' + line(node, end) + ',' + JSON.stringify(event) + ',' + reader(context) + ');';

  const directives = (body: Ast[]) => {
    let count = 0;
    while (typeof body[count]?.directive === 'string') count++;
    return count;
  };
  function visitList(body: Ast[], context: Context) {
    const local = { ...context, names: scope(context.names, body.flatMap(declarationNames)) };
    for (const node of body.slice(directives(body))) visit(node, local, true);
  }

  function instrumentFunction(node: Ast, context: Context, name: string) {
    const frame = prefix + 'Frame' + nextFrame++;
    const body = node.body as Ast;
    const local = { frame, names: scope(context.names, [
      ...node.params.flatMap(bindings), ...functionVars(body), ...((body.body as Ast[] | undefined) ?? []).flatMap(declarationNames),
    ]) };
    const open = 'const ' + frame + '=' + rt + '.enter(' + context.frame + ',' + JSON.stringify(name) + ',' + line(node) + ');try{';
    const leave = '}finally{' + rt + '.leave(' + frame + ');}';
    if (body.type !== 'BlockStatement') {
      // Use the arrow token rather than body.start to account for parenthesized expressions.
      const paramEnd = node.params[node.params.length - 1]?.end ?? node.start;
      const arrow = tokens.find(token => token.start >= paramEnd && token.end <= body.start && token.type.label === '=>');
      if (!arrow) throw new Error('Could not locate the arrow function body.');
      insert(arrow.end, '{' + open + step(local, node, false, 'call') + 'return ' + rt + '.value('
        + frame + ',' + line(body) + ',"return",' + reader(local) + ',(');
      visit(body, local);
      insert(node.end, '));' + leave + '}');
      return;
    }
    const first = directives(body.body);
    const at = first ? body.body[first - 1].end : body.start + 1;
    insert(at, ';' + open + step(local, node, false, 'call'));
    visitList(body.body, local);
    insert(body.end - 1, ';' + step(local, body, true, 'return') + leave);
  }

  function visitControlled(node: Ast, context: Context, loop?: Ast) {
    if (node.type === 'BlockStatement') {
      if (loop) {
        const local = { ...context, names: scope(context.names, node.body.flatMap(declarationNames)) };
        insert(node.start + 1, step(local, loop));
      }
      visitList(node.body, context);
    } else {
      insert(node.start, '{' + (loop ? step(context, loop) : ''));
      visit(node, context, true);
      insert(node.end, '\n;}');
    }
  }

  function visit(node: Ast, context: Context, statement = false, owner?: Ast) {
    if (node.type === 'ImportDeclaration' || node.type === 'ExportAllDeclaration' || node.source?.type === 'Literal' && node.type.startsWith('Export')) {
      throw new Error('Trace execution supports a single editor file. Move imported code into the editor.');
    }
    if (node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration') {
      if (node.declaration) {
        removed.set(node.start, node.declaration.start);
        visit(node.declaration, context, statement);
      } else removed.set(node.start, node.end);
      return;
    }
    if (statement && !['BlockStatement', 'FunctionDeclaration', 'EmptyStatement', 'ReturnStatement', 'ThrowStatement'].includes(node.type)) {
      insert(node.start, step(context, node));
    }
    if (isFunction(node)) {
      const name = node.id?.name ?? owner?.id?.name ?? owner?.key?.name ?? owner?.key?.value ?? '<anonymous>';
      instrumentFunction(node, context, String(name));
      return;
    }
    if (node.type === 'ReturnStatement' || node.type === 'ThrowStatement') {
      const event = node.type === 'ReturnStatement' ? 'return' : 'exception';
      const begin = rt + '.value(' + context.frame + ',' + line(node) + ',' + JSON.stringify(event) + ',' + reader(context) + ',';
      if (node.argument) {
        const keywordEnd = node.start + (event === 'return' ? 6 : 5);
        insert(keywordEnd, ' ' + begin + '(' + rt + '.line(' + context.frame + ',' + line(node) + ',' + reader(context) + '),');
        visit(node.argument, context);
        insert(node.end - (source[node.end - 1] === ';' ? 1 : 0), '))');
      } else insert(node.start + 6, ' ' + begin + 'undefined)');
      return;
    }
    if (node.type === 'BlockStatement' || node.type === 'StaticBlock') {
      visitList(node.body, context);
      return;
    }
    if (isLoop(node)) {
      const header = node.init ?? node.left;
      const local = header ? { ...context, names: scope(context.names, declarationNames(header)) } : context;
      for (const [key, child] of children(node)) {
        if (key === 'body') visitControlled(child, local, node);
        else visit(child, local, false, node);
      }
      return;
    }
    if (node.type === 'LabeledStatement') {
      visit(node.body, context);
      return;
    }
    if (node.type === 'CatchClause') {
      visit(node.body, { ...context, names: scope(context.names, bindings(node.param)) });
      return;
    }
    if (node.type === 'SwitchStatement') {
      const local = { ...context, names: scope(context.names, node.cases.flatMap((item: Ast) => item.consequent.flatMap(declarationNames))) };
      visit(node.discriminant, context);
      for (const branch of node.cases as Ast[]) {
        if (branch.test) visit(branch.test, local);
        visitList(branch.consequent, local);
      }
      return;
    }
    for (const [key, child] of children(node)) {
      if (node.type === 'IfStatement' && (key === 'consequent' || key === 'alternate')) visitControlled(child, context);
      else visit(child, context, false, node);
    }
  }

  const namedEntries: { name: string; ref: string; node: Ast }[] = [];
  let appendedDefault: string | undefined;
  for (const statement of statements) {
    const declaration = statement.declaration ?? statement;
    const defaultExport = statement.type === 'ExportDefaultDeclaration';
    if (isFunction(declaration)) {
      const name = declaration.id?.name ?? prefix + 'Default';
      if (!declaration.id && defaultExport) {
        appendedDefault = name;
        insert(declaration.start, 'const ' + name + '=');
        insert(declaration.end, ';');
      }
      namedEntries.push({ name, ref: name, node: declaration });
    }
    if (declaration.type === 'VariableDeclaration') {
      for (const variable of declaration.declarations as Ast[]) {
        if (variable.id.type === 'Identifier' && variable.init && isFunction(variable.init)) {
          namedEntries.push({ name: variable.id.name, ref: variable.id.name, node: variable.init });
        }
      }
    }
    if (declaration.type === 'ClassDeclaration' && declaration.id?.name === 'Solution') {
      for (const method of declaration.body.body as Ast[]) {
        if (method.kind !== 'method' || method.computed || method.key.type === 'PrivateIdentifier') continue;
        const name = String(method.key.name ?? method.key.value);
        const container = method.static ? 'Solution' : 'new Solution()';
        namedEntries.push({ name, ref: '(' + container + ')[' + JSON.stringify(name) + ']', node: method.value });
      }
    }
  }
  const hint = (options.functionNameHint ?? '').replace(/[_-]/g, '').toLowerCase();
  const entry = namedEntries.find(item => item.name.toLowerCase() === hint)
    ?? namedEntries.find(item => /^(solution|solve)$/.test(item.name))
    ?? namedEntries.find(item => item.name === appendedDefault)
    ?? namedEntries[0];
  if (!entry && (options.input || options.customInput)) throw new Error('No solution function was found in the editor.');
  visitList(statements, { frame: rootFrame, names: new Set(statements.flatMap(functionVars)) });
  let code = '';
  for (let i = 0; i <= source.length; i++) {
    code += edits.get(i)?.join('') ?? '';
    const skip = removed.get(i);
    if (skip !== undefined) { i = skip - 1; continue; }
    code += source[i] ?? '';
  }
  const args = entry ? entryArgs(options.customInput ?? options.input ?? '', entry.node.params) : [];
  if (entry) code += '\nreturn await (' + entry.ref + ')(...' + argsName + ');';
  return { code, args, argsName, runtimeName: rt, rootName: rootFrame };
}
