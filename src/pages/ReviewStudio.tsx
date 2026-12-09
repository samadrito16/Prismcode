import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCode2,
  Loader2,
  PanelLeftClose,
  Play,
  RotateCcw,
} from 'lucide-react';
import { AiCoachPanel } from '../components/ai/AiCoachPanel';
import FileDiffViewer, { type EditorFocusRequest } from '../components/review/FileDiffViewer';
import HintLadder from '../components/review/HintLadder';
import ReferenceFixModal from '../components/review/ReferenceFixModal';
import ReviewTestPanel from '../components/review/ReviewTestPanel';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Tooltip from '../components/ui/Tooltip';
import { useLivePageContext } from '../hooks/useLivePageContext';
import {
  CATEGORY_CONFIG,
  getNextAndPrevScenario,
  getReviewScenarioBySlug,
} from '../lib/review/catalog';
import { useReviewProgress } from '../lib/review/progress';
import { runReviewScenarioTests } from '../lib/review/testRunner';
import { readStorage, writeStorage } from '../lib/storage';
import { ReviewTestResult } from '../types/review';

type LeftTab = 'brief' | 'hints' | 'ai';
type MobilePane = 'brief' | 'code';
type ConfirmKind = 'reset' | 'apply-patch' | null;

const SPLIT_STORAGE_KEY = 'prismcode-review-split';
const DOCK_STORAGE_KEY = 'prismcode-review-dock-height';
const DEFAULT_SPLIT_PERCENT = 39;
const MIN_SPLIT_PERCENT = 26;
const MAX_SPLIT_PERCENT = 56;
const DEFAULT_DOCK_HEIGHT = 224;
const MIN_DOCK_HEIGHT = 148;
const MAX_DOCK_HEIGHT = 420;

function clampSplit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_SPLIT_PERCENT;
  return Math.min(MAX_SPLIT_PERCENT, Math.max(MIN_SPLIT_PERCENT, Math.round(value * 10) / 10));
}

function clampDockHeight(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_DOCK_HEIGHT;
  return Math.min(MAX_DOCK_HEIGHT, Math.max(MIN_DOCK_HEIGHT, Math.round(value)));
}

export default function ReviewStudio() {
  const { slug } = useParams<{ slug: string }>();
  return <ReviewScenarioWorkspace key={slug} slug={slug} />;
}

function ReviewScenarioWorkspace({ slug }: { slug?: string }) {
  const scenario = useMemo(() => {
    return slug ? getReviewScenarioBySlug(slug) : undefined;
  }, [slug]);

  const navNeighbors = useMemo(() => {
    return slug ? getNextAndPrevScenario(slug) : {};
  }, [slug]);

  const {
    getAttempt,
    startAttempt,
    saveEditedFile,
    saveEditedFilesBatch,
    resetEditedFiles,
    useHint,
    recordTestRun,
    revealReference,
  } = useReviewProgress();

  const attempt = scenario ? getAttempt(scenario.id) : undefined;

  const [activeFilename, setActiveFilename] = useState<string>(() => {
    if (!scenario) return '';
    const primary = scenario.files.find((f) => f.is_primary);
    return primary ? primary.filename : scenario.files[0]?.filename || '';
  });

  const [editedFiles, setEditedFiles] = useState<Record<string, string>>({});
  const [testResults, setTestResults] = useState<ReviewTestResult[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [coachProgressVersion, setCoachProgressVersion] = useState(0);
  const [runError, setRunError] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<LeftTab>('brief');
  const [mobilePane, setMobilePane] = useState<MobilePane>('code');
  const [leftPaneCollapsed, setLeftPaneCollapsed] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [referenceModalOpen, setReferenceModalOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmKind>(null);
  const [focusRequest, setFocusRequest] = useState<EditorFocusRequest | null>(null);

  const [splitPercent, setSplitPercent] = useState<number>(() =>
    clampSplit(readStorage<unknown>(SPLIT_STORAGE_KEY, DEFAULT_SPLIT_PERCENT)),
  );
  const [dockHeight, setDockHeight] = useState<number>(() =>
    clampDockHeight(readStorage<unknown>(DOCK_STORAGE_KEY, DEFAULT_DOCK_HEIGHT)),
  );
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isDraggingDock, setIsDraggingDock] = useState(false);

  const splitContainerRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const autoRanSlugRef = useRef<string | null>(null);

  useEffect(() => {
    writeStorage(SPLIT_STORAGE_KEY, splitPercent);
  }, [splitPercent]);

  useEffect(() => {
    writeStorage(DOCK_STORAGE_KEY, dockHeight);
  }, [dockHeight]);

  useLivePageContext({
    problemId: scenario?.id,
    title: scenario?.title,
    language: scenario?.testSuite?.runtimeLanguage,
    code: editedFiles[activeFilename],
    result: testResults.length
      ? `${testResults.filter((test) => test.passed).length}/${testResults.length} checks passed`
      : undefined,
  });

  // Sync local editor buffers when navigating between scenarios
  useEffect(() => {
    if (!scenario) return;
    startAttempt(scenario.id);
    const primary = scenario.files.find((f) => f.is_primary);
    setActiveFilename(primary ? primary.filename : scenario.files[0]?.filename || '');

    const storedAttempt = getAttempt(scenario.id);
    const initialMap: Record<string, string> = {};
    for (const f of scenario.files) {
      initialMap[f.filename] = storedAttempt.editedFiles?.[f.filename] ?? f.content;
    }
    setEditedFiles(initialMap);
    setTestResults(storedAttempt.testResults || []);
    setRunError(null);
    setLeftTab('brief');
    setReferenceModalOpen(false);
    setConfirmDialog(null);
  }, [scenario?.id]);

  const handleRunTests = useCallback(
    async (overrideFiles?: Record<string, string>) => {
      if (!scenario || isRunning) return;
      const targetFiles = overrideFiles || editedFiles;
      setIsRunning(true);
      setRunError(null);
      setDockCollapsed(false);

      try {
        const results = await runReviewScenarioTests(scenario, targetFiles);
        setTestResults(results);
        recordTestRun(scenario.id, results, scenario.review_rubric.max_score);
        setCoachProgressVersion((version) => version + 1);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setRunError(msg);
      } finally {
        setIsRunning(false);
      }
    },
    [scenario, editedFiles, isRunning, recordTestRun],
  );

  // Auto-run fast in-browser JS/TS tests once on first open so failing assertions appear immediately
  useEffect(() => {
    if (!scenario || !scenario.testSuite) return;
    if (scenario.testSuite.executionMode !== 'client_js') return;
    if (autoRanSlugRef.current === scenario.slug) return;
    if (Object.keys(editedFiles).length === 0) return;

    autoRanSlugRef.current = scenario.slug;
    const stored = getAttempt(scenario.id);
    if (!stored.testResults || stored.testResults.length === 0) {
      void handleRunTests(editedFiles);
    }
  }, [scenario, editedFiles, getAttempt, handleRunTests]);

  // Global keyboard shortcuts: Ctrl/Cmd+Enter runs tests; Alt+J toggles test dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleRunTests();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyJ') {
        e.preventDefault();
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRunTests]);

  const handleUpdateFile = useCallback(
    (filename: string, nextContent: string) => {
      if (!scenario) return;
      setEditedFiles((prev) => ({ ...prev, [filename]: nextContent }));
      saveEditedFile(scenario.id, filename, nextContent);
    },
    [scenario, saveEditedFile],
  );

  const handleResetSingleFile = useCallback(
    (filename: string) => {
      if (!scenario) return;
      const starter = scenario.files.find((f) => f.filename === filename);
      if (!starter) return;
      setEditedFiles((prev) => ({ ...prev, [filename]: starter.content }));
      saveEditedFile(scenario.id, filename, starter.content);
    },
    [scenario, saveEditedFile],
  );

  const performResetAll = useCallback(() => {
    if (!scenario) return;
    const fresh: Record<string, string> = {};
    for (const f of scenario.files) {
      fresh[f.filename] = f.content;
    }
    setEditedFiles(fresh);
    setTestResults([]);
    setRunError(null);
    resetEditedFiles(scenario.id);
    setConfirmDialog(null);
  }, [scenario, resetEditedFiles]);

  const performApplyReferenceFix = useCallback(() => {
    if (!scenario?.testSuite?.solutionFiles) return;
    const patched: Record<string, string> = { ...editedFiles };
    for (const sol of scenario.testSuite.solutionFiles) {
      patched[sol.filename] = sol.content;
    }
    setEditedFiles(patched);
    saveEditedFilesBatch(scenario.id, patched);
    setConfirmDialog(null);
    setReferenceModalOpen(false);
    setMobilePane('code');
    void handleRunTests(patched);
  }, [scenario, editedFiles, saveEditedFilesBatch, handleRunTests]);

  const handleJumpToLine = useCallback((filename: string, line: number) => {
    setActiveFilename(filename);
    setMobilePane('code');
    setFocusRequest({ filename, line, nonce: Date.now() });
  }, []);

  const handleOpenReferenceFix = useCallback(() => {
    if (!scenario) return;
    if (!attempt?.referenceRevealed) {
      revealReference(scenario.id);
    }
    setReferenceModalOpen(true);
  }, [scenario, attempt?.referenceRevealed, revealReference]);

  // Horizontal split drag handler
  function handleHorizontalResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !splitContainerRef.current) return;
    event.preventDefault();
    const container = splitContainerRef.current;
    setIsDraggingSplit(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(clampSplit(rawPercent));
    };

    const onPointerUp = () => {
      setIsDraggingSplit(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  function handleHorizontalResizeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSplitPercent((prev) => clampSplit(prev - 2));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSplitPercent((prev) => clampSplit(prev + 2));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSplitPercent(DEFAULT_SPLIT_PERCENT);
    }
  }

  // Vertical test dock resize handler
  function handleDockResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !rightPaneRef.current) return;
    event.preventDefault();
    const container = rightPaneRef.current;
    setIsDraggingDock(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.height <= 0) return;
      const maxAllowed = Math.min(MAX_DOCK_HEIGHT, Math.round(rect.height * 0.52));
      const nextHeight = Math.round(rect.bottom - moveEvent.clientY);
      setDockHeight(Math.min(maxAllowed, Math.max(MIN_DOCK_HEIGHT, nextHeight)));
    };

    const onPointerUp = () => {
      setIsDraggingDock(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  function handleDockResizeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setDockHeight((prev) => clampDockHeight(prev + 16));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setDockHeight((prev) => clampDockHeight(prev - 16));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setDockHeight(DEFAULT_DOCK_HEIGHT);
    }
  }

  if (!scenario || !attempt) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h2 className="text-2xl font-medium tracking-tight text-primary">Scenario Not Found</h2>
        <p className="text-sm text-muted">
          The requested debugging scenario &ldquo;{slug}&rdquo; does not exist in the active catalog.
        </p>
        <Link to="/review" className="btn-primary apple-press inline-flex items-center gap-2 mt-4">
          <ArrowLeft size={16} /> Return to Debugging Arena
        </Link>
      </div>
    );
  }

  const cat = CATEGORY_CONFIG[scenario.category];
  const isFixed = Boolean(attempt.verifiedFixed);
  const hintsUnlockedCount = Object.values(attempt.hintsUsed || {}).reduce((acc, val) => acc + val, 0);
  const hasAnyModifiedFile = scenario.files.some(
    (f) => (editedFiles[f.filename] ?? f.content) !== f.content,
  );
  const failureSummary =
    runError ??
    testResults
      .filter(
        (result) =>
          !result.passed &&
          scenario.testSuite?.testCases.some((test) => test.id === result.testId && !test.isRegressionCheck),
      )
      .slice(0, 3)
      .map((result) =>
        [
          `Failed: ${result.title}`,
          result.error,
          result.expected && `Expected: ${result.expected}`,
          result.actual && `Actual: ${result.actual}`,
        ]
          .filter(Boolean)
          .join('\n'),
      )
      .join('\n\n');

  return (
    <div
      className="workspace-screen"
      style={
        {
          '--ws-split': `${splitPercent}%`,
          '--review-dock-h': `${dockHeight}px`,
        } as CSSProperties
      }
    >
      {/* Compact Top Studio Utility Bar */}
      <header className="review-studio-bar">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/review"
            className="btn-secondary apple-press h-8 px-2.5 text-xs font-medium gap-1.5 shrink-0"
            aria-label="Back to Debugging Arena"
          >
            <ArrowLeft size={13} strokeWidth={1.5} />
            <span className="hidden sm:inline">Arena</span>
          </Link>

          <span className="hidden sm:inline font-mono text-xs font-medium shrink-0" style={{ color: 'var(--ca-accent-solid)' }}>
            {scenario.id}
          </span>

          <h1 className="truncate text-sm font-medium text-primary">
            {scenario.title}
          </h1>

          <span className={`hidden md:inline-flex px-2 py-0.5 rounded text-[11px] font-medium border shrink-0 ${cat.badgeBg}`}>
            {cat.name}
          </span>

          <span className="hidden xl:inline-flex px-2 py-0.5 rounded border border-[var(--ca-border)] font-mono text-[11px] text-muted shrink-0">
            {scenario.difficulty}
          </span>

          {isFixed && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 border border-emerald-500/30 px-2 py-0.5 font-mono text-xs font-medium text-emerald-500 tabular-nums shrink-0">
              <CheckCircle2 size={13} strokeWidth={1.75} />
              <span>Fixed &middot; {attempt.bestScore ?? scenario.review_rubric.max_score} pts</span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Prev / Next Pager */}
          {(navNeighbors.prev || navNeighbors.next) && (
            <div className="workspace-pager" aria-label="Scenario navigation">
              <Tooltip content={navNeighbors.prev ? `Prev: ${navNeighbors.prev.title}` : 'No previous scenario'} align="end">
                <Link
                  to={navNeighbors.prev ? `/review/${navNeighbors.prev.slug}` : '#'}
                  onClick={(e) => {
                    if (!navNeighbors.prev) e.preventDefault();
                  }}
                  aria-disabled={!navNeighbors.prev}
                  aria-label="Previous scenario"
                  className={`workspace-pager-button ${!navNeighbors.prev ? 'opacity-35 pointer-events-none' : ''}`}
                >
                  <ChevronLeft size={14} />
                </Link>
              </Tooltip>
              <span className="workspace-pager-count hidden sm:inline">
                {scenario.testSuite?.runtimeLanguage === 'python' ? 'PY' : 'TS/JS'}
              </span>
              <Tooltip content={navNeighbors.next ? `Next: ${navNeighbors.next.title}` : 'No next scenario'} align="end">
                <Link
                  to={navNeighbors.next ? `/review/${navNeighbors.next.slug}` : '#'}
                  onClick={(e) => {
                    if (!navNeighbors.next) e.preventDefault();
                  }}
                  aria-disabled={!navNeighbors.next}
                  aria-label="Next scenario"
                  className={`workspace-pager-button ${!navNeighbors.next ? 'opacity-35 pointer-events-none' : ''}`}
                >
                  <ChevronRight size={14} />
                </Link>
              </Tooltip>
            </div>
          )}

          <button
            type="button"
            onClick={() => setConfirmDialog('reset')}
            disabled={!hasAnyModifiedFile && testResults.length === 0}
            className="workspace-reset-button disabled:opacity-45"
            title="Reset all files to buggy starter"
          >
            <RotateCcw size={13} strokeWidth={1.5} />
            <span className="hidden md:inline">Reset Buggy Code</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRunTests()}
            disabled={isRunning}
            className="btn-primary apple-press h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5"
            title="Run verification suite (Ctrl+Enter)"
          >
            {isRunning ? (
              <>
                <Loader2 size={13} strokeWidth={1.5} className="animate-spin" />
                <span>Running...</span>
              </>
            ) : (
              <>
                <Play size={12} strokeWidth={1.5} className="fill-current" />
                <span>Run Tests</span>
                <kbd className="hidden lg:inline-block rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-normal leading-none">
                  Ctrl+Enter
                </kbd>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Mobile / Compact Switcher (< 1024px) to avoid long vertical stack scrolling */}
      <div
        className="flex lg:hidden items-center justify-between gap-2 border-b px-3 py-2 shrink-0"
        style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
      >
        <div className="workspace-segment-group w-full max-w-sm">
          <button
            type="button"
            onClick={() => setMobilePane('brief')}
            className={`workspace-segment ${mobilePane === 'brief' ? 'workspace-segment-active' : ''}`}
          >
            Brief &amp; Aids
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('code')}
            className={`workspace-segment ${mobilePane === 'code' ? 'workspace-segment-active' : ''}`}
          >
            Code &amp; Tests
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div
        ref={splitContainerRef}
        className={`workspace-split ${leftPaneCollapsed ? 'workspace-split-collapsed' : ''} ${
          isDraggingSplit || isDraggingDock ? 'workspace-split-dragging' : ''
        }`}
      >
        {/* Left Pane: Brief | Hints | AI Coach */}
        <section
          aria-label="Scenario investigation panel"
          className={`workspace-pane workspace-description-pane ${
            leftPaneCollapsed ? 'workspace-description-pane-collapsed' : ''
          } ${mobilePane === 'code' ? 'hidden lg:flex' : 'flex'}`}
        >
          <div className="workspace-tabs">
            <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Investigation tabs">
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'brief'}
                onClick={() => setLeftTab('brief')}
                className={`workspace-tab ${leftTab === 'brief' ? 'workspace-tab-active' : ''}`}
              >
                Brief
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'hints'}
                onClick={() => setLeftTab('hints')}
                className={`workspace-tab inline-flex items-center gap-1.5 ${
                  leftTab === 'hints' ? 'workspace-tab-active' : ''
                }`}
              >
                <span>Hints</span>
                {hintsUnlockedCount > 0 && (
                  <span className="rounded bg-[var(--ca-surface-muted)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-amber-500">
                    {hintsUnlockedCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'ai'}
                onClick={() => setLeftTab('ai')}
                className={`workspace-tab ${leftTab === 'ai' ? 'workspace-tab-active' : ''}`}
              >
                AI Coach
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLeftPaneCollapsed((prev) => !prev)}
              className="workspace-collapse-button workspace-collapse-desktop"
              aria-expanded={!leftPaneCollapsed}
              aria-label="Collapse scenario panel"
              title="Collapse scenario panel"
            >
              <PanelLeftClose size={14} strokeWidth={1.5} />
            </button>
          </div>

          {!leftPaneCollapsed && (
            <div className="workspace-description-scroll" data-lenis-prevent>
              {leftTab === 'brief' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] font-mono text-primary">
                      {scenario.difficulty}
                    </span>
                    <span className={`px-2 py-0.5 rounded border font-medium ${cat.badgeBg}`}>
                      {cat.name}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-muted tabular-nums">
                      <Clock size={13} strokeWidth={1.5} />
                      {scenario.estimated_minutes} min fix
                    </span>
                  </div>

                  <div>
                    <p className="workspace-eyebrow">Incident brief</p>
                    <h2 className="problem-title mt-1 text-xl font-medium">
                      {scenario.title}
                    </h2>
                  </div>

                  <p className="text-sm leading-7 text-secondary whitespace-pre-line">
                    {scenario.context}
                  </p>

                  {scenario.ai_generation_context && (
                    <details
                      className="group rounded-xl border"
                      style={{
                        borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, var(--ca-border))',
                        backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 5%, var(--ca-surface))',
                      }}
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-xs font-medium select-none" style={{ color: 'var(--ca-accent-solid)' }}>
                        <span className="inline-flex items-center gap-1.5">
                          <Bot size={14} strokeWidth={1.5} />
                          <span>AI Generation Context</span>
                        </span>
                        <ChevronDown size={14} strokeWidth={1.5} className="transition-transform duration-150 group-open:rotate-180" />
                      </summary>
                      <p className="px-3.5 pb-3.5 pt-0.5 text-xs text-muted leading-relaxed">
                        {scenario.ai_generation_context}
                      </p>
                    </details>
                  )}

                  {/* Multi-file Repository Index */}
                  <div
                    className="rounded-xl border p-3.5 space-y-2"
                    style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-primary">Repository files ({scenario.files.length})</span>
                      <span className="font-mono text-[11px] text-muted">Click to focus editor</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {scenario.files.map((file) => {
                        const isActive = file.filename === activeFilename;
                        const isDirty = (editedFiles[file.filename] ?? file.content) !== file.content;
                        return (
                          <button
                            key={file.filename}
                            type="button"
                            onClick={() => handleJumpToLine(file.filename, 1)}
                            className={`review-file-tab border ${
                              isActive
                                ? 'review-file-tab-active'
                                : 'border-[var(--ca-border)] bg-[var(--ca-surface)]'
                            }`}
                          >
                            <FileCode2 size={12} strokeWidth={1.5} />
                            <span>{file.filename}</span>
                            {isDirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {leftTab === 'hints' && (
                <HintLadder
                  plantedBugs={scenario.planted_bugs}
                  hintsUsed={attempt.hintsUsed}
                  onUseHint={(bugId, lvl) => useHint(scenario.id, bugId, lvl)}
                  onJumpToFile={handleJumpToLine}
                />
              )}

              {leftTab === 'ai' && (
                <AiCoachPanel
                  key={scenario.id}
                  problemId={scenario.id}
                  language={scenario.testSuite?.runtimeLanguage ?? 'python'}
                  code=""
                  variant="review"
                  applyingEditsDisabled={isRunning}
                  progressVersion={coachProgressVersion}
                  files={
                    Object.keys(editedFiles).length
                      ? scenario.files.map((file) => ({
                          path: file.filename,
                          content: editedFiles[file.filename] ?? file.content,
                        }))
                      : undefined
                  }
                  failure={failureSummary}
                  onApplyEdits={(files) => {
                    const patched = Object.fromEntries(files.map((file) => [file.path, file.content]));
                    setEditedFiles(patched);
                    saveEditedFilesBatch(scenario.id, patched);
                    setMobilePane('code');
                    void handleRunTests(patched);
                  }}
                />
              )}
            </div>
          )}
        </section>

        {/* Horizontal Drag Resizer */}
        {!leftPaneCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize investigation panel and editor"
            aria-valuemin={MIN_SPLIT_PERCENT}
            aria-valuemax={MAX_SPLIT_PERCENT}
            aria-valuenow={Math.round(splitPercent)}
            tabIndex={0}
            onPointerDown={handleHorizontalResizeStart}
            onDoubleClick={() => setSplitPercent(DEFAULT_SPLIT_PERCENT)}
            onKeyDown={handleHorizontalResizeKeyDown}
            title="Drag to resize panes (double-click to reset)"
            className={`workspace-resizer ${isDraggingSplit ? 'workspace-resizer-active' : ''}`}
          >
            <span className="workspace-resizer-grip" aria-hidden="true" />
          </div>
        )}

        {/* Right Pane: Single Monaco Editor + Bottom Test Dock */}
        <section
          ref={rightPaneRef}
          aria-label="Code editor and verification dock"
          className={`workspace-editor-pane ${mobilePane === 'brief' ? 'hidden lg:flex' : 'flex'}`}
        >
          <FileDiffViewer
            files={scenario.files}
            editedFiles={editedFiles}
            activeFilename={activeFilename}
            onSelectFile={(fn) => setActiveFilename(fn)}
            onUpdateFile={handleUpdateFile}
            onResetFile={handleResetSingleFile}
            plantedBugs={scenario.planted_bugs}
            showBugDecorations={Boolean(attempt.referenceRevealed)}
            focusRequest={focusRequest}
            leftPaneCollapsed={leftPaneCollapsed}
            onExpandLeftPane={() => setLeftPaneCollapsed(false)}
          />

          {!dockCollapsed && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize test verification dock"
              aria-valuemin={MIN_DOCK_HEIGHT}
              aria-valuemax={MAX_DOCK_HEIGHT}
              aria-valuenow={dockHeight}
              tabIndex={0}
              onPointerDown={handleDockResizeStart}
              onDoubleClick={() => setDockHeight(DEFAULT_DOCK_HEIGHT)}
              onKeyDown={handleDockResizeKeyDown}
              title="Drag to resize test dock (double-click to reset)"
              className={`review-dock-resizer ${isDraggingDock ? 'review-dock-resizer-active' : ''}`}
            />
          )}

          <ReviewTestPanel
            scenario={scenario}
            attempt={attempt}
            testResults={testResults}
            isRunning={isRunning}
            runError={runError}
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
            onRunTests={() => void handleRunTests()}
            onOpenReferenceFix={handleOpenReferenceFix}
          />
        </section>
      </div>

      {/* Reference Fix Modal Overlay */}
      <ReferenceFixModal
        open={referenceModalOpen}
        scenario={scenario}
        onClose={() => setReferenceModalOpen(false)}
        onJumpToLine={handleJumpToLine}
        onApplyReferenceFix={() => setConfirmDialog('apply-patch')}
      />

      {/* Unified Glass Confirm Dialogs (no window.confirm) */}
      <ConfirmDialog
        open={confirmDialog === 'reset'}
        title="Reset all files to buggy starter?"
        description="This reverts your edits across all files in this debugging scenario and clears the current test run results."
        confirmLabel="Reset Files"
        cancelLabel="Keep Editing"
        tone="danger"
        onCancel={() => setConfirmDialog(null)}
        onConfirm={performResetAll}
      />

      <ConfirmDialog
        open={confirmDialog === 'apply-patch'}
        title="Apply reference fix to editor?"
        description="This replaces your current code changes with the Staff Engineer reference patch and runs the test suite automatically."
        confirmLabel="Apply Patch"
        cancelLabel="Cancel"
        tone="primary"
        onCancel={() => setConfirmDialog(null)}
        onConfirm={performApplyReferenceFix}
      />
    </div>
  );
}
