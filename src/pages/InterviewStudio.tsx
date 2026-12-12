import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Maximize2 } from 'lucide-react';
import { generateInterviewRound } from '../data/interview/roundGenerator';
import { requestAppFullscreen } from '../lib/fullscreen';
import { computeInterviewScorecard } from '../lib/interview/scoring';
import {
  exitFullscreenSafe,
  getStoredActiveRound,
  saveInterviewHistoryItem,
  saveStoredActiveRound,
  useInterviewSession,
} from '../lib/interview/progress';
import { ActiveInterviewRound } from '../types/interview';
import InterviewHUD from '../components/interview/InterviewHUD';
import FocusGuardBanner from '../components/interview/FocusGuardBanner';
import ProblemBrief from '../components/interview/ProblemBrief';
import InterviewCodeRunner from '../components/interview/InterviewCodeRunner';
import InterviewScorecardView from '../components/interview/InterviewScorecardView';
import { apiRequest } from '../lib/api';
import { useLiveInterview } from '../hooks/useLiveInterview';
import CodingInterviewerPanel from '../components/interview/CodingInterviewerPanel';
import type { InterviewReasoningDebrief, InterviewTranscriptEntry } from '../types/interview';
import { computeInterviewPracticeSignals } from '../lib/interview/practiceSignals';

type CodingDebriefActivity = {
  problemId: string;
  kind: 'code_snapshot' | 'run_outcome';
  timestamp: number;
  language?: string;
  code?: string;
  passed?: boolean;
  passedCount?: number;
  totalCount?: number;
  runtimeMs?: number;
};

export default function InterviewStudio() {
  const { roundId } = useParams<{ roundId: string }>();
  return <InterviewSession key={roundId} roundId={roundId} />;
}

function InterviewSession({ roundId }: { roundId?: string }) {
  const navigate = useNavigate();

  const { pathname } = useLocation();
  const [fullscreenError, setFullscreenError] = useState('');
  const [launchError, setLaunchError] = useState('');
  const [isBriefCollapsed, setIsBriefCollapsed] = useState(false);
  const [completedDebrief, setCompletedDebrief] = useState<{
    transcript?: InterviewTranscriptEntry[];
    debrief?: InterviewReasoningDebrief;
    practiceSignals?: ReturnType<typeof computeInterviewPracticeSignals>;
  }>({});
  const live = useLiveInterview();
  const liveRef = useRef(live);
  liveRef.current = live;
  const activityRef = useRef<CodingDebriefActivity[]>([]);
  const completedRoundIds = useRef(new Set<string>());
  const firstRunCheckpoints = useRef(new Set<string>());
  const preSubmitCheckpoints = useRef(new Set<string>());
  const autoConnectAttempted = useRef(false);
  const mounted = useRef(true);

  const completeAndDebrief = useCallback(async (finished: ActiveInterviewRound, scorecard: ReturnType<typeof computeInterviewScorecard>) => {
    if (completedRoundIds.current.has(finished.id)) return;
    completedRoundIds.current.add(finished.id);
    saveInterviewHistoryItem(scorecard);
    const captions = await liveRef.current.finish();
    const transcript: InterviewTranscriptEntry[] = captions
      .filter(caption => caption.text.trim())
      .map(caption => ({ role: caption.role === 'user' ? 'candidate' : 'interviewer', text: caption.text.trim(), timestamp: caption.timestamp }));
    const practiceSignals = finished.practiceSignalsEnabled ? computeInterviewPracticeSignals(captions) : [];
    const transcriptScorecard = {
      ...scorecard,
      ...(transcript.length && { reasoningTranscript: transcript }),
      ...(practiceSignals.length && { practiceSignals }),
    };
    saveInterviewHistoryItem(transcriptScorecard);
    const activity = activityRef.current.slice(-8);
    activityRef.current = [];
    if (!transcript.length) {
      if (mounted.current) setCompletedDebrief({ practiceSignals });
      return;
    }
    if (mounted.current) setCompletedDebrief({ transcript, practiceSignals });
    try {
      const debriefTurns = transcript.length > 80
        ? [...transcript.slice(0, 20), ...transcript.slice(-60)]
        : transcript;
      const response = await apiRequest<{ reasoningDebrief: InterviewReasoningDebrief }>(
        '/mock-interview/coding-rounds/' + encodeURIComponent(finished.id) + '/debrief',
        { method: 'POST', body: JSON.stringify({
          transcript: debriefTurns.map(turn => ({ ...turn, text: turn.text.slice(0, 600) })), activity,
        }), silent: true },
      );
      const enriched = { ...transcriptScorecard, reasoningDebrief: response.reasoningDebrief };
      saveInterviewHistoryItem(enriched);
      if (mounted.current) setCompletedDebrief({ transcript, debrief: response.reasoningDebrief, practiceSignals });
    } catch {
      // The local transcript remains available if debrief generation is offline or unavailable.
    }
  }, []);

  // Resume only the round assigned to this URL.
  const initialRound = useMemo(() => {
    const existing = getStoredActiveRound();
    if (existing && existing.id === roundId) {
      return existing;
    }
    return null;
  }, [roundId]);

  const {
    round,
    activeScorecard,
    tabSwitchAlert,
    isFullscreenActive,
    syncFullscreen,
    dismissTabSwitchAlert,
    switchProblem,
    updateCode,
    recordSubmission,
    submitInterview,
  } = useInterviewSession(initialRound, live.phase === 'ready', completeAndDebrief);

  const roundRef = useRef(round);
  roundRef.current = round;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const currentProblemId = round
    ? round.currentProblemIndex === 0 ? round.problem1.id : round.problem2.id
    : undefined;
  const currentProblem = round
    ? round.currentProblemIndex === 0 ? round.problem1 : round.problem2
    : undefined;
  const currentState = round
    ? round.currentProblemIndex === 0 ? round.problem1State : round.problem2State
    : undefined;

  const rememberActivity = useCallback((activity: CodingDebriefActivity) => {
    activityRef.current = [...activityRef.current, activity].slice(-8);
  }, []);

  const sendCurrentCodeContext = useCallback((targetRound: ActiveInterviewRound, problemId: string, code: string, language: string) => {
    live.sendCodingContext({ roundId: targetRound.id, problemId, code: code.slice(0, 16000), language });
    rememberActivity({ problemId, kind: 'code_snapshot', language, code: code.slice(0, 3000), timestamp: Date.now() });
  }, [live.sendCodingContext, rememberActivity]);

  const handleRunOutcome = useCallback((result: { passed: boolean; passedCount: number; totalCount: number; runtimeMs?: number }) => {
    const current = roundRef.current;
    if (!current) return;
    const problem = current.currentProblemIndex === 0 ? current.problem1 : current.problem2;
    const state = current.currentProblemIndex === 0 ? current.problem1State : current.problem2State;
    sendCurrentCodeContext(current, problem.id, state.code, state.language);
    live.sendCodingRunOutcome({ roundId: current.id, problemId: problem.id, ...result });
    rememberActivity({ problemId: problem.id, kind: 'run_outcome', ...result, timestamp: Date.now() });
    if (!firstRunCheckpoints.current.has(problem.id)) {
      firstRunCheckpoints.current.add(problem.id);
      live.sendCodingCheckpoint({ roundId: current.id, problemId: problem.id, checkpoint: 'first_run' });
    }
  }, [live.sendCodingCheckpoint, live.sendCodingRunOutcome, rememberActivity, sendCurrentCodeContext]);

  const handleBeforeSubmit = useCallback(async () => {
    const current = roundRef.current;
    if (!current) return;
    const problem = current.currentProblemIndex === 0 ? current.problem1 : current.problem2;
    const state = current.currentProblemIndex === 0 ? current.problem1State : current.problem2State;
    if (preSubmitCheckpoints.current.has(problem.id)) return;
    sendCurrentCodeContext(current, problem.id, state.code, state.language);
    const sent = live.sendCodingCheckpoint({ roundId: current.id, problemId: problem.id, checkpoint: 'pre_submit' });
    if (!sent) return;
    preSubmitCheckpoints.current.add(problem.id);
    await live.waitForCandidateResponse(30_000);
  }, [live.sendCodingCheckpoint, live.waitForCandidateResponse, sendCurrentCodeContext]);

  // Connect only after fullscreen is active. For a new round the clock remains gated on ready.
  useEffect(() => {
    if (!round || !isFullscreenActive || round.isCompleted || autoConnectAttempted.current) return;
    autoConnectAttempted.current = true;
    const problemId = round.currentProblemIndex === 0 ? round.problem1.id : round.problem2.id;
    void live.startCodingInterview({ roundId: round.id, problemId, personaId: round.personaId ?? 'standard', practiceSignalsEnabled: round.practiceSignalsEnabled });
  }, [round?.id, isFullscreenActive, round?.isCompleted, live.startCodingInterview]);

  useEffect(() => {
    if (round?.hasStarted || isFullscreenActive || !autoConnectAttempted.current) return;
    live.stop();
    autoConnectAttempted.current = false;
  }, [round?.hasStarted, isFullscreenActive, live.stop]);

  // Keep the server's current problem and code context synchronized. Edits are sent after one quiet second.
  const previousProblemId = useRef<string>();
  useEffect(() => {
    if (!round?.hasStarted || !currentProblem || !currentState || live.phase !== 'ready') return;
    const isProblemSwitch = previousProblemId.current !== undefined && previousProblemId.current !== currentProblem.id;
    previousProblemId.current = currentProblem.id;
    const send = () => sendCurrentCodeContext(round, currentProblem.id, currentState.code, currentState.language);
    if (isProblemSwitch) {
      send();
      return;
    }
    const timer = window.setTimeout(send, 1000);
    return () => window.clearTimeout(timer);
  }, [round?.id, round?.hasStarted, currentProblem?.id, currentState?.code, currentState?.language, live.phase, sendCurrentCodeContext]);

  // Intercept navigation keys (Ctrl+K, Cmd+K, Alt+Arrows) to lock down the interview
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  useEffect(() => {
    const mountedPath = window.location.pathname;
    return () => {
      // React Strict Mode also runs cleanup while this route is still open.
      if (window.location.pathname === mountedPath) return;
      const current = roundRef.current;
      if (!current?.hasStarted || current.isCompleted) return;
      const finished: ActiveInterviewRound = {
        ...current,
        isCompleted: true,
        submittedAt: Date.now(),
        autoSubmitReason: 'Auto-submitted: Left the interview',
      };
      void completeAndDebrief(finished, computeInterviewScorecard(finished));
      if (getStoredActiveRound()?.id === current.id) saveStoredActiveRound(null);
      void apiRequest('/catalog/interview/rounds/' + encodeURIComponent(current.id) + '/complete', {
        method: 'POST', keepalive: true, silent: true,
      }).catch(() => undefined);
      exitFullscreenSafe();
    };
  }, [pathname, completeAndDebrief]);

  const handleEnterFullscreen = async () => {
    setFullscreenError('');
    if (await requestAppFullscreen()) {
      syncFullscreen(true);
    } else {
      setFullscreenError('Fullscreen could not start. Try again or return to the Interview hub.');
    }
  };

  // If completed or scorecard exists, render Scorecard View (in normal screen)
  if (activeScorecard && round) {
    const scorecardWithDebrief = {
      ...activeScorecard,
      ...(completedDebrief.transcript?.length && { reasoningTranscript: completedDebrief.transcript }),
      ...(completedDebrief.debrief && { reasoningDebrief: completedDebrief.debrief }),
      ...(completedDebrief.practiceSignals?.length && { practiceSignals: completedDebrief.practiceSignals }),
    };
    return (
      <div className="w-full">
        {launchError && <p role="alert" className="text-sm text-rose-500">{launchError}</p>}
        <InterviewScorecardView
          scorecard={scorecardWithDebrief}
          round={round}
          onRetake={async () => {
            setLaunchError('');
            void requestAppFullscreen();
            try {
              const fresh = await generateInterviewRound(round.presetId);
              saveStoredActiveRound(fresh);
              navigate(`/interview/${fresh.id}`);
            } catch (error) {
              exitFullscreenSafe();
              setLaunchError(error instanceof Error ? error.message : 'Could not start another round.');
            }
          }}
          onBackToHub={() => navigate('/interview')}
        />
      </div>
    );
  }

  if (!round) {
    return (
      <div className="flex h-[70vh] items-center justify-center text-muted text-sm">
        <button type="button" className="btn-secondary" onClick={() => navigate('/interview')}>Start a round from the Interview hub</button>
      </div>
    );
  }

  if (!currentProblem || !currentState || !currentProblemId) return null;

  const retryInterviewer = () => {
    void live.startCodingInterview({ roundId: round.id, problemId: currentProblemId, personaId: round.personaId ?? 'standard', practiceSignalsEnabled: round.practiceSignalsEnabled });
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background">
      {/* Fallback Entry Prompt if browser blocked auto-fullscreen without gesture */}
      {!round.hasStarted && !round.isCompleted && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none">
          <div
            className="apple-glass-sheet w-full max-w-md rounded-2xl p-7 border space-y-5 text-center"
            style={{ borderColor: 'var(--ca-border)' }}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--ca-surface-muted)] text-muted border border-[var(--ca-border)]">
              <Maximize2 size={24} strokeWidth={1.5} />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-medium text-primary">{isFullscreenActive ? 'Starting AI interviewer' : 'Set up your coding round'}</h3>
              <p className="text-xs text-muted leading-relaxed">
                {live.phase === 'connecting'
                  ? 'Connecting your voice-only interviewer. The round timer will begin when the interviewer is ready.'
                  : live.error || 'Enter fullscreen and connect your microphone. The timed round starts when the AI interviewer is ready.'}
              </p>
            </div>
            {fullscreenError && <p role="alert" className="text-sm text-rose-500">{fullscreenError}</p>}
            {!isFullscreenActive ? (
              <button type="button" onClick={handleEnterFullscreen} className="btn-primary w-full flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-medium">
                <Maximize2 size={16} strokeWidth={1.5} /><span>Enter Fullscreen &amp; Connect</span>
              </button>
            ) : live.phase !== 'connecting' ? (
              <button type="button" onClick={retryInterviewer} className="btn-primary w-full rounded-xl px-5 py-3 text-xs font-medium">Retry AI setup</button>
            ) : null}
            <button type="button" className="btn-secondary mt-3" onClick={() => navigate('/interview')}>Back to Interview hub</button>
          </div>
        </div>
      )}

      {/* Top HUD (Clean: timer on top-right, no focus option, clean problem tabs, brief collapse toggle) */}
      <InterviewHUD
        round={round}
        onSwitchProblem={switchProblem}
        onSubmitInterview={() => submitInterview()}
        isBriefCollapsed={isBriefCollapsed}
        onToggleBriefCollapse={() => setIsBriefCollapsed((prev) => !prev)}
      />

      {round.hasStarted && (
        <CodingInterviewerPanel
          phase={live.phase}
          personaId={round.personaId ?? 'standard'}
          captions={live.captions}
          muted={live.muted}
          candidateSpeaking={live.candidateSpeaking}
          interviewerSpeaking={live.interviewerSpeaking}
          creditsRemaining={live.billing?.creditsRemaining}
          ratePerMinute={live.billing?.currentRatePerMin ?? 1}
          error={live.error}
          onToggleMute={live.toggleMute}
          onRetry={retryInterviewer}
        />
      )}

      {/* Tab Switch Alert Banner */}
      {tabSwitchAlert && (
        <FocusGuardBanner
          tabSwitches={tabSwitchAlert}
          onDismiss={dismissTabSwitchAlert}
        />
      )}

      {/* Full-Width Split Workspace Layout with Collapsible Problem Brief */}
      <div className="flex h-full w-full overflow-hidden">
        {/* Left Column: Distraction-Free Problem Statement (Collapsible) */}
        {!isBriefCollapsed && (
          <div
            className="w-full lg:w-[42%] h-full overflow-hidden border-r shrink-0 transition-colors"
            style={{ borderColor: 'var(--ca-border)' }}
          >
            <ProblemBrief
              problem={currentProblem}
              isSolved={currentState.isSolved}
              onCollapse={() => setIsBriefCollapsed(true)}
            />
          </div>
        )}

        {/* Right Column: Identical Monaco Code Runner (Expands to 100% full-width when collapsed) */}
        <div className="flex-1 h-full overflow-hidden w-full">
          <InterviewCodeRunner
            roundId={round.id}
            problem={currentProblem}
            code={currentState.code}
            language={currentState.language}
            drafts={currentState.drafts}
            isSolved={currentState.isSolved}
            onCodeChange={(code, lang) => updateCode(code, lang)}
            onSubmissionResult={recordSubmission}
            onRunOutcome={handleRunOutcome}
            onBeforeSubmit={handleBeforeSubmit}
            isBriefCollapsed={isBriefCollapsed}
            onToggleBriefCollapse={() => setIsBriefCollapsed((prev) => !prev)}
          />
        </div>
      </div>
    </div>
  );
}
