import React, { useState, useMemo } from 'react';
import { AiCoachDisclosure } from '../../ai/FocusedAiCoach';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Code2,
  Cpu,
  Database,
  Filter,
  Globe,
  Layers,
  Search,
  Terminal,
  XCircle,
  Zap,
} from 'lucide-react';
import { CS_QUESTION_BANK } from '../../../data/placement/questions/csQuestions';
import { QuestionSubject } from '../../../types/placement';

export default function CsFundamentalsTab() {
  const [selectedSubject, setSelectedSubject] = useState<QuestionSubject | 'all'>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [revealedSolutions, setRevealedSolutions] = useState<Record<string, boolean>>({});

  const filteredQuestions = useMemo(() => {
    return CS_QUESTION_BANK.filter((q) => {
      if (selectedSubject !== 'all' && q.subject !== selectedSubject) return false;
      if (selectedDifficulty !== 'all' && q.difficulty !== selectedDifficulty) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesQ = q.question.toLowerCase().includes(query);
        const matchesSub = q.subtopic.toLowerCase().includes(query);
        const matchesCode = q.codeSnippet?.code.toLowerCase().includes(query) ?? false;
        return matchesQ || matchesSub || matchesCode;
      }
      return true;
    });
  }, [selectedSubject, selectedDifficulty, searchQuery]);

  const handleSelectOption = (questionId: string, optionId: string) => {
    setUserAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    setRevealedSolutions((prev) => ({ ...prev, [questionId]: true }));
  };

  const toggleSolution = (questionId: string) => {
    setRevealedSolutions((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Info */}
      <div
        className="rounded-xl border p-5"
        style={{
          borderColor: 'var(--ca-border)',
          backgroundColor: 'var(--ca-surface)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-500 border border-emerald-500/20">
              <Cpu size={14} strokeWidth={1.5} />
              <span>Core CS Engineering Curriculum</span>
            </div>
            <h2 className="mt-2 text-lg sm:text-xl font-medium text-primary">
              Operating Systems, DBMS, Networks &amp; OOPs
            </h2>
            <p className="mt-1 text-xs text-muted max-w-2xl">
              Technical elimination questions asked across TCS Digital, Infosys InfyTQ, Cognizant GenC, and Persistent covering vtables, deadlocks, CIDR subnetting, and ACID isolation.
            </p>
          </div>

          <div
            className="flex items-center gap-4 rounded-xl border p-3 text-center self-start sm:self-auto tabular-nums"
            style={{
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface-muted)',
            }}
          >
            <div>
              <div className="text-xs text-muted font-medium">Total drills</div>
              <div className="text-xl font-medium text-primary">
                {CS_QUESTION_BANK.length}
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-neutral-800" />
            <div>
              <div className="text-xs text-muted font-medium">Answered</div>
              <div className="text-xl font-medium text-indigo-400">
                {Object.keys(userAnswers).length}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Subject Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: 'All Subjects', icon: Layers },
            { id: 'cs_oops', label: 'OOPs (C++ / Java)', icon: Code2 },
            { id: 'cs_os', label: 'Operating Systems', icon: Cpu },
            { id: 'cs_dbms', label: 'DBMS & ACID', icon: Database },
            { id: 'cs_networks', label: 'Computer Networks', icon: Globe },
            { id: 'cs_pseudocode', label: 'Pseudocode Tracing', icon: Terminal },
          ].map((subj) => {
            const Icon = subj.icon;
            const isSelected = selectedSubject === subj.id;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => setSelectedSubject(subj.id as any)}
                style={{
                  backgroundColor: isSelected ? 'var(--ca-surface-muted)' : 'var(--ca-surface)',
                  borderColor: isSelected ? 'var(--ca-accent, #3b82f6)' : 'var(--ca-border)',
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-medium whitespace-nowrap transition-colors ${
                  isSelected ? 'text-primary' : 'text-muted hover:text-primary'
                }`}
              >
                <Icon size={14} strokeWidth={1.5} />
                <span>{subj.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search size={14} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            placeholder="Search topic or code snippet..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border pl-8 pr-3 py-1.5 text-xs text-primary placeholder:text-muted focus:outline-hidden focus:border-indigo-500 transition-colors"
            style={{
              backgroundColor: 'var(--ca-surface)',
              borderColor: 'var(--ca-border)',
            }}
          />
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-4">
        {filteredQuestions.map((q, qIdx) => {
          const userAnswer = userAnswers[q.id];
          const isRevealed = revealedSolutions[q.id];
          const isCorrect = userAnswer === q.correctOptionId;

          return (
            <div
              key={q.id}
              className="rounded-xl border p-5 transition-colors space-y-4"
              style={{
                backgroundColor: 'var(--ca-surface)',
                borderColor: 'var(--ca-border)',
              }}
            >
              {/* Question Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--ca-border)' }}>
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-md text-xs font-medium tabular-nums"
                    style={{
                      backgroundColor: 'var(--ca-surface-muted)',
                      color: 'var(--ca-text)',
                    }}
                  >
                    {qIdx + 1}
                  </span>
                  <span className="text-xs font-medium text-primary">
                    {q.subtopic}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                      q.difficulty === 'Easy'
                        ? 'text-emerald-500 bg-emerald-500/10'
                        : q.difficulty === 'Medium'
                        ? 'text-amber-500 bg-amber-500/10'
                        : 'text-rose-500 bg-rose-500/10'
                    }`}
                  >
                    {q.difficulty}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-muted tabular-nums">
                  <span>+{q.marks} Marks</span>
                  {userAnswer && (
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        isCorrect ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {isCorrect ? <CheckCircle2 size={14} strokeWidth={1.5} /> : <XCircle size={14} strokeWidth={1.5} />}
                      {isCorrect ? 'Correct' : 'Incorrect'}
                    </span>
                  )}
                </div>
              </div>

              {/* Prompt */}
              <div className="text-xs sm:text-sm font-medium text-primary leading-relaxed whitespace-pre-line">
                {q.question}
              </div>

              {/* Code Snippet if present */}
              {q.codeSnippet && (
                <div
                  className="rounded-xl border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--ca-canvas)',
                    borderColor: 'var(--ca-border)',
                  }}
                >
                  <div
                    className="border-b px-4 py-1.5 text-xs font-mono text-muted flex items-center justify-between"
                    style={{
                      backgroundColor: 'var(--ca-surface-muted)',
                      borderColor: 'var(--ca-border)',
                    }}
                  >
                    <span>{q.codeSnippet.language} program</span>
                    <span>TCS / Infosys elimination format</span>
                  </div>
                  <pre className="p-4 font-mono text-xs overflow-x-auto text-primary leading-relaxed">
                    <code>{q.codeSnippet.code}</code>
                  </pre>
                </div>
              )}

              <AiCoachDisclosure label="Explain step-by-step" mode="placement_practice" title="CS Fundamentals Coach"
                  logs={JSON.stringify({ question: q.question, options: q.options, selectedOption: userAnswer })}
                  actions={[{ label: 'Get explanation', prompt: 'Walk through this computer science practice question step by step and explain the reasoning.' }]} />

              {/* Options Grid */}
              <div className="grid gap-2 sm:grid-cols-2">
                {q.options.map((opt) => {
                  const isSelected = userAnswer === opt.id;
                  const isThisCorrect = opt.id === q.correctOptionId;
                  let borderStyle = 'var(--ca-border)';
                  let bgStyle = 'var(--ca-surface-muted)';

                  if (userAnswer) {
                    if (isThisCorrect) {
                      borderStyle = 'rgba(16, 185, 129, 0.6)';
                      bgStyle = 'rgba(16, 185, 129, 0.12)';
                    } else if (isSelected && !isThisCorrect) {
                      borderStyle = 'rgba(239, 68, 68, 0.6)';
                      bgStyle = 'rgba(239, 68, 68, 0.12)';
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(q.id, opt.id)}
                      className="flex items-start gap-2.5 rounded-xl border p-3 text-left text-xs transition-colors hover:opacity-90 font-mono"
                      style={{
                        borderColor: borderStyle,
                        backgroundColor: bgStyle,
                      }}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-medium text-xs ${
                          isThisCorrect && userAnswer
                            ? 'bg-emerald-600 text-white'
                            : isSelected && !isThisCorrect
                            ? 'bg-rose-600 text-white'
                            : 'bg-neutral-500/20 text-muted'
                        }`}
                      >
                        {opt.id}
                      </span>
                      <span className="flex-1 text-primary whitespace-pre-line leading-relaxed">{opt.text}</span>
                    </button>
                  );
                })}
              </div>

              {/* Toggle Solution */}
              <div className="border-t pt-3 flex items-center justify-between" style={{ borderColor: 'var(--ca-border)' }}>
                <button
                  type="button"
                  onClick={() => toggleSolution(q.id)}
                  className="flex items-center gap-1.5 text-xs font-medium text-blue-500 hover:text-blue-400 transition-colors"
                >
                  <BookOpen size={14} strokeWidth={1.5} />
                  <span>{isRevealed ? 'Hide Architectural Solution' : 'View Architecture & Trace Solution'}</span>
                  <ChevronDown size={14} strokeWidth={1.5} className={`transition-transform ${isRevealed ? 'rotate-180' : ''}`} />
                </button>

                {userAnswer && !isRevealed && (
                  <span className="text-xs text-muted">
                    Correct Option: <span className="font-medium text-emerald-500">{q.correctOptionId}</span>
                  </span>
                )}
              </div>

              {/* Solution Card */}
              {isRevealed && (
                <div
                  className="rounded-xl border p-4 space-y-3 text-xs"
                  style={{
                    backgroundColor: 'var(--ca-surface-muted)',
                    borderColor: 'var(--ca-border)',
                  }}
                >
                  <div className="flex items-center gap-1.5 font-medium text-primary">
                    <Zap size={14} strokeWidth={1.5} className="text-amber-500" />
                    <span>Technical Principle &amp; Step-by-Step Resolution</span>
                  </div>
                  <p className="text-muted leading-relaxed">{q.explanation.summary}</p>
                  <ul className="list-disc pl-4 space-y-1 text-muted leading-relaxed">
                    {q.explanation.steps.map((st, i) => (
                      <li key={i}>{st}</li>
                    ))}
                  </ul>

                  {q.explanation.formulaOrShortcut && (
                    <div
                      className="mt-2 rounded-lg p-2.5 font-mono text-xs text-primary border"
                      style={{
                        backgroundColor: 'var(--ca-surface)',
                        borderColor: 'var(--ca-border)',
                      }}
                    >
                      <span className="font-medium text-emerald-500">Key Takeaway: </span>
                      {q.explanation.formulaOrShortcut}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
