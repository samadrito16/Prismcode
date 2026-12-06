import React, { useEffect, useState, useMemo } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  GraduationCap,
  Heart,
  HelpCircle,
  Info,
  Lightbulb,
  Lock,
  Plus,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { ProblemEditorial, ResourceStatus } from '../services';
import type { PeerSolution, Problem } from '../types';
import {
  getStoredPeerSolutions,
  togglePeerSolutionUpvote,
} from '../lib/peerSolutionStorage';
import ShareSolutionModal from './ShareSolutionModal';
import IntuitionWalkthrough from './IntuitionWalkthrough';
import ErrorAlert from './ui/ErrorAlert';
import { CardSkeleton } from './ui/LoadingSkeleton';

interface SolutionsPanelProps {
  problem: Problem;
  editorial: ProblemEditorial | null;
  status?: ResourceStatus;
  error?: string | null;
  onRetry?: () => void;
  onBackToDescription: () => void;
  currentCode?: string;
  currentLanguage?: string;
}

export default function SolutionsPanel({
  problem,
  editorial,
  status = 'ready',
  error = null,
  onRetry,
  onBackToDescription,
  currentCode = '',
  currentLanguage = 'python',
}: SolutionsPanelProps) {
  const [activeSubTab, setActiveSubTab] = useState<'editorial' | 'peer'>('peer');
  const [peerSolutions, setPeerSolutions] = useState<PeerSolution[]>(() =>
    getStoredPeerSolutions(problem.id)
  );
  const [selectedLanguageFilter, setSelectedLanguageFilter] = useState<string>('all');
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
  const [showEditorialCode, setShowEditorialCode] = useState(false);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Sync peer solutions when problem changes
  useEffect(() => {
    setPeerSolutions(getStoredPeerSolutions(problem.id));
    setRevealedHints({});
    setShowEditorialCode(false);
  }, [problem.id]);

  const handleUpvote = (solutionId: string) => {
    const res = togglePeerSolutionUpvote(problem.id, solutionId);
    setPeerSolutions((prev) =>
      prev.map((sol) =>
        sol.id === solutionId
          ? { ...sol, upvotes: res.upvotes, hasUpvoted: res.hasUpvoted }
          : sol
      )
    );
  };

  const handleSolutionPublished = (newSol: PeerSolution) => {
    setPeerSolutions((prev) => [newSol, ...prev]);
  };

  const handleCopyCode = (id: string, codeText: string) => {
    navigator.clipboard.writeText(codeText);
    setCopiedCodeId(id);
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  const filteredPeerSolutions = useMemo(() => {
    if (selectedLanguageFilter === 'all') return peerSolutions;
    return peerSolutions.filter(
      (s) => s.language.toLowerCase() === selectedLanguageFilter.toLowerCase()
    );
  }, [peerSolutions, selectedLanguageFilter]);

  function toggleHint(index: number) {
    setRevealedHints((current) => ({ ...current, [index]: !current[index] }));
  }

  return (
    <div className="space-y-4">
      {/* Top Segmented SubTab Switcher: Peer Solutions vs Official Editorial */}
      <div
        className="flex items-center justify-between border-b pb-2"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--ca-surface-muted)] text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveSubTab('peer')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
              activeSubTab === 'peer'
                ? 'bg-[var(--ca-surface)] text-primary'
                : 'text-muted hover:text-primary'
            }`}
          >
            <Users size={14} strokeWidth={1.5} />
            <span>Peer solutions</span>
            <span className="font-mono text-xs text-muted tabular-nums">
              {peerSolutions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('editorial')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
              activeSubTab === 'editorial'
                ? 'bg-[var(--ca-surface)] text-primary'
                : 'text-muted hover:text-primary'
            }`}
          >
            <BookOpen size={14} strokeWidth={1.5} />
            <span>Official editorial</span>
          </button>
        </div>

        {activeSubTab === 'peer' && (
          <button
            type="button"
            onClick={() => setIsShareModalOpen(true)}
            className="btn-primary py-1.5 px-3 text-xs"
          >
            <Plus size={14} strokeWidth={1.5} />
            <span>Share solution</span>
          </button>
        )}
      </div>

      {/* ======================================================== */}
      {/* SUBTAB 1: PEER SOLUTIONS (EXPLAIN IN YOUR OWN WORDS)      */}
      {/* ======================================================== */}
      {activeSubTab === 'peer' && (
        <div className="space-y-4">
          {/* Quality Philosophy Banner */}
          <div
            className="flex items-center justify-between gap-3 p-3 rounded-2xl border text-xs"
            style={{
              borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 20%, var(--ca-border))',
              backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 6%, var(--ca-surface))',
            }}
          >
            <div className="flex items-center gap-2">
              <Lightbulb size={16} strokeWidth={1.5} className="text-muted shrink-0" />
              <p className="text-xs text-muted leading-relaxed">
                Every peer solution requires an <strong className="font-medium text-primary">"Explain It In Your Own Words"</strong> intuition note so you understand the logic, not just the code.
              </p>
            </div>

            {/* Language filter pills */}
            <div className="flex items-center gap-1 text-xs shrink-0">
              {['all', 'python', 'cpp', 'javascript'].map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setSelectedLanguageFilter(lang)}
                  className={`px-2 py-0.5 rounded-md font-medium capitalize transition-colors ${
                    selectedLanguageFilter === lang
                      ? 'bg-[var(--ca-accent-solid)] text-[var(--ca-accent-text)]'
                      : 'text-muted hover:text-primary bg-[var(--ca-surface-muted)]'
                  }`}
                >
                  {lang === 'all' ? 'All' : lang === 'cpp' ? 'C++' : lang}
                </button>
              ))}
            </div>
          </div>

          {/* Solutions Feed */}
          {filteredPeerSolutions.length === 0 ? (
            <div
              className="rounded-2xl border p-8 text-center space-y-3"
              style={{
                borderColor: 'var(--ca-border)',
                backgroundColor: 'var(--ca-surface)',
              }}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-secondary mx-auto">
                <Users size={20} strokeWidth={1.5} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-primary">No peer solutions yet</h3>
                <p className="text-xs text-muted max-w-sm mx-auto">
                  Be the first to share your solution with an intuition breakdown for other coders
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsShareModalOpen(true)}
                className="btn-primary text-xs"
              >
                <Plus size={14} />
                <span>Share My Solution</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredPeerSolutions.map((sol) => (
                <div
                  key={sol.id}
                  className="rounded-xl border p-4 sm:p-5 space-y-4 transition-colors"
                  style={{
                    backgroundColor: 'var(--ca-surface)',
                    borderColor: 'var(--ca-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="avatar-small flex items-center justify-center text-xs font-medium text-primary">
                        {sol.authorName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-primary truncate">
                            {sol.authorName}
                          </span>
                          {sol.authorCollege && (
                            <span className="tag-pill gap-1">
                              <GraduationCap size={12} strokeWidth={1.5} />
                              <span className="truncate">{sol.authorCollege}</span>
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-muted">{sol.authorHandle}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUpvote(sol.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                        sol.hasUpvoted
                          ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                          : 'text-muted hover:text-primary bg-[var(--ca-surface-muted)] border-[var(--ca-border)]'
                      }`}
                    >
                      <Heart
                        size={14}
                        strokeWidth={1.5}
                        className={sol.hasUpvoted ? 'fill-rose-500 text-rose-500' : ''}
                      />
                      <span className="tabular-nums font-mono">{sol.upvotes}</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-sm font-medium text-primary">{sol.title}</h4>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                      <span className="tag-pill">Time: {sol.timeComplexity}</span>
                      <span className="tag-pill">Space: {sol.spaceComplexity}</span>
                      <span className="tag-pill">{sol.language}</span>
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-4 space-y-1.5"
                    style={{
                      backgroundColor: 'var(--ca-surface-muted)',
                      borderColor: 'var(--ca-border)',
                    }}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                      <Lightbulb size={14} strokeWidth={1.5} className="text-muted" />
                      <span>In author&apos;s own words</span>
                    </div>
                    <p className="text-xs text-secondary leading-5 whitespace-pre-line">
                      {sol.intuitionNote}
                    </p>
                  </div>

                  <div className="relative rounded-xl border overflow-hidden font-mono text-xs" style={{ borderColor: 'var(--ca-border)' }}>
                    <div
                      className="flex items-center justify-between px-3 py-1.5 border-b text-xs font-medium text-muted"
                      style={{
                        backgroundColor: 'var(--ca-surface-muted)',
                        borderColor: 'var(--ca-border)',
                      }}
                    >
                      <span>{sol.language} implementation</span>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(sol.id, sol.code)}
                        className="inline-flex items-center gap-1 hover:text-primary transition-colors"
                      >
                        {copiedCodeId === sol.id ? (
                          <>
                            <Check size={12} strokeWidth={1.5} className="text-emerald-500" />
                            <span className="text-emerald-500">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} strokeWidth={1.5} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    <pre
                      className="p-4 overflow-x-auto text-xs leading-6 text-primary"
                      style={{ backgroundColor: 'var(--ca-surface)' }}
                    >
                      <code>{sol.code}</code>
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'editorial' && (
        <div className="space-y-5">
          {status === 'loading' && <CardSkeleton rows={4} />}

          {status === 'error' && error && (
            error.toLowerCase().includes('plan') ||
            error.toLowerCase().includes('pro') ||
            error.toLowerCase().includes('premium') ||
            error.toLowerCase().includes('upgrade') ||
            error.toLowerCase().includes('unauthorized') ||
            error.toLowerCase().includes('exclusive') ? (
              <div
                className="workspace-tab-empty-card p-6 space-y-4 border rounded-2xl"
                style={{ borderColor: 'var(--ca-border)' }}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border text-muted mx-auto" style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}>
                  <Lock size={18} strokeWidth={1.5} />
                </div>
                <div className="space-y-1 text-center">
                  <h3 className="text-sm font-medium text-primary">Pro &amp; Premium editorial</h3>
                  <p className="text-xs text-muted leading-5 max-w-sm mx-auto">
                    {error}
                  </p>
                </div>
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onRetry}
                    className="btn-secondary py-1.5 px-4 text-xs"
                  >
                    Check again
                  </button>
                  <a
                    href="/settings"
                    className="btn-primary py-1.5 px-4 text-xs"
                  >
                    Upgrade to Pro
                  </a>
                </div>
              </div>
            ) : (
              <ErrorAlert
                title="Could not load editorial"
                message={error}
                onRetry={onRetry}
                retryLabel="Retry"
              />
            )
          )}

          {!editorial && status !== 'loading' && !error && (
            <div className="workspace-tab-empty-card">
              <div className="workspace-empty-icon"><BookOpen size={18} strokeWidth={1.5} /></div>
              <h2 className="mt-3 text-sm font-medium text-primary">Editorial not available yet</h2>
              <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted">
                No walkthrough has been authored for <strong className="font-medium text-primary">{problem.title}</strong> yet. Check <button type="button" onClick={() => setActiveSubTab('peer')} className="themed-link font-medium underline">Peer solutions</button> for community approaches.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('peer')}
                className="btn-primary mt-4 py-1.5 px-3 text-xs"
              >
                View peer solutions ({peerSolutions.length})
              </button>
            </div>
          )}

          {editorial && (
            <>
              <div className="workspace-static-banner" role="note">
                <CheckCircle2 size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-primary">Official editorial</span>
                    <span className="tag-pill">
                      Verified walkthrough
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-5 text-muted">
                    Includes progressive hint ladder, algorithmic breakdown, and reference implementation.
                  </p>
                </div>
              </div>

              <section>
                <div className="mb-2.5 flex items-center gap-2">
                  <Lightbulb size={14} strokeWidth={1.5} className="text-muted" />
                  <h3 className="text-xs font-medium text-primary">Progressive hints</h3>
                  <span className="font-mono text-xs text-muted">({editorial.hints.length})</span>
                </div>
                <div className="space-y-2">
                  {editorial.hints.map((hint, index) => {
                    const open = Boolean(revealedHints[index]);
                    return (
                      <div key={index} className="workspace-hint-card">
                        <button
                          type="button"
                          onClick={() => toggleHint(index)}
                          aria-expanded={open}
                          className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-primary"
                        >
                          <span>Hint {index + 1}</span>
                          <span className="inline-flex items-center gap-1 text-xs font-medium themed-link">
                            {open ? 'Hide' : 'Reveal'}
                            {open ? <ChevronDown size={14} strokeWidth={1.5} /> : <ChevronRight size={14} strokeWidth={1.5} />}
                          </span>
                        </button>
                        {open && (
                          <p
                            className="mt-2 border-t pt-2 text-xs leading-5 text-secondary"
                            style={{ borderColor: 'var(--ca-border)' }}
                          >
                            {hint}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="workspace-editorial-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-medium text-primary">{editorial.approachTitle}</h3>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                    <span className="tag-pill">Time: {editorial.timeComplexity}</span>
                    <span className="tag-pill">Space: {editorial.spaceComplexity}</span>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-5 text-secondary">{editorial.summary}</p>
                <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-xs leading-5 text-muted">
                  {editorial.approachSteps.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
              </section>

              <IntuitionWalkthrough editorial={editorial} problemId={problem.id} />

              {editorial.pitfalls.length > 0 && (
                <section className="workspace-editorial-card">
                  <div className="mb-2 flex items-center gap-1.5">
                    <ShieldAlert size={14} strokeWidth={1.5} className="text-muted" />
                    <h3 className="text-xs font-medium text-primary">Common pitfalls</h3>
                  </div>
                  <ul className="list-disc space-y-1.5 pl-4 text-xs leading-5 text-muted">
                    {editorial.pitfalls.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </section>
              )}

              {editorial.referenceCode && (
                <section className="workspace-editorial-card">
                  <button
                    type="button"
                    onClick={() => setShowEditorialCode((prev) => !prev)}
                    aria-expanded={showEditorialCode}
                    className="flex w-full items-center justify-between gap-2 text-left"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-primary">
                      <Code2 size={14} strokeWidth={1.5} className="text-muted" />
                      <span>Reference implementation ({editorial.referenceCode.language})</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium themed-link">
                      {showEditorialCode ? 'Hide code' : 'Show code'}
                      {showEditorialCode ? <ChevronDown size={14} strokeWidth={1.5} /> : <ChevronRight size={14} strokeWidth={1.5} />}
                    </span>
                  </button>
                  {showEditorialCode && (
                    <pre className="workspace-editorial-code mt-3">
                      <code>{editorial.referenceCode.code}</code>
                    </pre>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* Share Solution Modal */}
      <ShareSolutionModal
        problemId={problem.id}
        problemTitle={problem.title}
        initialCode={currentCode}
        initialLanguage={currentLanguage}
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        onPublished={handleSolutionPublished}
      />
    </div>
  );
}
