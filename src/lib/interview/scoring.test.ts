import { describe, expect, it } from 'vitest';
import { computeInterviewScorecard } from './scoring';
import type { ActiveInterviewRound } from '../../types/interview';

const problem = (id: string) => ({
  id, title: id, difficulty: 'Medium' as const, topics: ['Array'], acceptance: '1', submissions: '0',
  description: 'Problem', examples: [], constraints: [],
});

function completedRound(tabSwitches: number): ActiveInterviewRound {
  return {
    id: `round-${tabSwitches}`, presetId: 'faang_standard', title: 'Round', patternTheme: 'Arrays',
    durationMinutes: 45, startedAt: 1_000, hasStarted: true,
    problem1: problem('p1'), problem2: problem('p2'), currentProblemIndex: 0,
    problem1State: { problemId: 'p1', language: 'python', code: '', isSolved: true, passedCount: 2, totalCount: 2, attemptsCount: 2, timeSpentSeconds: 900 },
    problem2State: { problemId: 'p2', language: 'python', code: '', isSolved: true, passedCount: 2, totalCount: 2, attemptsCount: 2, timeSpentSeconds: 1_200 },
    remainingSeconds: 240, tabSwitches, focusLossSeconds: 0, fullscreenExits: tabSwitches ? 1 : 0,
    focusEvents: tabSwitches ? [{ type: 'tab_switch', timestamp: 1234 }] : [],
    isCompleted: true,
  };
}

describe('interview score focus activity', () => {
  it('keeps score and performance tier independent of tab-switch and fullscreen counts', () => {
    const focused = computeInterviewScorecard(completedRound(0));
    const switched = computeInterviewScorecard(completedRound(3));
    expect(switched.overallScore).toBe(focused.overallScore);
    expect(switched.verdict).toBe(focused.verdict);
    expect(switched.integrity).toMatchObject({
      tabSwitches: 3,
      fullscreenExits: 1,
      rating: 'Recorded separately; not scored',
      events: [{ type: 'tab_switch', timestamp: 1234 }],
    });
  });
});
