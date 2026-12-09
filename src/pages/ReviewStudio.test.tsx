/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReviewStudio from './ReviewStudio';
import { runReviewScenarioTests } from '../lib/review/testRunner';

const { monacoEditorRenderCount, diffEditorRenderCount, mockEditorReveal } = vi.hoisted(() => ({
  monacoEditorRenderCount: { current: 0 },
  diffEditorRenderCount: { current: 0 },
  mockEditorReveal: vi.fn(),
}));

vi.mock('@monaco-editor/react', async () => {
  const { useEffect } = await import('react');
  class Range {
    constructor(
      public startLineNumber: number,
      public startColumn: number,
      public endLineNumber: number,
      public endColumn: number,
    ) {}
  }
  return {
    default: ({
      value,
      onChange,
      onMount,
      beforeMount,
    }: {
      value?: string;
      onChange?: (val: string) => void;
      onMount?: (editor: unknown, monaco: unknown) => void;
      beforeMount?: (monaco: unknown) => void;
    }) => {
      monacoEditorRenderCount.current += 1;
      useEffect(() => {
        const monaco = {
          Range,
          editor: { defineTheme: vi.fn(), setTheme: vi.fn() },
        };
        beforeMount?.(monaco);
        onMount?.(
          {
            deltaDecorations: vi.fn(() => []),
            revealLineInCenter: mockEditorReveal,
            setPosition: vi.fn(),
            focus: vi.fn(),
            getModel: () => null,
            updateOptions: vi.fn(),
          },
          monaco,
        );
      }, []);

      return (
        <textarea
          data-testid="monaco-editor-mock"
          aria-label="Monaco code editor"
          value={value ?? ''}
          onChange={(e) => onChange?.(e.target.value)}
        />
      );
    },
    DiffEditor: () => {
      diffEditorRenderCount.current += 1;
      return <div data-testid="monaco-diff-editor-mock" />;
    },
  };
});

vi.mock('../context/AppContext', () => ({
  useApp: () => ({ palette: 'onyx', theme: 'dark' }),
}));

vi.mock('../context/UiContext', () => ({
  useUi: () => ({ announce: vi.fn() }),
}));

vi.mock('../context/AiContext', () => ({
  useAi: () => ({
    isProctoredRoute: false,
    canUseMode: () => true,
    status: { credits: { remaining: 5, limit: 10 } },
    refreshStatus: vi.fn(),
  }),
}));

vi.mock('../hooks/useLivePageContext', () => ({
  useLivePageContext: vi.fn(),
}));

vi.mock('../hooks/useAiInlineAutocomplete', () => ({
  useAiInlineAutocomplete: () => ({
    configured: true,
    enabled: false,
    status: 'idle',
    inlineSuggest: { enabled: false },
    suggest: {},
    onMount: vi.fn(),
  }),
}));

vi.mock('../components/ai/AiCoachPanel', () => ({
  AiCoachPanel: () => <div data-testid="ai-coach-panel-mock">AI Coach</div>,
}));

vi.mock('../lib/review/testRunner', () => ({
  runReviewScenarioTests: vi.fn(async (scenario) =>
    (scenario.testSuite?.testCases || []).map((tc: { id: string; title: string }, index: number) => ({
      testId: tc.id,
      title: tc.title,
      passed: index === 0,
      error: index === 0 ? undefined : 'Expected 0 to be preserved instead of falling back',
      expected: index === 0 ? undefined : '0',
      actual: index === 0 ? undefined : '30',
    })),
  ),
}));

beforeEach(() => {
  localStorage.clear();
  monacoEditorRenderCount.current = 0;
  diffEditorRenderCount.current = 0;
  mockEditorReveal.mockReset();
});

afterEach(() => {
  cleanup();
});

function renderStudio(slug = 'settings-import') {
  return render(
    <MemoryRouter
      initialEntries={[`/review/${slug}`]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/review/:slug" element={<ReviewStudio />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Debugging Arena Full-Viewport Redesign', () => {
  it('renders full-viewport workspace with single Monaco editor and no DiffEditor', async () => {
    const { container } = renderStudio();

    expect(container.querySelector('.workspace-screen')).toBeTruthy();
    expect(container.querySelector('.review-studio-bar')).toBeTruthy();
    expect(screen.getByTestId('monaco-editor-mock')).toBeTruthy();
    expect(diffEditorRenderCount.current).toBe(0);
    expect(screen.queryByRole('button', { name: /diff vs buggy/i })).toBeNull();
    expect(screen.queryByText(/unmodified buggy starter/i)).toBeNull();

    await waitFor(() => {
      expect(runReviewScenarioTests).toHaveBeenCalled();
    });
  });

  it('switches Brief, Hints, and AI Coach tabs cleanly inside the left pane', async () => {
    renderStudio();

    const briefTab = screen.getByRole('tab', { name: 'Brief' });
    const hintsTab = screen.getByRole('tab', { name: 'Hints' });
    const aiTab = screen.getByRole('tab', { name: 'AI Coach' });

    expect(briefTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByTestId('ai-coach-panel-mock')).toBeNull();

    fireEvent.click(hintsTab);
    expect(hintsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Progressive Investigation Hints')).toBeTruthy();

    fireEvent.click(aiTab);
    expect(aiTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('ai-coach-panel-mock')).toBeTruthy();
  });

  it('auto-selects the first failing check pill, opens ReferenceFixModal, and uses ConfirmDialog', async () => {
    const windowConfirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => true);
    renderStudio();

    // Auto-run selects failing test in pill strip
    await waitFor(() => {
      expect(screen.getByText(/Expected 0 to be preserved instead of falling back/i)).toBeTruthy();
    });

    // Reveal Reference Fix opens glass modal instead of inline card list
    fireEvent.click(screen.getByRole('button', { name: /reveal fix/i }));
    const refDialog = await screen.findByRole('dialog');
    expect(refDialog.textContent).toContain('Staff Engineer Reference Fix');

    // Close modal & edit file, then click Reset Buggy Code -> opens ConfirmDialog
    fireEvent.click(screen.getByRole('button', { name: 'Close reference fix' }));
    const editor = screen.getByTestId('monaco-editor-mock') as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: 'export const fixed = true;' } });

    fireEvent.click(screen.getByTitle('Reset all files to buggy starter'));
    expect(screen.getByRole('heading', { name: 'Reset all files to buggy starter?' })).toBeTruthy();
    expect(windowConfirmSpy).not.toHaveBeenCalled();
    windowConfirmSpy.mockRestore();
  });
});
