import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CommandPalette from './CommandPalette';
import Footer from './Footer';
import TopNavbar from './TopNavbar';

const mocks = vi.hoisted(() => ({
  openCommandPalette: vi.fn(),
  closeCommandPalette: vi.fn(),
  requestNavigate: vi.fn(),
  announce: vi.fn(),
  openDrawer: vi.fn(),
  setTheme: vi.fn(),
  auth: { user: null as { name: string } | null, status: 'unauthenticated' as 'loading' | 'authenticated' | 'unauthenticated' | 'error' },
  liveCoachPhase: 'idle' as 'idle' | 'ready',
}));

vi.mock('../context/UiContext', () => ({
  useUi: () => ({
    commandPaletteOpen: true,
    openCommandPalette: mocks.openCommandPalette,
    closeCommandPalette: mocks.closeCommandPalette,
    requestNavigate: mocks.requestNavigate,
    announce: mocks.announce,
  }),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('../context/AiContext', () => ({
  useAi: () => ({
    drawerAvailable: mocks.auth.status !== 'loading',
    openDrawer: mocks.openDrawer,
    liveCoach: { phase: mocks.liveCoachPhase, show: vi.fn() },
    workspaceContext: undefined,
    isProctoredRoute: false,
  }),
}));

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    theme: 'dark',
    setTheme: mocks.setTheme,
    solvedIds: ['two-sum'],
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
        submissions: '10',
        description: 'Find two numbers.',
        examples: [],
        constraints: [],
      },
    ],
  }),
  useLearningPaths: () => ({
    data: [
      {
        id: 'dsa-foundations',
        order: 1,
        title: 'DSA Foundations',
        subtitle: 'Core structures',
        description: 'Build algorithmic fluency',
        topics: ['Arrays', 'Hashing'],
        modules: [{ id: 'm1', title: 'Arrays', problemIds: ['two-sum'] }],
      },
    ],
  }),
}));

describe('Phase 2 Shell & Navigation', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.auth.user = null;
    mocks.auth.status = 'unauthenticated';
    mocks.liveCoachPhase = 'idle';
  });

  it('uses the sparkle mark for the AI launcher and keeps it during auth loading', () => {
    mocks.auth.status = 'loading';
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TopNavbar />
      </MemoryRouter>,
    );

    expect(document.querySelector('.top-nav-icon-btn svg.lucide-sparkles')).toBeTruthy();
    expect(document.querySelector('.top-nav-account-loading')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('keeps the sparkle AI mark visible while Live Coach is active', () => {
    mocks.auth.status = 'authenticated';
    mocks.liveCoachPhase = 'ready';
    render(
      <MemoryRouter initialEntries={['/problems']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TopNavbar />
      </MemoryRouter>,
    );

    const aiLauncher = screen.getByRole('button', { name: 'Open Codewise AI (Shift+Cmd+A)' });
    expect(aiLauncher.querySelector('svg.lucide-sparkles')).toBeTruthy();
    expect(aiLauncher.querySelector('.bg-emerald-500')).toBeTruthy();
  });

  it('supports keyboard navigation and hover-intent switching across TopNavbar menus', async () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TopNavbar />
      </MemoryRouter>,
    );

    const learnBtn = screen.getByRole('button', { name: 'Learn' });
    fireEvent.keyDown(learnBtn, { key: 'ArrowDown' });

    const learnMenu = await screen.findByRole('menu', { name: 'Learn menu' });
    const firstItem = screen.getByRole('menuitem', { name: /Pattern Mastery/ });
    const secondItem = screen.getByRole('menuitem', { name: /Learning Paths/ });
    expect(learnMenu.contains(firstItem)).toBe(true);

    fireEvent.keyDown(learnMenu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(secondItem);

    const practiceBtn = screen.getByRole('button', { name: 'Practice' });
    fireEvent.pointerEnter(practiceBtn, { pointerType: 'mouse' });
    expect(await screen.findByRole('menu', { name: 'Practice menu' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(practiceBtn.getAttribute('aria-expanded')).toBe('false');
  });

  it('exposes the live interviewer in the Prep menu', async () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TopNavbar />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Prep' }));
    expect(screen.queryByRole('menuitem', { name: /Live Interview/ })).toBeNull();
    const link = await screen.findByRole('menuitem', { name: /Mock Interview/ });
    expect(link.getAttribute('href')).toBe('/mock-interview');
  });

  it('filters CommandPalette results by category tab and executes selected item', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <CommandPalette />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Problems' }));
    expect(screen.getByRole('option', { name: /Two Sum/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /DSA Foundations/ })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Paths' }));
    const pathOpt = screen.getByRole('option', { name: /DSA Foundations/ });
    expect(pathOpt).toBeTruthy();

    fireEvent.click(pathOpt);
    expect(mocks.closeCommandPalette).toHaveBeenCalledOnce();
    expect(mocks.requestNavigate).toHaveBeenCalledWith('/learning-paths/dsa-foundations');
  });

  it('renders studio Footer with primary navigation links and shortcuts', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Footer />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Problems' }).getAttribute('href')).toBe('/problems');
    expect(screen.getByRole('link', { name: 'Learning Paths' }).getAttribute('href')).toBe('/learning-paths');
    expect(screen.getByRole('link', { name: 'Coding Round' }).getAttribute('href')).toBe('/interview');
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy');
    expect(screen.getByText('⌘K')).toBeTruthy();
  });
});
