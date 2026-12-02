import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { OnMount } from '@monaco-editor/react';
import { useAi } from '../context/AiContext';
import { useAuth } from '../context/AuthContext';
import {
  AI_INLINE_SUGGEST_OPTIONS,
  attachAiInlineAutocomplete,
  type AutocompleteContext,
} from '../lib/aiAutocomplete';
import { LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS } from '../lib/localAutocomplete';
import { requestInlineCompletion } from '../services/aiService';

export function useAiInlineAutocomplete(
  languages: readonly string[],
  context: AutocompleteContext,
  explicitShortcut = false,
) {
  const { status, isProctoredRoute } = useAi();
  const { user, status: authStatus } = useAuth();
  const account = authStatus === 'loading' ? undefined : user?.id ?? 'guest';
  const enabled = Boolean(account && context.enabled && !isProctoredRoute && !status?.isProctoredSession
    && status?.globalEnabled !== false && !status?.disabledModes.autocomplete);
  const autoContinue = context.autoContinue ?? true;
  const current = useRef({ ...context, enabled, autoContinue });
  const [target, setTarget] = useState<Parameters<OnMount>>();
  const onMount = useCallback<OnMount>((editor, monaco) => setTarget([editor, monaco]), []);

  useLayoutEffect(() => {
    current.current = { ...context, enabled, autoContinue };
  });

  useLayoutEffect(() => {
    if (!enabled || !target) return;
    const [editor, monaco] = target;
    if (!editor.getModel()) return;
    const detach = attachAiInlineAutocomplete(editor, monaco, languages, () => current.current, requestInlineCompletion);
    const action = explicitShortcut ? editor.addAction({
      id: 'prismcode.triggerAiAutocomplete',
      label: 'Trigger AI Tab Autocomplete',
      keybindings: [monaco.KeyMod.Alt | monaco.KeyCode.Backslash],
      precondition: 'editorTextFocus && !editorReadonly',
      run: () => editor.getAction('editor.action.inlineSuggest.trigger')?.run(),
    }) : undefined;
    return () => {
      action?.dispose();
      detach();
    };
  }, [account, enabled, explicitShortcut, languages, target]);

  return {
    onMount,
    inlineSuggest: { ...AI_INLINE_SUGGEST_OPTIONS, enabled },
    suggest: {
      ...LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS.suggest,
      selectionMode: enabled ? ('never' as const) : LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS.suggest.selectionMode,
    },
  };
}
