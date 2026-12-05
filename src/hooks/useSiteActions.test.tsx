import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSiteActions } from './useSiteActions';
import { readPlannerHabits } from '../lib/plannerHabits';
import { readPlannerEntries } from '../lib/plannerEntries';

const app = vi.hoisted(() => ({
  setTheme: vi.fn(),
  setBlueLightFilter: vi.fn(),
  setAccountVisibility: vi.fn<(value: string) => Promise<void>>(),
  navigate: vi.fn(),
}));

vi.mock('../context/AppContext', () => ({ useApp: () => app }));
vi.mock('react-router-dom', () => ({ useNavigate: () => app.navigate }));

beforeEach(() => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  });
  vi.resetAllMocks();
  app.setAccountVisibility.mockResolvedValue();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('runs an explicit chat theme command and leaves instructional questions alone', () => {
  const { result } = renderHook(() => useSiteActions('account/dashboard', true, true));
  act(() => {
    expect(result.current.run('How do I turn on dark mode?', 'chat')).toBe(false);
    expect(result.current.run('Go to settings and turn on dark mode', 'chat')).toBe(true);
  });
  expect(app.setTheme.mock.calls).toEqual([['dark']]);
  expect(JSON.parse(localStorage.getItem('prismcode-theme')!)).toBe('dark');
  expect(app.navigate).toHaveBeenCalledWith('/settings');
});

it('asks for a missing habit name and saves to the same Planner storage as manual creation', () => {
  const { result } = renderHook(() => useSiteActions('account/dashboard', true, true));
  const speak = vi.fn();
  act(() => { result.current.run('Go to my calendar and create a new habit', 'live', speak); });
  expect(readPlannerHabits()).toHaveLength(0);
  expect(speak).toHaveBeenCalledWith(expect.stringContaining('What should I call'));
  act(() => { result.current.run('Call it Practice graphs', 'live', speak); });
  expect(readPlannerHabits()).toEqual([expect.objectContaining({ name: 'Practice graphs', targetMinutes: 20 })]);
  expect(app.navigate).toHaveBeenCalledWith('/year#year-habits');
});

it('requires same-surface approval and reports success only after the server responds', async () => {
  let finish!: () => void;
  app.setAccountVisibility.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const { result } = renderHook(() => useSiteActions('account/dashboard', true, true));
  act(() => { result.current.run('Make my profile public', 'live'); });
  expect(app.setAccountVisibility).not.toHaveBeenCalled();
  act(() => { expect(result.current.run('yes', 'chat')).toBe(false); });
  act(() => { result.current.run('Yes, please', 'live'); });
  expect(app.setAccountVisibility.mock.calls).toEqual([['public']]);
  expect(result.current.receipt?.text).toContain('Saving');
  finish();
  await waitFor(() => expect(result.current.receipt?.text).toBe('Your account profile is now public.'));
  expect(result.current.run('yes', 'live')).toBe(false);
});

it('rejects cancelled, stale, restricted, and signed-out visibility approvals', () => {
  const { result, rerender } = renderHook(
    ({ scope, signedIn, enabled }) => useSiteActions(scope, signedIn, enabled),
    { initialProps: { scope: 'first', signedIn: true, enabled: true } },
  );
  act(() => { result.current.run('Make my profile private', 'chat'); });
  act(() => { result.current.run('cancel', 'chat'); });
  expect(result.current.run('yes', 'chat')).toBe(false);
  act(() => { result.current.run('Make my profile private', 'chat'); });
  act(() => { result.current.run('Explain binary search', 'chat'); });
  expect(result.current.run('yes', 'chat')).toBe(false);
  act(() => { result.current.run('Make my profile private', 'chat'); });
  rerender({ scope: 'second', signedIn: true, enabled: true });
  expect(result.current.run('yes', 'chat')).toBe(false);
  rerender({ scope: 'guest', signedIn: false, enabled: true });
  act(() => { result.current.run('Make my profile public', 'chat'); });
  expect(result.current.receipt?.text).toContain('Sign in');
  rerender({ scope: 'test', signedIn: true, enabled: false });
  expect(result.current.run('Make my profile public', 'chat')).toBe(false);
  expect(app.setAccountVisibility).not.toHaveBeenCalled();
});

it('reports failed account saves and unsupported changes without claiming success', async () => {
  app.setAccountVisibility.mockRejectedValue(new Error('unavailable'));
  const { result } = renderHook(() => useSiteActions('account/dashboard', true, true));
  act(() => { result.current.run('Delete my habit', 'chat'); });
  expect(result.current.receipt?.text).toContain('I can change the theme');
  act(() => { result.current.run('Make my profile private', 'chat'); });
  act(() => { result.current.run('confirm', 'chat'); });
  await waitFor(() => expect(result.current.receipt?.text).toContain('Could not confirm'));
});

it('recognizes the spoken theme and blue light requests and gives one result for each', () => {
  const { result } = renderHook(() => useSiteActions('account/dashboard', true, true));
  const speak = vi.fn();
  act(() => { expect(result.current.run('All right, turn on dark mode.', 'live', speak)).toBe(true); });
  act(() => { expect(result.current.run('Can you please turn off the blue light filter?', 'live', speak)).toBe(true); });
  expect(app.setTheme.mock.calls).toEqual([['dark']]);
  expect(app.setBlueLightFilter.mock.calls).toEqual([[false]]);
  expect(speak.mock.calls).toEqual([['Switched to dark mode.'], ['Turned off the blue light filter.']]);
});

it('asks whether an ambiguous calendar request repeats and then asks for a valid date', () => {
  const { result } = renderHook(() => useSiteActions('account/dashboard', true, true));
  const speak = vi.fn();
  act(() => { result.current.run('Add a twenty-minute DSA practice session in the year calendar.', 'live', speak); });
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('daily habit or a one-time entry'));
  expect(readPlannerHabits()).toHaveLength(0);
  expect(readPlannerEntries()).toHaveLength(0);
  act(() => { result.current.run('One-time entry.', 'live', speak); });
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('What date'));
  act(() => { result.current.run('2027-02-30', 'live', speak); });
  expect(readPlannerEntries()).toHaveLength(0);
  act(() => { result.current.run('2027-02-28', 'live', speak); });
  expect(readPlannerEntries()).toEqual([expect.objectContaining({
    title: 'DSA practice', dateKey: '2027-02-28', category: 'learning', durationMinutes: 20,
  })]);
  expect(readPlannerHabits()).toHaveLength(0);
});

it('creates a daily habit when selected and leaves the calendar unchanged on cancellation', () => {
  const { result } = renderHook(() => useSiteActions('account/dashboard', true, true));
  act(() => { result.current.run('Add a 20-minute DSA practice session to my calendar.', 'live'); });
  act(() => { result.current.run('Daily habit.', 'live'); });
  expect(readPlannerHabits()).toEqual([expect.objectContaining({ name: 'DSA practice', targetMinutes: 20 })]);
  act(() => { result.current.run('Add a one-time 20-minute Databases practice session.', 'live'); });
  act(() => { result.current.run('Cancel.', 'live'); });
  expect(result.current.run('Tomorrow.', 'live')).toBe(false);
  expect(readPlannerEntries()).toHaveLength(0);
});
