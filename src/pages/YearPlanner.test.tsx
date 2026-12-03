import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, onTestFinished, it, vi } from 'vitest';
import { toDateKey } from '../lib/yearWeeks';
import YearPlanner from './YearPlanner';

vi.mock('../context/AppContext', () => ({ useApp: () => ({ activityLog: [] }) }));
vi.mock('../hooks/useSpacedRepetition', () => ({ useSpacedRepetition: () => ({ dueItems: [] }) }));
vi.mock('../lib/mastery/progress', () => ({
  useMasteryProgress: () => ({
    getOverallStats: () => ({}),
    getProblemProgress: () => ({ completed: false }),
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('keeps year navigation, calendar selection, plans, habits, goals and sharing usable', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  const copy = vi.fn().mockResolvedValue(undefined);
  const scroll = vi.fn();
  const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scroll });
  onTestFinished(() => {
    if (originalScroll) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScroll);
    else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  });
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText: copy } }));
  const today = new Date();
  const year = today.getFullYear();
  const dateKey = toDateKey(today);
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><YearPlanner /></MemoryRouter>);

  expect(screen.getAllByRole('region', { name: /^Q[1-4] ·/ }).map(region => region.getAttribute('aria-label')?.slice(0, 2)))
    .toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
  expect(screen.queryByRole('heading', { name: `Plan your ${year}` })).toBeNull();
  expect(screen.queryByText('Habit consistency')).toBeNull();
  expect(screen.queryByText('Labs & Practice')).toBeNull();

  fireEvent.click(screen.getByTitle('Previous year'));
  expect(screen.getByText(String(year - 1))).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Days' }));
  expect(screen.getByRole('heading', { name: 'Daily calendar' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'This week' }));
  expect(scroll).toHaveBeenCalledOnce();
  expect(screen.getByText(String(year))).toBeTruthy();

  const q1Region = screen.getByRole('region', { name: /^Q1 ·/ });
  const q1Week = within(q1Region).getAllByRole('button', { name: /^Week \d+/ })[0];
  fireEvent.click(q1Week);
  expect(screen.getByTitle('Close panel').closest('aside')?.className).toContain('right-0');
  fireEvent.click(screen.getByTitle('Close panel'));

  const q2Region = screen.getByRole('region', { name: /^Q2 ·/ });
  const q2Week = within(q2Region).getAllByRole('button', { name: /^Week \d+/ })[0];
  fireEvent.click(q2Week);
  expect(screen.getByTitle('Close panel').closest('aside')?.className).toContain('left-0');
  fireEvent.click(screen.getByTitle('Close panel'));

  const week = screen.getByRole('button', { name: /^Week \d+/, current: true });
  fireEvent.click(week);
  const drawer = screen.getByTitle('Close panel').closest('aside')!;
  fireEvent.click(within(drawer).getByRole('button', { name: today.toLocaleDateString('en-US', { weekday: 'short' }) }));
  fireEvent.change(screen.getByPlaceholderText('e.g. Dentist, Ship v2, Pune trip'), { target: { value: 'Practice mock' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add plan' }));
  expect(screen.getByText('Practice mock')).toBeTruthy();
  fireEvent.click(screen.getByTitle('Close panel'));

  fireEvent.click(screen.getByRole('button', { name: 'Add a habit' }));
  fireEvent.change(screen.getByPlaceholderText('e.g. Daily DP practice, Read 1 editorial'), { target: { value: 'Custom habit' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add Habit' }));
  const habit = screen.getByRole('button', { name: 'Custom habit', pressed: false });
  fireEvent.click(habit);
  expect(habit.getAttribute('aria-pressed')).toBe('true');

  const quarterButtons = within(screen.getByRole('complementary')).getAllByRole('button', { name: /^Q[1-4] goals/ });
  expect(quarterButtons.map((btn) => btn.textContent?.slice(0, 8))).toEqual(['Q1 goals', 'Q2 goals', 'Q3 goals', 'Q4 goals']);
  fireEvent.click(quarterButtons[0]);
  fireEvent.change(screen.getByPlaceholderText(/^What would make this quarter count/), { target: { value: 'Finish practice track' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Goal' }));
  expect(screen.getByText('Finish practice track')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Days' }));
  const date = screen.getByRole('button', { name: `${dateKey}: 1 activities, 1 plans` });
  expect(date.getAttribute('aria-current')).toBe('date');
  fireEvent.click(date);
  expect(screen.getByText('Practice mock')).toBeTruthy();
  fireEvent.click(screen.getByTitle('Close panel'));

  fireEvent.click(screen.getByRole('button', { name: 'Share' }));
  await screen.findByRole('button', { name: 'Copied' });
  expect(copy).toHaveBeenCalledWith(window.location.href);
});
