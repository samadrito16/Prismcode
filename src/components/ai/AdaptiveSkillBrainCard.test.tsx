import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdaptiveSkillBrainCard } from './AdaptiveSkillBrainCard';
import { getAdaptiveBrainProfile } from '../../services/aiService';

vi.mock('../../context/AiContext', () => ({
  useAi: () => ({
    status: { plan: 'pro', credits: { remaining: 250, limit: 300 }, disabledModes: {} },
    canUseMode: () => true,
    isProctoredRoute: false,
    refreshStatus: vi.fn(),
  }),
}));

vi.mock('../../context/AppContext', () => ({
  useApp: () => ({
    solvedIds: ['two-sum'],
    submissions: [
      {
        id: 'sub-1',
        problemId: 'two-sum',
        title: 'Two Sum',
        difficulty: 'Easy',
        topics: ['Array', 'Hash Table'],
        outcome: 'wrong_answer',
        language: 'python',
        timestamp: new Date().toISOString(),
      },
    ],
  }),
}));

vi.mock('../../hooks/useDataServices', () => ({
  useProblems: () => ({
    data: [
      {
        id: 'two-sum',
        title: 'Two Sum',
        difficulty: 'Easy',
        topics: ['Array', 'Hash Table'],
        acceptance: '50%',
        submissions: '10',
        description: '',
        examples: [],
        constraints: [],
      },
      {
        id: 'valid-palindrome',
        title: 'Valid Palindrome',
        difficulty: 'Easy',
        topics: ['Two Pointers', 'String'],
        acceptance: '55%',
        submissions: '10',
        description: '',
        examples: [],
        constraints: [],
      },
    ],
  }),
}));

vi.mock('../../services/aiService', () => ({
  getAdaptiveBrainProfile: vi.fn(),
  streamCoach: vi.fn(),
}));

describe('AdaptiveSkillBrainCard', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it('renders readiness radar and syncs recommended study drills to Year Planner storage', async () => {
    vi.mocked(getAdaptiveBrainProfile).mockResolvedValue({
      plan: 'pro',
      overallReadiness: 62,
      axes: [
        { id: 'arrays_hashing', label: 'Arrays & Hashing', score: 80, attempts: 3, solved: 1, status: 'strong' },
        { id: 'two_pointers', label: 'Two Pointers', score: 32, attempts: 1, solved: 0, status: 'gap' },
        { id: 'sliding_window', label: 'Sliding Window', score: 50, attempts: 1, solved: 0, status: 'building' },
        { id: 'binary_search', label: 'Binary Search', score: 45, attempts: 0, solved: 0, status: 'building' },
        { id: 'trees_graphs', label: 'Trees & Graphs', score: 70, attempts: 2, solved: 1, status: 'building' },
        { id: 'dp', label: 'Dynamic Programming', score: 25, attempts: 0, solved: 0, status: 'gap' },
      ],
      failureSignatures: [
        { outcome: 'wrong_answer', count: 2, label: 'Boundary & invariant misses', guidance: 'Run Find Counterexample early.' },
      ],
      recommendations: [
        { problemId: 'valid-palindrome', title: 'Valid Palindrome', difficulty: 'Easy', topic: 'Two Pointers', reason: 'Strengthen Two Pointers', estimatedMinutes: 15 },
      ],
      aiAssistStats: { recentCoachCalls: 2, verifiedFixesCount: 1, deepRoadmapUnlocked: true },
      generatedAt: new Date().toISOString(),
    });

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AdaptiveSkillBrainCard />
      </MemoryRouter>,
    );

    expect(await screen.findByText('62% readiness')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Topic readiness radar chart' })).toBeTruthy();
    expect(screen.getByText('Boundary & invariant misses')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Sync to Year Planner/i }));
    expect(screen.getByText(/Scheduled 1 targeted study blocks/i)).toBeTruthy();

    const stored = JSON.parse(localStorage.getItem('prismcode-year-plans') || '[]') as Array<{ title: string }>;
    expect(stored.some(item => item.title.includes('Valid Palindrome'))).toBe(true);
  });
});
