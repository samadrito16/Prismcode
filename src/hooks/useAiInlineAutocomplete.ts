import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { OnMount } from '@monaco-editor/react';
import { useAi } from '../context/AiContext';
import { useAuth } from '../context/AuthContext';
import {
  AI_INLINE_SUGGEST_OPTIONS,
  attachAiInlineAutocomplete,
  type AutocompleteContext,
  type AutocompleteStatus,
} from '../lib/aiAutocomplete';
import { attachLocalAutocomplete, LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS } from '../lib/localAutocomplete';
import { requestInlineCompletion } from '../services/aiService';

export function useAiInlineAutocomplete(
  languages: readonly string[],
  context: AutocompleteContext,
  explicitShortcut = true,
) {
  const { status, isProctoredRoute } = useAi();
  const { user, status: authStatus } = useAuth();
  const account = authStatus === 'loading' ? undefined : user?.id ?? 'guest';
  const enabled = Boolean(account && context.enabled && !isProctoredRoute && !status?.isProctoredSession
    && status?.globalEnabled !== false && !status?.disabledModes.autocomplete);
  const autoContinue = context.autoContinue ?? true;
  const [autocompleteStatus, setAutocompleteStatus] = useState<AutocompleteStatus>('idle');
  const explicitCompletionStyle = useRef<AutocompleteContext['completionStyle']>();
  const consumeExplicitCompletionStyle = useCallback(() => {
    const next = explicitCompletionStyle.current;
    explicitCompletionStyle.current = undefined;
    return next;
  }, []);
  const reportStatus = useCallback((next: AutocompleteStatus) => {
    setAutocompleteStatus(next);
    context.onStatus?.(next);
  }, [context.onStatus]);
  const current = useRef({ ...context, enabled, autoContinue, onStatus: reportStatus, consumeExplicitCompletionStyle });
  const [target, setTarget] = useState<Parameters<OnMount>>();
  const onMount = useCallback<OnMount>((editor, monaco) => setTarget([editor, monaco]), []);

  useLayoutEffect(() => {
    current.current = { ...context, enabled, autoContinue, onStatus: reportStatus, consumeExplicitCompletionStyle };
    if (!context.enabled) setAutocompleteStatus('idle');
  }, [context, enabled, autoContinue, reportStatus, consumeExplicitCompletionStyle]);

  useLayoutEffect(() => {
    if (!target) return;
    const [editor, monaco] = target;
    return attachLocalAutocomplete(editor, monaco, languages);
  }, [languages, target]);

  useLayoutEffect(() => {
    if (!enabled || !target) return;
    const [editor, monaco] = target;
    if (!editor.getModel()) return;
    const detach = attachAiInlineAutocomplete(editor, monaco, languages, () => current.current, requestInlineCompletion);
    const accept = editor.addAction({
      id: 'prismcode.acceptVisibleInlineCompletion',
      label: 'Accept Visible AI Completion',
      keybindings: [monaco.KeyCode.Tab],
      precondition: 'editorTextFocus && !editorReadonly && inlineSuggestionVisible && !editorTabMovesFocus && !editorHasSelection && !inSnippetMode && !suggestWidgetHasFocusedSuggestion',
      run: () => editor.getAction('editor.action.inlineSuggest.commit')?.run(),
    });
    const action = explicitShortcut ? editor.addAction({
      id: 'prismcode.triggerAiAutocomplete',
      label: 'Trigger AI Tab Autocomplete',
      keybindings: [monaco.KeyMod.Alt | monaco.KeyCode.Backslash],
      precondition: 'editorTextFocus && !editorReadonly',
      run: () => {
        const trigger = editor.getAction('editor.action.inlineSuggest.trigger');
        if (!trigger) return;
        explicitCompletionStyle.current = 'smart';
        return trigger.run();
      },
    }) : undefined;
    return () => {
      accept.dispose();
      action?.dispose();
      detach();
    };
  }, [account, enabled, explicitShortcut, languages, target]);

  return {
    onMount,
    status: autocompleteStatus,
    enabled,
    configured: context.enabled,
    inlineSuggest: { ...AI_INLINE_SUGGEST_OPTIONS, enabled },
    suggest: {
      ...LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS.suggest,
      selectionMode: enabled ? ('never' as const) : LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS.suggest.selectionMode,
    },
  };
}
