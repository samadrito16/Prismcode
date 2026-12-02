import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Flame,
  HelpCircle,
  Info,
  Layers,
  RotateCcw,
  Target,
  Zap,
} from 'lucide-react';
import { CodeLine, MasteryProblem, RecallResult } from '../../types/mastery';

type ViewerMode = 'blueprint' | 'hardest_25' | 'recall';

interface SubgoalBlueprintViewerProps {
  problem: MasteryProblem;
  recallResults: Record<number, RecallResult>;
  onRecordRecall: (lineNumber: number, result: RecallResult) => void;
  typedDrafts?: Record<number, string>;
  onSaveTypedDraft?: (lineNumber: number, draft: string) => void;
  onSwitchToDrill?: () => void;
}

function normalizeCode(str: string): string {
  let s = str.trim().replace(/['"]/g, '"').toLowerCase();
  // Forgiving check for while (cond): vs while cond:
  s = s.replace(/([a-z]+)\s*\((.*)\)\s*:/g, '$1 $2:');
  return s.replace(/\s*([=+\-*/%<>&|^!]=?|:=|==|!=|<=|>=|,|:|\(|\)|\[|\]|\{|\})\s*/g, '$1');
}

interface TypedRecallItemProps {
  line: CodeLine;
  recallStatus?: RecallResult;
  initialDraft?: string;
  onRecordRecall: (lineNumber: number, result: RecallResult) => void;
  onSaveDraft?: (lineNumber: number, draft: string) => void;
  onSelectLine: (lineNumber: number) => void;
}

function TypedRecallItem({
  line,
  recallStatus,
  initialDraft = '',
  onRecordRecall,
  onSaveDraft,
  onSelectLine,
}: TypedRecallItemProps) {
  const [typedValue, setTypedValue] = useState(initialDraft);
  const [isRevealed, setIsRevealed] = useState(Boolean(recallStatus));
  const [attemptFeedback, setAttemptFeedback] = useState<'idle' | 'correct' | 'incorrect'>('idle');

  const cleanExpected = line.code.trim();

  function handleCheck() {
    if (!typedValue.trim()) return;

    const normUser = normalizeCode(typedValue);
    const normExpected = normalizeCode(line.code);

    if (normUser === normExpected) {
      setAttemptFeedback('correct');
      setIsRevealed(true);
      onRecordRecall(line.line_number, 'got_it');
    } else {
      setAttemptFeedback('incorrect');
    }
  }

  function handleReveal() {
    setIsRevealed(true);
    setAttemptFeedback('idle');
    if (!recallStatus) {
      onRecordRecall(line.line_number, 'missed');
    }
  }

  function handleReset() {
    setIsRevealed(false);
    setAttemptFeedback('idle');
    setTypedValue('');
    if (onSaveDraft) onSaveDraft(line.line_number, '');
  }

  // Calculate indentation of actual line for visual alignment
  const leadingSpaces = line.code.length - line.code.trimStart().length;
  const indentPadding = Math.min(leadingSpaces * 8, 48);

  return (
    <div
      onClick={() => onSelectLine(line.line_number)}
      className="p-3 my-2 rounded-lg border space-y-2 transition-colors"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
    >
      {/* Header Prompt & Clue */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono font-medium text-amber-600 dark:text-amber-400 text-xs tabular-nums shrink-0">
            Line #{line.line_number}
          </span>
          <span className="text-muted">&middot;</span>
          <span className="text-secondary text-xs font-sans">
            {line.why_this_line}
          </span>
        </div>

        {recallStatus && (
          <span
            className={`font-mono text-xs font-medium shrink-0 ${
              recallStatus === 'got_it' ? 'text-emerald-500' : 'text-rose-500'
            }`}
          >
            {recallStatus === 'got_it' ? 'Recalled' : 'Missed'}
          </span>
        )}
      </div>

      {/* Main Interactive Stage */}
      {isRevealed ? (
        <div className="space-y-2">
          <div
            className="p-3 rounded-lg font-mono text-xs overflow-x-auto border flex items-center justify-between gap-4 text-primary"
            style={{
              borderColor: recallStatus === 'got_it' ? 'rgba(16, 185, 129, 0.3)' : 'var(--ca-border)',
              background: 'var(--ca-editor-bg)',
            }}
          >
            <code className="whitespace-pre">{line.code}</code>
            <div className="flex items-center gap-2 shrink-0 font-sans" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={handleReset}
                className="text-xs text-muted hover:text-primary transition-colors flex items-center gap-1"
                title="Practice typing again"
              >
                <RotateCcw size={12} strokeWidth={1.5} /> Re-drill
              </button>
            </div>
          </div>

          {line.risk_note && (
            <p className="text-xs text-muted font-sans leading-relaxed">
              <span className="font-medium text-primary">Boundary rule:</span> {line.risk_note}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-2">
            <div className="relative flex-1" style={{ paddingLeft: `${indentPadding}px` }}>
              <input
                type="text"
                value={typedValue}
                onChange={(e) => {
                  setTypedValue(e.target.value);
                  setAttemptFeedback('idle');
                  if (onSaveDraft) onSaveDraft(line.line_number, e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleCheck();
                  }
                }}
                placeholder={`Type boundary logic (e.g. ${cleanExpected.slice(0, 14)}…)`}
                className={`w-full font-mono text-xs px-3 py-2 rounded-lg border text-primary placeholder:text-muted/50 focus:outline-hidden focus:ring-2 transition-colors ${
                  attemptFeedback === 'incorrect'
                    ? 'border-rose-500 focus:ring-rose-500/20'
                    : attemptFeedback === 'correct'
                    ? 'border-emerald-500 focus:ring-emerald-500/20'
                    : 'border-[var(--ca-border)] focus:ring-black/15 dark:focus:ring-white/15'
                }`}
                style={{ background: 'var(--ca-editor-bg)' }}
                autoCapitalize="off"
                autoComplete="off"
                spellCheck="false"
              />
            </div>

            <button
              type="button"
              onClick={handleCheck}
              disabled={!typedValue.trim()}
              className="btn-primary h-8 px-3 text-xs font-medium gap-1 shrink-0 disabled:opacity-40"
            >
              <Check size={14} strokeWidth={1.5} /> Check
            </button>
            <button
              type="button"
              onClick={handleReveal}
              className="btn-secondary py-2 px-2.5 text-xs text-muted hover:text-primary shrink-0"
              title="Peek at the exact line"
            >
              <Eye size={14} strokeWidth={1.5} /> Peek
            </button>
          </div>

          {attemptFeedback === 'incorrect' && (
            <div className="flex items-center justify-between text-xs text-rose-500 font-sans">
              <span>Not quite matching the exact boundary logic. Check variable names or bounds.</span>
              <button
                type="button"
                onClick={handleReveal}
                className="underline hover:text-rose-400 font-medium ml-2"
              >
                Reveal solution
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SubgoalBlueprintViewer({
  problem,
  recallResults,
  onRecordRecall,
  typedDrafts = {},
  onSaveTypedDraft,
  onSwitchToDrill,
}: SubgoalBlueprintViewerProps) {
  const [mode, setMode] = useState<ViewerMode>('blueprint');
  const [selectedLineNumber, setSelectedLineNumber] = useState<number>(1);

  const optimal = problem.optimal_solution;
  const selectedLine = optimal.code_lines.find((l) => l.line_number === selectedLineNumber) || optimal.code_lines[0];
  const highRiskLines = optimal.code_lines.filter((l) => l.is_high_risk);

  return (
    <div
      className="panel-card overflow-hidden border transition-colors"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
    >
      {/* Top Header & Segmented Mode Switcher */}
      <div className="p-5 sm:p-6 border-b flex flex-wrap items-center justify-between gap-4" style={{ borderColor: 'var(--ca-border)' }}>
        <div>
          <h3 className="text-sm font-medium text-primary">
            Solution blueprint
          </h3>
          <p className="text-xs text-muted mt-1">
            Subgoals, critical boundary lines, and line-by-line notes.
          </p>
        </div>

        {/* 3-Mode Segmented Control */}
        <div
          className="flex items-center p-1 rounded-lg border"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
          role="tablist"
          aria-label="Blueprint viewer view modes"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'blueprint'}
            onClick={() => setMode('blueprint')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              mode === 'blueprint'
                ? 'bg-[var(--ca-surface)] text-primary'
                : 'text-muted hover:text-primary'
            }`}
          >
            Blueprint
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'hardest_25'}
            onClick={() => setMode('hardest_25')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              mode === 'hardest_25'
                ? 'bg-[var(--ca-surface)] text-primary'
                : 'text-muted hover:text-primary'
            }`}
          >
            Critical lines
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'recall'}
            onClick={() => setMode('recall')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              mode === 'recall'
                ? 'bg-[var(--ca-surface)] text-primary'
                : 'text-muted hover:text-primary'
            }`}
          >
            Typed recall
          </button>
        </div>
      </div>

      {/* Mode 2 Banner: High Risk Overview */}
      {mode === 'hardest_25' && (
        <div
          className="border-b px-6 py-3 text-xs text-secondary flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
        >
          <span>
            Highlighting {highRiskLines.length} of {optimal.code_lines.length} critical boundary lines.
          </span>
          <span className="font-mono text-xs text-muted tabular-nums">
            {((highRiskLines.length / optimal.code_lines.length) * 100).toFixed(0)}% critical
          </span>
        </div>
      )}

      {/* Mode 3 Banner: Recall Instructions */}
      {mode === 'recall' && (
        <div
          className="border-b px-6 py-3 text-xs text-secondary flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
        >
          <span>
            Type each critical boundary line from memory and press Check.
          </span>
          <span className="font-mono text-xs text-muted tabular-nums">
            {Object.values(recallResults).filter((r) => r === 'got_it').length} / {highRiskLines.length} mastered
          </span>
        </div>
      )}

      {/* Main Studio Viewport (Code blocks + Inspector) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x" style={{ borderColor: 'var(--ca-border)' }}>
        {/* Code Canvas (8 columns) */}
        <div className="lg:col-span-7 xl:col-span-8 p-4 sm:p-6 overflow-x-auto space-y-4">
          {mode === 'recall' && onSwitchToDrill && (
            <div
              className="p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
            >
              <div>
                <span className="text-xs font-medium text-primary block">
                  Prefer a timed drill?
                </span>
                <span className="text-xs text-muted">
                  Practice with fill-in blanks and countdown timer.
                </span>
              </div>
              <button
                type="button"
                onClick={onSwitchToDrill}
                className="btn-secondary h-8 px-3 text-xs font-medium shrink-0 gap-1.5"
              >
                <span>Open Active Drill</span>
                <ArrowRight size={14} strokeWidth={1.5} />
              </button>
            </div>
          )}
          {optimal.subgoals.map((subgoal, sIdx) => {
            const [startLine, endLine] = subgoal.line_range;
            const subgoalLines = optimal.code_lines.filter(
              (l) => l.line_number >= startLine && l.line_number <= endLine
            );

            return (
              <div
                key={sIdx}
                className="rounded-xl border overflow-hidden"
                style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-editor-bg)' }}
              >
                {/* Subgoal Header Bar */}
                <div
                  className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
                  style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted tabular-nums">
                      0{sIdx + 1}
                    </span>
                    <h4 className="text-xs font-medium text-primary">
                      {subgoal.title}
                    </h4>
                  </div>
                  <span className="text-xs text-muted font-sans">
                    {subgoal.explanation}
                  </span>
                </div>

                {/* Code Lines in Subgoal */}
                <div className="divide-y divide-black/5 dark:divide-white/5 font-mono text-xs">
                  {subgoalLines.map((line) => {
                    const isSelected = selectedLineNumber === line.line_number;
                    const isHighRisk = line.is_high_risk;

                    // If in recall mode and high-risk, render the interactive typed drill
                    if (mode === 'recall' && isHighRisk) {
                      return (
                        <TypedRecallItem
                          key={line.line_number}
                          line={line}
                          recallStatus={recallResults[line.line_number]}
                          initialDraft={typedDrafts[line.line_number]}
                          onRecordRecall={onRecordRecall}
                          onSaveDraft={onSaveTypedDraft}
                          onSelectLine={setSelectedLineNumber}
                        />
                      );
                    }

                    // Row styling based on active mode
                    let rowBg = 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]';
                    let textStyle = 'text-primary';

                    if (isSelected && mode === 'blueprint') {
                      rowBg = 'bg-black/[0.05] dark:bg-white/[0.06] font-medium';
                    }

                    if (mode === 'hardest_25') {
                      if (isHighRisk) {
                        rowBg = 'bg-amber-500/[0.07] border-l-2 border-amber-500';
                        textStyle = 'text-primary font-medium';
                      } else {
                        textStyle = 'text-muted opacity-60';
                      }
                    }

                    return (
                      <div
                        key={line.line_number}
                        onClick={() => setSelectedLineNumber(line.line_number)}
                        className={`group cursor-pointer flex flex-col transition-colors ${rowBg}`}
                      >
                        <div className="flex items-center py-2 px-3">
                          <span className="w-8 shrink-0 select-none text-xs text-muted text-right pr-3 font-mono tabular-nums">
                            {line.line_number}
                          </span>

                          <div className="min-w-0 flex-1 pr-3">
                            <span className={`${textStyle} whitespace-pre`}>{line.code}</span>
                          </div>

                          {isHighRisk && (
                            <span className="shrink-0 text-xs font-medium text-amber-600 dark:text-amber-400">
                              Critical
                            </span>
                          )}
                        </div>

                        {mode === 'hardest_25' && isHighRisk && line.risk_note && (
                          <div className="ml-11 mr-4 mb-2 p-2.5 rounded-lg border text-xs text-secondary font-sans leading-relaxed" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}>
                            {line.risk_note}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right-Hand Inspector Panel (4 columns) */}
        <div className="lg:col-span-5 xl:col-span-4 p-5 sm:p-6 space-y-5">
          <div className="border-b pb-3" style={{ borderColor: 'var(--ca-border)' }}>
            <h4 className="text-xs font-medium text-muted">
              Line inspector
            </h4>
          </div>

          {/* Selected Line Card */}
          <div
            className="p-4 rounded-xl border space-y-3"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-medium text-primary tabular-nums">
                Line #{selectedLine.line_number}
              </span>
              {selectedLine.is_high_risk ? (
                <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                  Critical boundary
                </span>
              ) : (
                <span className="text-xs text-muted">Standard line</span>
              )}
            </div>

            <div
              className="p-2.5 rounded-lg border font-mono text-xs overflow-x-auto text-primary"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-editor-bg)' }}
            >
              <code>{selectedLine.code}</code>
            </div>

            <div>
              <p className="text-xs font-medium text-muted mb-1">
                Purpose
              </p>
              <p className="text-xs text-primary leading-relaxed">
                {selectedLine.why_this_line}
              </p>
            </div>

            {selectedLine.risk_note && (
              <div className="pt-3 border-t" style={{ borderColor: 'var(--ca-border)' }}>
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mb-1">
                  Boundary note
                </p>
                <p className="text-xs text-secondary leading-relaxed">
                  {selectedLine.risk_note}
                </p>
              </div>
            )}
          </div>

          {/* Mode 2: Recommended Edge Tests Checklist */}
          {mode === 'hardest_25' && problem.hardest_lines_to_test[0]?.recommended_tests.length > 0 && (
            <div
              className="p-4 rounded-xl border space-y-2.5"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
            >
              <h5 className="text-xs font-medium text-primary">
                Recommended edge tests
              </h5>
              <ul className="space-y-1.5 text-xs text-secondary">
                {problem.hardest_lines_to_test[0].recommended_tests.map((testStr, tIdx) => (
                  <li key={tIdx} className="flex items-start gap-2">
                    <span className="text-muted shrink-0">&bull;</span>
                    <span className="leading-relaxed">{testStr}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Architecture & Invariant Summary */}
      <div
        className="p-5 sm:p-6 border-t flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
      >
        <div className="max-w-2xl">
          <span className="text-xs font-medium text-muted block mb-1">
            Why it works
          </span>
          <p className="text-xs text-secondary leading-relaxed">
            {optimal.why_this_works}
          </p>
        </div>

        <div className="flex items-center gap-6 text-xs tabular-nums">
          <div>
            <span className="text-muted block">Time</span>
            <span className="font-mono font-medium text-primary">{optimal.time_complexity}</span>
          </div>
          <div>
            <span className="text-muted block">Space</span>
            <span className="font-mono font-medium text-primary">{optimal.space_complexity}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
