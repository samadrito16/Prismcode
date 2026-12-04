import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  FileCode2,
  Filter,
  Layers,
  Search,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  CATEGORY_CONFIG,
  getAllReviewScenarios,
  SUPPORTED_REVIEW_CATEGORIES,
} from '../lib/review/catalog';
import { useReviewProgress } from '../lib/review/progress';
import { ReviewCategory, ReviewDifficulty } from '../types/review';
import ScenarioCard from '../components/review/ScenarioCard';

export default function ReviewHub() {
  const { store, getOverallStats } = useReviewProgress();
  const allScenarios = useMemo(() => getAllReviewScenarios(), []);
  const stats = useMemo(() => getOverallStats(), [store]);

  const [selectedCategory, setSelectedCategory] = useState<ReviewCategory | 'all'>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<ReviewDifficulty | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredScenarios = useMemo(() => {
    return allScenarios.filter((sc) => {
      if (selectedCategory !== 'all' && sc.category !== selectedCategory) return false;
      if (selectedDifficulty !== 'all' && sc.difficulty !== selectedDifficulty) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = sc.title.toLowerCase().includes(q);
        const matchesContext = sc.context.toLowerCase().includes(q);
        const matchesTags = sc.learning_tags.some((t) => t.toLowerCase().includes(q));
        if (!matchesTitle && !matchesContext && !matchesTags) return false;
      }
      return true;
    });
  }, [allScenarios, selectedCategory, selectedDifficulty, searchQuery]);

  const completionPercent = Math.round(
    stats.totalScenarios > 0 ? (stats.fixedScenarios / stats.totalScenarios) * 100 : 0
  );

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 lg:px-9 space-y-10 animate-in fade-in">
      {/* Hero Header */}
      <div
        className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        <div className="max-w-2xl space-y-3">
          <h1 className="text-3xl sm:text-4xl font-medium tracking-tight text-primary">
            End-to-End Debugging &amp; Bug Fixing Arena
          </h1>
          <p className="text-sm text-muted leading-relaxed">
            Reproduce real failing test suites in multi-file JavaScript, TypeScript, and Python repos, patch concurrency race conditions and flawed PRs directly in the editor, and verify passing test suites.
          </p>
        </div>

        {/* Telemetry Badge Strip */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 text-xs font-mono shrink-0 tabular-nums">
          <div className="flex items-center gap-2.5 rounded-xl p-3 border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ca-surface-muted)] text-muted border border-[var(--ca-border)]">
              <Trophy size={16} strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-xs font-sans font-medium text-muted">Repos fixed</div>
              <div className="text-sm font-medium text-primary">
                {stats.fixedScenarios} / {stats.totalScenarios}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl p-3 border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ca-surface-muted)] text-muted border border-[var(--ca-border)]">
              <CheckCircle2 size={16} strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-xs font-sans font-medium text-muted">Tests passing</div>
              <div className="text-sm font-medium text-emerald-500">
                {stats.totalTestsPassing}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl p-3 border" style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ca-surface-muted)] text-muted border border-[var(--ca-border)]">
              <Zap size={16} strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-xs font-sans font-medium text-muted">Score earned</div>
              <div className="text-sm font-medium text-amber-500">
                {stats.totalPointsEarned} <span className="text-xs text-muted">pts</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!store.attempts['rev-23']?.verifiedFixed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--ca-border)] p-4">
          <div>
            <p className="text-sm font-medium text-primary">
              {store.attempts['rev-21']?.verifiedFixed ? 'Try your first concurrency exercise' : 'New to debugging?'}
            </p>
            <p className="mt-1 text-xs text-muted">
              {store.attempts['rev-21']?.verifiedFixed
                ? 'Follow two searches that finish out of order.'
                : 'Start with a short exercise on importing settings.'}
            </p>
          </div>
          <Link
            className="btn-secondary inline-flex items-center gap-2"
            to={store.attempts['rev-21']?.verifiedFixed ? '/review/search-late-results' : '/review/settings-import'}
          >
            {store.attempts['rev-21']?.verifiedFixed ? 'Search Results Jump Back' : 'The Disappearing Zero'}
            <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl border bg-black/[0.03] dark:bg-white/[0.03]" style={{ borderColor: 'var(--ca-border)' }}>
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-white dark:bg-slate-800 text-primary'
                  : 'text-muted hover:text-primary'
              }`}
            >
              All Scenarios ({allScenarios.length})
            </button>
            {SUPPORTED_REVIEW_CATEGORIES.map((catKey) => {
              const cat = CATEGORY_CONFIG[catKey];
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setSelectedCategory(catKey)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    selectedCategory === catKey
                      ? 'bg-white dark:bg-slate-800 text-indigo-500'
                      : 'text-muted hover:text-primary'
                  }`}
                >
                  {catKey === 'async_concurrency' && <Zap size={14} strokeWidth={1.5} className="text-amber-500" />}
                  {catKey === 'ai_gen_audit' && <Bot size={14} strokeWidth={1.5} className="text-purple-400" />}
                  {catKey === 'multi_file_logic' && <Layers size={14} strokeWidth={1.5} className="text-teal-400" />}
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>

          {/* Difficulty and Search */}
          <div className="flex items-center gap-2.5">
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value as any)}
              className="h-9 px-3 rounded-lg border text-xs font-medium bg-transparent text-primary outline-hidden focus:ring-1 focus:ring-indigo-500"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            >
              <option value="all">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>

            <div className="relative">
              <Search size={14} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="text"
                placeholder="Search scenarios or topics"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 pl-8 pr-3 rounded-lg border text-xs bg-transparent text-primary placeholder:text-muted/60 outline-hidden focus:ring-1 focus:ring-indigo-500 w-44 sm:w-56"
                style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Scenarios Grid */}
      {filteredScenarios.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredScenarios.map((scenario) => (
            <ScenarioCard
              key={scenario.id}
              scenario={scenario}
              attempt={store.attempts[scenario.id]}
            />
          ))}
        </div>
      ) : (
        <div
          className="rounded-xl border border-dashed p-12 text-center space-y-3"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 text-muted">
            <Filter size={20} strokeWidth={1.5} />
          </div>
          <h3 className="text-base font-medium text-primary">No review scenarios match your filter</h3>
          <p className="text-xs text-muted max-w-sm mx-auto">
            Try resetting the category or difficulty dropdowns to see all available broken PR scenarios.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSelectedDifficulty('all');
              setSearchQuery('');
            }}
            className="btn-secondary h-8 px-3 text-xs font-medium mt-2"
          >
            Clear Filters
          </button>
        </div>
      )}
    </div>
  );
}
