import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { getMasteryProblemBySlug, getNextAndPrevProblem, PATTERN_CONFIG } from '../lib/mastery/catalog';
import { useMasteryProgress } from '../lib/mastery/progress';
import PatternClueQuiz from '../components/mastery/PatternClueQuiz';
import BruteForceCompare from '../components/mastery/BruteForceCompare';
import LockedHintLadder from '../components/mastery/LockedHintLadder';
import SubgoalBlueprintViewer from '../components/mastery/SubgoalBlueprintViewer';
import MistakeNoteBox from '../components/mastery/MistakeNoteBox';
import MasteryCodeRunner, { type MasteryCodeCoachContext } from '../components/mastery/MasteryCodeRunner';
import ActiveFillInDrill from '../components/mastery/ActiveFillInDrill';
import { AiCoachPanel } from '../components/ai/AiCoachPanel';
import { useLivePageContext } from '../hooks/useLivePageContext';
import { recordMasteryCoachDiagnosis } from '../services/aiService';

type StudioViewTab = 'study' | 'drill' | 'code';
type StudySectionTab = 'blueprint' | 'complexity' | 'hints' | 'notes';

export default function MasteryStudio() {
  const { slug } = useParams<{ slug: string }>();
  const [studioTab, setStudioTab] = useState<StudioViewTab>('study');
  const [studySection, setStudySection] = useState<StudySectionTab>('blueprint');
  const [showProblemPane, setShowProblemPane] = useState<boolean>(true);
  const [mobileProblemOpen, setMobileProblemOpen] = useState<boolean>(false);
  const [showCluesExpanded, setShowCluesExpanded] = useState<boolean>(false);
  const [isCoachOpen, setIsCoachOpen] = useState<boolean>(false);
  const [coachProgressVersion, setCoachProgressVersion] = useState(0);
  const [drillCoachContext, setDrillCoachContext] = useState<{ code: string; drillLine?: number }>({ code: '' });
  const [codeCoachContext, setCodeCoachContext] = useState<MasteryCodeCoachContext | null>(null);

  const problem = useMemo(() => {
    return slug ? getMasteryProblemBySlug(slug) : undefined;
  }, [slug]);

  const navNeighbors = useMemo(() => {
    return slug ? getNextAndPrevProblem(slug) : {};
  }, [slug]);

  const {
    getProblemProgress,
    recordDiagnosis,
    unlockNextHint,
    recordRecall,
    saveTypedRecallDraft,
    recordDrillScore,
    recordCodeAccepted,
    saveCodeDraft,
    saveMistakeNote,
    toggleCompleted,
  } = useMasteryProgress();

  const progress = problem ? getProblemProgress(problem.id) : null;
  const isDiagnosed = Boolean(progress?.diagnosed);
  const isCompleted = Boolean(progress?.completed);
  const isCodeAccepted = Boolean(progress?.codeAccepted);
  const diagnosedProblemId = isDiagnosed && progress?.selectedPattern === problem?.pattern ? problem?.id : undefined;
  const selectedPattern = progress?.selectedPattern;

  useLivePageContext({ problemId: problem?.id, title: problem?.title, language: 'python' });

  useEffect(() => {
    if (!diagnosedProblemId || !selectedPattern) return;
    const controller = new AbortController();
    void recordMasteryCoachDiagnosis(diagnosedProblemId, selectedPattern, controller.signal).then(() => {
      if (!controller.signal.aborted) setCoachProgressVersion(version => version + 1);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [diagnosedProblemId, selectedPattern]);

  const highRiskCount = useMemo(() => {
    return problem?.optimal_solution.code_lines.filter((l) => l.is_high_risk).length || 0;
  }, [problem]);

  useEffect(() => {
    setShowCluesExpanded(false);
    setStudySection('blueprint');
    setMobileProblemOpen(false);
    setCodeCoachContext(null);
    setDrillCoachContext({ code: '' });
  }, [slug]);

  useEffect(() => {
    if (!isCoachOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCoachOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isCoachOpen]);

  const handleOpenDrillCoach = useCallback((ctx?: { code: string; drillLine?: number }) => {
    if (ctx) setDrillCoachContext(ctx);
    setIsCoachOpen(true);
  }, []);

  const handleOpenCodeCoach = useCallback((ctx: MasteryCodeCoachContext) => {
    setCodeCoachContext(ctx);
    setIsCoachOpen(true);
  }, []);

  if (!problem || !progress) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h2 className="text-2xl font-medium tracking-tight text-primary">Blueprint not found</h2>
        <p className="text-sm text-muted">
          The requested pattern blueprint &ldquo;{slug}&rdquo; does not exist in the Mastery catalog.
        </p>
        <Link to="/mastery" className="btn-primary inline-flex items-center gap-2 mt-4">
          <ArrowLeft size={16} strokeWidth={1.5} /> Return to Mastery Hub
        </Link>
      </div>
    );
  }

  const patternConfig = PATTERN_CONFIG[problem.pattern];
  const diffColor = {
    Easy: 'text-emerald-600 dark:text-emerald-400',
    Medium: 'text-amber-600 dark:text-amber-400',
    Hard: 'text-rose-600 dark:text-rose-400',
  }[problem.difficulty];

  const formattedDescription = problem.statement.description.replace(/\\n/g, '\n');

  const renderProblemBody = () => (
    <div className="space-y-5">
      <div className="space-y-2 border-b pb-4" style={{ borderColor: 'var(--ca-border)' }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 id="problem-statement-title" className="text-xl font-medium tracking-tight text-primary">
            {problem.title}
          </h1>
          <span className={`text-xs font-medium shrink-0 ${diffColor}`}>
            {problem.difficulty}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Clock size={13} strokeWidth={1.5} />
            {problem.estimated_minutes}m
          </span>
          <span>&middot;</span>
          <span>{problem.optimal_solution.code_lines.length} lines</span>
          <span>&middot;</span>
          <span>{highRiskCount} critical</span>
          <span>&middot;</span>
          <span className="font-mono">
            {isDiagnosed ? patternConfig.name : 'Pattern hidden'}
          </span>
        </div>
      </div>

      <div className="text-sm text-secondary leading-relaxed">
        <p className="whitespace-pre-line">{formattedDescription}</p>
      </div>

      {problem.statement.examples.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-medium text-muted">Examples</h3>
          <div className="space-y-2.5">
            {problem.statement.examples.map((ex, idx) => (
              <div
                key={idx}
                className="rounded-lg border p-3.5 font-mono text-xs space-y-1"
                style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
              >
                <div>
                  <span className="text-muted font-sans">Input: </span>
                  <span className="text-primary">{ex.input}</span>
                </div>
                <div>
                  <span className="text-muted font-sans">Output: </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">{ex.output}</span>
                </div>
                {ex.explanation && (
                  <div className="pt-1.5 text-muted text-xs font-sans border-t" style={{ borderColor: 'var(--ca-border)' }}>
                    {ex.explanation}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {problem.statement.constraints.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-muted">Constraints</h3>
          <ul className="list-disc list-inside space-y-1 text-xs text-muted font-mono">
            {problem.statement.constraints.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  const renderStudyModules = () => (
    <div className="space-y-4">
      {!isDiagnosed ? (
        <PatternClueQuiz
          problem={problem}
          isDiagnosed={isDiagnosed}
          selectedPattern={progress.selectedPattern}
          onDiagnose={(patId) => recordDiagnosis(problem.id, patId)}
          onReveal={() => recordDiagnosis(problem.id, problem.pattern)}
        />
      ) : (
        <div className="space-y-4">
          {/* Compact Diagnosed Pattern Strip */}
          <div
            className="rounded-xl border"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
          >
            <button
              type="button"
              onClick={() => setShowCluesExpanded((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left text-xs hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors rounded-xl"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 size={14} strokeWidth={1.5} className="text-emerald-500 shrink-0" />
                <span className="font-medium text-primary truncate">
                  Pattern: {patternConfig.name}
                </span>
                <span className="text-muted hidden sm:inline truncate">
                  &middot; {patternConfig.tagline}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-muted shrink-0 font-medium">
                {showCluesExpanded ? 'Hide clues' : 'Clues'}
                {showCluesExpanded ? <ChevronUp size={14} strokeWidth={1.5} /> : <ChevronDown size={14} strokeWidth={1.5} />}
              </span>
            </button>

            {showCluesExpanded && (
              <div className="border-t p-4" style={{ borderColor: 'var(--ca-border)' }}>
                <PatternClueQuiz
                  problem={problem}
                  isDiagnosed={isDiagnosed}
                  selectedPattern={progress.selectedPattern}
                  onDiagnose={(patId) => recordDiagnosis(problem.id, patId)}
                  onReveal={() => recordDiagnosis(problem.id, problem.pattern)}
                />
              </div>
            )}
          </div>

          {/* Focused Study Section Tabs — show one module at a time */}
          <div
            className="flex items-center gap-6 border-b px-1 overflow-x-auto"
            style={{ borderColor: 'var(--ca-border)' }}
            role="tablist"
            aria-label="Study sections"
          >
            {(
              [
                { id: 'blueprint', label: 'Blueprint' },
                { id: 'complexity', label: 'Complexity' },
                { id: 'hints', label: `Hints (${progress.hintsUnlocked}/${problem.hints.length})` },
                { id: 'notes', label: progress.mistakeNote ? 'Notes •' : 'Notes' },
              ] as const
            ).map((tab) => {
              const active = studySection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStudySection(tab.id)}
                  className={`py-2.5 text-xs font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
                    active
                      ? 'border-current text-primary'
                      : 'border-transparent text-muted hover:text-primary'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {studySection === 'blueprint' && (
            <SubgoalBlueprintViewer
              problem={problem}
              recallResults={progress.recallResults}
              typedDrafts={progress.typedRecallDrafts}
              onRecordRecall={(lineNum, res) => recordRecall(problem.id, lineNum, res)}
              onSaveTypedDraft={(lineNum, draft) => saveTypedRecallDraft(problem.id, lineNum, draft)}
              onSwitchToDrill={() => setStudioTab('drill')}
            />
          )}

          {studySection === 'complexity' && (
            <BruteForceCompare
              bruteForce={problem.brute_force}
              optimalSolution={problem.optimal_solution}
              scaleBenchmark={problem.scale_benchmark}
            />
          )}

          {studySection === 'hints' && (
            <div className="space-y-3">
              <LockedHintLadder
                hints={problem.hints}
                hintsUnlocked={progress.hintsUnlocked}
                onUnlockHint={() => unlockNextHint(problem.id, problem.hints.length)}
              />
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setIsCoachOpen(true)}
                  className="btn-secondary h-8 px-3 text-xs font-medium gap-1.5"
                >
                  <MessageSquare size={14} strokeWidth={1.5} />
                  Ask AI Coach
                </button>
              </div>
            </div>
          )}

          {studySection === 'notes' && (
            <MistakeNoteBox
              initialNote={progress.mistakeNote}
              onSaveNote={(note) => saveMistakeNote(problem.id, note)}
            />
          )}

          <div className="flex items-center justify-between pt-2 text-xs text-muted">
            {navNeighbors.prev ? (
              <Link
                to={`/mastery/${navNeighbors.prev.slug}`}
                className="inline-flex items-center gap-1.5 hover:text-primary transition-colors"
              >
                <ArrowLeft size={14} strokeWidth={1.5} />
                <span>{navNeighbors.prev.title}</span>
              </Link>
            ) : (
              <span />
            )}

            {navNeighbors.next ? (
              <Link
                to={`/mastery/${navNeighbors.next.slug}`}
                className="inline-flex items-center gap-1.5 hover:text-primary transition-colors"
              >
                <span>{navNeighbors.next.title}</span>
                <ArrowRight size={14} strokeWidth={1.5} />
              </Link>
            ) : (
              <Link
                to="/mastery"
                className="inline-flex items-center gap-1.5 hover:text-primary transition-colors"
              >
                <span>Back to Mastery Hub</span>
                <ArrowRight size={14} strokeWidth={1.5} />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const renderActiveWorkspace = () => {
    if (studioTab === 'code') {
      return (
        <section aria-label="Mastery live code runner">
          <MasteryCodeRunner
            key={problem.id}
            problem={problem}
            coachProgressVersion={coachProgressVersion}
            isAccepted={isCodeAccepted}
            onCodeAccepted={() => recordCodeAccepted(problem.id, true)}
            onSaveDraft={(lang, code) => saveCodeDraft(problem.id, lang, code)}
            isSplitView={showProblemPane}
            onToggleSplitView={() => setShowProblemPane((v) => !v)}
            onOpenCoach={handleOpenCodeCoach}
            onCoachContextChange={setCodeCoachContext}
          />
        </section>
      );
    }

    if (studioTab === 'drill') {
      return (
        <section aria-label="Mastery speed fill-in drill">
          <ActiveFillInDrill
            key={problem.id}
            problem={problem}
            coachProgressVersion={coachProgressVersion}
            recallResults={progress.recallResults}
            typedDrafts={progress.typedRecallDrafts}
            bestScore={progress.bestDrillScore}
            onRecordRecall={(lineNum, res) => recordRecall(problem.id, lineNum, res)}
            onSaveTypedDraft={(lineNum, draft) => saveTypedRecallDraft(problem.id, lineNum, draft)}
            onSaveScore={(score) => recordDrillScore(problem.id, score)}
            onLaunchCodeRunner={() => setStudioTab('code')}
            onOpenCoach={handleOpenDrillCoach}
          />
        </section>
      );
    }

    return renderStudyModules();
  };

  return (
    <div className="h-full w-full flex flex-col lg:overflow-hidden">
      {/* Compact Edge-to-Edge Studio Header */}
      <div
        className="shrink-0 px-4 sm:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-3"
        style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
      >
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <Link
            to="/mastery"
            className="btn-secondary h-8 px-2.5 text-xs font-medium gap-1.5 shrink-0"
            aria-label="Back to Pattern Mastery Hub"
          >
            <ArrowLeft size={14} strokeWidth={1.5} />
            <span className="hidden sm:inline">Mastery Hub</span>
          </Link>

          <span className="font-mono text-xs text-muted hidden md:inline">
            {problem.id}
          </span>

          {/* 3-Stage Switcher */}
          <div
            className="flex items-center p-0.5 rounded-lg border"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
          >
            <button
              type="button"
              onClick={() => setStudioTab('study')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                studioTab === 'study'
                  ? 'bg-[var(--ca-surface)] text-primary'
                  : 'text-muted hover:text-primary'
              }`}
            >
              Study
            </button>

            <button
              type="button"
              onClick={() => setStudioTab('drill')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                studioTab === 'drill'
                  ? 'bg-[var(--ca-surface)] text-primary'
                  : 'text-muted hover:text-primary'
              }`}
            >
              Active Drill
            </button>

            <button
              type="button"
              onClick={() => setStudioTab('code')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                studioTab === 'code'
                  ? 'bg-[var(--ca-surface)] text-primary'
                  : 'text-muted hover:text-primary'
              }`}
            >
              <span>Code Runner</span>
              {isCodeAccepted && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Code verified" />
              )}
            </button>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowProblemPane((v) => !v)}
            className="hidden lg:inline-flex btn-secondary h-8 px-2.5 text-xs font-medium gap-1.5 text-muted hover:text-primary"
            title={showProblemPane ? 'Hide problem panel' : 'Show problem panel'}
          >
            {showProblemPane ? <PanelLeftClose size={14} strokeWidth={1.5} /> : <PanelLeftOpen size={14} strokeWidth={1.5} />}
            <span>{showProblemPane ? 'Hide problem' : 'Show problem'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCoachOpen((v) => !v)}
            className={`btn-secondary h-8 px-2.5 text-xs font-medium gap-1.5 ${
              isCoachOpen ? 'text-primary' : 'text-muted hover:text-primary'
            }`}
          >
            <MessageSquare size={14} strokeWidth={1.5} />
            <span>AI Coach</span>
          </button>

          <button
            type="button"
            onClick={() => toggleCompleted(problem.id)}
            className={`btn-secondary h-8 px-2.5 text-xs font-medium gap-1.5 ${
              isCompleted
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'text-muted hover:text-primary'
            }`}
          >
            <CheckCircle2 size={14} strokeWidth={1.5} className={isCompleted ? 'text-emerald-500' : undefined} />
            <span className="hidden sm:inline">{isCompleted ? 'Studied' : 'Mark studied'}</span>
          </button>

          <div className="flex items-center gap-1 border-l pl-2" style={{ borderColor: 'var(--ca-border)' }}>
            {navNeighbors.prev && (
              <Link
                to={`/mastery/${navNeighbors.prev.slug}`}
                className="btn-secondary h-8 w-8 p-0 justify-center text-muted hover:text-primary"
                title={`Previous: ${navNeighbors.prev.title}`}
                aria-label={`Previous: ${navNeighbors.prev.title}`}
              >
                <ArrowLeft size={14} strokeWidth={1.5} />
              </Link>
            )}

            {navNeighbors.next && (
              <Link
                to={`/mastery/${navNeighbors.next.slug}`}
                className="btn-secondary h-8 w-8 p-0 justify-center text-muted hover:text-primary"
                title={`Next: ${navNeighbors.next.title}`}
                aria-label={`Next: ${navNeighbors.next.title}`}
              >
                <ArrowRight size={14} strokeWidth={1.5} />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Full-Width Split Workbench — Zero Wasted Side Space, Independent Pane Scroll */}
      <div
        className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden divide-y lg:divide-y-0 lg:divide-x"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        {showProblemPane && (
          <aside
            className="w-full lg:w-[40%] xl:w-[38%] shrink-0 lg:h-full lg:overflow-y-auto"
            style={{ background: 'var(--ca-surface)' }}
            aria-labelledby="problem-statement-title"
          >
            {studioTab !== 'study' && (
              <div className="lg:hidden p-4 border-b" style={{ borderColor: 'var(--ca-border)' }}>
                <button
                  type="button"
                  onClick={() => setMobileProblemOpen((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-medium text-primary"
                >
                  <span className="truncate">{problem.title} &middot; Problem statement</span>
                  {mobileProblemOpen ? <ChevronUp size={14} strokeWidth={1.5} /> : <ChevronDown size={14} strokeWidth={1.5} />}
                </button>
                {mobileProblemOpen && <div className="pt-4">{renderProblemBody()}</div>}
              </div>
            )}

            <div className={studioTab !== 'study' ? 'hidden lg:block p-5 sm:p-6' : 'p-5 sm:p-6'}>
              {renderProblemBody()}
            </div>
          </aside>
        )}

        <section
          className="flex-1 min-w-0 lg:h-full lg:overflow-y-auto p-4 sm:p-6"
          style={{ background: 'var(--ca-canvas)' }}
          aria-label="Mastery workspace"
        >
          {renderActiveWorkspace()}
        </section>
      </div>

      {/* On-Demand AI Coach Slide-Over Drawer */}
      {isCoachOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50"
          onClick={() => setIsCoachOpen(false)}
        >
          <aside
            className="w-full max-w-md h-full border-l p-6 overflow-y-auto space-y-4"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            aria-label="AI Coach drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--ca-border)' }}>
              <span className="text-xs font-medium text-muted">
                {problem.title} &middot; {studioTab === 'code' ? 'Code Coach' : studioTab === 'drill' ? 'Drill Coach' : 'Study Coach'}
              </span>
              <button
                type="button"
                onClick={() => setIsCoachOpen(false)}
                className="btn-secondary h-8 w-8 p-0 justify-center text-muted hover:text-primary"
                aria-label="Close AI Coach"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            {studioTab === 'code' && codeCoachContext ? (
              <AiCoachPanel
                key={`${problem.id}-code`}
                problemId={problem.id}
                language={codeCoachContext.language}
                code={codeCoachContext.code}
                variant="masteryCode"
                progressVersion={codeCoachContext.progressVersion}
                failure={codeCoachContext.failure}
                showBenchmark={Boolean(problem.scale_benchmark)}
                onApplyCode={codeCoachContext.onApplyCode}
              />
            ) : studioTab === 'drill' ? (
              <AiCoachPanel
                key={`${problem.id}-drill`}
                problemId={problem.id}
                language="python"
                variant="masteryDrill"
                progressVersion={coachProgressVersion}
                code={drillCoachContext.code}
                drillLine={drillCoachContext.drillLine}
              />
            ) : (
              <AiCoachPanel
                key={`${problem.id}-study`}
                problemId={problem.id}
                language="python"
                code=""
                variant="mastery"
                progressVersion={coachProgressVersion}
              />
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
