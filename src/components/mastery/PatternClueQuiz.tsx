import React, { useState, useMemo } from 'react';
import { CheckCircle2, XCircle, Eye } from 'lucide-react';
import { MasteryProblem, PatternId } from '../../types/mastery';
import { PATTERN_CONFIG } from '../../lib/mastery/catalog';

interface PatternClueQuizProps {
  problem: MasteryProblem;
  isDiagnosed: boolean;
  selectedPattern: string | null;
  onDiagnose: (pattern: string) => void;
  onReveal: () => void;
}

export default function PatternClueQuiz({
  problem,
  isDiagnosed,
  selectedPattern,
  onDiagnose,
  onReveal,
}: PatternClueQuizProps) {
  const [selected, setSelected] = useState<PatternId | null>((selectedPattern as PatternId) || null);
  const [feedback, setFeedback] = useState<'correct' | 'incorrect' | null>(
    isDiagnosed ? (selectedPattern === problem.pattern ? 'correct' : null) : null
  );

  const options = useMemo(() => {
    // Preserve deterministic order or problem's options
    return problem.pattern_diagnosis_options;
  }, [problem.id]);

  function handleSelect(option: PatternId) {
    if (isDiagnosed && feedback === 'correct') return;
    setSelected(option);

    if (option === problem.pattern) {
      setFeedback('correct');
      onDiagnose(option);
    } else {
      setFeedback('incorrect');
    }
  }

  const isUnlocked = isDiagnosed || feedback === 'correct';

  return (
    <div
      className="panel-card p-6 border transition-colors"
      style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--ca-border)' }}>
        <div>
          <h3 className="text-sm font-medium text-primary">
            Identify the pattern
          </h3>
          <p className="text-xs text-muted mt-1">
            Match the problem constraints to its core algorithmic pattern to unlock analysis and blueprint.
          </p>
        </div>

        {!isUnlocked && (
          <button
            type="button"
            onClick={onReveal}
            className="text-xs text-muted hover:text-primary transition-colors flex items-center gap-1.5 font-medium"
          >
            <Eye size={14} strokeWidth={1.5} />
            Reveal pattern
          </button>
        )}
      </div>

      {/* Interactive Multiple Choice Question */}
      <div className="mt-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {options.map((opt) => {
            const config = PATTERN_CONFIG[opt];
            const isChosen = selected === opt;
            const isCorrect = opt === problem.pattern;

            let btnStyle = 'border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-primary hover:border-current/25';
            if (isUnlocked && isCorrect) {
              btnStyle = 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
            } else if (isChosen && feedback === 'incorrect') {
              btnStyle = 'border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400';
            }

            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleSelect(opt)}
                disabled={isUnlocked}
                className={`flex items-center justify-between p-4 rounded-xl border text-left text-sm transition-colors ${btnStyle}`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium">{config.name}</div>
                  <div className="text-xs text-muted mt-1 leading-relaxed">{config.tagline}</div>
                </div>
                {isUnlocked && isCorrect ? (
                  <CheckCircle2 size={16} strokeWidth={1.5} className="text-emerald-500 shrink-0 ml-3" />
                ) : isChosen && feedback === 'incorrect' ? (
                  <XCircle size={16} strokeWidth={1.5} className="text-rose-500 shrink-0 ml-3" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Feedback Alert */}
        {feedback === 'incorrect' && !isUnlocked && (
          <div className="mt-4 p-3 rounded-lg border border-rose-500/20 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-3">
            <span>
              Not quite. Check whether the structure is contiguous, sorted, or needs optimal substructure.
            </span>
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setFeedback(null);
              }}
              className="font-medium underline shrink-0"
            >
              Reset
            </button>
          </div>
        )}

        {isUnlocked && (
          <div className="mt-4 p-4 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] text-xs space-y-1">
            <div className="font-medium text-emerald-600 dark:text-emerald-400">
              {PATTERN_CONFIG[problem.pattern].name}
            </div>
            <p className="text-secondary leading-relaxed">
              {PATTERN_CONFIG[problem.pattern].description}
            </p>
          </div>
        )}
      </div>

      {/* Clues & Trigger Words Revealed */}
      {isUnlocked && (
        <div className="mt-4 pt-4 border-t space-y-4" style={{ borderColor: 'var(--ca-border)' }}>
          <div>
            <h4 className="text-xs font-medium text-muted mb-2">
              Trigger clues
            </h4>
            <div className="flex flex-wrap gap-2">
              {problem.trigger_words.map((tw, idx) => (
                <span
                  key={idx}
                  className="font-mono text-xs text-primary px-2 py-1 rounded-md border"
                  style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
                >
                  &ldquo;{tw}&rdquo;
                </span>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-medium text-muted mb-2">
              Invariants
            </h4>
            <ul className="space-y-1.5 text-xs text-secondary">
              {problem.pattern_clues.map((clue, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-muted shrink-0 select-none">&bull;</span>
                  <span className="leading-relaxed">{clue}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
