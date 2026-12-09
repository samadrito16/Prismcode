/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CollectionPicker from '../components/CollectionPicker';
import ProblemPreviewModal from '../components/ProblemPreviewModal';
import HubHeader from '../components/ui/HubHeader';
import Problems from './Problems';
import MasteryHub from './MasteryHub';
import ReviewHub from './ReviewHub';
import RoleSpecificHub from './RoleSpecificHub';
import Leaderboard from './Leaderboard';
import type { Problem, ProblemCollection } from '../types';

const SAMPLE_PROBLEMS: Problem[] = [
  {
    id: 'two-sum',
    title: 'Two Sum',
    difficulty: 'Easy',
    topics: ['Array', 'Hash Table'],
    acceptance: '54%',
    submissions: '12K',
    description: 'Find two indices whose elements sum to target.',
    examples: [{ input: 'nums = [2,7,11,15], target = 9', output: '[0,1]' }],
    constraints: ['2 <= nums.length <= 10^4'],
  },
  {
    id: 'merge-intervals',
    title: 'Merge Intervals',
    difficulty: 'Medium',
    topics: ['Intervals', 'Sorting'],
    acceptance: '48%',
    submissions: '8K',
    description: 'Merge all overlapping intervals.',
    examples: [{ input: 'intervals = [[1,3],[2,6]]', output: '[[1,6]]' }],
    constraints: ['1 <= intervals.length <= 10^4'],
  },
];

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ status: 'unauthenticated', user: null }),
}));

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    solvedIds: ['two-sum'],
    submissions: [],
    activityLog: [],
    dailyCompletions: {},
    problems: SAMPLE_PROBLEMS,
  }),
}));

vi.mock('../hooks/useDataServices', () => ({
  useProblems: () => ({
    status: 'ready',
    error: null,
    retry: vi.fn(),
    data: SAMPLE_PROBLEMS,
  }),
  useLeaderboard: () => ({
    status: 'ready',
    error: null,
    retry: vi.fn(),
    data: [
      { name: 'Ada Lovelace', handle: '@ada', initials: 'AL', score: 2400, solved: 64, streak: 18 },
      { name: 'Grace Hopper', handle: '@grace', initials: 'GH', score: 1950, solved: 52, streak: 12 },
      { name: 'Alan Turing', handle: '@alan', initials: 'AT', score: 1700, solved: 45, streak: 9 },
      { name: 'You', handle: '@you', initials: 'YO', score: 820, solved: 20, streak: 4 },
    ],
  }),
}));

vi.mock('../hooks/useSpacedRepetition', () => ({
  useSpacedRepetition: () => ({
    dueItems: [],
    isProblemDue: () => false,
  }),
}));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('Phase 4 — Catalog & Hub Pages', () => {
  it('renders HubHeader with kicker, badge, title, description, and actions', () => {
    render(
      <HubHeader
        kicker="Practice catalog"
        badge={<span>Beta</span>}
        title="Problem library"
        description="Unified catalog header description"
        actions={<button type="button">Filter Action</button>}
      />
    );

    expect(screen.getByText('Practice catalog')).toBeTruthy();
    expect(screen.getByText('Beta')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Problem library' })).toBeTruthy();
    expect(screen.getByText('Unified catalog header description')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filter Action' })).toBeTruthy();
  });

  it('toggles CollectionPicker popover, checks membership, and creates a new collection', () => {
    const onToggleProblem = vi.fn();
    const onCreateCollection = vi.fn().mockReturnValue({
      id: 'col-new',
      name: 'Graphs',
      problemIds: ['two-sum'],
    });
    const collections: ProblemCollection[] = [
      { id: 'col-1', name: 'Blind 75', problemIds: ['two-sum'], createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'col-2', name: 'Warmups', problemIds: [], createdAt: '2026-01-01T00:00:00.000Z' },
    ];

    render(
      <CollectionPicker
        problemId="two-sum"
        problemTitle="Two Sum"
        collections={collections}
        onToggleProblem={onToggleProblem}
        onCreateCollection={onCreateCollection}
      />
    );

    const trigger = screen.getByRole('button', { name: /manage collections for two sum/i });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('dialog', { name: /collections for two sum/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: /warmups/i }));
    expect(onToggleProblem).toHaveBeenCalledWith('col-2', 'two-sum');

    fireEvent.change(screen.getByLabelText('New collection name'), { target: { value: 'Graphs' } });
    fireEvent.submit(screen.getByLabelText('New collection name').closest('form')!);
    expect(onCreateCollection).toHaveBeenCalledWith('Graphs', 'two-sum');
  });

  it('renders ProblemPreviewModal with Solved badge and handles keyboard navigation', () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const onClose = vi.fn();
    const onToggleBookmark = vi.fn();

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ProblemPreviewModal
          problem={SAMPLE_PROBLEMS[0]}
          solved={true}
          bookmarked={false}
          collections={[]}
          currentIndex={0}
          totalCount={2}
          onPrev={onPrev}
          onNext={onNext}
          onToggleBookmark={onToggleBookmark}
          onClose={onClose}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('dialog', { name: 'Preview Two Sum' })).toBeTruthy();
    expect(screen.getByText('Solved')).toBeTruthy();
    expect(screen.getByRole('link', { name: /open in workspace/i }).getAttribute('href')).toBe('/workspace/two-sum');

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(onNext).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders Problems page EmptyState on unmatched search and opens preview drawer', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Problems />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Problem library' })).toBeTruthy();

    const searchInput = screen.getByPlaceholderText('Search problems, topics, or notes');
    fireEvent.change(searchInput, { target: { value: 'nonexistent-query-xyz' } });
    expect(screen.getByText('No problems match your filters')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Reset filters' })[0]);
    expect(screen.getByRole('link', { name: 'Two Sum' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Preview Two Sum' }));
    expect(screen.getByRole('dialog', { name: 'Preview Two Sum' })).toBeTruthy();
  });

  it('renders standardized Hub pages cleanly with shared HubHeader titles', () => {
    const routerFuture = { v7_startTransition: true, v7_relativeSplatPath: true };

    render(
      <MemoryRouter future={routerFuture}>
        <MasteryHub />
        <ReviewHub />
        <RoleSpecificHub />
        <Leaderboard />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Master Fundamental Blueprints' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /End-to-End Debugging & Bug Fixing Arena/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Role-Specific Practical Coding' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Leaderboard' })).toBeTruthy();
  });
});
