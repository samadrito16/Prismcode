import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mockInterviewApi } from '../lib/mockInterviewApi';
import MockInterviewHub from './MockInterviewHub';

const liveStart = vi.hoisted(() => vi.fn());
const liveFinish = vi.hoisted(() => vi.fn());
const captionState = vi.hoisted(() => ({ captions: [] as { role: string; text: string; timestamp: number }[] }));

beforeEach(() => {
  vi.clearAllMocks();
  captionState.captions = [];
});
afterEach(() => cleanup());

vi.mock('../lib/mockInterviewApi', () => ({
  mockInterviewApi: {
    listResumes: vi.fn(async () => ({ resumes: [] })),
    listSessions: vi.fn(async () => ({ sessions: [] })),
    completeLiveInterview: vi.fn(),
    prepareLiveInterview: vi.fn(async () => ({
      session: { id: 'panel', format: 'panel', speakers: [
        { name: 'Maya', role: 'Hiring manager' }, { name: 'Jordan', role: 'Role specialist' },
      ] },
      liveContextId: 'context',
    })),
  },
}));

vi.mock('../hooks/useLiveInterview', () => ({
  useLiveInterview: () => ({ phase: 'idle', captions: captionState.captions, start: liveStart, finish: liveFinish }),
}));

it('retries a failed report with the finished transcript without restarting the interviewer', async () => {
  const captions = [
    { role: 'assistant', text: 'How would you test this change?', timestamp: 1 },
    { role: 'user', text: 'I would start with the empty-input case.', timestamp: 2 },
  ];
  captionState.captions = captions;
  liveFinish.mockImplementation(async () => {
    captionState.captions = [];
    return captions;
  });
  const complete = vi.mocked(mockInterviewApi.completeLiveInterview);
  complete.mockRejectedValueOnce(new Error('Report service unavailable')).mockResolvedValueOnce({} as never);

  render(<MemoryRouter><MockInterviewHub /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Start Live Mock Interview/ }));
  await waitFor(() => expect(liveStart).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('button', { name: /Finish & Generate Report/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Retry report' }));
  await waitFor(() => expect(complete).toHaveBeenCalledTimes(2));
  expect(liveFinish).toHaveBeenCalledTimes(1);
  expect(complete.mock.calls[1][1]).toEqual([
    { role: 'interviewer', content: captions[0].text, timestamp: 1 },
    { role: 'candidate', content: captions[1].text, timestamp: 2 },
  ]);
});

it('offers the four formats and sends the selected panel size', async () => {
  render(<MemoryRouter><MockInterviewHub /></MemoryRouter>);
  expect(screen.getByRole('radio', { name: /Stress interview/ })).toBeTruthy();
  expect(screen.getByRole('radio', { name: /Group discussion/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: /HR screen/ }));
  expect(screen.queryByLabelText('Interview Focus')).toBeNull();
  expect(screen.getByRole('radio', { name: /Standard/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: /Panel interview/ }));
  expect(screen.queryByText('Interviewer style')).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: /Group discussion/ }));
  expect(screen.queryByText('Interviewer style')).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: /Panel interview/ }));
  fireEvent.change(screen.getByLabelText('Panel size'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: /Start Live Mock Interview/ }));
  await waitFor(() => expect(mockInterviewApi.prepareLiveInterview).toHaveBeenCalledWith(expect.objectContaining({
    format: 'panel', panelSize: 2, interviewType: 'mixed', personaId: 'standard',
  })));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Retry interviewer' })).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Retry interviewer' }));
  expect(liveStart).toHaveBeenNthCalledWith(2, 'panel', 'context', undefined, true);
});

it('sends the selected archetype for a one-on-one mock interview', async () => {
  render(<MemoryRouter><MockInterviewHub /></MemoryRouter>);
  fireEvent.click(screen.getByRole('radio', { name: /One-on-one/ }));
  fireEvent.click(screen.getByRole('radio', { name: /Rushed Hiring Manager/ }));
  fireEvent.click(screen.getByRole('button', { name: /Start Live Mock Interview/ }));
  await waitFor(() => expect(mockInterviewApi.prepareLiveInterview).toHaveBeenCalledWith(expect.objectContaining({
    format: 'one_on_one', personaId: 'rushed_hiring_manager',
  })));
});

it('stores speech-timing consent on the mock session and reuses it on interviewer retry', async () => {
  vi.mocked(mockInterviewApi.prepareLiveInterview).mockResolvedValueOnce({
    session: { id: 'signals-session', practiceSignalsEnabled: true },
    liveContextId: 'signals-context',
  } as never);
  render(<MemoryRouter><MockInterviewHub /></MemoryRouter>);
  fireEvent.click(screen.getByRole('radio', { name: /One-on-one/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Include optional speech-timing practice signals/ }));
  fireEvent.click(screen.getByRole('button', { name: /Start Live Mock Interview/ }));
  await waitFor(() => expect(mockInterviewApi.prepareLiveInterview).toHaveBeenCalledWith(expect.objectContaining({
    practiceSignalsEnabled: true,
  })));
  expect(liveStart).toHaveBeenNthCalledWith(1, 'signals-session', 'signals-context', undefined, false, true);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Retry interviewer' }))[0]);
  expect(liveStart).toHaveBeenNthCalledWith(2, 'signals-session', 'signals-context', undefined, true, true);
});
