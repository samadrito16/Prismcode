import React, { useRef, useEffect, useState } from 'react';
import Editor, { DiffEditor } from '@monaco-editor/react';
import AiAutocompleteStatus from '../ai/AiAutocompleteStatus';
import { useEditorPreferences } from '../../hooks/useEditorPreferences';
import { useAiInlineAutocomplete } from '../../hooks/useAiInlineAutocomplete';
import { LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS } from '../../lib/localAutocomplete';
import {
  FileCode2,
  GitCompare,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { PlantedBug, ReviewFile } from '../../types/review';
import { useApp } from '../../context/AppContext';

const REVIEW_AUTOCOMPLETE_LANGUAGES = ['python', 'javascript', 'typescript'] as const;

interface FileDiffViewerProps {
  files: ReviewFile[];
  editedFiles: Record<string, string>;
  activeFilename: string;
  onSelectFile: (filename: string) => void;
  onUpdateFile: (filename: string, nextContent: string) => void;
  onResetFile: (filename: string) => void;
  plantedBugs?: PlantedBug[];
  showBugDecorations?: boolean;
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
}: FileDiffViewerProps) {
  const { theme } = useApp();
  const [viewMode, setViewMode] = useState<'edit' | 'diff'>('edit');
  const editorRef = useRef<any>(null);
  const decorationsRef = useRef<any[]>([]);

  const activeFile = files.find((f) => f.filename === activeFilename) || files[0];
  const currentContent = editedFiles[activeFile.filename] ?? activeFile.content;
  const isModified = currentContent !== activeFile.content;
  const { preferences } = useEditorPreferences();
  const aiAutocomplete = useAiInlineAutocomplete(REVIEW_AUTOCOMPLETE_LANGUAGES, {
    enabled: preferences.aiAutocomplete && viewMode === 'edit',
    completionStyle: 'single_line',
    fileName: activeFile.filename,
  });

  function handleEditorDidMount(editor: any, monaco: any) {
    editorRef.current = editor;
    updateDecorations(editor, monaco);
    aiAutocomplete.onMount(editor, monaco);
  }

  function updateDecorations(editor: any, monaco: any) {
    if (!editor || !monaco) return;

    const newDecorations: any[] = [];

    if (showBugDecorations) {
      const fileBugs = plantedBugs.filter((b) => b.file === activeFile.filename);
      for (const bug of fileBugs) {
        newDecorations.push({
          range: new monaco.Range(bug.line_range[0], 1, bug.line_range[1], 1),
          options: {
            isWholeLine: true,
            className: 'bg-rose-500/15 border-l-2 border-rose-500',
            hoverMessage: { value: `**Root Cause: ${bug.title}**\n\n${bug.explanation}` },
          },
        });
      }
    }

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, newDecorations);
  }

  useEffect(() => {
    if (editorRef.current && (window as any).monaco) {
      updateDecorations(editorRef.current, (window as any).monaco);
    }
  }, [activeFile, showBugDecorations]);

  const monacoLanguage =
    activeFile.language === 'typescript'
      ? 'typescript'
      : activeFile.language === 'javascript'
      ? 'javascript'
      : 'python';

  return (
    <div
      className="panel-card flex flex-col rounded-xl border overflow-hidden"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
    >
      {/* File Tabs & Mode Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 sm:px-4 py-2 bg-black/[0.02] dark:bg-white/[0.02]"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {files.map((file) => {
            const isActive = file.filename === activeFile.filename;
            const fileModified = (editedFiles[file.filename] ?? file.content) !== file.content;

            return (
              <button
                key={file.filename}
                type="button"
                onClick={() => onSelectFile(file.filename)}
                className={`apple-press flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-colors shrink-0 border ${
                  isActive
                    ? 'shadow-xs'
                    : 'border-transparent text-muted hover:text-primary hover:bg-[var(--ca-surface-muted)]'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: 'var(--ca-surface-elevated)',
                        color: 'var(--ca-accent-solid)',
                        borderColor: 'var(--ca-border)',
                      }
                    : undefined
                }
              >
                <FileCode2
                  size={14}
                  strokeWidth={1.5}
                  className={isActive ? '' : 'text-muted'}
                  style={isActive ? { color: 'var(--ca-accent-solid)' } : undefined}
                />
                <span>{file.filename}</span>
                {file.is_primary && (
                  <span
                    className="text-xs px-1.5 py-0.5 rounded-sm font-medium font-sans"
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
                    className="h-2 w-2 rounded-full bg-amber-500"
                    title="Modified from buggy starter"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Edit vs Diff vs Starter toggle */}
          <div
            className="flex items-center p-0.5 rounded-lg border"
            style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface-muted)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              className={`apple-press flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'edit'
                  ? 'text-primary shadow-xs'
                  : 'text-muted hover:text-primary'
              }`}
              style={viewMode === 'edit' ? { backgroundColor: 'var(--ca-surface-elevated)' } : undefined}
            >
              <Pencil size={12} strokeWidth={1.5} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('diff')}
              className={`apple-press flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'diff'
                  ? 'shadow-xs'
                  : 'text-muted hover:text-primary'
              }`}
              style={
                viewMode === 'diff'
                  ? { backgroundColor: 'var(--ca-surface-elevated)', color: 'var(--ca-accent-solid)' }
                  : undefined
              }
            >
              <GitCompare size={12} strokeWidth={1.5} />
              <span>Diff vs Buggy</span>
            </button>
          </div>

          {isModified && (
            <button
              type="button"
              onClick={() => onResetFile(activeFile.filename)}
              title="Revert this file to original buggy code"
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium text-muted hover:text-primary transition-colors"
              style={{ borderColor: 'var(--ca-border)' }}
            >
              <RotateCcw size={12} strokeWidth={1.5} />
              <span className="hidden sm:inline">Reset File</span>
            </button>
          )}
        </div>
      </div>

      {/* Editable Monaco Canvas or Diff View */}
      <div className="relative h-[500px] sm:h-[560px] w-full">
        {viewMode === 'edit' ? (
          <Editor
            key={activeFile.filename}
            height="100%"
            language={monacoLanguage}
            value={currentContent}
            theme={theme === 'dark' ? 'vs-dark' : 'light'}
            onChange={(val) => onUpdateFile(activeFile.filename, val ?? '')}
            options={{
              ...LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS,
              inlineSuggest: aiAutocomplete.inlineSuggest,
              suggest: aiAutocomplete.suggest,
              readOnly: false,
              domReadOnly: false,
              fontSize: 13,
              lineHeight: 22,
              fontFamily: 'JetBrains Mono, Fira Code, monospace',
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              folding: true,
              renderLineHighlight: 'all',
              cursorStyle: 'line',
              lineNumbers: 'on',
              lineDecorationsWidth: 10,
              overviewRulerBorder: false,
              tabSize: monacoLanguage === 'python' ? 4 : 2,
              automaticLayout: true,
            }}
            onMount={handleEditorDidMount}
          />
        ) : (
          <DiffEditor
            key={`diff-${activeFile.filename}`}
            height="100%"
            language={monacoLanguage}
            original={activeFile.content}
            modified={currentContent}
            theme={theme === 'dark' ? 'vs-dark' : 'light'}
            options={{
              readOnly: true,
              inlineSuggest: { enabled: false },
              renderSideBySide: true,
              fontSize: 12,
              lineHeight: 20,
              fontFamily: 'JetBrains Mono, Fira Code, monospace',
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        )}
      </div>

      {/* Editor Bottom Status Bar */}
      <div
        className="flex items-center justify-between px-4 py-2 border-t text-xs font-mono text-muted bg-black/[0.02] dark:bg-white/[0.02]"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        <div className="flex items-center gap-3">
          <span>Active: {activeFile.filename}</span>
          <span className="px-1.5 py-0.5 rounded-sm bg-black/5 dark:bg-white/5 text-xs">
            {activeFile.language}
          </span>
          {isModified ? (
            <span className="text-amber-500 font-medium">Modified</span>
          ) : (
            <span className="text-muted/70">Unmodified buggy starter</span>
          )}
        </div>
        <div className="text-xs font-sans text-muted">
          Press <kbd className="px-1.5 py-0.5 rounded-sm bg-black/10 dark:bg-white/10 font-mono text-xs">Ctrl+Enter</kbd> to verify fix
        </div>
      </div>
    </div>
  );
}
