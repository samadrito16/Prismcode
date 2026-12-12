import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RequireAuth from '../components/auth/RequireAuth';
import Dashboard from './Dashboard';

const auth = vi.hoisted(() => ({ status: 'unauthenticated', user: null as { name: string } | null }));
const progress = vi.hoisted(() => ({ solvedIds: ['two-sum'], submissions: [] as { problemId: string }[] }));

vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    ...progress,
    problems: [{ id: 'two-sum' }],
    dailyCompletions: {},
    activityLog: [],
  }),
}));

function LoginDestination() {
  const { state } = useLocation();
  return <p>Return after signing in to {state?.from?.pathname}</p>;
}

function renderDashboard() {
  render(
    <MemoryRouter initialEntries={['/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/login" element={<LoginDestination />} />
        <Route path="/register" element={<h1>Registration</h1>} />
        <Route element={<RequireAuth />}>
          <Route path="/mock-interview" element={<h1>Interview setup</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('Dashboard', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    auth.status = 'unauthenticated';
    auth.user = null;
    progress.solvedIds = ['two-sum'];
    progress.submissions = [];
  });

  it('keeps the guest homepage hidden while the saved session is being restored', () => {
    auth.status = 'loading';
    renderDashboard();

    expect(screen.getByRole('status', { name: 'Loading your dashboard' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Practice coding and interviews like the real thing.' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Get Started For Free' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('shows the supplied interview screenshot, five language logos, and one hero action to guests', () => {
    renderDashboard();
    const hero = within(screen.getByRole('region', { name: 'Practice coding and interviews like the real thing.' }));
    expect(hero.getByRole('heading', { name: 'Practice coding and interviews like the real thing.' })).toBeTruthy();
    expect(screen.getByText('Code in an integrated AI editor, ask Live AI for guidance, then practice interviews and review feedback grounded in your answers.')).toBeTruthy();
    const preview = hero.getByRole('img', { name: /Mock interview workspace showing a Python linked list cycle solution/ });
    expect(preview.getAttribute('src')).toBe('/brand/mock-interview-preview.png');
    expect(within(screen.getByRole('list', { name: 'Featured supported languages' })).getAllByRole('listitem').map((item) => item.textContent?.trim())).toEqual([
      'Python', 'TypeScript', 'C++', 'Java', 'Go',
    ]);
    expect(hero.getAllByRole('link', { name: 'Get Started For Free' })).toHaveLength(1);
    expect(hero.getByRole('link', { name: 'Get Started For Free' }).getAttribute('href')).toBe('/mock-interview');
    expect(hero.queryByRole('link', { name: 'View a sample session' })).toBeNull();
    expect(hero.queryByRole('group', { name: 'Explore more features' })).toBeNull();
    expect(hero.queryByRole('link', { name: 'Start a mock interview' })).toBeNull();
    expect(hero.queryByText('Product preview')).toBeNull();
    expect(screen.queryByText('1 problem solved')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Progress and recommendations' })).toBeNull();
  });

  it('keeps all story scenes, alternating layouts, and feature destinations in the static layout', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    renderDashboard();
    const story = within(screen.getByRole('region', { name: 'Learn it. Build it. Own the interview.' }));
    const journey = within(story.getByRole('navigation', { name: 'Practice journey' }));
    expect(journey.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/dashboard#dashboard-scene-0', '/dashboard#dashboard-scene-1', '/dashboard#dashboard-scene-2',
    ]);
    expect(Array.from(document.querySelectorAll<HTMLElement>('[data-story-scene]')).map((scene) => scene.dataset.copySide)).toEqual([
      'left', 'right', 'left',
    ]);
    expect(story.getAllByRole('heading', { level: 3 }).map((heading) => heading.getAttribute('aria-label'))).toEqual([
      'Learn the patterns', 'Put them into practice', 'Prepare for the interview',
    ]);
    expect(story.getByText('Every pointer move has a reason.')).toBeTruthy();
    expect(story.getByText('Stay in control of the solution.')).toBeTruthy();
    expect(story.getByText('Explain the why, not just the code.')).toBeTruthy();
    const previews = Array.from(document.querySelectorAll<HTMLElement>('.dash-story-stage'));
    expect(previews).toHaveLength(3);
    for (const preview of previews) {
      expect(preview.textContent).toContain('AI Code Editor');
      expect(preview.textContent).toContain('Live AI Voice Coach');
      expect(preview.textContent).toContain('Sample data');
    }
    expect(story.getByText('AI Code Editor + Live AI Voice Coach')).toBeTruthy();
    expect(story.getByText('Your sum is below 9. What makes moving the left pointer safe?')).toBeTruthy();
    expect(story.getAllByText('Sample data')).toHaveLength(3);
    expect(story.getByText('Exact match. Return 2 and 7.')).toBeTruthy();
    expect(story.getByText('3/3 passed')).toBeTruthy();
    expect(story.getByText('What changes if the array is unsorted?')).toBeTruthy();
    expect(story.getAllByRole('link', { name: 'Open integrated workspace' })).toHaveLength(1);
    expect(story.getByRole('link', { name: 'Integrated editor + Live AI' }).getAttribute('href')).toBe('/workspace/two-sum');
    expect(story.getByRole('link', { name: 'Standalone AI editor' }).getAttribute('href')).toBe('/editor');
    expect(story.getAllByRole('link').map((link) => link.getAttribute('href')).filter((href) => href?.startsWith('/') && !href.includes('#'))).toEqual([
      '/workspace/two-sum', '/learning-paths', '/mastery', '/workspace/two-sum', '/editor', '/daily-challenges', '/projects', '/contests', '/leaderboard', '/interview', '/progress',
    ]);
  });

  it('opens registration from the account creation action', () => {
    renderDashboard();
    fireEvent.click(screen.getByRole('link', { name: 'Create an account' }));
    expect(screen.getByRole('heading', { name: 'Registration' })).toBeTruthy();
  });

  it('keeps the selected protected tool as the sign-in destination', () => {
    renderDashboard();
    fireEvent.click(screen.getByRole('link', { name: 'Get Started For Free' }));
    expect(screen.getByText('Return after signing in to /mock-interview')).toBeTruthy();
  });

  it('shows actual progress and a resume action for active learners', () => {
    auth.user = { name: 'Ada Lovelace' };
    auth.status = 'authenticated';
    progress.submissions = [{ problemId: 'two-sum' }];
    renderDashboard();

    const memberHero = within(document.querySelector('.dash-member-hero') as HTMLElement);
    expect(screen.getByRole('heading', { name: 'Welcome, Ada.' })).toBeTruthy();
    expect(memberHero.getByRole('link', { name: 'Continue practicing' }).getAttribute('href')).toBe('/workspace/two-sum');
    expect(screen.getByText('1 problem solved')).toBeTruthy();
    expect(memberHero.getByRole('link', { name: 'Progress and recommendations' }).getAttribute('href')).toBe('/progress');
    expect(screen.getByRole('link', { name: 'Open the editor' }).getAttribute('href')).toBe('/editor');
    const preview = memberHero.getByRole('figure', { name: 'Sample integrated AI code editor and Live AI voice coach preview' });
    expect(within(preview).getByText('AI Code Editor + Live AI Voice Coach')).toBeTruthy();
    expect(screen.queryByRole('img', { name: /Mock interview workspace/ })).toBeNull();
    expect(screen.getByRole('region', { name: 'Learn it. Build it. Own the interview.' })).toBeTruthy();
  });

  it('offers starting options without a zero-value summary for new accounts', () => {
    auth.user = { name: 'Ada' };
    auth.status = 'authenticated';
    progress.solvedIds = [];
    renderDashboard();

    const memberHero = within(document.querySelector('.dash-member-hero') as HTMLElement);
    expect(memberHero.getByRole('link', { name: 'Find a learning path' }).getAttribute('href')).toBe('/learning-paths');
    expect(screen.queryByText('0 problems solved')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Progress and recommendations' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Daily challenges' })).toBeTruthy();
    expect(memberHero.getByRole('link', { name: 'Browse coding problems' }).getAttribute('href')).toBe('/problems');
    expect(memberHero.getByRole('figure', { name: 'Sample integrated AI code editor and Live AI voice coach preview' })).toBeTruthy();
  });
});
