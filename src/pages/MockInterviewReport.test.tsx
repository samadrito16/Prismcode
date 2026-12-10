import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MockInterviewReport from './MockInterviewReport';
import { mockInterviewApi } from '../lib/mockInterviewApi';

vi.mock('../lib/mockInterviewApi', () => ({
  mockInterviewApi: {
    getReport: vi.fn(),
    submitFeedback: vi.fn(),
    deleteSession: vi.fn(),
  },
}));

describe('MockInterviewReport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses the full-width report layout and renders interview scores out of 10', async () => {
    vi.mocked(mockInterviewApi.getReport).mockResolvedValue({
      session: {
        id: 'session-1',
        userId: 'user-1',
        resumeId: null,
        role: 'Frontend Engineer',
        level: 'mid',
        interviewType: 'mixed',
        lengthPreset: 'focused',
        jobDescription: null,
        plan: { opening_greeting: 'Welcome.', questions: [] },
        currentQuestionIndex: 1,
        followupsUsed: 0,
        status: 'completed',
        totalInputTokens: 10,
        totalOutputTokens: 20,
        totalCostMicroUsd: 100,
        startedAt: '2026-12-10T00:00:00.000Z',
        endedAt: '2026-12-10T00:10:00.000Z',
      },
      evaluations: [{
        id: 'evaluation-1',
        sessionId: 'session-1',
        questionIndex: 0,
        questionText: 'How do you improve frontend performance?',
        phase: 'technical_depth',
        evaluation: {
          scores: { relevance: 9, structure: 8, specificity: 7, clarity: 10 },
          strengths: ['Clear explanation'],
          gaps: ['Add more tradeoffs'],
          evidence_quotes: ['I measured the interaction delay.'],
          improved_answer: 'I measured the interaction delay and reduced it with targeted rendering changes.',
        },
      }],
      report: {
        id: 'report-1',
        sessionId: 'session-1',
        userId: 'user-1',
        overall: {
          overall_score: 8.7,
          hire_signal: 'hire',
          summary: 'A clear, evidence-backed interview with strong technical reasoning.',
          top_strengths: ['Clear reasoning'],
          top_improvements: ['Describe tradeoffs'],
          practice_next: 'Practice explaining performance tradeoffs.',
        },
        scoreScale: 10,
        totalCostMicroUsd: 100,
        totalInputTokens: 10,
        totalOutputTokens: 20,
        questionCount: 1,
        userFeedback: null,
        createdAt: '2026-12-10T00:10:00.000Z',
      },
      messages: [
        {
          id: 'message-1',
          sessionId: 'session-1',
          role: 'interviewer',
          content: 'How do you improve frontend performance?',
          questionIndex: 0,
          phase: 'technical_depth',
          createdAt: '2026-12-10T00:00:00.000Z',
        },
        {
          id: 'message-2',
          sessionId: 'session-1',
          role: 'candidate',
          content: 'I measured the interaction delay.',
          questionIndex: 0,
          phase: 'technical_depth',
          createdAt: '2026-12-10T00:00:30.000Z',
        },
      ],
    });

    const { container } = render(
      <MemoryRouter initialEntries={['/mock-interview/report/session-1']}>
        <Routes>
          <Route path="/mock-interview/report/:sessionId" element={<MockInterviewReport />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Frontend Engineer/ })).toBeTruthy();
    });

    expect((container.firstElementChild as HTMLElement).className).toContain('w-full');
    expect(screen.getByText('8.7').className).toContain('text-4xl');
    expect(screen.getAllByText('/10').length).toBeGreaterThan(0);
    expect(screen.getByRole('img', { name: 'Overall interview score 8.7 out of 10' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Rubric score chart out of 10' })).toBeTruthy();
    expect(screen.queryByText('I measured the interaction delay.')).toBeNull();
    expect(screen.queryByText(/Estimated Cost|Tokens:/)).toBeNull();
    expect(screen.queryByText('Practice Feedback Report (Not a Real Hiring Decision)')).toBeNull();
    expect(screen.queryByText('/5.0')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /Question review/i }));
    expect(screen.getByRole('progressbar', { name: 'Relevance' }).getAttribute('aria-valuenow')).toBe('9');
    expect(screen.getByRole('progressbar', { name: 'Clarity' }).getAttribute('aria-valuenow')).toBe('10');

    fireEvent.click(screen.getByRole('tab', { name: /Transcript/i }));
    expect(screen.getByText('I measured the interaction delay.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Feedback' }));
    expect(screen.getByText('Share feedback')).toBeTruthy();
    expect(screen.queryByText('I measured the interaction delay.')).toBeNull();
  });
});
