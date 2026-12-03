import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { OnMount } from '@monaco-editor/react';

const route = vi.hoisted(() => ({ proctored: true }));

vi.mock('../context/AiContext', () => ({
  useAi: () => ({
    status: { globalEnabled: true, disabledModes: {}, isProctoredSession: false },
    isProctoredRoute: route.proctored,
  }),
}));

vi.mock('../lib/localAutocomplete', () => ({
  attachLocalAutocomplete: () => () => {},
  LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS: { suggest: { selectionMode: 'always' } },
}));

vi.mock('../lib/aiAutocomplete', () => ({
  attachAiInlineAutocomplete: () => () => {},
  AI_INLINE_SUGGEST_OPTIONS: {},
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'test-user' }, status: 'ready' }),
}));

import { useAiInlineAutocomplete } from './useAiInlineAutocomplete';

afterEach(() => {
  cleanup();
  route.proctored = true;
});

describe('useAiInlineAutocomplete', () => {
  it('keeps AI suggestions disabled on proctored routes', () => {
    const { result } = renderHook(() => useAiInlineAutocomplete(['javascript'], {
      enabled: true,
      completionStyle: 'single_line',
    }));

    expect(result.current.enabled).toBe(false);
    expect(result.current.inlineSuggest.enabled).toBe(false);
  });

  it('binds Tab only to visible ghost text and delegates acceptance to Monaco', () => {
    route.proctored = false;
    const run = vi.fn();
    const getAction = vi.fn(() => ({ run }));
    const dispose = vi.fn();
    const addAction = vi.fn<(action: { id: string; keybindings: number[]; precondition: string; run: () => void }) => { dispose(): void }>(
      () => ({ dispose }),
    );
    const editor = { getModel: () => ({}), addAction, getAction } as unknown as Parameters<OnMount>[0];
    const monaco = { KeyMod: { Alt: 512 }, KeyCode: { Tab: 2, Backslash: 88 } } as unknown as Parameters<OnMount>[1];
    const { result, unmount } = renderHook(() => useAiInlineAutocomplete(['javascript'], {
      enabled: true,
      completionStyle: 'single_line',
    }));
    act(() => result.current.onMount(editor, monaco));
    const action = addAction.mock.calls.find(([entry]) => entry.id === 'prismcode.acceptVisibleInlineCompletion')?.[0];
    expect(action?.keybindings).toEqual([2]);
    expect(action?.precondition).toContain('&& inlineSuggestionVisible');
    expect(action?.precondition).toContain('!suggestWidgetHasFocusedSuggestion');
    action?.run();
    expect(getAction).toHaveBeenCalledWith('editor.action.inlineSuggest.commit');
    expect(run).toHaveBeenCalledTimes(1);
    unmount();
    expect(dispose).toHaveBeenCalledTimes(2);
  });
});
