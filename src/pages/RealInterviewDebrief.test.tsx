import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RealInterviewDebrief from './RealInterviewDebrief';
import { mockInterviewApi } from '../lib/mockInterviewApi';
import { questionBankApi } from '../lib/interview/questionBankApi';

vi.mock('../lib/mockInterviewApi', () => ({
  mockInterviewApi: {
    listDebriefs: vi.fn(),
    createDebrief: vi.fn(),
    analyzeDebrief: vi.fn(),
    deleteDebrief: vi.fn(),
  },
}));

vi.mock('../lib/interview/questionBankApi', async importOriginal => ({
  ...await importOriginal<typeof import('../lib/interview/questionBankApi')>(),
  questionBankApi: {
    listMine: vi.fn().mockResolvedValue({ suggestions: [] }),
    preview: vi.fn(), submit: vi.fn(), withdraw: vi.fn(),
  },
}));

const debrief = {
  id: 'debrief-1', userId: 'user-1', role: 'Backend Engineer', company: 'Acme',
  interviewDate: '2026-12-09', round: 'Technical screen',
  questions: ['How would you design a rate limiter?'],
  focusAreas: ['Distributed systems'], prepGuidance: 'Review token buckets and distributed state.',
  analysisStatus: 'ready' as const, createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
};

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('RealInterviewDebrief', () => {
  it('saves real questions with optional context and displays private prep guidance', async () => {
    vi.mocked(mockInterviewApi.listDebriefs).mockResolvedValue({ debriefs: [] });
    vi.mocked(mockInterviewApi.createDebrief).mockResolvedValue({ debrief, analysisPending: false });

    render(<MemoryRouter><RealInterviewDebrief /></MemoryRouter>);
    await waitFor(() => expect(mockInterviewApi.listDebriefs).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText(/^Role/), { target: { value: 'Backend Engineer' } });
    fireEvent.change(screen.getByLabelText(/^Company/), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Questions from the interview'), { target: { value: 'How would you design a rate limiter?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Debrief & Update Prep' }));

    await screen.findByText('Review token buckets and distributed state.');
    expect(mockInterviewApi.createDebrief).toHaveBeenCalledWith({
      role: 'Backend Engineer', company: 'Acme', questions: ['How would you design a rate limiter?'],
    });
    expect(screen.getByText(/kept private/i)).toBeTruthy();
  });

  it('retries pending prep analysis and allows a debrief to be deleted', async () => {
    const pending = { ...debrief, prepGuidance: null, focusAreas: [], analysisStatus: 'pending' as const };
    vi.mocked(mockInterviewApi.listDebriefs).mockResolvedValue({ debriefs: [pending] });
    vi.mocked(mockInterviewApi.analyzeDebrief).mockResolvedValue({ debrief, analysisPending: false });
    vi.mocked(mockInterviewApi.deleteDebrief).mockResolvedValue({ deleted: true });

    render(<MemoryRouter><RealInterviewDebrief /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry prep update' }));
    await screen.findByText('Review token buckets and distributed state.');
    expect(mockInterviewApi.analyzeDebrief).toHaveBeenCalledWith('debrief-1');

    fireEvent.click(screen.getByRole('button', { name: 'Delete debrief' }));
    await waitFor(() => expect(mockInterviewApi.deleteDebrief).toHaveBeenCalledWith('debrief-1'));
    expect(screen.queryByText('How would you design a rate limiter?')).toBeNull();
  });

  it('previews a redacted question and shares only the edited draft after explicit submit', async () => {
    vi.mocked(mockInterviewApi.listDebriefs).mockResolvedValue({ debriefs: [debrief] });
    vi.mocked(questionBankApi.preview).mockResolvedValue({ question: 'How would you design a rate limiter?' });
    vi.mocked(questionBankApi.submit).mockResolvedValue({ submitted: true });
    render(<MemoryRouter><RealInterviewDebrief /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Suggest for the shared bank' }));
    expect(questionBankApi.submit).not.toHaveBeenCalled();
    fireEvent.change(await screen.findByLabelText('Anonymized question'), { target: { value: 'How would you limit bursts in a public API?' } });
    fireEvent.change(screen.getByLabelText('Suggested topic'), { target: { value: 'rate-limiting' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(questionBankApi.submit).toHaveBeenCalledWith('debrief-1', 0, {
      question: 'How would you limit bursts in a public API?', role: 'general', topic: 'rate-limiting',
    }));
    await screen.findByText('Your anonymized question was submitted for review.');
  });
});
