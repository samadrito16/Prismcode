/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import InterviewHub from './InterviewHub';
import { getCoachStatus } from '../services/aiService';
import { generateInterviewRound } from '../data/interview/roundGenerator';

const auth = vi.hoisted(() => ({ status: 'authenticated' as string, user: { id: 'candidate-1' } as { id: string } | null }));

vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../services/aiService', () => ({ getCoachStatus: vi.fn() }));
vi.mock('../data/interview/roundGenerator', () => ({ generateInterviewRound: vi.fn() }));

const coachStatus = (remaining = 10) => ({
  globalEnabled: true,
  liveAvailable: true,
  liveCoach: { enabled: true, voiceCreditPerMinute: 1, screenCreditPerMinute: 2, supportsDeeperReasoning: false, maxSessionSeconds: 1800 },
  disabledModes: {},
  credits: { limit: 10, used: 10 - remaining, remaining },
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
  auth.status = 'authenticated';
  auth.user = { id: 'candidate-1' };
});

describe('timed interview setup gates', () => {
  it('requires a signed-in account before permission or round creation', async () => {
    auth.status = 'unauthenticated';
    auth.user = null;
    const getUserMedia = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    render(<MemoryRouter><InterviewHub /></MemoryRouter>);
    fireEvent.click(screen.getAllByRole('button', { name: 'Start Round' })[0]);
    expect((await screen.findByRole('alert')).textContent).toMatch(/sign in/i);
    expect(getCoachStatus).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(generateInterviewRound).not.toHaveBeenCalled();
  });

  it('requires one available Live Coach credit and microphone permission before generation', async () => {
    vi.mocked(getCoachStatus).mockResolvedValue(coachStatus(0) as never);
    const getUserMedia = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    render(<MemoryRouter><InterviewHub /></MemoryRouter>);
    fireEvent.click(screen.getAllByRole('button', { name: 'Start Round' })[0]);
    expect((await screen.findByRole('alert')).textContent).toMatch(/at least 1 Live Coach credit/i);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(generateInterviewRound).not.toHaveBeenCalled();
  });

  it('does not start when microphone permission is denied', async () => {
    vi.mocked(getCoachStatus).mockResolvedValue(coachStatus(1) as never);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(new Error('denied')) } });
    render(<MemoryRouter><InterviewHub /></MemoryRouter>);
    fireEvent.click(screen.getAllByRole('button', { name: 'Start Round' })[0]);
    expect((await screen.findByRole('alert')).textContent).toMatch(/microphone permission is required/i);
    expect(generateInterviewRound).not.toHaveBeenCalled();
  });

  it('shows the voice billing rate and proceeds after all setup checks pass', async () => {
    vi.mocked(getCoachStatus).mockResolvedValue(coachStatus(1) as never);
    const stop = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] }) } });
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: vi.fn().mockResolvedValue(undefined) });
    Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: vi.fn().mockResolvedValue(undefined) });
    vi.mocked(generateInterviewRound).mockResolvedValue({ id: 'round-1' } as never);
    render(<MemoryRouter><InterviewHub /></MemoryRouter>);
    expect(screen.getByText(/1 Live Coach credit per minute/i)).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: /Include optional speech-timing practice signals/ }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('radio', { name: /Standard/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /Poker-Face Interviewer/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Start Round' })[0]);
    await waitFor(() => expect(generateInterviewRound).toHaveBeenCalled());
    expect(generateInterviewRound).toHaveBeenCalledWith('faang_standard', 'poker_face');
    expect(stop).toHaveBeenCalled();
  });

  it('stores an explicit practice-signal opt-in with the coding round', async () => {
    vi.mocked(getCoachStatus).mockResolvedValue(coachStatus(1) as never);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }) } });
    Object.defineProperty(document, 'requestFullscreen', { configurable: true, value: vi.fn().mockResolvedValue(undefined) });
    vi.mocked(generateInterviewRound).mockResolvedValue({ id: 'round-signals' } as never);
    render(<MemoryRouter><InterviewHub /></MemoryRouter>);
    fireEvent.click(screen.getByRole('checkbox', { name: /Include optional speech-timing practice signals/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Start Round' })[0]);
    await waitFor(() => expect(generateInterviewRound).toHaveBeenCalledWith('faang_standard', 'standard', true));
  });
});
