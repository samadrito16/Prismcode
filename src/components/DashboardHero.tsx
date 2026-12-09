import { useState } from 'react';
import { ArrowRight, ArrowUpRight, CheckCircle2, Code2, GitCommitHorizontal } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { useLearningPaths, useProblems } from '../hooks/useDataServices';
import { CODE_LANGUAGES } from '../lib/codeLanguages';
import type { ResourceStatus } from '../services';

type HeroPreviewTab = 'solution' | 'trace';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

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

const TRACE_STEPS = [
  {
    id: 'step-1',
    label: 'Step 1',
    line: 6,
    summary: 'Store nums[0] = 2 at index 0 after complement 7 is absent',
    vars: [
      { name: 'i', value: '0' },
      { name: 'need', value: '7' },
      { name: 'seen', value: '{ 2 → 0 }' },
    ],
    output: 'Scanning index 0…',
  },
  {
    id: 'step-2',
    label: 'Step 2',
    line: 4,
    summary: 'At i = 1 (nums[1] = 7), compute complement need = 9 - 7 = 2',
    vars: [
      { name: 'i', value: '1' },
      { name: 'need', value: '2' },
      { name: 'seen', value: '{ 2 → 0 }' },
    ],
    output: 'seen.has(2) === true',
  },
  {
    id: 'step-3',
    label: 'Step 3',
    line: 5,
    summary: 'Return matching index pair [0, 1] in O(1) lookup',
    vars: [
      { name: 'i', value: '1' },
      { name: 'seen.get(2)', value: '0' },
      { name: 'return', value: '[0, 1]' },
    ],
    output: 'Returned [0, 1]',
  },
] as const;

export default function DashboardHero() {
  const problems = useProblems();
  const learningPaths = useLearningPaths();
  const [previewTab, setPreviewTab] = useState<HeroPreviewTab>('solution');
  const [traceStepIndex, setTraceStepIndex] = useState(1);

  const activeStep = TRACE_STEPS[traceStepIndex] ?? TRACE_STEPS[0];

  return (
    <MotionConfig reducedMotion="user">
      <section className="hero-panel p-6 sm:p-8">
        <div className="grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:items-center">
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

          {/* Interactive Workspace Preview */}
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

              <div className="apple-segmented grid-cols-2" role="tablist" aria-label="Workspace preview mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'solution'}
                  aria-pressed={previewTab === 'solution'}
                  onClick={() => setPreviewTab('solution')}
                  className="apple-segmented-btn !h-6 !px-2.5 !bg-transparent !shadow-none"
                >
                  {previewTab === 'solution' && (
                    <motion.span
                      layoutId="hero-preview-tab"
                      transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                      aria-hidden="true"
                      className="apple-segmented-pill pointer-events-none absolute inset-0 rounded-[6px]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1">
                    <Code2 size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>Solution</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'trace'}
                  aria-pressed={previewTab === 'trace'}
                  onClick={() => setPreviewTab('trace')}
                  className="apple-segmented-btn !h-6 !px-2.5 !bg-transparent !shadow-none"
                >
                  {previewTab === 'trace' && (
                    <motion.span
                      layoutId="hero-preview-tab"
                      transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                      aria-hidden="true"
                      className="apple-segmented-pill pointer-events-none absolute inset-0 rounded-[6px]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1">
                    <GitCommitHorizontal size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>Trace</span>
                  </span>
                </button>
              </div>
            </div>

            <div className="relative min-h-[240px] overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false}>
                {previewTab === 'solution' ? (
                  <motion.div
                    key="solution"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0, transition: { duration: 0.18, ease: EASE_OUT } }}
                    exit={{ opacity: 0, x: -12, transition: { duration: 0.14, ease: EASE_OUT } }}
                  >
                    <pre className="overflow-x-auto px-4 py-3 font-mono text-xs leading-6">
                      {PREVIEW_LINES.map((line) => {
                        const isHighlighted = Number(line.num) === activeStep.line;
                        return (
                          <div
                            key={line.num}
                            className={`flex gap-4 rounded-sm px-1.5 -mx-1.5 transition-colors ${
                              isHighlighted ? 'border-l-2 border-[var(--ca-accent-solid)] bg-[color-mix(in_srgb,var(--ca-accent-solid)_10%,transparent)]' : ''
                            }`}
                          >
                            <span className="w-4 select-none text-right text-muted tabular-nums">{line.num}</span>
                            <span>
                              {line.tokens.map((tok, idx) => (
                                <span key={idx} className={tok.cls}>
                                  {tok.text}
                                </span>
                              ))}
                            </span>
                          </div>
                        );
                      })}
                    </pre>
                  </motion.div>
                ) : (
                  <motion.div
                    key="trace"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0, transition: { duration: 0.18, ease: EASE_OUT } }}
                    exit={{ opacity: 0, x: 12, transition: { duration: 0.14, ease: EASE_OUT } }}
                    className="space-y-3 px-4 py-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-muted">nums = [2, 7, 11, 15], target = 9</span>
                      <span className="font-mono text-xs font-medium text-primary tabular-nums">
                        Line {activeStep.line}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Execution trace steps">
                      {TRACE_STEPS.map((step, idx) => {
                        const active = idx === traceStepIndex;
                        return (
                          <button
                            key={step.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setTraceStepIndex(idx)}
                            className={`apple-press rounded-md border px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                              active
                                ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface)] text-primary'
                                : 'border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-secondary hover:text-primary'
                            }`}
                          >
                            {step.label}
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-xs leading-5 text-secondary">{activeStep.summary}</p>

                    <div className="grid grid-cols-3 gap-2">
                      {activeStep.vars.map((v) => (
                        <div
                          key={v.name}
                          className="rounded-lg border px-2.5 py-2"
                          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
                        >
                          <span className="block font-mono text-[11px] text-muted">{v.name}</span>
                          <span className="mt-0.5 block truncate font-mono text-xs font-medium text-primary tabular-nums">
                            {v.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            >
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={14} strokeWidth={1.5} />
                <span>{previewTab === 'solution' ? '3 / 3 test cases passed' : activeStep.output}</span>
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-muted tabular-nums">O(n) · 14 ms</span>
                <Link
                  to="/workspace/two-sum"
                  className="apple-press inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  Open <ArrowUpRight size={12} strokeWidth={1.75} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </MotionConfig>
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
