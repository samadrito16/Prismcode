/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Progress from './Progress';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: null, status: 'unauthenticated' }),
}));

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    solvedIds: ['two-sum'],
    verifiedSolvedIds: [],
    unverifiedSolvedIds: [],
    progressSyncStatus: 'idle',
    progressSyncError: '',
    syncProgress: vi.fn(),
    activityLog: [],
    submissions: [],
    recordSubmission: vi.fn(),
    dailyChallengeByDate: {},
    dailyCompletions: {},
  }),
}));

vi.mock('../hooks/useDataServices', () => ({
  useProblems: () => ({
    data: [
      {
        id: 'two-sum',
        title: 'Two Sum',
        difficulty: 'Easy',
        topics: ['Array', 'Hash Table'],
        acceptance: '54%',
        submissions: '12K',
        description: '',
        examples: [],
        constraints: [],
      },
    ],
  }),
}));

vi.mock('../components/ai/AdaptiveSkillBrainCard', () => ({
  AdaptiveSkillBrainCard: () => <div data-testid="adaptive-skill-brain-stub">Adaptive Skill Brain</div>,
}));

afterEach(() => {
  cleanup();
});

describe('Progress page layout', () => {
  it('places the contribution heatmap at the upper section and omits removed sections', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Progress />
      </MemoryRouter>
    );

    const heatmapGrid = screen.getByRole('grid', { name: '1-year coding activity heatmap' });
    const weeklyHeading = screen.getByRole('heading', { name: /Weekly summary/i });
    const brainCard = screen.getByTestId('adaptive-skill-brain-stub');

    expect(
      heatmapGrid.compareDocumentPosition(weeklyHeading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      weeklyHeading.compareDocumentPosition(brainCard) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    expect(screen.queryByRole('heading', { name: /Spaced repetition/i })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Learning paths roadmap/i })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Topic mastery/i })).toBeNull();
    expect(screen.queryByRole('heading', { name: /What to do next/i })).toBeNull();
  });
});
