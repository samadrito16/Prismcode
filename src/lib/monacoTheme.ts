import { themePalettes } from '../data/themes';
import type { PaletteId, ThemeMode } from '../types';

export function getEditorThemeName(palette: PaletteId, theme: ThemeMode): string {
  return `codewise-${palette}-${theme}`;
}

export function registerCodewiseEditorThemes(monaco: any): void {
  if (!monaco?.editor?.defineTheme) return;

  themePalettes.forEach((colors) => {
    (['light', 'dark'] as const).forEach((mode) => {
      const isDark = mode === 'dark';
      const activeAccent = isDark && colors.darkPrimary ? colors.darkPrimary : colors.primary;
      monaco.editor.defineTheme(`codewise-${colors.id}-${mode}`, {
        base: isDark ? 'vs-dark' : 'vs',
        inherit: true,
        rules: [
          { token: 'comment', foreground: isDark ? '91A39A' : '748579', fontStyle: 'italic' },
          { token: 'keyword', foreground: activeAccent.replace('#', '') },
          { token: 'string', foreground: isDark ? 'D6B889' : 'A45B32' },
          { token: 'number', foreground: isDark ? 'C3A5E8' : '7950A4' },
        ],
        colors: {
          'editor.background': isDark ? colors.editorDark : colors.editorLight,
          'editor.foreground': isDark ? '#E7EAF2' : '#263244',
          'editorCursor.foreground': activeAccent,
          'editor.selectionBackground': `${activeAccent}35`,
          'editor.inactiveSelectionBackground': `${activeAccent}1C`,
          'editorLineNumber.foreground': isDark ? '#596579' : '#A0A8B6',
          'editorLineNumber.activeForeground': activeAccent,
          'editor.lineHighlightBackground': isDark ? `${activeAccent}12` : `${activeAccent}0C`,
          'editorIndentGuide.background': isDark ? '#2B3445' : '#E5E9F0',
          'editorIndentGuide.activeBackground': `${activeAccent}70`,
          'editorWidget.background': isDark ? (colors.darkSurface ?? '#172033') : '#FFFFFF',
          'editorSuggestWidget.background': isDark ? (colors.darkSurface ?? '#172033') : '#FFFFFF',
          'editorGutter.background': isDark ? colors.editorDark : colors.editorLight,
          ...colors.editorColors?.[mode],
        },
      });
    });
  });
}
