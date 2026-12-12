/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Auth from './Auth';
import Settings from './Settings';
import VerifiedBadgeCard from '../components/profile/VerifiedBadgeCard';

const mockSetTheme = vi.fn();
const mockSetPalette = vi.fn();
const mockUpdatePrivacy = vi.fn();
const mockUpdatePlan = vi.fn();
const mockBackendSignIn = vi.fn();
const mockClerkSignIn = vi.fn();
let clerkEnabled = false;

vi.mock('@clerk/react', () => ({
  useClerk: () => ({ client: { signIn: { create: mockClerkSignIn } } }),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Ada Lovelace', email: 'ada@example.com', email_verified: true, role: 'user' },
    status: 'unauthenticated',
    isClerk: clerkEnabled,
    signIn: mockBackendSignIn,
    register: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock('../context/UiContext', () => ({
  useUi: () => ({
    announce: vi.fn(),
  }),
}));

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    theme: 'dark',
    setTheme: mockSetTheme,
    blueLightFilter: false,
    setBlueLightFilter: vi.fn(),
    screenWarmth: 20,
    setScreenWarmth: vi.fn(),
    palette: 'onyx',
    setPalette: mockSetPalette,
    fontFamily: 'inter',
    setFontFamily: vi.fn(),
    fontSize: 'standard',
    setFontSize: vi.fn(),
    privacySettings: {
      profileVisibility: 'public',
      showEmail: false,
      showLocation: true,
      showCompany: true,
      showActivity: true,
      showSubmissions: true,
    },
    updatePrivacySettings: mockUpdatePrivacy,
    adaptiveMasteryPlan: {
      enabled: true,
      targetGoal: 'Campus Placements in 45 Days',
      targetDays: 45,
      targetDate: '2026-12-31',
      dailyPace: 1,
      prioritizeWeakPatterns: true,
    },
    updateAdaptiveMasteryPlan: mockUpdatePlan,
    liveCoachVoice: 'Aoede',
    setLiveCoachVoice: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  clerkEnabled = false;
  vi.clearAllMocks();
});

const LEGACY_COLOR_CLASS_RE = /\b(?:bg|text|border|ring|from|to|via|accent)-(?:indigo|purple|violet|slate|cyan|fuchsia|pink)-\d+|\banimate-in\b/;

describe('Phase 6 — Settings, Auth & Profile Credentials', () => {
  it('renders Settings with HubHeader, unified apple-switch controls, and palette cards without indigo leaks', () => {
    const { container } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Settings />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Settings & Preferences' })).toBeTruthy();
    expect(container.innerHTML).not.toMatch(LEGACY_COLOR_CLASS_RE);

    const darkToggle = screen.getByRole('switch', { name: 'Toggle dark mode' });
    expect(darkToggle.className).toContain('apple-switch');
    fireEvent.click(darkToggle);
    expect(mockSetTheme).toHaveBeenCalledWith('light');

    const frostBtn = screen.getByRole('button', { name: /Ink Cobalt/i });
    fireEvent.click(frostBtn);
    expect(mockSetPalette).toHaveBeenCalledWith('frost');
  });

  it('renders Auth glass card with animated Sign in / Create account segmented toggle', () => {
    const { container } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Auth mode="login" isModal onClose={vi.fn()} />
      </MemoryRouter>
    );

    expect(container.querySelector('.apple-glass-sheet')).toBeTruthy();
    expect(container.innerHTML).not.toMatch(LEGACY_COLOR_CLASS_RE);

    const registerTab = screen.getByRole('tab', { name: 'Create account' });
    fireEvent.click(registerTab);
    expect(registerTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByPlaceholderText('Your display name')).toBeTruthy();
    expect(screen.getByPlaceholderText('Confirm password')).toBeTruthy();
  });

  it('renders VerifiedBadgeCard without hardcoded indigo or slate styles', () => {
    const { container } = render(
      <VerifiedBadgeCard
        badge={{
          id: 'badge-streak',
          title: '7-Day Streak',
          description: 'Completed 7 consecutive days of practice.',
          category: 'streak',
          tier: 'gold',
          unlocked: false,
          progress: 3,
          target: 7,
          progressLabel: '3 / 7 days',
        }}
        profileUrl="https://Codewise.dev/u/ada"
        isOwner={false}
      />
    );

    expect(container.innerHTML).not.toMatch(LEGACY_COLOR_CLASS_RE);
    expect(screen.getByText('7-Day Streak')).toBeTruthy();
    expect(screen.getByText('3 / 7 days')).toBeTruthy();
  });

  it('sends a local test account directly to backend sign-in with Clerk enabled', async () => {
    clerkEnabled = true;
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Auth mode="login" isModal />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText('Email address'), { target: { value: 'qa@example.local' } });
    fireEvent.change(screen.getByPlaceholderText('Password (min 8 chars)'), { target: { value: 'ExamplePassword123!' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in to Codewise/i }));

    await waitFor(() => expect(mockBackendSignIn).toHaveBeenCalledWith({
      email: 'qa@example.local',
      password: 'ExamplePassword123!',
    }));
    expect(mockClerkSignIn).not.toHaveBeenCalled();
  });
});
