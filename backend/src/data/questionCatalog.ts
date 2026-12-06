import masteryTests from './masteryTests.json' with { type: 'json' };
import rawCatalog from './questionCatalog.json' with { type: 'json' };
import type { Problem } from '../types/index.js';

export type QuestionSection = 'practice' | 'daily' | 'interview' | 'placement' | 'contest' | 'mastery';
export interface CatalogProblem extends Omit<Problem, 'acceptance' | 'submissions'> {
  owner: QuestionSection;
  taskKey: string;
  version: number;
  status: 'published';
  references?: Partial<Record<'python' | 'javascript' | 'typescript' | 'java' | 'cpp' | 'c' | 'go' | 'rust', string>>;
}

export const catalogVersion = rawCatalog.version;
const pools = rawCatalog.pools as unknown as Record<Exclude<QuestionSection, 'mastery'>, CatalogProblem[]>;
for (const [section, items] of Object.entries(pools)) {
  for (const problem of items) {
    if (problem.status !== 'published' || problem.owner !== section || !problem.testCases?.length) {
      throw new Error('Invalid published question: ' + problem.id);
    }
  }
}
const byId = new Map(Object.values(pools).flat().map(problem => [problem.id, problem]));
for (const [id, item] of Object.entries(masteryTests)) {
  byId.set(id, { ...item, id, owner: 'mastery', taskKey: id, version: 1,
    status: 'published', description: '', constraints: [] } as CatalogProblem);
}

export function getPool(section: Exclude<QuestionSection, 'mastery'>): readonly CatalogProblem[] {
  return pools[section];
}

export function findCatalogProblem(id: string): CatalogProblem | undefined {
  return byId.get(id);
}

export function publicQuestion(problem: CatalogProblem) {
  const { testCases, editorial, taskKey, references, ...content } = problem;
  return {
    ...content,
    acceptance: '—',
    submissions: '0',
    testCount: testCases?.length ?? 0,
    testCases: testCases?.filter(test => !test.isHidden),
  };
}

export function getEntryPoint(problem: CatalogProblem, language: string): string | undefined {
  const norm = language.toLowerCase().trim();
  const jsCode = problem.starterCode?.javascript;
  const jsEntry = jsCode ? [...jsCode.matchAll(/(?:^|\s)function\s+(\w+)\s*\(/gm)].at(-1)?.[1] : undefined;

  const code = problem.starterCode?.[norm as keyof NonNullable<Problem['starterCode']>];
  if (!code) return jsEntry;

  if (norm === 'python') {
    const defs = [...code.matchAll(/^\s*def\s+(\w+)\s*\(/gm)].map((m) => m[1]).filter((n) => n !== 'main' && !n.startsWith('__'));
    return defs.at(-1) ?? jsEntry;
  }
  if (norm === 'javascript' || norm === 'typescript') {
    const fns = [...code.matchAll(/(?:^|\s)function\s+(\w+)\s*\(/gm)].map((m) => m[1]).filter((n) => n !== 'main');
    return fns.at(-1) ?? jsEntry;
  }
  if (norm === 'go') {
    const fns = [...code.matchAll(/^\s*func\s+(\w+)\s*\(/gm)].map((m) => m[1]).filter((n) => n !== 'main');
    return fns.at(-1) ?? jsEntry;
  }
  if (norm === 'rust') {
    const fns = [...code.matchAll(/^\s*(?:pub\s+)?fn\s+(\w+)\s*(?:<[^>]*>)?\s*\(/gm)].map((m) => m[1]).filter((n) => n !== 'main');
    return fns.at(-1) ?? jsEntry;
  }
  if (norm === 'c') {
    const fns = [...code.matchAll(/^\s*[A-Za-z_][\w\s*]*?\s+([A-Za-z_]\w*)\s*\([^)]*\)\s*\{/gm)]
      .map((m) => m[1])
      .filter((n) => n !== 'main');
    return fns.at(-1) ?? jsEntry;
  }
  const cppOrJava = [...code.matchAll(/^\s*(?:public\s+|static\s+|private\s+|protected\s+)*[\w<>[\]:*&\s]+?\s+([A-Za-z_]\w*)\s*\([^\n]*\)\s*\{/gm)]
    .map((m) => m[1])
    .filter((n) => n !== 'main' && n !== 'Solution');
  return cppOrJava.at(-1) ?? jsEntry;
}
