import React from 'react';
import { Bookmark, Check, ChevronLeft, ChevronRight, Copy, RotateCcw } from 'lucide-react';
import { McqPlacementQuestion } from '../../types/placement';

interface QuestionViewerProps {
  question: McqPlacementQuestion;
  questionNumber: number;
  totalQuestions: number;
  selectedOptionId?: string;
  isMarkedForReview: boolean;
  onSelectOption: (optionId: string) => void;
  onClearResponse: () => void;
  onToggleMarkForReview: () => void;
  onNext: () => void;
  onPrev: () => void;
  isFirst: boolean;
  isLast: boolean;
}

export default function QuestionViewer({
  question,
  questionNumber,
  totalQuestions,
  selectedOptionId,
  isMarkedForReview,
  onSelectOption,
  onClearResponse,
  onToggleMarkForReview,
  onNext,
  onPrev,
  isFirst,
  isLast,
}: QuestionViewerProps) {
  const [copiedCode, setCopiedCode] = React.useState(false);

  const handleCopyCode = () => {
    if (!question.codeSnippet?.code) return;
    navigator.clipboard.writeText(question.codeSnippet.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div
      className="flex flex-col h-full rounded-xl border overflow-hidden"
      style={{
        backgroundColor: 'var(--ca-surface)',
        borderColor: 'var(--ca-border)',
      }}
    >
      {/* Question Header */}
      <div
        className="flex items-center justify-between border-b px-5 py-3"
        style={{
          backgroundColor: 'var(--ca-surface-muted)',
          borderColor: 'var(--ca-border)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <span className="font-display text-sm font-medium text-primary tabular-nums">
            Question {questionNumber} of {totalQuestions}
          </span>
          <span
            className="rounded-md px-2 py-0.5 text-xs font-medium border"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface)',
              color: 'var(--ca-text)',
            }}
          >
            {question.subtopic}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium tabular-nums">
          <span className="text-emerald-500 font-medium">
            +{question.marks} {question.marks === 1 ? 'Mark' : 'Marks'}
          </span>
          {question.negativeMarks > 0 && (
            <span className="text-rose-500 font-medium">
              -{question.negativeMarks} Negative
            </span>
          )}
        </div>
      </div>

      {/* Question Body */}
      <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
        {/* Question Statement */}
        <div className="text-sm font-medium leading-relaxed text-primary whitespace-pre-line">
          {question.question}
        </div>

        {/* Code Snippet (if any) */}
        {question.codeSnippet && (
          <div
            className="relative rounded-xl border overflow-hidden font-mono text-xs"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: '#0d1117',
            }}
          >
            <div
              className="flex items-center justify-between border-b px-4 py-1.5 text-xs text-muted"
              style={{
                borderColor: 'var(--ca-border)',
                backgroundColor: 'rgba(0, 0, 0, 0.4)',
              }}
            >
              <span className="text-xs">{question.codeSnippet.language}</span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex items-center gap-1 hover:text-white transition-colors"
              >
                {copiedCode ? <Check size={12} strokeWidth={1.5} className="text-emerald-400" /> : <Copy size={12} strokeWidth={1.5} />}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-4 text-xs overflow-x-auto leading-relaxed text-zinc-100">
              <code>{question.codeSnippet.code}</code>
            </pre>
          </div>
        )}

        {/* MCQ Options */}
        <div className="mt-4 space-y-2.5">
          <div className="text-xs font-medium text-muted">
            Select an option
          </div>
          <div className="grid gap-2.5">
            {question.options.map((option) => {
              const isSelected = selectedOptionId === option.id;

              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onSelectOption(option.id)}
                  className={`apple-press group flex items-start gap-3 rounded-xl border p-4 text-left text-xs transition-colors ${
                    isSelected
                      ? ''
                      : 'hover:border-[var(--ca-border-strong)] text-primary'
                  }`}
                  style={{
                    backgroundColor: isSelected
                      ? 'color-mix(in srgb, var(--ca-accent-solid) 12%, var(--ca-surface))'
                      : 'var(--ca-surface)',
                    borderColor: isSelected ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
                  }}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-medium transition-colors ${
                      isSelected ? 'btn-primary' : 'border'
                    }`}
                    style={
                      isSelected
                        ? undefined
                        : {
                            borderColor: 'var(--ca-border)',
                            backgroundColor: 'var(--ca-surface-muted)',
                            color: 'var(--ca-text)',
                          }
                    }
                  >
                    {option.id}
                  </span>
                  <span className="flex-1 pt-0.5 leading-relaxed whitespace-pre-line text-primary">
                    {option.text}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3"
        style={{
          backgroundColor: 'var(--ca-surface-muted)',
          borderColor: 'var(--ca-border)',
        }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMarkForReview}
            className={`apple-press inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              isMarkedForReview
                ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                : 'text-muted hover:text-primary'
            }`}
            style={{
              borderColor: isMarkedForReview ? undefined : 'var(--ca-border)',
              backgroundColor: isMarkedForReview ? undefined : 'var(--ca-surface)',
            }}
          >
            <Bookmark size={14} strokeWidth={1.5} className={isMarkedForReview ? 'fill-current' : ''} />
            <span>{isMarkedForReview ? 'Marked for Review' : 'Mark for Review'}</span>
          </button>

          {selectedOptionId && (
            <button
              type="button"
              onClick={onClearResponse}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors"
              style={{
                borderColor: 'var(--ca-border)',
                backgroundColor: 'var(--ca-surface)',
              }}
            >
              <RotateCcw size={12} strokeWidth={1.5} />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isFirst}
            onClick={onPrev}
            className="inline-flex items-center gap-1 rounded-lg border px-4 py-1.5 text-xs font-medium text-muted hover:text-primary disabled:opacity-40 disabled:pointer-events-none transition-colors"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface)',
            }}
          >
            <ChevronLeft size={14} strokeWidth={1.5} />
            <span>Previous</span>
          </button>

          <button
            type="button"
            onClick={onNext}
            className="btn-primary inline-flex items-center gap-1 rounded-lg px-4 py-1.5 text-xs font-medium"
          >
            <span>{isLast ? 'Save & Next Section' : 'Save & Next'}</span>
            <ChevronRight size={14} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
