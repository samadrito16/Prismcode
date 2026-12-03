import { useCallback, useEffect, useState } from 'react';
import { readStorage, writeStorage } from '../lib/storage';

export type EditorWordWrap = 'on' | 'off';
export type EditorTabSize = 2 | 4;
export type EditorLineNumbers = 'on' | 'relative' | 'off';

export interface EditorPreferences {
  fontSize: number;
  minimap: boolean;
  wordWrap: EditorWordWrap;
  tabSize: EditorTabSize;
  lineNumbers: EditorLineNumbers;
  aiAutocomplete: boolean;
}

const STORAGE_KEY = 'prismcode-editor-preferences';
const PREFERENCES_EVENT = 'prismcode-editor-preferences-change';
export const MIN_FONT_SIZE = 11;
export const MAX_FONT_SIZE = 22;

export const DEFAULT_EDITOR_PREFERENCES: EditorPreferences = {
  fontSize: 13,
  minimap: false,
  wordWrap: 'on',
  tabSize: 4,
  lineNumbers: 'on',
  aiAutocomplete: true,
};

function clampFontSize(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_EDITOR_PREFERENCES.fontSize;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(value)));
}

function loadEditorPreferences(): EditorPreferences {
  const stored = readStorage<unknown>(STORAGE_KEY, DEFAULT_EDITOR_PREFERENCES);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return DEFAULT_EDITOR_PREFERENCES;
  }
  const candidate = stored as Partial<EditorPreferences>;
  return {
    fontSize: clampFontSize(candidate.fontSize),
    minimap: typeof candidate.minimap === 'boolean' ? candidate.minimap : DEFAULT_EDITOR_PREFERENCES.minimap,
    wordWrap: candidate.wordWrap === 'on' || candidate.wordWrap === 'off'
      ? candidate.wordWrap
      : DEFAULT_EDITOR_PREFERENCES.wordWrap,
    tabSize: candidate.tabSize === 2 || candidate.tabSize === 4
      ? candidate.tabSize
      : DEFAULT_EDITOR_PREFERENCES.tabSize,
    lineNumbers: candidate.lineNumbers === 'on' || candidate.lineNumbers === 'relative' || candidate.lineNumbers === 'off'
      ? candidate.lineNumbers
      : DEFAULT_EDITOR_PREFERENCES.lineNumbers,
    aiAutocomplete: typeof candidate.aiAutocomplete === 'boolean'
      ? candidate.aiAutocomplete
      : DEFAULT_EDITOR_PREFERENCES.aiAutocomplete,
  };
}

export function toggleAiAutocompletePreference(): boolean {
  const current = loadEditorPreferences();
  const next = { ...current, aiAutocomplete: !current.aiAutocomplete };
  writeStorage(STORAGE_KEY, next);
  window.dispatchEvent(new CustomEvent(PREFERENCES_EVENT, { detail: next }));
  return next.aiAutocomplete;
}

export function useEditorPreferences() {
  const [preferences, setPreferences] = useState<EditorPreferences>(loadEditorPreferences);

  useEffect(() => {
    function sync(event: Event) {
      if (event instanceof CustomEvent) setPreferences(event.detail as EditorPreferences);
      else if (event instanceof StorageEvent && (event.key === STORAGE_KEY || event.key === null)) {
        setPreferences(loadEditorPreferences());
      }
    }
    window.addEventListener(PREFERENCES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PREFERENCES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const savePreferences = useCallback((next: EditorPreferences) => {
    setPreferences(next);
    writeStorage(STORAGE_KEY, next);
    window.dispatchEvent(new CustomEvent(PREFERENCES_EVENT, { detail: next }));
  }, []);

  const updatePreference = useCallback(<K extends keyof EditorPreferences>(
    key: K,
    value: EditorPreferences[K],
  ) => {
    savePreferences({
      ...preferences,
      [key]: key === 'fontSize' ? clampFontSize(value) : value,
    });
  }, [preferences, savePreferences]);

  const resetPreferences = useCallback((preserveAiAutocomplete = false) => {
    savePreferences({
      ...DEFAULT_EDITOR_PREFERENCES,
      aiAutocomplete: preserveAiAutocomplete ? preferences.aiAutocomplete : DEFAULT_EDITOR_PREFERENCES.aiAutocomplete,
    });
  }, [preferences.aiAutocomplete, savePreferences]);

  const isDefault = preferences.fontSize === DEFAULT_EDITOR_PREFERENCES.fontSize
    && preferences.minimap === DEFAULT_EDITOR_PREFERENCES.minimap
    && preferences.wordWrap === DEFAULT_EDITOR_PREFERENCES.wordWrap
    && preferences.tabSize === DEFAULT_EDITOR_PREFERENCES.tabSize
    && preferences.lineNumbers === DEFAULT_EDITOR_PREFERENCES.lineNumbers;

  return {
    preferences,
    updatePreference,
    resetPreferences,
    isDefault: isDefault && preferences.aiAutocomplete === DEFAULT_EDITOR_PREFERENCES.aiAutocomplete,
    isDefaultWithoutAiAutocomplete: isDefault,
  };
}
