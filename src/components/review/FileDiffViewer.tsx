import { useEffect, useMemo, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { FileCode2, PanelLeftOpen, RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAiInlineAutocomplete } from '../../hooks/useAiInlineAutocomplete';
import { useEditorPreferences } from '../../hooks/useEditorPreferences';
import { LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS } from '../../lib/localAutocomplete';
import { getEditorThemeName, registerCodewiseEditorThemes } from '../../lib/monacoTheme';
import { PlantedBug, ReviewFile } from '../../types/review';
import AiAutocompleteStatus from '../ai/AiAutocompleteStatus';
import EditorSettingsPopover from '../EditorSettingsPopover';
import { EditorLoadingSkeleton } from '../ui/LoadingSkeleton';
import Tooltip from '../ui/Tooltip';

const REVIEW_AUTOCOMPLETE_LANGUAGES = ['python', 'javascript', 'typescript'] as const;

export interface EditorFocusRequest {
  filename: string;
  line: number;
  nonce: number;
}

interface FileDiffViewerProps {
  files: ReviewFile[];
  editedFiles: Record<string, string>;
  activeFilename: string;
  onSelectFile: (filename: string) => void;
  onUpdateFile: (filename: string, nextContent: string) => void;
  onResetFile: (filename: string) => void;
  plantedBugs?: PlantedBug[];
  showBugDecorations?: boolean;
  focusRequest?: EditorFocusRequest | null;
  leftPaneCollapsed?: boolean;
  onExpandLeftPane?: () => void;
}

function getModifiedLineNumbers(original: string, modified: string): number[] {
  if (original === modified) return [];
  const origLines = original.split(/\r?\n/);
  const modLines = modified.split(/\r?\n/);
  const changed: number[] = [];
  for (let i = 0; i < modLines.length; i++) {
    if (origLines[i] !== modLines[i]) {
      changed.push(i + 1);
    }
  }
  return changed;
}

export default function FileDiffViewer({
  files,
  editedFiles,
  activeFilename,
  onSelectFile,
  onUpdateFile,
  onResetFile,
  plantedBugs = [],
  showBugDecorations = false,
  focusRequest = null,
  leftPaneCollapsed = false,
  onExpandLeftPane,
}: FileDiffViewerProps) {
  const { palette, theme } = useApp();
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const decorationsRef = useRef<string[]>([]);

  const activeFile = files.find((f) => f.filename === activeFilename) || files[0];
  const currentContent = editedFiles[activeFile.filename] ?? activeFile.content;
  const isModified = currentContent !== activeFile.content;

  const {
    preferences,
    updatePreference,
    resetPreferences,
    isDefault,
  } = useEditorPreferences();

  const aiAutocomplete = useAiInlineAutocomplete(REVIEW_AUTOCOMPLETE_LANGUAGES, {
    enabled: preferences.aiAutocomplete,
    completionStyle: 'single_line',
    fileName: activeFile.filename,
  });

  const modifiedLines = useMemo(
    () => getModifiedLineNumbers(activeFile.content, currentContent),
    [activeFile.content, currentContent],
  );

  const monacoLanguage =
    activeFile.language === 'typescript'
      ? 'typescript'
      : activeFile.language === 'javascript'
      ? 'javascript'
      : 'python';

  const editorThemeName = getEditorThemeName(palette, theme);

  function syncDecorations() {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const nextDecorations: any[] = [];

    for (const lineNum of modifiedLines) {
      nextDecorations.push({
        range: new monaco.Range(lineNum, 1, lineNum, 1),
        options: {
          isWholeLine: true,
          className: 'review-modified-line-decoration',
          linesDecorationsClassName: 'review-modified-gutter-decoration',
        },
      });
    }

    if (showBugDecorations) {
      const fileBugs = plantedBugs.filter((b) => b.file === activeFile.filename);
      for (const bug of fileBugs) {
        nextDecorations.push({
          range: new monaco.Range(bug.line_range[0], 1, bug.line_range[1], 1),
          options: {
            isWholeLine: true,
            className: 'review-bug-line-decoration',
            linesDecorationsClassName: 'review-bug-gutter-decoration',
            hoverMessage: { value: `**Root Cause: ${bug.title}**\n\n${bug.explanation}` },
          },
        });
      }
    }

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, nextDecorations);
  }

  useEffect(() => {
    syncDecorations();
  }, [activeFile.filename, modifiedLines, showBugDecorations, plantedBugs]);

  useEffect(() => {
    if (!focusRequest || focusRequest.filename !== activeFile.filename) return;
    const editor = editorRef.current;
    if (!editor) return;
    const targetLine = Math.max(1, focusRequest.line);
    editor.revealLineInCenter?.(targetLine);
    editor.setPosition?.({ lineNumber: targetLine, column: 1 });
    editor.focus?.();
  }, [focusRequest, activeFile.filename]);

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[var(--ca-editor-bg)]">
      {/* Compact Multi-File Header + Editor Controls */}
      <div className="workspace-editor-header gap-2 px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1">
          {leftPaneCollapsed && onExpandLeftPane && (
            <Tooltip content="Show scenario brief" align="start">
              <button
                type="button"
                onClick={onExpandLeftPane}
                className="workspace-icon-button workspace-expand-desktop-only mr-1 shrink-0"
                aria-label="Show scenario brief"
              >
                <PanelLeftOpen size={14} strokeWidth={1.5} />
              </button>
            </Tooltip>
          )}

          {files.map((file) => {
            const isActive = file.filename === activeFile.filename;
            const fileModified = (editedFiles[file.filename] ?? file.content) !== file.content;

            return (
              <button
                key={file.filename}
                type="button"
                onClick={() => onSelectFile(file.filename)}
                className={`review-file-tab ${isActive ? 'review-file-tab-active' : ''}`}
              >
                <FileCode2
                  size={13}
                  strokeWidth={1.5}
                  className={isActive ? '' : 'text-muted'}
                  style={isActive ? { color: 'var(--ca-accent-solid)' } : undefined}
                />
                <span className="truncate max-w-[180px]">{file.filename}</span>
                {file.is_primary && (
                  <span
                    className="rounded px-1.5 py-0.5 font-sans text-[11px] font-medium leading-none"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 12%, transparent)',
                      color: 'var(--ca-accent-solid)',
                    }}
                  >
                    Primary
                  </span>
                )}
                {fileModified && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-amber-500"
                    title="Modified from buggy starter"
                    aria-label="Modified file"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isModified && (
            <button
              type="button"
              onClick={() => onResetFile(activeFile.filename)}
              title={`Revert ${activeFile.filename} to starter code`}
              className="workspace-reset-button"
            >
              <RotateCcw size={12} strokeWidth={1.5} />
              <span className="hidden sm:inline">Reset file</span>
            </button>
          )}

          <AiAutocompleteStatus
            status={aiAutocomplete.status}
            configured={aiAutocomplete.configured}
            enabled={aiAutocomplete.enabled}
          />

          <EditorSettingsPopover
            preferences={preferences}
            updatePreference={updatePreference}
            resetPreferences={resetPreferences}
            isDefault={isDefault}
          />
        </div>
      </div>

      {/* Single Full-Height Monaco Editor */}
      <div className="workspace-editor-stage relative flex-1 min-h-0 w-full" data-lenis-prevent>
        <Editor
          key={activeFile.filename}
          height="100%"
          path={activeFile.filename}
          language={monacoLanguage}
          value={currentContent}
          loading={<EditorLoadingSkeleton />}
          beforeMount={registerCodewiseEditorThemes}
          theme={editorThemeName}
          onChange={(val) => onUpdateFile(activeFile.filename, val ?? '')}
          onMount={(editor, monaco) => {
            editorRef.current = editor;
            monacoRef.current = monaco;
            syncDecorations();
            aiAutocomplete.onMount(editor, monaco);
            if (focusRequest && focusRequest.filename === activeFile.filename) {
              const targetLine = Math.max(1, focusRequest.line);
              editor.revealLineInCenter?.(targetLine);
              editor.setPosition?.({ lineNumber: targetLine, column: 1 });
            }
          }}
          options={{
            ...LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS,
            inlineSuggest: aiAutocomplete.inlineSuggest,
            suggest: aiAutocomplete.suggest,
            readOnly: false,
            domReadOnly: false,
            fontSize: preferences.fontSize,
            lineHeight: Math.round(preferences.fontSize * 1.6),
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
            fontLigatures: true,
            minimap: { enabled: preferences.minimap },
            scrollBeyondLastLine: false,
            scrollbar: { alwaysConsumeMouseWheel: false },
            folding: true,
            glyphMargin: true,
            renderLineHighlight: 'all',
            cursorStyle: 'line',
            smoothScrolling: true,
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            bracketPairColorization: { enabled: true },
            lineNumbers: preferences.lineNumbers,
            lineNumbersMinChars: 3,
            wordWrap: preferences.wordWrap,
            overviewRulerBorder: false,
            padding: { top: 14, bottom: 14 },
            tabSize: monacoLanguage === 'python' && preferences.tabSize === 2 ? 4 : preferences.tabSize,
            automaticLayout: true,
          }}
        />
      </div>
    </div>
  );
}
