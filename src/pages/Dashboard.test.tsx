import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ status: 'unauthenticated', user: null }),
}));

vi.mock('../context/AiContext', () => ({
  useAi: () => ({
    status: { plan: 'free', credits: { remaining: 5, limit: 5 }, disabledModes: {} },
    canUseMode: () => true,
    isProctoredRoute: false,
    refreshStatus: vi.fn(),
  }),
}));

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    solvedIds: ['two-sum'],
    submissions: [],
    activityLog: [],
    dailyCompletions: {},
    problems: [
      {
        id: 'two-sum',
        title: 'Two Sum',
        difficulty: 'Easy',
        topics: ['Array', 'Hash Table'],
        acceptance: '54%',
        submissions: '10',
        description: 'Return indices of two numbers adding up to target.',
        examples: [],
        constraints: [],
      },
    ],
  }),
}));

vi.mock('../hooks/useDataServices', () => ({
  useProblems: () => ({
    status: 'ready',
    data: [
      {
        id: 'two-sum',
        title: 'Two Sum',
        difficulty: 'Easy',
        topics: ['Array', 'Hash Table'],
        acceptance: '54%',
        submissions: '10',
        description: 'Return indices of two numbers adding up to target.',
        examples: [],
        constraints: [],
      },
    ],
  }),
  useLearningPaths: () => ({
    status: 'ready',
    data: [{ id: 'dsa', order: 1, title: 'DSA Foundations', topics: ['Arrays'], modules: [] }],
  }),
}));

vi.mock('../hooks/useDailyAssignment', () => ({
  useDailyAssignment: () => ({
    data: {
      problem: {
        id: 'two-sum',
        title: 'Two Sum',
        difficulty: 'Easy',
        topics: ['Array', 'Hash Table'],
        acceptance: '54%',
        submissions: '10',
        description: 'Return indices of two numbers adding up to target.',
        examples: [],
        constraints: [],
      },
    },
  }),
}));

vi.mock('../hooks/useSpacedRepetition', () => ({
  useSpacedRepetition: () => ({ dueItems: [] }),
}));

vi.mock('../services/aiService', () => ({
  getAdaptiveBrainProfile: vi.fn().mockRejectedValue(new Error('offline')),
  streamCoach: vi.fn(),
}));

describe('Phase 3 Overview Dashboard', () => {
  afterEach(() => {
    cleanup();
  });

  it('switches the interactive Hero preview between Solution and Trace steps', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Dashboard />
      </MemoryRouter>,
    );

    expect(screen.getByText('3 / 3 test cases passed')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
    expect(screen.getByText('seen.has(2) === true')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Step 3' }));
    expect(screen.getByText('Returned [0, 1]')).toBeTruthy();
    expect(screen.getByText('Line 5')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Solution' }));
    expect(screen.getByText('3 / 3 test cases passed')).toBeTruthy();
  });

  it('renders Focus Strip cards and all three Practice Stages', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Dashboard />
      </MemoryRouter>,
    );

    expect(screen.getByText('Daily challenge')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Adaptive Skill Brain summary' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Learn' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Practice' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Track your progress' })).toBeTruthy();
  });
});
