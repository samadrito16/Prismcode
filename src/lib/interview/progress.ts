import { useState, useEffect, useCallback, useRef } from 'react';
import { ActiveInterviewRound, InterviewProblemState, InterviewScorecard } from '../../types/interview';
import { isAppFullscreen, onFullscreenChange, exitAppFullscreen } from '../fullscreen';
import { computeInterviewScorecard } from './scoring';

const ACTIVE_ROUND_STORAGE_KEY = 'codewise-mock-interview-active-v1';
const HISTORY_STORAGE_KEY = 'codewise-mock-interview-history-v1';

export function getStoredActiveRound(): ActiveInterviewRound | null {
  try {
    const raw = localStorage.getItem(ACTIVE_ROUND_STORAGE_KEY);
    if (!raw) return null;
    const parsed: ActiveInterviewRound = JSON.parse(raw);
    if (parsed && parsed.id && !parsed.isCompleted) {
      return parsed;
    }
  } catch (e) {
    console.error('Failed to parse stored active interview round:', e);
  }
  return null;
}

export function saveStoredActiveRound(round: ActiveInterviewRound | null) {
  try {
    if (!round || round.isCompleted) {
      localStorage.removeItem(ACTIVE_ROUND_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_ROUND_STORAGE_KEY, JSON.stringify(round));
    }
  } catch (e) {
    console.error('Failed to save active interview round:', e);
  }
}

export function getInterviewHistory(): InterviewScorecard[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const list: InterviewScorecard[] = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    console.error('Failed to parse interview history:', e);
    return [];
  }
}

export function saveInterviewHistoryItem(scorecard: InterviewScorecard) {
  try {
    const current = getInterviewHistory();
    const updated = [scorecard, ...current.filter((s) => s.roundId !== scorecard.roundId)].slice(0, 50);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save interview history:', e);
  }
}

export function exitFullscreenSafe() {
  void exitAppFullscreen();
}

export function useInterviewSession(
  initialRound?: ActiveInterviewRound | null,
  canStart = true,
  onFinish?: (round: ActiveInterviewRound, scorecard: InterviewScorecard) => void | Promise<void>,
) {
  const [round, setRound] = useState<ActiveInterviewRound | null>(() => {
    return initialRound === undefined ? getStoredActiveRound() : initialRound;
  });

  const [activeScorecard, setActiveScorecard] = useState<InterviewScorecard | null>(() =>
    round?.isCompleted ? computeInterviewScorecard(round) : null);
  const [tabSwitchAlert, setTabSwitchAlert] = useState<number | null>(null);
  const [isFullscreenActive, setIsFullscreenActive] = useState(isAppFullscreen);
  const wasFullscreen = useRef(isFullscreenActive);

  const roundRef = useRef<ActiveInterviewRound | null>(round);
  roundRef.current = round;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    if (round) saveStoredActiveRound(round);
  }, [round]);

  const finishRound = useCallback((reason?: string, changes: Partial<ActiveInterviewRound> = {}) => {
    const current = roundRef.current;
    if (!current?.hasStarted || current.isCompleted) return;
    const finished = { ...current, ...changes, isCompleted: true, submittedAt: Date.now(), autoSubmitReason: reason };
    roundRef.current = finished;
    setRound(finished);
    const scorecard = computeInterviewScorecard(finished);
    saveInterviewHistoryItem(scorecard);
    setActiveScorecard(scorecard);
    if (getStoredActiveRound()?.id === finished.id) saveStoredActiveRound(null);
    exitFullscreenSafe();
    try {
      void Promise.resolve(onFinishRef.current?.(finished, scorecard)).catch(() => undefined);
    } catch {
      // Keep technical round completion independent of optional AI debrief work.
    }
  }, []);

  const syncFullscreen = useCallback((fullscreen: boolean) => {
    const exitedFullscreen = wasFullscreen.current && !fullscreen;
    wasFullscreen.current = fullscreen;
    setIsFullscreenActive(fullscreen);
    const current = roundRef.current;
    if (!current || current.isCompleted) return;

    if (fullscreen && !current.hasStarted && canStart) {
      const started = { ...current, hasStarted: true };
      roundRef.current = started;
      setRound(started);
    } else if (exitedFullscreen && current.hasStarted) {
      finishRound('Auto-submitted: Exited full-screen mode', {
        fullscreenExits: current.fullscreenExits + 1,
        focusEvents: [...(current.focusEvents ?? []), { type: 'fullscreen_exit', timestamp: Date.now() }],
      });
    }
  }, [finishRound, canStart]);

  useEffect(() => {
    if (!canStart || !isFullscreenActive || !round || round.hasStarted || round.isCompleted) return;
    const started = { ...round, hasStarted: true };
    roundRef.current = started;
    setRound(started);
  }, [canStart, isFullscreenActive, round?.id, round?.hasStarted, round?.isCompleted]);

  useEffect(() => {
    if (!round || round.isCompleted) return;
    const unsubscribe = onFullscreenChange(syncFullscreen);
    if (isAppFullscreen()) syncFullscreen(true);
    return unsubscribe;
  }, [round?.id, round?.isCompleted, syncFullscreen]);

  useEffect(() => {
    if (!round?.hasStarted || round.isCompleted) return;
    let hiddenAt: number | null = document.hidden ? Date.now() : null;
    const handleVisibilityChange = () => {
      if (document.hidden) {
        hiddenAt ??= Date.now();
        return;
      }
      if (hiddenAt === null) return;
      const current = roundRef.current;
      const focusLossSeconds = Math.round((Date.now() - hiddenAt) / 1000);
      hiddenAt = null;
      if (!current || current.isCompleted) return;
      const changes = {
        tabSwitches: current.tabSwitches + 1,
        focusLossSeconds: current.focusLossSeconds + focusLossSeconds,
        focusEvents: [...(current.focusEvents ?? []), { type: 'tab_switch' as const, timestamp: Date.now() }],
      };
      if (changes.tabSwitches >= 4) {
        finishRound('Auto-submitted: Exceeded maximum allowed tab switches (4)', changes);
        return;
      }
      setRound(previous => previous && !previous.isCompleted ? { ...previous, ...changes } : previous);
      setTabSwitchAlert(changes.tabSwitches);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [round?.id, round?.hasStarted, round?.isCompleted, finishRound]);

  useEffect(() => {
    if (!round?.hasStarted || round.isCompleted) return;
    const interval = setInterval(() => {
      const current = roundRef.current;
      if (!current || current.isCompleted) return;
      const remainingSeconds = Math.max(0, current.remainingSeconds - 1);
      const activeKey = current.currentProblemIndex === 0 ? 'problem1State' : 'problem2State';
      const changes = {
        remainingSeconds,
        [activeKey]: { ...current[activeKey], timeSpentSeconds: current[activeKey].timeSpentSeconds + 1 },
      };
      if (remainingSeconds === 0) {
        finishRound(`Time expired (${current.durationMinutes}-minute limit reached)`, changes);
      } else {
        setRound(previous => previous && !previous.isCompleted ? {
          ...previous,
          remainingSeconds,
          [activeKey]: { ...previous[activeKey], timeSpentSeconds: previous[activeKey].timeSpentSeconds + 1 },
        } : previous);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [round?.id, round?.hasStarted, round?.isCompleted, finishRound]);

  // Switch between problem 0 and problem 1
  const switchProblem = useCallback((index: 0 | 1) => {
    setRound((prev) => {
      if (!prev || prev.isCompleted) return prev;
      return { ...prev, currentProblemIndex: index };
    });
  }, []);

  // Update current problem code (and preserve per-language drafts)
  const updateCode = useCallback((code: string, language?: string) => {
    setRound((prev) => {
      if (!prev || prev.isCompleted) return prev;
      const updateProblemDraft = (state: InterviewProblemState): InterviewProblemState => {
        const nextLanguage = language || state.language;
        return {
          ...state,
          code,
          language: nextLanguage,
          drafts: {
            ...(state.drafts || { [state.language]: state.code }),
            [state.language]: state.code,
            [nextLanguage]: code,
          },
        };
      };

      if (prev.currentProblemIndex === 0) {
        return { ...prev, problem1State: updateProblemDraft(prev.problem1State) };
      }
      return { ...prev, problem2State: updateProblemDraft(prev.problem2State) };
    });
  }, []);

  // Record submission result for current problem
  const recordSubmission = useCallback(
    (results: {
      problemId: string;
      code: string;
      language: string;
      passed: boolean;
      passedCount: number;
      totalCount: number;
      runtimeMs?: number;
      memoryMb?: number;
    }) => {
      setRound((prev) => {
        if (!prev || prev.isCompleted) return prev;
        const key = results.problemId === prev.problem1.id ? 'problem1State'
          : results.problemId === prev.problem2.id ? 'problem2State' : undefined;
        if (!key) return prev;
        const state = prev[key];
        return { ...prev, [key]: {
          ...state,
          isSolved: state.isSolved || results.passed,
          passedCount: Math.max(state.passedCount, results.passedCount),
          totalCount: results.totalCount,
          runtimeMs: results.runtimeMs ?? state.runtimeMs,
          memoryMb: results.memoryMb ?? state.memoryMb,
          attemptsCount: state.attemptsCount + 1,
          latestSubmission: { code: results.code, language: results.language,
            passedCount: results.passedCount, totalCount: results.totalCount },
        } };
      });
    },
    []
  );

  const dismissTabSwitchAlert = useCallback(() => {
    setTabSwitchAlert(null);
  }, []);

  return {
    round,
    activeScorecard,
    tabSwitchAlert,
    isFullscreenActive,
    syncFullscreen,
    dismissTabSwitchAlert,
    switchProblem,
    updateCode,
    recordSubmission,
    submitInterview: finishRound,
  };
}
