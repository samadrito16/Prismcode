export type EditorAiOutcome = 'suggestionShown' | 'suggestionAccepted' | 'verifiedRun';

// Per-tab counters only. No editor content, identifiers, timestamps, or network transport.
export function recordEditorAiOutcome(outcome: EditorAiOutcome) {
  try {
    const key = `codewise:editor-ai:${outcome}`;
    const count = Number(sessionStorage.getItem(key));
    sessionStorage.setItem(key, String((Number.isSafeInteger(count) && count >= 0 ? count : 0) + 1));
  } catch {
    // Storage can be blocked without affecting the editor.
  }
}
