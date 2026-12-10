import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Loader2,
  Play,
  Terminal,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  ReviewScenario,
  ReviewTestResult,
  ScenarioAttempt,
} from '../../types/review';

interface ReviewTestPanelProps {
  scenario: ReviewScenario;
  attempt: ScenarioAttempt;
  testResults: ReviewTestResult[];
  isRunning: boolean;
  runError: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onRunTests: () => void;
  onOpenReferenceFix: () => void;
}

export default function ReviewTestPanel({
  scenario,
  attempt,
  testResults,
  isRunning,
  runError,
  collapsed,
  onToggleCollapse,
  onRunTests,
  onOpenReferenceFix,
}: ReviewTestPanelProps) {
  const testCases = scenario.testSuite?.testCases || [];
  const totalCount = testCases.length;
  const hasRun = testResults.length > 0;
  const passedCount = testResults.filter((r) => r.passed).length;
  const allPassed = hasRun && passedCount === totalCount && totalCount > 0;
  const isReferenceRevealed = Boolean(attempt.referenceRevealed);

  const [selectedTestId, setSelectedTestId] = useState<string>(() => testCases[0]?.id || '');

  // Keep active selection valid across scenario changes and auto-focus the first failing test after a run
  useEffect(() => {
    if (testCases.length === 0) {
      setSelectedTestId('');
      return;
    }

    const firstFailed = testResults.find((r) => !r.passed);
    if (firstFailed && testCases.some((tc) => tc.id === firstFailed.testId)) {
      setSelectedTestId(firstFailed.testId);
      return;
    }

    if (!testCases.some((tc) => tc.id === selectedTestId)) {
      setSelectedTestId(testCases[0].id);
    }
  }, [scenario.id, testResults]);

  const activeCase = testCases.find((tc) => tc.id === selectedTestId) || testCases[0];
  const activeResult = activeCase
    ? testResults.find((r) => r.testId === activeCase.id)
    : undefined;
  const activeStatus = !activeResult ? 'pending' : activeResult.passed ? 'passed' : 'failed';

  const execModeLabel =
    scenario.testSuite?.executionMode === 'client_js'
      ? 'Instant Sandbox'
      : 'Python 3';

  function handlePillKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    if (testCases.length < 2) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const next = (index + delta + testCases.length) % testCases.length;
    setSelectedTestId(testCases[next].id);
  }

  return (
    <section
      aria-label="Test verification dock"
      className={`review-test-dock ${collapsed ? 'review-test-dock-collapsed' : 'review-test-dock-open'}`}
    >
      {/* Compact Dock Header Bar */}
      <div
        className="flex min-h-[40px] shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5"
        style={{ borderColor: collapsed ? 'transparent' : 'var(--ca-border)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand test dock' : 'Collapse test dock'}
            title={collapsed ? 'Expand tests (Alt+J)' : 'Collapse tests (Alt+J)'}
            className="apple-press inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-primary hover:bg-[var(--ca-surface-muted)]"
          >
            {allPassed ? (
              <Trophy size={14} strokeWidth={1.5} className="text-emerald-500" />
            ) : (
              <Terminal size={14} strokeWidth={1.5} style={{ color: 'var(--ca-accent-solid)' }} />
            )}
            <span>Tests</span>
            {collapsed ? (
              <ChevronUp size={13} strokeWidth={1.5} className="text-muted" />
            ) : (
              <ChevronDown size={13} strokeWidth={1.5} className="text-muted" />
            )}
          </button>

          {hasRun ? (
            <span
              className={`font-mono text-xs font-medium px-2 py-0.5 rounded-md border tabular-nums ${
                allPassed
                  ? 'bg-emerald-500/12 text-emerald-500 border-emerald-500/30'
                  : 'bg-rose-500/12 text-rose-500 border-rose-500/30'
              }`}
            >
              {passedCount} / {totalCount} Passing
            </span>
          ) : (
            <span className="font-mono text-xs text-muted tabular-nums">
              {totalCount} checks &middot; {execModeLabel}
            </span>
          )}

          {hasRun && (
            <span className="hidden md:inline font-mono text-[11px] text-muted">
              {execModeLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenReferenceFix}
            className="btn-secondary apple-press h-7 px-2.5 text-xs font-medium gap-1.5"
            style={
              isReferenceRevealed
                ? {
                    color: 'var(--ca-accent-solid)',
                    borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 32%, var(--ca-border))',
                  }
                : undefined
            }
          >
            {isReferenceRevealed ? (
              <>
                <Award size={13} strokeWidth={1.5} />
                <span>Reference Fix</span>
              </>
            ) : (
              <>
                <Eye size={13} strokeWidth={1.5} />
                <span>Reveal Fix</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onRunTests}
            disabled={isRunning}
            className={`apple-press h-7 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 ${
              allPassed
                ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
                : 'btn-primary'
            }`}
          >
            {isRunning ? (
              <>
                <Loader2 size={13} strokeWidth={1.5} className="animate-spin" />
                <span>Running...</span>
              </>
            ) : (
              <>
                <Play size={12} strokeWidth={1.5} className="fill-current" />
                <span>{hasRun ? 'Re-Run' : 'Run Tests'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Expanded Console Body */}
      {!collapsed && (
        <div className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-y-auto overscroll-contain p-3">
          {runError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400 space-y-1 shrink-0">
              <div className="font-medium flex items-center gap-1.5">
                <AlertTriangle size={13} strokeWidth={1.5} />
                <span>Execution Error</span>
              </div>
              <pre className="font-mono text-xs whitespace-pre-wrap break-words opacity-90">
                {runError}
              </pre>
            </div>
          )}

          {/* Horizontal Interactive Pill Strip */}
          {testCases.length > 0 && (
            <div
              role="tablist"
              aria-label="Verification test cases"
              className="flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5"
            >
              {testCases.map((tc, idx) => {
                const res = testResults.find((r) => r.testId === tc.id);
                const status = !res ? 'pending' : res.passed ? 'passed' : 'failed';
                const isSelected = activeCase?.id === tc.id;

                return (
                  <button
                    key={tc.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedTestId(tc.id)}
                    onKeyDown={(e) => handlePillKeyDown(e, idx)}
                    className={`review-test-pill ${isSelected ? 'review-test-pill-active' : ''}`}
                  >
                    {status === 'passed' ? (
                      <CheckCircle2 size={13} strokeWidth={1.75} className="text-emerald-500 shrink-0" />
                    ) : status === 'failed' ? (
                      <XCircle size={13} strokeWidth={1.75} className="text-rose-500 shrink-0" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-40 shrink-0" />
                    )}
                    <span className="font-mono text-[11px] text-muted tabular-nums">#{idx + 1}</span>
                    <span className="truncate max-w-[160px]">{tc.title}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Check Details */}
          {activeCase && (
            <div
              role="tabpanel"
              className="flex-1 min-h-0 rounded-lg border p-3 text-xs space-y-2"
              style={{
                borderColor:
                  activeStatus === 'passed'
                    ? 'rgba(16, 185, 129, 0.3)'
                    : activeStatus === 'failed'
                    ? 'rgba(244, 63, 94, 0.35)'
                    : 'var(--ca-border)',
                background: 'var(--ca-surface-muted)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium text-primary">{activeCase.title}</div>
                <span
                  className={`font-mono text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${
                    activeStatus === 'passed'
                      ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25'
                      : activeStatus === 'failed'
                      ? 'bg-rose-500/10 text-rose-500 border-rose-500/25'
                      : 'bg-black/5 dark:bg-white/5 text-muted border-[var(--ca-border)]'
                  }`}
                >
                  {activeStatus === 'passed' ? 'PASS' : activeStatus === 'failed' ? 'FAIL' : 'READY'}
                </span>
              </div>

              <p className="text-xs text-muted leading-relaxed">{activeCase.description}</p>

              {activeResult && !activeResult.passed && (
                <div className="pt-2 border-t border-rose-500/20 font-mono text-xs space-y-1.5">
                  {activeResult.error && (
                    <div className="text-rose-400 break-words">
                      <span className="font-semibold">Error:</span> {activeResult.error}
                    </div>
                  )}
                  {activeResult.expected && (
                    <div className="text-emerald-500/90 break-words">
                      <span className="font-semibold">Expected:</span> {activeResult.expected}
                    </div>
                  )}
                  {activeResult.actual && (
                    <div className="text-rose-400 break-words">
                      <span className="font-semibold">Actual:</span> {activeResult.actual}
                    </div>
                  )}
                </div>
              )}

              {activeResult && activeResult.passed && (
                <div className="pt-1 font-mono text-[11px] text-emerald-500">
                  Assertion passed{typeof activeResult.durationMs === 'number' ? ` (${activeResult.durationMs}ms)` : ''}.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
