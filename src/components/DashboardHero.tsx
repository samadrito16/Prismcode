import { ArrowRight, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLearningPaths, useProblems } from '../hooks/useDataServices';
import { CODE_LANGUAGES } from '../lib/codeLanguages';
import type { ResourceStatus } from '../services';

const PREVIEW_LINES = [
  { num: '1', tokens: [{ text: 'function ', cls: 'text-muted' }, { text: 'twoSum', cls: 'text-primary' }, { text: '(nums: number[], target: number): number[] {', cls: 'text-secondary' }] },
  { num: '2', tokens: [{ text: '  const ', cls: 'text-muted' }, { text: 'seen = new Map<number, number>();', cls: 'text-secondary' }] },
  { num: '3', tokens: [{ text: '  for ', cls: 'text-muted' }, { text: '(let i = 0; i < nums.length; i++) {', cls: 'text-secondary' }] },
  { num: '4', tokens: [{ text: '    const ', cls: 'text-muted' }, { text: 'need = target - nums[i];', cls: 'text-secondary' }] },
  { num: '5', tokens: [{ text: '    if ', cls: 'text-muted' }, { text: '(seen.has(need)) ', cls: 'text-secondary' }, { text: 'return ', cls: 'text-muted' }, { text: '[seen.get(need)!, i];', cls: 'text-primary' }] },
  { num: '6', tokens: [{ text: '    seen.set(nums[i], i);', cls: 'text-secondary' }] },
  { num: '7', tokens: [{ text: '  }', cls: 'text-secondary' }] },
  { num: '8', tokens: [{ text: '  return [];', cls: 'text-secondary' }] },
  { num: '9', tokens: [{ text: '}', cls: 'text-secondary' }] },
];

export default function DashboardHero() {
  const problems = useProblems();
  const learningPaths = useLearningPaths();

  return (
    <section className="hero-panel p-6 sm:p-8">
      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div className="overview-hero-lead">
          <h1 className="font-display text-3xl font-medium leading-tight tracking-tight text-primary sm:text-4xl">
            Algorithm practice, pattern drills, and timed interviews
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-secondary sm:text-base">
            Solve problems in an isolated workspace, step through execution traces, debug multi-file repositories, and run proctored mock rounds.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/problems" className="btn-primary">
              Explore problems <ArrowRight size={16} strokeWidth={1.5} />
            </Link>
            <Link to="/daily-challenges" className="btn-ghost hero-ghost-button">
              Daily challenges <ArrowUpRight size={16} strokeWidth={1.5} />
            </Link>
          </div>

          <div className="hero-quickfacts">
            <div className="hero-fact-list" role="group" aria-label="PrismCode practice library overview">
              <HeroFact label="problems" status={problems.status} value={problems.data.length} />
              <HeroFact label="learning paths" status={learningPaths.status} value={learningPaths.data.length} />
              <HeroFact label="languages" status="ready" value={CODE_LANGUAGES.length} />
            </div>
          </div>
        </div>

        {/* Workspace Preview */}
        <div
          className="overview-hero-preview hidden min-w-0 overflow-hidden rounded-xl border lg:block"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-editor-bg)' }}
        >
          <div
            className="flex items-center justify-between gap-3 border-b px-4 py-2.5"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-xs text-primary truncate">two-sum.ts</span>
              <span className="tag-pill">TypeScript</span>
            </div>
            <span className="font-mono text-xs text-muted tabular-nums shrink-0">O(n) time · O(n) space</span>
          </div>

          <pre className="overflow-x-auto px-4 py-3 font-mono text-xs leading-6">
            {PREVIEW_LINES.map((line) => (
              <div key={line.num} className="flex gap-4">
                <span className="w-4 select-none text-right text-muted tabular-nums">{line.num}</span>
                <span>
                  {line.tokens.map((tok, idx) => (
                    <span key={idx} className={tok.cls}>
                      {tok.text}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </pre>

          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
          >
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 size={14} strokeWidth={1.5} />
              <span>3 / 3 test cases passed</span>
            </span>
            <span className="font-mono text-muted tabular-nums">14 ms · 12.4 MB</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function HeroFact({ label, status, value }: {
  label: string;
  status: ResourceStatus;
  value: number;
}) {
  return (
    <div className="hero-quickfact">
      <span className="hero-quickfact-value tabular-nums">
        {status === 'ready' ? value : '—'}
      </span>
      <span className="hero-quickfact-label">{label}</span>
    </div>
  );
}
