import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Lock,
  Play,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { usePlacementAssessments } from '../data/placement/assessments';
import { PLACEMENT_COMPANIES } from '../data/placement/companies';
import { getStoredActiveSession, usePlacementSession } from '../lib/placement/progress';
import QuestionViewer from '../components/placement/QuestionViewer';
import CodingRunnerSection from '../components/placement/CodingRunnerSection';
import QuestionPalette from '../components/placement/QuestionPalette';
import AssessmentTimer from '../components/placement/AssessmentTimer';
import VirtualCalculator from '../components/placement/VirtualCalculator';
import ScorecardView from '../components/placement/ScorecardView';
import { McqPlacementQuestion, CodingPlacementQuestion, CompanyAssessment } from '../types/placement';

export default function PlacementStudio() {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const navigate = useNavigate();
  const { data, status, error, retry } = usePlacementAssessments();
  const assessment = data.find(item => item.id === assessmentId);
  if (!assessment) return (
    <div className="p-8 text-sm" role="status">
      {status === 'loading' ? 'Loading assessment…' : error ?? 'This assessment is unavailable.'}
      {error && <button className="btn-secondary ms-4" onClick={retry}>Retry</button>}
      <button className="btn-secondary ms-4" onClick={() => navigate('/placement')}>Back to Placement</button>
    </div>
  );
  return <PlacementSession key={assessment.id} assessment={assessment} />;
}

function PlacementSession({ assessment }: { assessment: CompanyAssessment }) {
  const navigate = useNavigate();

  const company = PLACEMENT_COMPANIES[assessment.companyId];

  const {
    session,
    currentSection,
    currentQuestion,
    activeReport,
    gradedAssessment,
    completionReceipt,
    gradeError,
    starting,
    startError,
    retryGrade,
    tabWarning,
    setTabWarning,
    selectAnswer,
    clearAnswer,
    toggleMarkForReview,
    recordCodingSubmission,
    goToSection,
    goToQuestion,
    nextQuestion,
    prevQuestion,
    submitAssessment,
    startAssessment,
    restartAssessment,
    getQuestionStatus,
  } = usePlacementSession(assessment);

  const hasStarted = session.startedAt > 0;

  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);

  // Compute question counts for submit modal
  const submitCounts = useMemo(() => {
    let answered = 0;
    let marked = 0;
    let notAnswered = 0;

    for (const sec of assessment.sections) {
      for (const q of sec.questions) {
        const status = getQuestionStatus(q.id);
        if (status === 'answered' || status === 'answered_and_marked') answered += 1;
        else if (status === 'marked_for_review') marked += 1;
        else notAnswered += 1;
      }
    }
    return { answered, marked, notAnswered };
  }, [assessment, getQuestionStatus]);

  // If assessment is completed, render scorecard directly
  if (session.isCompleted && (!activeReport || !gradedAssessment)) {
    return <div className="p-8 text-sm" role="status">
      {gradeError || 'Grading your assessment…'}
      {gradeError && <button className="btn-secondary ms-4" onClick={retryGrade}>Retry grading</button>}
    </div>;
  }

  if (activeReport && gradedAssessment) {
    return (
      <div
        className="min-h-screen px-3 sm:px-6 py-6"
        style={{ backgroundColor: 'var(--ca-canvas)' }}
      >
        <ScorecardView
          report={activeReport}
          assessment={gradedAssessment}
          completionReceipt={completionReceipt}
          codingSubmissions={session.codingSubmissions}
          retakePending={starting}
          retakeError={startError}
          onRetake={() => {
            restartAssessment();
          }}
          onBackToHub={() => navigate('/placement')}
        />
      </div>
    );
  }

  // Pre-test Briefing Screen
  if (!hasStarted) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-4"
        style={{ backgroundColor: 'var(--ca-canvas)' }}
      >
        <div className="page-content w-full max-w-4xl space-y-6">
          <button
            type="button"
            onClick={() => navigate('/placement')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-primary transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Exit to Placement Hub</span>
          </button>

          {/* Briefing Card */}
          <div
            className="rounded-2xl border p-6 sm:p-8 space-y-6"
            style={{
              backgroundColor: 'var(--ca-surface)',
              borderColor: 'var(--ca-border)',
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl text-lg font-medium text-white shrink-0"
                style={{ backgroundColor: company?.brandColor || '#3b82f6' }}
              >
                {assessment.companyName.charAt(0)}
              </div>
              <div>
                <span className="text-xs font-medium text-muted">
                  {company?.shortName || assessment.companyName} &middot; Assessment Briefing
                </span>
                <h1 className="font-display text-xl sm:text-2xl font-medium text-primary">
                  {assessment.title}
                </h1>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              {assessment.description}
            </p>

            {/* Section Blueprint Table */}
            <div className="space-y-2">
              <h3 className="font-display text-xs font-medium text-muted">
                Assessment structure &amp; timings
              </h3>
              <div
                className="overflow-hidden rounded-xl border"
                style={{ borderColor: 'var(--ca-border)' }}
              >
                <table className="w-full text-left text-xs tabular-nums">
                  <thead
                    className="font-medium border-b"
                    style={{
                      backgroundColor: 'var(--ca-surface-muted)',
                      borderColor: 'var(--ca-border)',
                      color: 'var(--ca-text)',
                    }}
                  >
                    <tr>
                      <th className="p-3">Section</th>
                      <th className="p-3">Questions</th>
                      <th className="p-3">Duration</th>
                      <th className="p-3">Calculator</th>
                    </tr>
                  </thead>
                  <tbody
                    className="divide-y divide-[var(--ca-border)] text-muted"
                    style={{
                      backgroundColor: 'var(--ca-surface)',
                    }}
                  >
                    {assessment.sections.map((sec) => (
                      <tr key={sec.id}>
                        <td className="p-3 font-medium text-primary">
                          {sec.title}
                        </td>
                        <td className="p-3">{sec.questions.length} Questions</td>
                        <td className="p-3">{sec.durationMinutes} Minutes</td>
                        <td className="p-3">
                          {sec.allowCalculator ? (
                            <span className="text-emerald-500 font-medium">
                              Allowed (On-screen)
                            </span>
                          ) : (
                            <span className="text-muted opacity-60">Not Allowed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Guidelines & Rules */}
            <div
              className="rounded-xl border p-4 text-xs space-y-2"
              style={{
                borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 30%, var(--ca-border))',
                backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 6%, var(--ca-surface))',
              }}
            >
              <div className="font-medium flex items-center gap-1.5 text-primary">
                <ShieldAlert size={14} strokeWidth={1.5} className="text-muted" />
                <span>Assessment rules &amp; evaluation protocol</span>
              </div>
              <ul className="list-disc pl-4 space-y-1 text-muted">
                <li>
                  {assessment.enforceSectionLock ? (
                    <span className="font-medium text-primary">
                      Section Navigation Lock: Once you advance past a section, you cannot return to modify answers in that section.
                    </span>
                  ) : (
                    'You may switch freely between questions within sections.'
                  )}
                </li>
                <li>
                  Progress is saved automatically on every click. Refreshing or browser navigation will resume your test with remaining time.
                </li>
                <li>
                  Switching tabs or minimizing the browser triggers proctoring activity logs.
                </li>
              </ul>
            </div>

            {/* Start CTA */}
            {startError && <p role="alert" className="text-sm text-rose-500">{startError}</p>}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={startAssessment}
                disabled={starting}
                className="btn-primary inline-flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-medium"
              >
                <Play size={16} strokeWidth={1.5} />
                <span>Start Mock Assessment</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const currentSecTimeRemaining =
    session.sectionRemainingSeconds[currentSection.id] ?? (currentSection.durationMinutes * 60);

  return (
    <div
      className="flex flex-col h-screen w-full overflow-hidden"
      style={{ backgroundColor: 'var(--ca-canvas)' }}
    >
      {/* Tab Switch Anti-Cheat Warning */}
      {tabWarning && (
        <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-medium text-white flex items-center justify-center gap-2 shrink-0">
          <ShieldAlert size={14} strokeWidth={1.5} />
          <span>
            Notice: Tab focus change detected ({session.tabSwitchCount} times). Please stay on the assessment window.
          </span>
          <button
            type="button"
            onClick={() => setTabWarning(false)}
            className="ml-2 rounded-sm bg-black/20 px-1.5 py-0.5 text-xs hover:bg-black/30"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Studio Header */}
      <header
        className="flex h-14 shrink-0 items-center justify-between border-b px-4 sm:px-6 z-20"
        style={{
          backgroundColor: 'var(--ca-surface)',
          borderColor: 'var(--ca-border)',
        }}
      >
        {/* Left: Brand & Track with Back link */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/placement')}
            className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium text-muted hover:text-primary transition-colors"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface-muted)',
            }}
            title="Return to Placement Hub (Progress is saved)"
          >
            <ArrowLeft size={14} strokeWidth={1.5} />
            <span className="hidden sm:inline">Hub</span>
          </button>

          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-medium text-white"
            style={{ backgroundColor: company?.brandColor || '#3b82f6' }}
          >
            {assessment.companyName.charAt(0)}
          </div>
          <div>
            <h2 className="font-display text-xs sm:text-sm font-medium text-primary truncate max-w-[180px] sm:max-w-md">
              {assessment.title}
            </h2>
            <div className="text-xs text-muted font-medium">
              {assessment.track}
            </div>
          </div>
        </div>

        {/* Middle: Section Switcher Pills */}
        <div className="hidden md:flex items-center gap-1.5">
          {assessment.sections.map((sec, idx) => {
            const isCurrent = idx === session.currentSectionIndex;
            const isLocked =
              assessment.enforceSectionLock && idx < session.currentSectionIndex;

            return (
              <button
                key={sec.id}
                type="button"
                disabled={isLocked}
                onClick={() => goToSection(idx)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  isCurrent
                    ? 'btn-primary'
                    : isLocked
                    ? 'opacity-40 cursor-not-allowed text-muted'
                    : 'border text-muted hover:text-primary'
                }`}
                style={{
                  backgroundColor: isCurrent ? undefined : 'var(--ca-surface-muted)',
                  borderColor: isCurrent ? undefined : 'var(--ca-border)',
                }}
              >
                {isLocked && <Lock size={12} strokeWidth={1.5} />}
                <span>{sec.title.split(':')[0]}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Timer, Calculator, Submit CTA */}
        <div className="flex items-center gap-2.5">
          {/* Virtual Calculator Toggle (if allowed in current section) */}
          {currentSection.allowCalculator && (
            <button
              type="button"
              onClick={() => setIsCalculatorOpen((prev) => !prev)}
              className={`apple-press flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                isCalculatorOpen
                  ? ''
                  : 'text-muted hover:text-primary'
              }`}
              style={{
                borderColor: isCalculatorOpen ? 'color-mix(in srgb, var(--ca-accent-solid) 45%, transparent)' : 'var(--ca-border)',
                backgroundColor: isCalculatorOpen ? 'color-mix(in srgb, var(--ca-accent-solid) 14%, transparent)' : 'var(--ca-surface-muted)',
                color: isCalculatorOpen ? 'var(--ca-accent-solid)' : undefined,
              }}
            >
              <Calculator size={14} strokeWidth={1.5} className="text-muted" />
              <span className="hidden sm:inline">Calculator</span>
            </button>
          )}

          {/* Section Timer */}
          <AssessmentTimer
            remainingSeconds={currentSecTimeRemaining}
            totalSeconds={currentSection.durationMinutes * 60}
            sectionTitle={currentSection.title}
          />

          {/* Finish Assessment Button */}
          <button
            type="button"
            onClick={() => setIsSubmitModalOpen(true)}
            className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium"
          >
            <span>Finish</span>
            <Send size={12} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Main Workspace Body */}
      <div className="flex-1 flex overflow-hidden p-3 sm:p-4 gap-3 sm:gap-4">
        {/* Left: Active Question Viewer or Coding Runner */}
        <div className="flex-1 h-full overflow-hidden">
          {currentQuestion.type === 'mcq' ? (
            <QuestionViewer
              question={currentQuestion as McqPlacementQuestion}
              questionNumber={session.currentQuestionIndex + 1}
              totalQuestions={currentSection.questions.length}
              selectedOptionId={session.answers[currentQuestion.id]}
              isMarkedForReview={Boolean(session.markedForReview[currentQuestion.id])}
              onSelectOption={(optId) => selectAnswer(currentQuestion.id, optId)}
              onClearResponse={() => clearAnswer(currentQuestion.id)}
              onToggleMarkForReview={() => toggleMarkForReview(currentQuestion.id)}
              onNext={nextQuestion}
              onPrev={prevQuestion}
              isFirst={session.currentQuestionIndex === 0}
              isLast={session.currentQuestionIndex === currentSection.questions.length - 1}
            />
          ) : (
            <CodingRunnerSection
              assessmentId={assessment.id}
              attemptId={session.attemptId}
              key={currentQuestion.id}
              question={currentQuestion as CodingPlacementQuestion}
              questionNumber={session.currentQuestionIndex + 1}
              totalQuestions={currentSection.questions.length}
              savedSubmission={session.codingSubmissions[currentQuestion.id]}
              onSaveSubmission={(sub) => recordCodingSubmission(currentQuestion.id, sub)}
              onNext={nextQuestion}
              onPrev={prevQuestion}
              isFirst={session.currentQuestionIndex === 0}
              isLast={session.currentQuestionIndex === currentSection.questions.length - 1}
            />
          )}
        </div>

        {/* Right Sidebar: TCS iON Question Palette */}
        <aside className="hidden lg:block w-72 shrink-0 h-full">
          <QuestionPalette
            section={currentSection}
            currentQuestionIndex={session.currentQuestionIndex}
            onSelectQuestion={goToQuestion}
            getQuestionStatus={getQuestionStatus}
          />
        </aside>
      </div>

      {/* Floating On-Screen Calculator */}
      <VirtualCalculator
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
      />

      {/* Submit Confirmation Modal */}
      {isSubmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div
            className="apple-glass-sheet w-full max-w-md rounded-2xl border p-6 space-y-5"
            style={{
              borderColor: 'var(--ca-border)',
            }}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ca-surface-muted)] text-muted border border-[var(--ca-border)]">
                <CheckCircle2 size={18} strokeWidth={1.5} />
              </div>
              <div>
                <h3 className="font-display text-base font-medium text-primary">
                  Submit Assessment?
                </h3>
                <p className="text-xs text-muted">
                  Review your question status before concluding.
                </p>
              </div>
            </div>

            {/* Status Breakdown Grid */}
            <div
              className="grid grid-cols-3 gap-2 rounded-xl border p-3 text-center tabular-nums"
              style={{
                borderColor: 'var(--ca-border)',
                backgroundColor: 'var(--ca-surface-muted)',
              }}
            >
              <div>
                <div className="text-xs text-muted">Answered</div>
                <div className="mt-0.5 font-medium text-emerald-500 text-base">
                  {submitCounts.answered}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">Marked Review</div>
                <div className="mt-0.5 font-medium text-amber-500 text-base">
                  {submitCounts.marked}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">Unanswered</div>
                <div className="mt-0.5 font-medium text-rose-500 text-base">
                  {submitCounts.notAnswered}
                </div>
              </div>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              Are you sure you want to finish this mock exam? You will receive your sectional performance report.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsSubmitModalOpen(false)}
                className="btn-secondary rounded-lg px-4 py-2 text-xs font-medium"
              >
                Continue Assessment
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSubmitModalOpen(false);
                  submitAssessment(false);
                }}
                className="btn-primary rounded-lg px-4 py-2 text-xs font-medium"
              >
                Yes, Submit Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
