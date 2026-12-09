import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrawerLaunch } from '../../context/AiContext';
import { requestTopicSuggestions, streamCoach } from '../../services/aiService';
import { GlobalAiDrawer } from './GlobalAiDrawer';
import { LiveCoachPanel } from './LiveCoachPanel';

const mocks = vi.hoisted(() => ({ readAi: vi.fn(), endLive: vi.fn() }));
vi.mock('../../context/AiContext', () => ({ useAi: mocks.readAi }));
vi.mock('../../context/AppContext', () => ({ useApp: () => ({ setLiveCoachDeeperReasoning: vi.fn() }) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'learner' } }) }));
vi.mock('../../hooks/useDataServices', () => {
  const empty: never[] = [];
  return { useProblems: () => ({ data: empty }), useLearningPaths: () => ({ data: empty }) };
});
vi.mock('../../services/aiService', () => ({ requestTopicSuggestions: vi.fn(), streamCoach: vi.fn() }));

function Harness() {
  const [launch, setLaunch] = useState<DrawerLaunch>({ mode: 'concept' });
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [liveOpen, setLiveOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'ready'>('idle');
  mocks.readAi.mockReturnValue({
    drawerAvailable: true, drawerOpen, drawerLaunch: launch, closeDrawer: () => setDrawerOpen(false),
    openDrawer: (next: DrawerLaunch) => { setLaunch(next); setDrawerOpen(true); },
    status: { plan: 'premium', credits: { remaining: 10, limit: 20 }, disabledModes: {}, liveCoach: { enabled: true } },
    canUseMode: () => true,
    refreshStatus: vi.fn(),
    liveCoach: {
      open: liveOpen, phase, captions: [], micLevel: 0, voice: 'Kore', show: () => setLiveOpen(true),
      collapse: () => setLiveOpen(false), start: () => setPhase('ready'),
      stop: () => { mocks.endLive(); setPhase('idle'); },
    },
  });
  return <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><GlobalAiDrawer /><LiveCoachPanel /></MemoryRouter>;
}

describe('main AI panel', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
    });
  });
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it('renders dynamic matches inside the same chip card as starter prompts and submits the selected prompt', async () => {
    vi.mocked(requestTopicSuggestions).mockResolvedValue({
      onTopic: true, cached: false,
      suggestions: [{ id: 'topological', label: 'Topological order', category: 'Concept', prompt: 'Explain topological order.' }],
    });
    vi.mocked(streamCoach).mockResolvedValue({
      text: 'Order vertices by dependency.', ok: true, verified: null, isAssisted: false,
      effectiveHintLevel: 4, allowedHintLevel: 4, maskedSecrets: [], cacheStatus: 'miss',
    });
    render(<Harness />);
    expect(screen.queryByText('Premium')).toBeNull();
    expect(screen.getByText('10 credits')).toBeTruthy();
    const heading = screen.getByRole('heading', { name: 'What would you like to learn?' });
    const card = within(heading.parentElement!);
    const starter = card.getByRole('button', { name: 'Explain binary search loop invariants' });
    const starterStyle = starter.className;
    fireEvent.change(screen.getByRole('textbox', { name: 'Your question' }), { target: { value: 'topological' } });
    const match = await card.findByRole('button', { name: 'Topological order' });
    expect(match.className).toBe(starterStyle);
    expect(card.queryByRole('button', { name: starter.textContent ?? '' })).toBeNull();
    fireEvent.click(match);
    await screen.findByText('Order vertices by dependency.');
    expect(streamCoach).toHaveBeenCalledWith('concept', expect.objectContaining({ prompt: 'Explain topological order.' }),
      expect.any(AbortSignal), expect.any(Function));
    fireEvent.change(screen.getByRole('textbox', { name: 'Your question' }), { target: { value: 'topological graph' } });
    const followup = screen.getByRole('heading', { name: 'What would you like to learn?' });
    expect(await within(followup.parentElement!).findByRole('button', { name: 'Topological order' })).toBeTruthy();
  });

  it('keeps Ask and Live visible without Guide, returns to Ask, and closes Live directly in one click', async () => {
    render(<Harness />);
    expect(screen.queryByText('Premium')).toBeNull();
    expect(screen.getByText('10 credits')).toBeTruthy();
    const input = screen.getByRole('textbox', { name: 'Your question' }) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'binary search' } });
    expect(screen.queryByRole('button', { name: 'Guide' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Live$/ }));
    const live = within(screen.getByRole('dialog', { name: 'Live Coach' }));
    expect(live.getByRole('button', { name: 'Live', pressed: true })).toBeTruthy();
    expect(live.queryByRole('button', { name: 'Guide' })).toBeNull();

    fireEvent.click(live.getByRole('button', { name: 'Ask' }));
    expect(screen.getByRole('textbox', { name: 'Your question' })).toBe(input);
    expect(input.value).toBe('binary search');
    expect(screen.getByRole('button', { name: 'Ask', pressed: true })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Live$/ }));
    const resumedLive = within(screen.getByRole('dialog', { name: 'Live Coach' }));
    fireEvent.click(resumedLive.getByRole('button', { name: 'Close Live Coach' }));
    expect(screen.queryByRole('button', { name: 'Ask', pressed: true })).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
