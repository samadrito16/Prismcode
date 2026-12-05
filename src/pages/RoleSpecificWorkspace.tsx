import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import AiAutocompleteStatus from '../components/ai/AiAutocompleteStatus';
import { LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS } from '../lib/localAutocomplete';
import { useEditorPreferences } from '../hooks/useEditorPreferences';
import { useAiInlineAutocomplete } from '../hooks/useAiInlineAutocomplete';

import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Code2,
  Copy,
  Database,
  ExternalLink,
  Eye,
  FileCode,
  FlaskConical,
  Laptop,
  Layers,
  LayoutTemplate,
  Loader2,
  Maximize2,
  MessageSquare,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  Smartphone,
  Tablet,
  Terminal,
  Timer,
  XCircle,
} from 'lucide-react';
import { PRACTICAL_CHALLENGES } from '../data/practical/canonicalChallenges';
import { PracticalChallenge, PracticalFile, TestAssertionResult } from '../types/practicalCoding';
import { bundlePreviewHtml } from '../lib/practical/previewBundler';
import { SqlResults, SqlSchemaExplorer } from '../components/practical/SqlResults';
import type { SqlExecutionReport, SqlTable } from '../services/clientExecution/sqlWasmRunner';
import { executeChallengeTests, runPracticalSql } from '../lib/practical/domTestRunner';
import { useApp } from '../context/AppContext';
import { AiCoachPanel } from '../components/ai/AiCoachPanel';
import { useLivePageContext } from '../hooks/useLivePageContext';

const PRACTICAL_AUTOCOMPLETE_LANGUAGES = ['typescript', 'javascript', 'html', 'css', 'sql', 'python'] as const;

export default function RoleSpecificWorkspace() {
  const { challengeId } = useParams<{ challengeId: string }>();
  const { theme } = useApp();

  const challenge = useMemo(() => {
    return PRACTICAL_CHALLENGES.find(
      (c) => c.slug === challengeId || c.id === challengeId
    );
  }, [challengeId]);

  const [files, setFiles] = useState<PracticalFile[]>(() => {
    if (!challenge) return [];
    return challenge.files.map((f) => ({ ...f }));
  });

  const [activeFileName, setActiveFileName] = useState<string>(() => {
    return challenge?.files[0]?.name || '';
  });

  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [activeDeckTab, setActiveDeckTab] = useState<'preview' | 'tests' | 'editorial' | 'mentor'>(() => {
    return challenge?.track === 'frontend_ui' ? 'preview' : 'tests';
  });
  const [mentorChallengeId, setMentorChallengeId] = useState<string>();

  const [entryFile, setEntryFile] = useState<string>();
  const [fileError, setFileError] = useState('');
  const [sqlReport, setSqlReport] = useState<SqlExecutionReport>();
  const [sqlTables, setSqlTables] = useState<SqlTable[]>([]);
  const [schemaError, setSchemaError] = useState('');
  const runEpoch = useRef(0);
  const [testResults, setTestResults] = useState<TestAssertionResult[]>([]);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const [copiedSolution, setCopiedSolution] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Re-initialize state when challenge changes
  useEffect(() => {
    if (challenge) {
      setFiles(challenge.files.map((f) => ({ ...f })));
      setActiveFileName(challenge.files[0]?.name ?? "");
      setEntryFile(challenge.track === "backend_api" ? challenge.files.find(file => /\.(ts|js)$/.test(file.name))?.name : undefined);
      setFileError("");
      setSqlReport(undefined);
      setIsRunningTests(false);
      runEpoch.current++;
      setTestResults([]);
      setTestError(null);
      setPreviewError(null);
      setActiveDeckTab(challenge.track === 'frontend_ui' ? 'preview' : 'tests');
      setIframeKey((k) => k + 1);
    }
  }, [challenge]);

  useEffect(() => {
    setSqlTables([]);
    setSchemaError('');
    if (challenge?.track !== 'sql_pipeline') return;
    let active = true;
    runPracticalSql(challenge)
      .then(report => { if (active) setSqlTables(report.previews); })
      .catch(error => { if (active) setSchemaError(error.message); });
    return () => { active = false; };
  }, [challenge]);

  // Listen for iframe preview runtime errors
  useEffect(() => {
    const handleMessage = (evt: MessageEvent) => {
      if (iframeRef.current && evt.source === iframeRef.current.contentWindow && evt.origin === 'null'
        && evt.data?.type === 'PREVIEW_CONSOLE_ERROR') {
        setPreviewError(typeof evt.data.message === 'string' ? evt.data.message.slice(0, 800) : 'Script execution error');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const activeFile = useMemo(() => {
    return files.find((f) => f.name === activeFileName) || files[0];
  }, [files, activeFileName]);
  const { preferences } = useEditorPreferences();
  const aiAutocomplete = useAiInlineAutocomplete(PRACTICAL_AUTOCOMPLETE_LANGUAGES, {
    enabled: preferences.aiAutocomplete,
    completionStyle: 'single_line',
    fileName: activeFile?.name,
  });
  useLivePageContext({
    problemId: challenge?.id, title: challenge?.title, code: activeFile?.content,
    result: testResults.length ? `${testResults.filter(test => test.passed).length}/${testResults.length} checks passed` : undefined,
  });

  const editFileName = (rename: boolean) => {
    const current = rename ? activeFile : undefined;
    const allowed = challenge?.track === 'backend_api' ? ['ts', 'js', 'json'] : ['html', 'css', 'js', 'ts'];
    const value = window.prompt(rename ? 'Rename file. Update imports that refer to it.' : 'New file path (' + allowed.join(', ') + ')',
      current?.name ?? '');
    if (value === null || value.trim() === current?.name) return;
    const name = value.trim();
    const extension = name.split('.').pop() ?? '';
    const languages = { ts: 'typescript', js: 'javascript', json: 'json', html: 'html', css: 'css' } as const;
    if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(name) || name.length > 160
      || name.split('/').some(part => part === '.' || part === '..') || !allowed.includes(extension)) {
      setFileError('Provide a relative file path ending in ' + allowed.join(', ') + '.');
      return;
    }
    if (current?.name === entryFile && extension === 'json') {
      setFileError('The test entry file must use .ts or .js.');
      return;
    }
    if (files.some(file => file.name === name)) {
      setFileError('A file with this path already exists.');
      return;
    }
    const next: PracticalFile = { name, language: languages[extension as keyof typeof languages],
      content: current?.content ?? (extension === 'json' ? '{}' : '') };
    setFiles(prev => current ? prev.map(file => file.name === current.name ? next : file) : [...prev, next]);
    if (current && current.name === entryFile) setEntryFile(name);
    setActiveFileName(name);
    setFileError('');
    setTestResults([]);
  };

  const handleCodeChange = (newContent: string | undefined) => {
    if (newContent === undefined) return;
    setFiles((prev) =>
      prev.map((f) => (f.name === activeFileName ? { ...f, content: newContent } : f))
    );
    setPreviewError(null);
  };

  const handleResetCode = () => {
    if (!challenge) return;
    if (window.confirm('Reset all files to their initial template? Any unsaved edits will be discarded.')) {
      setFiles(challenge.files.map((f) => ({ ...f })));
      setTestResults([]);
      setTestError(null);
      setPreviewError(null);
      setIframeKey((k) => k + 1);
    }
  };

  const handleApplySolution = () => {
    if (!challenge) return;
    if (window.confirm('Replace your current code with the canonical reference solution?')) {
      const solMap = new Map(challenge.solutionFiles.map((f) => [f.name, f]));
      // Merge solution files over existing files, preserving non-overwritten template files (HTML/CSS)
      const updated = challenge.files.map((orig) => {
        const sol = solMap.get(orig.name);
        return sol ? { ...sol } : { ...orig };
      });
      // Include any solution files not originally in files
      challenge.solutionFiles.forEach((sol) => {
        if (!updated.some((f) => f.name === sol.name)) {
          updated.push({ ...sol });
        }
      });

      setFiles(updated);
      setActiveFileName(updated[0]?.name ?? "");
      setEntryFile(challenge.track === "backend_api" ? updated[0]?.name : undefined);
      setSqlReport(undefined);
      setTestResults([]);
      setTestError(null);
      setIsRunningTests(false);
      runEpoch.current++;
      setIframeKey((k) => k + 1);
      setActiveDeckTab('tests');
    }
  };

  const handleCopySolution = () => {
    if (!challenge) return;
    const combined = challenge.solutionFiles
      .map((f) => `/* ================= ${f.name} ================= */\n\n${f.content}`)
      .join('\n\n');
    navigator.clipboard.writeText(combined);
    setCopiedSolution(true);
    setTimeout(() => setCopiedSolution(false), 2000);
  };

  const handleRunTests = useCallback(async () => {
    if (!challenge || isRunningTests) return;
    const run = ++runEpoch.current;
    setIsRunningTests(true);
    setSqlReport(undefined);
    setTestError(null);
    setActiveDeckTab('tests');

    try {
      const results = await executeChallengeTests(challenge, files, theme === 'dark' ? 'dark' : 'light', {
        entry: entryFile, onSqlReport: report => { if (runEpoch.current === run) setSqlReport(report); },
      });
      if (runEpoch.current === run) setTestResults(results);
    } catch (err: unknown) {
      if (runEpoch.current === run) setTestError(err instanceof Error ? err.message : String(err));
    } finally {
      if (runEpoch.current === run) setIsRunningTests(false);
    }
  }, [challenge, entryFile, files, isRunningTests, theme]);

  // Keyboard shortcut: Ctrl + Enter to run tests
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRunTests();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleRunTests]);

  const bundledHtml = useMemo(() => {
    if (!challenge || challenge.track !== 'frontend_ui') return '';
    return bundlePreviewHtml(files, theme === 'dark' ? 'dark' : 'light');
  }, [files, challenge, theme]);

  if (!challenge) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center space-y-4">
        <h2 className="text-2xl font-medium text-primary">Challenge Not Found</h2>
        <p className="text-sm text-muted">
          The requested practical challenge "{challengeId}" does not exist in our catalog.
        </p>
        <Link
          to="/role-specific"
          className="btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold"
        >
          <ArrowLeft size={14} />
          <span>Return to Role-Specific Hub</span>
        </Link>
      </div>
    );
  }

  const passedTestsCount = testResults.filter((r) => r.passed).length;
  const totalTestsCount = challenge.testCases.length;
  const allTestsPassed = testResults.length > 0 && passedTestsCount === totalTestsCount;

  return (
    <div className="flex flex-col h-[calc(100vh-56px)] overflow-hidden bg-background">
      {/* Top Action Bar */}
      <div
        className="flex items-center justify-between px-4 py-2.5 border-b shrink-0 text-xs gap-3"
        style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/role-specific"
            className="flex items-center gap-1.5 font-medium text-muted hover:text-primary transition-colors shrink-0"
          >
            <ArrowLeft size={14} strokeWidth={1.5} />
            <span className="hidden sm:inline">Role Specific</span>
          </Link>

          <span className="text-muted opacity-40">/</span>

          <h1 className="font-medium text-sm text-primary truncate min-w-0">
            {challenge.title}
          </h1>

          <span
            className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border"
            style={{
              borderColor: 'var(--ca-border)',
              background: 'var(--ca-surface-muted)',
            }}
          >
            {challenge.track === 'frontend_ui' && <LayoutTemplate size={12} strokeWidth={1.5} className="text-primary" />}
            {challenge.track === 'backend_api' && <Server size={12} strokeWidth={1.5} className="text-emerald-400" />}
            {challenge.track === 'sql_pipeline' && <Database size={12} strokeWidth={1.5} className="text-amber-400" />}
            <span className="text-muted">{challenge.roleTarget}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetCode}
            title="Reset code to starter template"
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border text-muted hover:text-primary hover:border-[var(--ca-border-strong)] transition-colors flex items-center gap-1.5"
            style={{ borderColor: 'var(--ca-border)' }}
          >
            <RotateCcw size={14} strokeWidth={1.5} />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={handleRunTests}
            disabled={isRunningTests}
            className={`px-4 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors ${
              allTestsPassed
                ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
                : 'btn-primary'
            }`}
          >
            {isRunningTests ? (
              <Loader2 size={14} strokeWidth={1.5} className="animate-spin" />
            ) : (
              <Play size={14} strokeWidth={1.5} className="fill-current" />
            )}
            <span>Run Tests</span>
            <span className="hidden md:inline text-xs opacity-75 font-mono">^↵</span>
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
        {/* Left Pane: Challenge Brief, Requirements & Specs */}
        <div
          className="w-full lg:w-[420px] shrink-0 border-r flex flex-col overflow-y-auto"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
        >
          <div className="p-5 space-y-6">
            {/* Header info */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="font-medium text-primary">{challenge.roleTarget}</span>
                <span className="flex items-center gap-1 tabular-nums">
                  <Timer size={14} strokeWidth={1.5} />
                  <span>{challenge.estimatedMinutes} mins</span>
                </span>
              </div>
              <h2 className="text-xl font-medium text-primary tracking-tight">
                {challenge.title}
              </h2>
              <p className="text-xs text-muted leading-relaxed">
                {challenge.description}
              </p>
            </div>

            {/* Requirements Checklist */}
            <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--ca-border)' }}>
              <h3 className="text-xs font-medium text-primary flex items-center gap-1.5">
                <Code2 size={14} strokeWidth={1.5} className="text-muted" />
                <span>Functional requirements</span>
              </h3>
              <ul className="space-y-2.5">
                {challenge.requirements.map((req, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-muted leading-relaxed">
                    <span
                      className="h-5 w-5 rounded-md border flex items-center justify-center shrink-0 text-xs font-medium mt-0.5 text-primary tabular-nums"
                      style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
                    >
                      {idx + 1}
                    </span>
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Design Specs (if any) */}
            {challenge.designSpecs && challenge.designSpecs.length > 0 && (
              <div className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--ca-border)' }}>
                <h3 className="text-xs font-medium text-primary flex items-center gap-1.5">
                  <LayoutTemplate size={14} strokeWidth={1.5} className="text-muted" />
                  <span>Design &amp; UX specifications</span>
                </h3>
                <ul className="space-y-2">
                  {challenge.designSpecs.map((spec, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-muted leading-relaxed">
                      <span className="text-muted mt-0.5">&bull;</span>
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Test Case Criteria */}
            <div className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--ca-border)' }}>
              <h3 className="text-xs font-medium text-primary flex items-center gap-1.5">
                <FlaskConical size={14} strokeWidth={1.5} className="text-muted" />
                <span>Test rubric ({challenge.testCases.length} assertions)</span>
              </h3>
              <div className="space-y-2">
                {challenge.testCases.map((tc) => (
                  <div
                    key={tc.id}
                    className="p-2.5 rounded-lg border text-xs space-y-1 transition-colors"
                    style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
                  >
                    <div className="font-medium text-primary">{tc.title}</div>
                    <div className="text-xs text-muted">{tc.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Area: Top Editor + Bottom Deck */}
        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
          {/* Top Half: Multi-File Monaco Editor */}
          <div className="flex-1 flex flex-col border-b overflow-hidden min-h-[300px]" style={{ borderColor: 'var(--ca-border)' }}>
            {/* File Tab Bar */}
            <div
              className="flex items-center justify-between px-3 py-1.5 border-b shrink-0 text-xs overflow-x-auto"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            >
              <div className="flex items-center gap-1.5">
                {files.map((file) => (
                  <button
                    key={file.name}
                    type="button"
                    onClick={() => setActiveFileName(file.name)}
                    className={`relative px-4 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-2 transition-colors ${
                      activeFileName === file.name
                        ? 'border'
                        : 'text-muted hover:text-primary hover:bg-[var(--ca-surface-muted)]'
                    }`}
                    style={{
                      backgroundColor: activeFileName === file.name ? 'var(--ca-surface-muted)' : undefined,
                      borderColor: activeFileName === file.name ? 'var(--ca-border)' : 'transparent',
                      color: activeFileName === file.name ? 'var(--ca-text)' : undefined,
                    }}
                  >
                    <FileCode size={14} strokeWidth={1.5} className={activeFileName === file.name ? 'text-primary' : 'text-muted'} />
                    <span>{file.name}</span>
                    {activeFileName === file.name && (
                      <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full" style={{ background: 'var(--ca-accent-solid)' }} />
                    )}
                  </button>
                ))}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {challenge.track !== 'sql_pipeline' && <>
                  <button type="button" className="px-2 text-primary" onClick={() => editFileName(false)} disabled={isRunningTests}>New file</button>
                  <button type="button" className="px-2 text-primary" onClick={() => editFileName(true)}
                    disabled={isRunningTests || !activeFile || activeFile.readOnly}>Rename</button>
                </>}
                <span className="text-xs font-mono text-muted">{activeFile?.language}</span>
              </div>
            </div>

            {fileError && <p role="alert" className="px-3 py-1 text-xs text-rose-500">{fileError}</p>}
            {/* Monaco Editor Container */}
            <div className="flex-1 overflow-hidden relative">
              <Editor
                height="100%"
                path={activeFile.name}
                language={activeFile.language}
                value={activeFile.content}
                onChange={handleCodeChange}
                onMount={aiAutocomplete.onMount}
                theme="vs-dark"
                options={{
                  ...LOCAL_AUTOCOMPLETE_EDITOR_OPTIONS,
                  inlineSuggest: aiAutocomplete.inlineSuggest,
                  suggest: aiAutocomplete.suggest,
                  fontSize: 13,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                  automaticLayout: true,
                  tabSize: 2,
                  fontFamily: 'JetBrains Mono, Menlo, Monaco, Consolas, monospace',
                  smoothScrolling: true,
                  cursorBlinking: 'smooth',
                }}
              />
            </div>
          </div>

          {/* Bottom Half: Interactive Deck */}
          <div className="h-[340px] flex flex-col overflow-hidden shrink-0">
            {/* Segmented Deck Header */}
            <div
              className="flex items-center justify-between px-4 py-2 border-b shrink-0 text-xs"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                {challenge.track === 'frontend_ui' && (
                  <button
                    type="button"
                    onClick={() => setActiveDeckTab('preview')}
                    className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors ${
                      activeDeckTab === 'preview'
                        ? ''
                        : 'text-muted hover:text-primary hover:bg-[var(--ca-surface-muted)]'
                    }`}
                    style={{
                      background: activeDeckTab === 'preview' ? 'var(--ca-accent-solid)' : undefined,
                      color: activeDeckTab === 'preview' ? 'var(--ca-accent-text)' : undefined,
                    }}
                  >
                    <Eye size={14} strokeWidth={1.5} />
                    <span>Live Preview</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveDeckTab('tests')}
                  className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors ${
                    activeDeckTab === 'tests'
                      ? ''
                      : 'text-muted hover:text-primary hover:bg-[var(--ca-surface-muted)]'
                  }`}
                  style={{
                    background: activeDeckTab === 'tests' ? 'var(--ca-accent-solid)' : undefined,
                    color: activeDeckTab === 'tests' ? 'var(--ca-accent-text)' : undefined,
                  }}
                >
                  <FlaskConical size={14} strokeWidth={1.5} />
                  <span>Test Results</span>
                  {testResults.length > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-xs font-medium tabular-nums ${
                        allTestsPassed ? 'bg-emerald-400 text-slate-900' : 'bg-rose-400 text-slate-900'
                      }`}
                    >
                      {passedTestsCount}/{totalTestsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveDeckTab('editorial')}
                  className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors ${
                    activeDeckTab === 'editorial'
                      ? ''
                      : 'text-muted hover:text-primary hover:bg-[var(--ca-surface-muted)]'
                  }`}
                  style={{
                    background: activeDeckTab === 'editorial' ? 'var(--ca-accent-solid)' : undefined,
                    color: activeDeckTab === 'editorial' ? 'var(--ca-accent-text)' : undefined,
                  }}
                >
                  <BookOpen size={14} strokeWidth={1.5} />
                  <span>Architectural Solution</span>
                </button>
                <button type="button" onClick={() => { setMentorChallengeId(challenge.id); setActiveDeckTab('mentor'); }}
                  className="px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 text-muted hover:text-primary transition-colors"
                  aria-pressed={activeDeckTab === 'mentor'}
                  style={{
                    background: activeDeckTab === 'mentor' ? 'var(--ca-accent-solid)' : undefined,
                    color: activeDeckTab === 'mentor' ? 'var(--ca-accent-text)' : undefined,
                  }}>
                  <MessageSquare size={14} strokeWidth={1.5} /> AI Mentor
                </button>
              </div>

              {/* Viewport switchers when in Preview tab */}
              {activeDeckTab === 'preview' && challenge.track === 'frontend_ui' && (
                <div className="flex items-center gap-1 border rounded-lg p-1" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
                  <button
                    type="button"
                    onClick={() => setViewportMode('desktop')}
                    title="Desktop (100%)"
                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                      viewportMode === 'desktop' ? '' : 'text-muted hover:text-primary'
                    }`}
                    style={{
                      background: viewportMode === 'desktop' ? 'var(--ca-accent-solid)' : undefined,
                      color: viewportMode === 'desktop' ? 'var(--ca-accent-text)' : undefined,
                    }}
                  >
                    <Laptop size={14} strokeWidth={1.5} />
                    <span className="hidden sm:inline">Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportMode('tablet')}
                    title="Tablet (768px)"
                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                      viewportMode === 'tablet' ? '' : 'text-muted hover:text-primary'
                    }`}
                    style={{
                      background: viewportMode === 'tablet' ? 'var(--ca-accent-solid)' : undefined,
                      color: viewportMode === 'tablet' ? 'var(--ca-accent-text)' : undefined,
                    }}
                  >
                    <Tablet size={14} strokeWidth={1.5} />
                    <span className="hidden sm:inline">Tablet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportMode('mobile')}
                    title="Mobile (375px)"
                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                      viewportMode === 'mobile' ? '' : 'text-muted hover:text-primary'
                    }`}
                    style={{
                      background: viewportMode === 'mobile' ? 'var(--ca-accent-solid)' : undefined,
                      color: viewportMode === 'mobile' ? 'var(--ca-accent-text)' : undefined,
                    }}
                  >
                    <Smartphone size={14} strokeWidth={1.5} />
                    <span className="hidden sm:inline">Mobile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIframeKey((k) => k + 1)}
                    title="Reload Preview"
                    className="p-1 rounded-md text-muted hover:text-primary transition-colors ml-0.5"
                  >
                    <RefreshCw size={14} strokeWidth={1.5} />
                  </button>
                </div>
              )}
            </div>

            {/* Deck Content Panels with Theme Token Background */}
            <div
              className="flex-1 overflow-y-auto p-4 transition-colors"
              style={{ background: 'var(--ca-surface-muted)' }}
            >
              {/* SUBTAB 1: LIVE PREVIEW IFRAME */}
              {challenge.track === 'frontend_ui' && (
                <div className={activeDeckTab === 'preview' ? 'h-full flex flex-col items-center justify-center' : 'hidden'}>
                  {previewError && (
                    <div className="w-full mb-2 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
                      <XCircle size={14} className="shrink-0" />
                      <span className="truncate">{previewError}</span>
                    </div>
                  )}

                  <div
                    className="h-full border rounded-xl overflow-hidden transition-[width] duration-200"
                    style={{
                      borderColor: 'var(--ca-border)',
                      background: 'var(--ca-surface)',
                      width:
                        viewportMode === 'desktop'
                          ? '100%'
                          : viewportMode === 'tablet'
                          ? '768px'
                          : '375px',
                    }}
                  >
                    <iframe
                      key={iframeKey}
                      ref={iframeRef}
                      title="Component Live Preview"
                      sandbox="allow-scripts"
                      srcDoc={bundledHtml}
                      className="w-full h-full border-none"
                    />
                  </div>
                </div>
              )}

              {/* SUBTAB 2: TEST RUNNER ASSERTIONS */}
              {activeDeckTab === 'tests' && (
                <div className="h-full overflow-y-auto space-y-3">
                  {challenge.track === 'sql_pipeline' && <section aria-label="Schema Explorer" className="space-y-2">
                    <h3 className="text-xs font-medium">Schema Explorer</h3>
                    {schemaError ? <p role="alert" className="text-xs text-rose-500">{schemaError}</p>
                      : sqlTables.length ? <SqlSchemaExplorer tables={sqlTables} /> : <p className="text-xs text-muted">Loading tables…</p>}
                    {sqlReport && <SqlResults report={sqlReport} />}
                  </section>}
                  {testError && <p role="alert" className="text-xs text-rose-500">{testError}</p>}
                  {testResults.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                      <FlaskConical size={28} strokeWidth={1.5} className="text-muted opacity-50" />
                      <div className="space-y-1">
                        <h4 className="font-medium text-sm text-primary">No tests executed yet</h4>
                        <p className="text-xs text-muted max-w-sm">
                          Click "Run Tests" or press <kbd className="px-1.5 py-0.5 rounded-sm border text-muted font-mono text-xs" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>Ctrl+Enter</kbd> to evaluate your implementation against the automated test suite.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRunTests}
                        disabled={isRunningTests}
                        className="btn-primary px-4 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5"
                      >
                        <Play size={14} strokeWidth={1.5} className="fill-current" />
                        <span>Run Test Suite</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: 'var(--ca-border)' }}>
                        <div className="flex items-center gap-2">
                          {allTestsPassed ? (
                            <CheckCircle2 size={16} strokeWidth={1.5} className="text-emerald-400" />
                          ) : (
                            <XCircle size={16} strokeWidth={1.5} className="text-rose-400" />
                          )}
                          <span className="font-medium text-sm text-primary">
                            {allTestsPassed
                              ? 'All assertions passed'
                              : `${totalTestsCount - passedTestsCount} assertion(s) failed`}
                          </span>
                        </div>
                        <span className="text-xs font-mono text-muted tabular-nums">
                          {passedTestsCount} / {totalTestsCount} passed
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5">
                        {testResults.map((result) => (
                          <div
                            key={result.testId}
                            className={`p-3 rounded-lg border text-xs space-y-1.5 transition-colors ${
                              result.passed
                                ? 'bg-emerald-500/10 border-emerald-500/30'
                                : 'bg-rose-500/10 border-rose-500/30'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 font-medium">
                                {result.passed ? (
                                  <CheckCircle2 size={14} strokeWidth={1.5} className="text-emerald-400 shrink-0" />
                                ) : (
                                  <XCircle size={14} strokeWidth={1.5} className="text-rose-400 shrink-0" />
                                )}
                                <span className={result.passed ? 'text-emerald-400 dark:text-emerald-300 font-medium' : 'text-rose-400 dark:text-rose-300 font-medium'}>
                                  {result.title}
                                </span>
                              </div>
                              {result.durationMs !== undefined && (
                                <span className="text-xs text-muted font-mono tabular-nums">
                                  {result.durationMs}ms
                                </span>
                              )}
                            </div>

                            {result.error && (
                              <div className="mt-1 p-2 rounded-sm bg-rose-500/10 border border-rose-500/20 text-xs font-mono text-rose-400">
                                {result.error}
                              </div>
                            )}

                            {(result.expected || result.actual) && (
                              <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-1">
                                {result.expected && (
                                  <div className="p-2 rounded-lg border" style={{ background: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}>
                                    <span className="text-muted block font-sans text-xs">Expected:</span>
                                    <span className="text-emerald-400 font-medium">{result.expected}</span>
                                  </div>
                                )}
                                {result.actual && (
                                  <div className="p-2 rounded-lg border" style={{ background: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}>
                                    <span className="text-muted block font-sans text-xs">Actual:</span>
                                    <span className="text-rose-400 font-medium">{result.actual}</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SUBTAB 3: EDITORIAL & REFERENCE SOLUTION */}
              {mentorChallengeId === challenge.id && (
                <div className={activeDeckTab === 'mentor' ? undefined : 'hidden'}>
                  <AiCoachPanel key={challenge.id} problemId={challenge.id} code="" variant="practical"
                  language={activeFile?.language ?? 'javascript'} applyingEditsDisabled={isRunningTests}
                  files={files.filter(file => challenge.files.some(template => template.name === file.name))
                    .map(file => ({ path: file.name, content: file.content }))}
                  failure={[
                    previewError && 'Preview error: ' + previewError,
                    testError && 'Test runner error: ' + testError,
                    ...testResults.filter(result => !result.passed).slice(0, 3).map(result =>
                      [result.title, result.error, result.expected && 'Expected: ' + result.expected,
                        result.actual && 'Actual: ' + result.actual].filter(Boolean).join('\n')),
                  ].filter(Boolean).join('\n')}
                  onApplyEdits={updated => {
                    const byPath = new Map(updated.map(file => [file.path, file.content]));
                    setFiles(current => current.map(file => ({ ...file, content: byPath.get(file.name) ?? file.content })));
                    setPreviewError(null);
                    setTestError(null);
                    setTestResults([]);
                  }} />
                </div>
              )}
              {activeDeckTab === 'editorial' && (
                <div className="h-full overflow-y-auto space-y-5 text-xs text-muted leading-relaxed">
                  <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--ca-border)' }}>
                    <div>
                      <h4 className="font-medium text-sm text-primary">Architectural Guide &amp; Reference Implementation</h4>
                      <p className="text-xs text-muted">Examine the canonical approach and production patterns for this problem.</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopySolution}
                        className="px-2.5 py-1 rounded-lg border text-muted hover:text-primary flex items-center gap-1.5 transition-colors"
                        style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
                      >
                        <Copy size={14} strokeWidth={1.5} />
                        <span>{copiedSolution ? 'Copied' : 'Copy Code'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleApplySolution}
                        className="btn-primary px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors"
                      >
                        <span>Apply to Editor</span>
                      </button>
                    </div>
                  </div>

                  <div className="max-w-none text-xs space-y-4">
                    <div className="whitespace-pre-line font-sans leading-relaxed text-primary">
                      {challenge.editorialMarkdown}
                    </div>

                    <div className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--ca-border)' }}>
                      <h5 className="font-medium text-xs text-primary">Canonical Solution</h5>
                      {challenge.solutionFiles.map((sf) => (
                        <div key={sf.name} className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--ca-border)' }}>
                          <div className="px-4 py-1.5 border-b font-mono text-xs font-medium text-primary flex items-center justify-between" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
                            <span className="flex items-center gap-1.5">
                              <FileCode size={14} strokeWidth={1.5} className="text-primary" />
                              {sf.name}
                            </span>
                            <span className="text-xs text-muted">{sf.language}</span>
                          </div>
                          <pre className="p-4 font-mono text-xs overflow-x-auto m-0" style={{ background: 'var(--ca-surface-muted)', color: 'var(--ca-text)' }}>
                            <code>{sf.content}</code>
                          </pre>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
