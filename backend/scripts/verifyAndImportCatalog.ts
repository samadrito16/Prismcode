import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEntryPoint, type CatalogProblem } from '../src/data/questionCatalog.js';
import { rawCatalogPythonReferences } from '../src/data/rawCatalogReferences.js';
import { runTestCases } from '../src/services/onlineCompilerService.js';
import { compareOutputs } from '../src/services/execution/outputNormalizer.js';
import type { IntuitionWalkthrough, ProblemEditorial, TestCaseInput } from '../src/types/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const catalogPath = path.join(root, 'backend/src/data/questionCatalog.json');
const bankPaths = [
  path.join(root, 'backend/data/raw/arrays_matrices_questions_001_100.json'),
  path.join(root, 'backend/data/raw/hashing_questions_001_100.json'),
  path.join(root, 'backend/data/raw/strings_questions_001_100.json'),
];
const languages = ['javascript', 'typescript', 'python', 'java', 'cpp', 'c', 'go', 'rust'] as const;

interface RawQuestion {
  question_id: string;
  title: string;
  topic: string;
  subtopics?: string[];
  difficulty: CatalogProblem['difficulty'];
  problem_statement: string;
  constraints: string[];
  examples: Array<{ input: Record<string, unknown>; output: unknown; explanation?: string }>;
  edge_cases: Array<{ case: string; input?: Record<string, unknown>; expected_output?: unknown }>;
  function_signature: string;
  expected_time_complexity: string;
  expected_space_complexity: string;
  reference_solutions?: Partial<Record<(typeof languages)[number], string>>;
  editorial?: Omit<ProblemEditorial, 'problemId' | 'referenceCode'>;
}

interface ParsedSignature {
  name: string;
  params: Array<{ name: string; rawType: string }>;
  returnType: string;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${field} must be a non-empty string`);
  return value.trim();
}

function parseSignature(value: string): ParsedSignature {
  const match = /^([A-Za-z_]\w*)\s*\((.*)\)\s*->\s*(.+)$/.exec(value.trim());
  if (!match) throw new Error(`Unsupported function signature: ${value}`);
  const params = match[2].trim() ? match[2].split(',').map(item => {
    const parts = item.trim().split(':');
    if (parts.length !== 2 || !/^[A-Za-z_]\w*$/.test(parts[0].trim())) throw new Error(`Invalid parameter in signature: ${item}`);
    return { name: parts[0].trim(), rawType: parts[1].trim() };
  }) : [];
  return { name: match[1], params, returnType: match[3].trim() };
}

function pythonName(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

function pythonType(type: string): string {
  const value = type.replace(/\s/g, '').toLowerCase();
  if (value.endsWith('[][]')) return 'list[list[int]]';
  if (value.endsWith('[]')) return value.startsWith('string') ? 'list[str]' : 'list[int]';
  if (value.includes('string') || value === 'str') return 'str';
  if (value.includes('bool')) return 'bool';
  if (value.includes('object') || value.includes('map')) return 'dict';
  if (value.includes('int') || value.includes('long')) return 'int';
  if (value === 'number' || value === 'float' || value === 'double') return 'float';
  return 'Any';
}

function typescriptType(type: string): string {
  const value = type.replace(/\s/g, '').toLowerCase();
  if (value.endsWith('[][]')) return 'number[][]';
  if (value.endsWith('[]')) return value.startsWith('string') ? 'string[]' : 'number[]';
  if (value.includes('string') || value === 'str') return 'string';
  if (value.includes('bool')) return 'boolean';
  if (value.includes('object') || value.includes('map')) return 'Record<string, unknown>';
  if (value.includes('int') || value.includes('long') || value === 'number') return 'number';
  if (value.includes('null')) return 'number | null';
  return 'unknown';
}

function arrayDepth(type: string): number {
  return (type.match(/\[\]/g) ?? []).length;
}

function scalarType(type: string, language: string): string {
  const value = type.replace(/\[\]/g, '').replace(/\s/g, '').toLowerCase();
  const text = value.includes('string') || value === 'str';
  const boolean = value.includes('bool');
  if (language === 'java') return text ? 'String' : boolean ? 'boolean' : 'int';
  if (language === 'cpp') return text ? 'string' : boolean ? 'bool' : 'int';
  if (language === 'go') return text ? 'string' : boolean ? 'bool' : 'int';
  if (language === 'rust') return text ? 'String' : boolean ? 'bool' : 'i32';
  return text ? 'char*' : boolean ? 'bool' : 'int';
}

function defaultValue(type: string, language: string): string {
  const ts = typescriptType(type);
  if (language === 'python') return arrayDepth(type) > 0 ? '[]' : ts === 'string' ? "''" : ts === 'boolean' ? 'False' : ts.includes('null') ? 'None' : '0';
  if (language === 'javascript' || language === 'typescript') return arrayDepth(type) > 0 ? '[]' : ts === 'string' ? "''" : ts === 'boolean' ? 'false' : ts.includes('null') ? 'null' : '0';
  if (language === 'java') return arrayDepth(type) > 0 ? `new int${'[]'.repeat(arrayDepth(type))}{}` : ts === 'string' ? '""' : ts === 'boolean' ? 'false' : ts.includes('null') ? 'null' : '0';
  if (language === 'cpp') return arrayDepth(type) > 0 ? '{}' : ts === 'string' ? '""' : ts === 'boolean' ? 'false' : '0';
  if (language === 'go') return arrayDepth(type) > 0 ? 'nil' : ts === 'string' ? '""' : ts === 'boolean' ? 'false' : '0';
  if (language === 'rust') return arrayDepth(type) > 0 ? 'Vec::new()' : ts === 'string' ? 'String::new()' : ts === 'boolean' ? 'false' : '0';
  return '0';
}

function languageType(type: string, language: string): string {
  const ts = typescriptType(type);
  const depth = arrayDepth(type);
  if (language === 'javascript') return '';
  if (language === 'typescript') return `: ${ts}`;
  if (language === 'python') return `: ${pythonType(type)}`;
  const scalar = scalarType(type, language);
  if (language === 'java') return depth > 0 ? `${scalar}${'[]'.repeat(depth)}` : scalar;
  if (language === 'cpp') return depth > 0 ? `vector<${'vector<'.repeat(depth - 1)}${scalar}${'>'.repeat(depth - 1)}>&` : scalar;
  if (language === 'go') return depth > 0 ? `${'[]'.repeat(depth)}${scalar}` : scalar;
  return depth > 0 ? `Vec<${'Vec<'.repeat(depth - 1)}${scalar}${'>'.repeat(depth - 1)}>` : scalar;
}

function starterFor(signature: ParsedSignature, language: (typeof languages)[number]): string {
  const params = signature.params.map(param => language === 'javascript' || language === 'typescript'
    ? param.name + languageType(param.rawType, language)
    : language === 'python'
      ? param.name + languageType(param.rawType, language)
      : languageType(param.rawType, language) + ' ' + param.name).join(', ');
  const result = defaultValue(signature.returnType, language);
  if (language === 'python') return `from typing import Any\n\ndef ${pythonName(signature.name)}(${params}) -> ${pythonType(signature.returnType)}:\n    # Write your solution here\n    return ${result}\n`;
  if (language === 'javascript' || language === 'typescript') {
    return `function ${signature.name}(${params})${language === 'typescript' ? `: ${typescriptType(signature.returnType)}` : ''} {\n  // Write your solution here\n  return ${result};\n}\n`;
  }
  if (language === 'java') return `class Solution {\n  public ${languageType(signature.returnType, language)} ${signature.name}(${params}) {\n    // Write your solution here\n    return ${result};\n  }\n}\n`;
  if (language === 'cpp') return `#include <bits/stdc++.h>\nusing namespace std;\n\nclass Solution {\npublic:\n  ${languageType(signature.returnType, language)} ${signature.name}(${params}) {\n    // Write your solution here\n    return ${result};\n  }\n};\n`;
  if (language === 'go') return `package main\n\nfunc ${signature.name}(${params}) ${languageType(signature.returnType, language)} {\n  // Write your solution here\n  return ${result}\n}\n`;
  if (language === 'rust') return `fn ${signature.name}(${params}) -> ${languageType(signature.returnType, language)} {\n    // Write your solution here\n    ${result}\n}\n`;
  const cParams = signature.params.map(param => {
    const type = scalarType(param.rawType, 'c');
    if (arrayDepth(param.rawType) > 0) return `${type}* ${param.name}, int ${param.name}Size`;
    return `${type} ${param.name}`;
  });
  const returnsArray = arrayDepth(signature.returnType) > 0;
  if (returnsArray) cParams.push('int* returnSize');
  const cScalar = scalarType(signature.returnType, 'c');
  const cReturn = returnsArray ? `${cScalar}*` : cScalar;
  const cResult = cScalar === 'char*' ? 'NULL' : cScalar === 'bool' ? 'false' : '0';
  return `#include <stdbool.h>\n#include <stddef.h>\n\n${cReturn} ${signature.name}(${cParams.join(', ') || 'void'}) {\n  /* Write your solution here */\n  ${returnsArray ? '*returnSize = 0;\n  return NULL;' : `return ${cResult};`}\n}\n`;
}

function inputText(input: Record<string, unknown>): string {
  return Object.entries(input).map(([name, value]) => `${name} = ${JSON.stringify(value)}`).join(', ');
}

function outputText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function testExpectedText(value: unknown): string {
  return JSON.stringify(value);
}

function referencesFor(question: RawQuestion): Record<string, string> {
  if (question.reference_solutions) return question.reference_solutions;
  const authored = rawCatalogPythonReferences[question.question_id];
  return authored ? { python: authored } : {};
}

function validateQuestion(question: RawQuestion): string[] {
  const errors: string[] = [];
  try {
    requireString(question.question_id, 'question_id');
    requireString(question.title, 'title');
    requireString(question.problem_statement, 'problem_statement');
    parseSignature(requireString(question.function_signature, 'function_signature'));
    if (!['Easy', 'Medium', 'Hard'].includes(question.difficulty)) errors.push('invalid difficulty');
    if (!Array.isArray(question.constraints) || question.constraints.length === 0 || question.constraints.some(item => !item.trim())) errors.push('missing constraints');
    else if (question.constraints.some(item => /stated limits|specified limits|as appropriate|problem-specific data definition/i.test(item))) errors.push('constraints contain generic placeholder text');
    if (!Array.isArray(question.examples) || question.examples.length === 0) errors.push('missing concrete examples');
    if (question.examples?.some(example => !example.input || example.output === undefined || JSON.stringify(example).match(/placeholder|must be constructed|expected result for the example/i))) errors.push('example is incomplete or placeholder text');
    if (!Array.isArray(question.edge_cases) || question.edge_cases.length === 0 || question.edge_cases.some(item => !item.input || item.expected_output === undefined)) errors.push('edge cases require concrete input and expected_output');
    if (!question.expected_time_complexity?.trim() || !question.expected_space_complexity?.trim()) errors.push('missing complexity targets');
    const references = referencesFor(question);
    if (!references.javascript && !references.python) errors.push('requires an executable JavaScript or Python reference solution');
    if (question.editorial?.intuitionWalkthrough) validateWalkthrough(question.editorial.intuitionWalkthrough);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  return errors;
}

function validateWalkthrough(value: IntuitionWalkthrough): void {
  for (const approach of [value.bruteForce, value.optimal]) {
    if (!approach.title || !approach.summary || !approach.timeComplexity || !approach.spaceComplexity || !approach.steps.length) {
      throw new Error('intuition walkthrough requires both approaches and at least one step each');
    }
    if (approach.steps.some(step => !step.explanation || !Array.isArray(step.values))) throw new Error('intuition walkthrough contains an invalid snapshot');
  }
}

function titleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function editDistance(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j++) {
      const previous = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + Number(left[i - 1] !== right[j - 1]));
      diagonal = previous;
    }
  }
  return row[right.length];
}

function hasFuzzyDuplicate(title: string, titles: string[]): boolean {
  const key = titleKey(title);
  return titles.some(candidate => {
    const other = titleKey(candidate);
    const longest = Math.max(key.length, other.length);
    return longest > 0 && (key === other || 1 - editDistance(key, other) / longest >= 0.9);
  });
}

function signatureKeysFromProblem(problem: CatalogProblem): string[] {
  return languages.flatMap(language => {
    const code = problem.starterCode?.[language];
    if (!code) return [];
    const match = /(?:function|def|func|fn)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/.exec(code)
      ?? /\b([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/.exec(code);
    if (!match) return [];
    const parameterCount = match[2].trim() ? match[2].split(',').length : 0;
    return [`${match[1]} ${parameterCount}`];
  });
}

function toTestCases(question: RawQuestion): TestCaseInput[] {
  const samples = question.examples.map((example, index) => ({
    caseNumber: index + 1,
    input: inputText(example.input),
    expected: testExpectedText(example.output),
    isHidden: false,
  }));
  const hidden = question.edge_cases.map((item, index) => ({
    caseNumber: samples.length + index + 1,
    input: inputText(item.input!),
    expected: testExpectedText(item.expected_output),
    isHidden: true,
  }));
  return [...samples, ...hidden];
}

async function verifyReference(question: RawQuestion, testCases: TestCaseInput[]): Promise<void> {
  const signature = parseSignature(question.function_signature);
  const codeByLanguage = referencesFor(question);
  const entries = Object.entries(codeByLanguage).filter(([, code]) => Boolean(code)) as Array<[string, string]>;
  for (const [language, code] of entries) {
    if (language !== 'javascript' && language !== 'python') continue;
    const draft = toCatalogProblem(question);
    const entryPoint = getEntryPoint(draft, language) ?? signature.name;
    const result = await runTestCases(language, code, testCases, {
      isolatedOnly: true, earlyExit: true, functionNameHint: entryPoint, preserveNullReturn: true,
    });
    if (!result.success || result.totalPassed !== testCases.length) {
      const failingCases = result.cases.filter(item => !item.passed).slice(0, 3)
        .map(item => `#${item.caseNumber} expected ${item.expected} got ${item.actual}${item.stderr ? ` (${item.stderr})` : ''}`)
        .join('; ');
      throw new Error(`${language} reference failed ${result.totalPassed}/${testCases.length} cases (${result.verdict})${failingCases ? `: ${failingCases}` : ''}`);
    }
  }
}

function toCatalogProblem(question: RawQuestion): CatalogProblem {
  const signature = parseSignature(question.function_signature);
  const testCases = toTestCases(question);
  const references = referencesFor(question);
  const reference = references.javascript ?? references.python!;
  const referenceLanguage = references.javascript ? 'JavaScript' : 'Python';
  const editorial: ProblemEditorial = {
    ...(question.editorial ?? {
      summary: question.problem_statement,
      hints: [],
      approachTitle: 'Use the stated target complexity',
      approachSteps: [],
      timeComplexity: question.expected_time_complexity,
      spaceComplexity: question.expected_space_complexity,
      pitfalls: [],
    }),
    problemId: question.question_id.toLowerCase(),
    isVerified: true,
    referenceCode: { language: referenceLanguage, code: reference },
  };
  return {
    id: question.question_id.toLowerCase(),
    title: question.title.trim(),
    difficulty: question.difficulty,
    topics: [...new Set([question.topic, ...(question.subtopics ?? [])])],
    description: question.problem_statement.trim(),
    examples: question.examples.map(example => ({ input: inputText(example.input), output: outputText(example.output), explanation: example.explanation })),
    constraints: question.constraints,
    starterCode: Object.fromEntries(languages.map(language => [language, starterFor(signature, language)])),
    testCases,
    editorial,
    owner: 'practice',
    taskKey: question.question_id.toLowerCase(),
    version: 1,
    status: 'published',
  };
}

async function main() {
  const importVerifiedOnly = process.argv.includes('--import-verified');
  const verifyExisting = process.argv.includes('--verify-existing');
  const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8')) as { version: number; pools: Record<string, CatalogProblem[]> };
  const existing = Object.values(catalog.pools).flat();
  const rawBanks = await Promise.all(bankPaths.map(async file => {
    const parsed = JSON.parse(await fs.readFile(file, 'utf8')) as { questions?: RawQuestion[] };
    if (!Array.isArray(parsed.questions)) throw new Error(`Question list is missing in ${path.basename(file)}`);
    return parsed.questions;
  }));
  const rawQuestions = rawBanks.flat();
  if (verifyExisting) {
    const rawById = new Map(rawQuestions.map(question => [question.question_id.toLowerCase(), question]));
    const sourceProblems = Object.values(catalog.pools).flat()
      .map(problem => ({ problem, question: rawById.get((problem.taskKey ?? problem.id).toLowerCase()) }))
      .filter((entry): entry is { problem: CatalogProblem; question: RawQuestion } => Boolean(entry.question));
    const limitArg = process.argv.find(argument => argument.startsWith('--limit='));
    const limit = limitArg ? Number(limitArg.slice('--limit='.length)) : Number.POSITIVE_INFINITY;
    const offsetArg = process.argv.find(argument => argument.startsWith('--offset='));
    const offset = offsetArg ? Math.max(0, Number(offsetArg.slice('--offset='.length)) || 0) : 0;
    const delayArg = process.argv.find(argument => argument.startsWith('--delay-ms='));
    const delayMs = delayArg ? Math.max(0, Number(delayArg.slice('--delay-ms='.length)) || 0) : 1800;
    const selectedProblems = sourceProblems.slice(offset, Number.isFinite(limit) && limit > 0 ? offset + limit : undefined);
    const failures: string[] = [];
    let checked = 0;
    let attempted = 0;
    for (const { problem, question } of selectedProblems) {
      if (attempted > 0 && delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
      attempted += 1;
      try {
        await verifyReference(question, toTestCases(question));
        checked += 1;
        const expected = toTestCases(question).map(testCase => ({ input: testCase.input, expected: testCase.expected, isHidden: testCase.isHidden }));
        const stored = problem.testCases.map(testCase => ({ input: testCase.input, expected: testCase.expected, isHidden: testCase.isHidden }));
        const casesMatch = expected.length === stored.length && expected.every((testCase, index) =>
          testCase.input === stored[index].input
          && testCase.isHidden === stored[index].isHidden
          && compareOutputs(testCase.expected, stored[index].expected));
        if (!casesMatch) failures.push(`${question.question_id}: stored sample/hidden cases differ from the verified source`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${question.question_id}: ${message}`);
        if (/429|rate limit|submission rate/i.test(message)) break;
      }
    }
    console.log(`Checked ${checked} of ${selectedProblems.length} selected existing source-backed catalog questions (${sourceProblems.length} available).`);
    if (failures.length) {
      console.error(`${failures.length} existing questions failed reference or stored-case verification.`);
      for (const failure of failures) console.error(`- ${failure}`);
      process.exitCode = 1;
    } else {
      console.log('All existing sample and hidden cases match their executable references.');
    }
    return;
  }
  const failures: string[] = [];
  const ids = new Set(existing.map(item => item.id));
  const titles = existing.map(item => item.title);
  const signatures = existing.flatMap(signatureKeysFromProblem);
  const candidates: RawQuestion[] = [];

  for (const question of rawQuestions) {
    const errors = validateQuestion(question);
    const id = question.question_id?.toLowerCase();
    if (id && ids.has(id)) errors.push('duplicate catalog id');
    if (question.title && hasFuzzyDuplicate(question.title, titles)) errors.push('fuzzy duplicate title');
    try {
      const signature = parseSignature(question.function_signature);
      const key = `${signature.name} ${signature.params.length}`;
      if (hasFuzzyDuplicate(key, signatures)) errors.push('fuzzy duplicate function signature');
      else signatures.push(key);
    } catch { /* The schema validation above records unsupported signatures. */ }
    if (errors.length) failures.push(`${question.question_id ?? 'unknown'} ${question.title ?? ''}: ${errors.join('; ')}`);
    else {
      ids.add(id);
      titles.push(question.title);
      candidates.push(question);
    }
  }

  const verified: RawQuestion[] = [];
  for (const question of candidates) {
    try {
      const draft = toCatalogProblem(question);
      for (const language of languages) {
        if (getEntryPoint(draft, language) !== (language === 'python' ? pythonName(parseSignature(question.function_signature).name) : parseSignature(question.function_signature).name)) {
          throw new Error(`Generated ${language} starter does not expose the declared function`);
        }
      }
      await verifyReference(question, toTestCases(question));
      verified.push(question);
    } catch (error) {
      failures.push(`${question.question_id} ${question.title}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (failures.length && !importVerifiedOnly) {
    console.error(`Catalog import stopped. ${failures.length} of ${rawQuestions.length} source questions failed validation.`);
    const reasonCounts = new Map<string, number>();
    for (const failure of failures) {
      const reason = failure.slice(failure.indexOf(': ') + 2);
      for (const item of reason.split('; ')) reasonCounts.set(item, (reasonCounts.get(item) ?? 0) + 1);
    }
    for (const [reason, count] of [...reasonCounts].sort((left, right) => right[1] - left[1])) {
      console.error(`${count} questions: ${reason}`);
    }
    console.error('Sample failures');
    const diagnosticFailures = process.argv.includes('--verbose') ? failures : failures.slice(0, 12);
    for (const failure of diagnosticFailures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }

  const imported = verified.map(toCatalogProblem);
  if (!imported.length) {
    console.error('No questions passed validation. The catalog was not changed.');
    process.exitCode = 1;
    return;
  }
  catalog.pools.practice.push(...imported);
  await fs.writeFile(catalogPath, JSON.stringify(catalog, null, 2) + '\n');
  console.log(`Published ${imported.length} verified questions. Practice catalog now contains ${catalog.pools.practice.length}.`);
  if (failures.length) console.warn(`${failures.length} source questions remain unpublished because they failed validation.`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
