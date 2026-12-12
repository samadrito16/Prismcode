/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ActiveInterviewRound, InterviewScorecard } from '../../types/interview';
import { getInterviewHistory, saveInterviewHistoryItem, useInterviewSession } from './progress';

vi.mock('../fullscreen', () => ({
  isAppFullscreen: () => false,
  onFullscreenChange: () => () => {},
  exitAppFullscreen: vi.fn(async () => true),
}));

const problem = (id: string) => ({
  id, title: id, difficulty: 'Medium' as const, topics: ['Array'], acceptance: '—', submissions: '0',
  description: 'Problem', examples: [], constraints: [],
});

const makeRound = (): ActiveInterviewRound => ({
  id: 'round-1', presetId: 'faang_standard', title: 'Round', patternTheme: 'Arrays', durationMinutes: 45,
  startedAt: Date.now(), hasStarted: false, problem1: problem('p1'), problem2: problem('p2'), currentProblemIndex: 0,
  problem1State: { problemId: 'p1', language: 'python', code: '', isSolved: false, passedCount: 0, totalCount: 2, attemptsCount: 0, timeSpentSeconds: 0 },
  problem2State: { problemId: 'p2', language: 'python', code: '', isSolved: false, passedCount: 0, totalCount: 2, attemptsCount: 0, timeSpentSeconds: 0 },
  remainingSeconds: 2700, tabSwitches: 0, focusLossSeconds: 0, fullscreenExits: 0, isCompleted: false,
});

const scorecard = (): InterviewScorecard => ({
  roundId: 'old-round', title: 'Old round', verdict: 'NO HIRE', overallScore: 0, durationMinutes: 45,
  totalTimeSpentSeconds: 0,
  timeAllocation: { problem1Minutes: 0, problem2Minutes: 0, idealProblem1Minutes: 18, idealProblem2Minutes: 27, pacingRating: 'Balanced' },
  correctness: { problem1Passed: 0, problem1Total: 1, problem2Passed: 0, problem2Total: 1, totalPassedRatio: 0 },
  efficiency: { efficiencyVerdict: 'Incomplete' },
  integrity: { tabSwitches: 0, fullscreenExits: 0, rating: 'Pristine' }, recommendations: [], completedAt: 123,
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

it('continues the timed round after AI drops, but does not start the timer before AI is ready', async () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ ready }) => useInterviewSession(makeRound(), ready), { initialProps: { ready: false } });
  act(() => result.current.syncFullscreen(true));
  expect(result.current.round?.hasStarted).toBe(false);
  rerender({ ready: true });
  expect(result.current.round?.hasStarted).toBe(true);
  const beforeDisconnect = result.current.round!.remainingSeconds;
  rerender({ ready: false });
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(result.current.round!.remainingSeconds).toBeLessThan(beforeDisconnect);
});

it('loads legacy scorecards and stores transcript/debrief separately without changing the technical verdict', () => {
  const original = scorecard();
  saveInterviewHistoryItem(original);
  expect(getInterviewHistory()[0]).toMatchObject({ verdict: 'NO HIRE' });
  expect(getInterviewHistory()[0].reasoningTranscript).toBeUndefined();

  const enriched = {
    ...original,
    reasoningTranscript: [{ role: 'candidate' as const, text: 'I would compare each pair.', timestamp: 456 }],
    reasoningDebrief: { summary: 'Clear explanation.', strengths: ['Stated a plan'], nextSteps: ['Discuss edge cases'] },
  };
  saveInterviewHistoryItem(enriched);
  expect(getInterviewHistory()[0]).toMatchObject({
    verdict: original.verdict,
    overallScore: original.overallScore,
    reasoningDebrief: enriched.reasoningDebrief,
    reasoningTranscript: enriched.reasoningTranscript,
  });
  expect(localStorage.getItem('codewise-mock-interview-history-v1')).not.toContain('raw audio');
});
