import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Code2,
  Database,
  ExternalLink,
  Flame,
  Globe,
  Layers,
  LayoutTemplate,
  Play,
  Search,
  Server,
  Timer,
  Wrench,
} from 'lucide-react';
import { PRACTICAL_CHALLENGES } from '../data/practical/canonicalChallenges';
import { PracticalDifficulty, PracticalTrack } from '../types/practicalCoding';

export default function RoleSpecificHub() {
  const [selectedTrack, setSelectedTrack] = useState<PracticalTrack | 'all'>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<PracticalDifficulty | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredChallenges = useMemo(() => {
    return PRACTICAL_CHALLENGES.filter((ch) => {
      if (selectedTrack !== 'all' && ch.track !== selectedTrack) return false;
      if (selectedDifficulty !== 'all' && ch.difficulty !== selectedDifficulty) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = ch.title.toLowerCase().includes(q);
        const matchDesc = ch.description.toLowerCase().includes(q);
        const matchRole = ch.roleTarget.toLowerCase().includes(q);
        const matchTags = ch.tags.some((t) => t.toLowerCase().includes(q));
        if (!matchTitle && !matchDesc && !matchRole && !matchTags) return false;
      }
      return true;
    });
  }, [selectedTrack, selectedDifficulty, searchQuery]);

  const trackStats = useMemo(() => {
    return {
      all: PRACTICAL_CHALLENGES.length,
      frontend: PRACTICAL_CHALLENGES.filter((c) => c.track === 'frontend_ui').length,
      backend: PRACTICAL_CHALLENGES.filter((c) => c.track === 'backend_api').length,
      sql: PRACTICAL_CHALLENGES.filter((c) => c.track === 'sql_pipeline').length,
    };
  }, []);

  const getTrackIcon = (track: PracticalTrack) => {
    switch (track) {
      case 'frontend_ui':
        return <LayoutTemplate size={16} className="text-primary" />;
      case 'backend_api':
        return <Server size={16} className="text-primary" />;
      case 'sql_pipeline':
        return <Database size={16} className="text-primary" />;
    }
  };

  const getDifficultyBadge = (diff: PracticalDifficulty) => {
    switch (diff) {
      case 'Beginner':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'Intermediate':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      case 'Advanced':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8 space-y-8 animate-in fade-in">
      {/* Header Banner */}
      <div
        className="relative overflow-hidden rounded-2xl border p-6 sm:p-8 md:p-10 transition-colors"
        style={{
          borderColor: 'var(--ca-border)',
          background: 'var(--ca-surface)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-3xl space-y-3.5">
            <div
              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-medium border"
              style={{
                borderColor: 'var(--ca-border)',
                backgroundColor: 'var(--ca-surface-muted)',
                color: 'var(--ca-text-secondary)',
              }}
            >
              <Code2 size={14} strokeWidth={1.5} className="text-muted" />
              <span>Practical role benchmark</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-primary">
              Role-Specific Practical Coding
            </h1>
            <p className="text-sm text-muted leading-relaxed max-w-2xl">
              Practice job-simulation challenges: Frontend UI/DOM builds with live sandboxed previews, backend API middlewares, and SQL data pipelines assessed by automated test runners.
            </p>
          </div>

          {/* Quick Highlights Counter */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs shrink-0 w-full lg:w-auto tabular-nums">
            <div
              className="flex items-center gap-3 rounded-xl p-3.5 border transition-colors"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
            >
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-muted"
                style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
              >
                <LayoutTemplate size={16} strokeWidth={1.5} />
              </div>
              <div>
                <div className="text-muted text-xs font-medium">Frontend DOM</div>
                <div className="font-display text-base font-medium text-primary">{trackStats.frontend} Challenges</div>
              </div>
            </div>

            <div
              className="flex items-center gap-3 rounded-xl p-3.5 border transition-colors"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
            >
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-muted"
                style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
              >
                <Server size={16} strokeWidth={1.5} />
              </div>
              <div>
                <div className="text-muted text-xs font-medium">Backend APIs</div>
                <div className="font-display text-base font-medium text-primary">{trackStats.backend} Challenges</div>
              </div>
            </div>

            <div
              className="flex items-center gap-3 rounded-xl p-3.5 border transition-colors"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
            >
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-muted"
                style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
              >
                <Database size={16} strokeWidth={1.5} />
              </div>
              <div>
                <div className="text-muted text-xs font-medium">SQL Pipelines</div>
                <div className="font-display text-base font-medium text-primary">{trackStats.sql} Challenges</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Feature Pillar Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className="rounded-xl p-5 border flex items-start gap-3.5 transition-colors hover:border-[var(--ca-border-strong)]"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
        >
          <div
            className="h-9 w-9 shrink-0 rounded-lg border flex items-center justify-center text-muted"
            style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
          >
            <Globe size={16} strokeWidth={1.5} />
          </div>
          <div className="space-y-1">
            <h3 className="font-medium text-sm text-primary">Live Sandboxed Previews</h3>
            <p className="text-xs text-muted leading-relaxed">
              Multi-file HTML, CSS, and JS editor with real-time responsive viewport simulation (Desktop, Tablet, Mobile).
            </p>
          </div>
        </div>

        <div
          className="rounded-xl p-5 border flex items-start gap-3.5 transition-colors hover:border-[var(--ca-border-strong)]"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
        >
          <div
            className="h-9 w-9 shrink-0 rounded-lg border flex items-center justify-center text-muted"
            style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
          >
            <Wrench size={16} strokeWidth={1.5} />
          </div>
          <div className="space-y-1">
            <h3 className="font-medium text-sm text-primary">Automated DOM & API Assertions</h3>
            <p className="text-xs text-muted leading-relaxed">
              Synthesizes real user events, keyboard navigations, WAI-ARIA states, and HTTP rate limiter assertions.
            </p>
          </div>
        </div>

        <div
          className="rounded-xl p-5 border flex items-start gap-3.5 transition-colors hover:border-[var(--ca-border-strong)]"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
        >
          <div
            className="h-9 w-9 shrink-0 rounded-lg border flex items-center justify-center text-muted"
            style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
          >
            <Layers size={16} strokeWidth={1.5} />
          </div>
          <div className="space-y-1">
            <h3 className="font-medium text-sm text-primary">Architectural Editorials</h3>
            <p className="text-xs text-muted leading-relaxed">
              Includes production best practices: debouncing closures, memory leak cleanups, and SQL window partitioning.
            </p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        {/* Track Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <button
            type="button"
            onClick={() => setSelectedTrack('all')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
              selectedTrack === 'all'
                ? ''
                : 'text-muted hover:text-primary'
            }`}
            style={{
              background: selectedTrack === 'all' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
              color: selectedTrack === 'all' ? 'var(--ca-accent-text)' : undefined,
              borderColor: selectedTrack === 'all' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
            }}
          >
            All Tracks ({trackStats.all})
          </button>

          <button
            type="button"
            onClick={() => setSelectedTrack('frontend_ui')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              selectedTrack === 'frontend_ui'
                ? ''
                : 'text-muted hover:text-primary'
            }`}
            style={{
              background: selectedTrack === 'frontend_ui' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
              color: selectedTrack === 'frontend_ui' ? 'var(--ca-accent-text)' : undefined,
              borderColor: selectedTrack === 'frontend_ui' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
            }}
          >
            <LayoutTemplate size={14} strokeWidth={1.5} />
            <span>Frontend UI / DOM</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedTrack('backend_api')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              selectedTrack === 'backend_api'
                ? ''
                : 'text-muted hover:text-primary'
            }`}
            style={{
              background: selectedTrack === 'backend_api' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
              color: selectedTrack === 'backend_api' ? 'var(--ca-accent-text)' : undefined,
              borderColor: selectedTrack === 'backend_api' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
            }}
          >
            <Server size={14} strokeWidth={1.5} />
            <span>Backend APIs</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedTrack('sql_pipeline')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              selectedTrack === 'sql_pipeline'
                ? ''
                : 'text-muted hover:text-primary'
            }`}
            style={{
              background: selectedTrack === 'sql_pipeline' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
              color: selectedTrack === 'sql_pipeline' ? 'var(--ca-accent-text)' : undefined,
              borderColor: selectedTrack === 'sql_pipeline' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
            }}
          >
            <Database size={14} strokeWidth={1.5} />
            <span>SQL & Data Pipelines</span>
          </button>
        </div>

        {/* Difficulty and Search */}
        <div className="flex items-center gap-3 shrink-0">
          <select
            value={selectedDifficulty}
            onChange={(e) => setSelectedDifficulty(e.target.value as PracticalDifficulty | 'all')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border text-primary outline-hidden focus:ring-2 focus:ring-[var(--ca-accent-solid)] transition-colors cursor-pointer"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
          >
            <option value="all">All Difficulties</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>

          <div className="relative min-w-[220px] sm:w-64">
            <Search size={14} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              placeholder="Search challenges or roles..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border text-primary placeholder:text-muted outline-hidden focus:ring-2 focus:ring-[var(--ca-accent-solid)] transition-colors"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            />
          </div>
        </div>
      </div>

      {/* Challenges Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredChallenges.map((challenge) => (
          <div
            key={challenge.id}
            className="group rounded-xl border p-5 sm:p-6 flex flex-col justify-between transition-colors hover:border-[var(--ca-border-strong)]"
            style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
          >
            <div className="space-y-4">
              {/* Header Badges */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border"
                  style={{
                    borderColor: 'var(--ca-border)',
                    background: 'var(--ca-surface-muted)',
                  }}
                >
                  {getTrackIcon(challenge.track)}
                  <span className="text-primary">{challenge.roleTarget}</span>
                </span>

                <span
                  className={`px-2.5 py-0.5 rounded-md text-xs font-medium border ${getDifficultyBadge(
                    challenge.difficulty
                  )}`}
                >
                  {challenge.difficulty}
                </span>
              </div>

              {/* Title & Description */}
              <div>
                <h3 className="font-medium text-base text-primary group-hover:text-primary transition-colors">
                  {challenge.title}
                </h3>
                <p className="mt-1.5 text-xs text-muted leading-relaxed line-clamp-3">
                  {challenge.description}
                </p>
              </div>

              {/* Tags */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {challenge.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs px-2 py-0.5 rounded-md border font-mono text-muted transition-colors hover:text-primary"
                    style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Bottom Meta & CTA */}
            <div
              className="mt-6 pt-4 border-t flex items-center justify-between gap-2 tabular-nums"
              style={{ borderColor: 'var(--ca-border)' }}
            >
              <div className="flex items-center gap-3 text-xs text-muted">
                <span className="flex items-center gap-1 font-medium">
                  <Timer size={14} strokeWidth={1.5} className="text-muted" />
                  <span>{challenge.estimatedMinutes}m</span>
                </span>
                <span
                  className="text-xs px-2 py-0.5 rounded-md border font-medium"
                  style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
                >
                  {challenge.testCases.length} tests
                </span>
              </div>

              <Link
                to={`/role-specific/${challenge.slug}`}
                className="btn-primary py-2 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 rounded-lg"
              >
                <span>Open Challenge</span>
                <ArrowRight size={14} strokeWidth={1.5} />
              </Link>
            </div>
          </div>
        ))}
      </div>

      {filteredChallenges.length === 0 && (
        <div
          className="rounded-xl border p-12 text-center space-y-3"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
        >
          <Code2 size={32} strokeWidth={1.5} className="mx-auto text-muted opacity-40" />
          <h3 className="font-medium text-base text-primary">No matching role challenges found</h3>
          <p className="text-xs text-muted max-w-md mx-auto">
            Try adjusting your track filter, difficulty level, or search keyword to find available practical exercises.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedTrack('all');
              setSelectedDifficulty('all');
              setSearchQuery('');
            }}
            className="btn-primary px-4 py-2 rounded-lg text-xs font-medium"
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
}
