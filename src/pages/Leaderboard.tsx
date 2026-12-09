import { memo, useMemo, useState } from 'react';
import { Crown, Flame, Medal, RefreshCw, Search, Trophy, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';
import ErrorAlert from '../components/ui/ErrorAlert';
import HubHeader from '../components/ui/HubHeader';
import { CardSkeleton, SkeletonLine } from '../components/ui/LoadingSkeleton';
import { useLeaderboard } from '../hooks/useDataServices';
import { useAuth } from '../context/AuthContext';
import type { LeaderboardEntry } from '../services';

type TimeRange = 'all' | 'month' | 'week';

interface LeaderboardProps {
  embedded?: boolean;
}

function Leaderboard({ embedded = false }: LeaderboardProps) {
  const { data: entries, status, error, retry } = useLeaderboard();
  const { user } = useAuth();
  const location = useLocation();
  const [timeRange, setTimeRange] = useState<TimeRange>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loginReturnLocation = embedded
    ? { pathname: location.pathname, search: location.search, hash: location.hash }
    : { pathname: '/leaderboard' };

  // Period multiplier to simulate dynamic score adjustments for Month/Week
  const processedEntries = useMemo(() => {
    let list = entries.map((entry) => {
      if (timeRange === 'month') {
        return {
          ...entry,
          score: Math.round(entry.score * 0.42),
          solved: Math.max(1, Math.round(entry.solved * 0.38)),
        };
      }
      if (timeRange === 'week') {
        return {
          ...entry,
          score: Math.round(entry.score * 0.16),
          solved: Math.max(1, Math.round(entry.solved * 0.14)),
        };
      }
      return entry;
    });

    // Sort by adjusted score descending
    list.sort((a, b) => b.score - a.score);

    // Apply search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (e) => e.name.toLowerCase().includes(q) || e.handle.toLowerCase().includes(q)
      );
    }

    return list;
  }, [entries, timeRange, searchQuery]);

  const topThree = processedEntries.slice(0, 3);
  const remaining = processedEntries.slice(3);

  return (
    <div className={embedded ? 'space-y-6' : 'page-content space-y-8'}>
      {/* Page Header */}
      {!embedded && (
        <HubHeader
          kicker="Global rankings"
          title="Leaderboard"
          description={(
            <>
              Celebrate consistency, problem-solving velocity, and pattern mastery.
              {!user && (
                <span className="block mt-1 text-xs font-medium" style={{ color: 'var(--ca-accent-solid)' }}>
                  Login to earn points.
                </span>
              )}
            </>
          )}
          actions={(
            <button
              type="button"
              onClick={retry}
              disabled={status === 'loading'}
              className="btn-secondary apple-press py-2 text-xs"
              aria-label="Refresh leaderboard"
            >
              <RefreshCw size={13} className={status === 'loading' ? 'animate-spin' : ''} />
              <span>{status === 'loading' ? 'Refreshing…' : 'Refresh'}</span>
            </button>
          )}
        />
      )}

      {/* Login to earn points prompt banner for guest visitors */}
      {!user && (
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border"
          style={{
            borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 32%, var(--ca-border))',
            background: 'color-mix(in srgb, var(--ca-accent-solid) 8%, var(--ca-surface))',
          }}
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-medium border border-[var(--ca-border)]"
              style={{
                background: 'var(--ca-surface-muted)',
                color: 'var(--ca-text-secondary)',
              }}
            >
              <Trophy size={16} strokeWidth={1.5} />
            </span>
            <div>
              <p className="text-sm font-medium text-primary">Sign in to earn points</p>
              <p className="text-xs text-muted mt-0.5">Solve daily challenges and algorithm problems to climb the global rankings.</p>
            </div>
          </div>
          <Link
            to="/login"
            state={{ from: loginReturnLocation, backgroundLocation: loginReturnLocation }}
            className="btn-primary py-2 px-4 text-xs font-semibold shrink-0 sm:self-center"
          >
            Sign in
          </Link>
        </div>
      )}

      {/* Filter and Search Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Time Filter Pills */}
        <div
          className="inline-flex items-center rounded-xl border p-1"
          style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface-muted)' }}
        >
          {(
            [
              { key: 'all', label: 'All Time' },
              { key: 'month', label: 'This Month' },
              { key: 'week', label: 'This Week' },
            ] as const
          ).map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTimeRange(key)}
              className={`apple-press rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                timeRange === key
                  ? 'text-[var(--ca-accent-text)] shadow-xs'
                  : 'text-muted hover:text-primary'
              }`}
              style={timeRange === key ? { background: 'var(--ca-accent-solid)' } : undefined}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Live Search Input & Refresh (when embedded) */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search coders…"
              className="w-full rounded-xl border py-1.5 pl-8 pr-8 text-xs text-primary placeholder:text-muted focus:outline-hidden transition"
              style={{
                borderColor: 'var(--ca-border)',
                background: 'var(--ca-surface)',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-primary p-0.5 rounded-md"
                aria-label="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>
          {embedded && (
            <button
              type="button"
              onClick={retry}
              disabled={status === 'loading'}
              className="btn-secondary py-1.5 px-3 text-xs shrink-0"
              aria-label="Refresh leaderboard"
            >
              <RefreshCw size={13} className={status === 'loading' ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">{status === 'loading' ? 'Refreshing…' : 'Refresh'}</span>
            </button>
          )}
        </div>
      </div>

      {status === 'error' && error && (
        <ErrorAlert
          title="Could not load leaderboard"
          message={error}
          onRetry={retry}
          retryLabel="Retry"
        />
      )}

      {status === 'loading' ? (
        <>
          <section className="grid gap-4 md:grid-cols-3" aria-label="Loading top rankings">
            <CardSkeleton rows={3} />
            <CardSkeleton rows={3} />
            <CardSkeleton rows={3} />
          </section>
          <section
            className="panel-card overflow-hidden p-5 sm:p-6"
            role="status"
            aria-label="Loading rankings table"
          >
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="flex items-center gap-3">
                  <SkeletonLine width="28px" height="14px" />
                  <SkeletonLine width="34px" height="34px" className="rounded-xl" />
                  <div className="flex-1 space-y-1.5">
                    <SkeletonLine width="38%" height="12px" />
                    <SkeletonLine width="24%" height="10px" />
                  </div>
                  <SkeletonLine width="56px" height="12px" />
                </div>
              ))}
            </div>
            <span className="sr-only">Loading leaderboard rankings…</span>
          </section>
        </>
      ) : status === 'ready' && entries.length === 0 ? (
        <EmptyState
          icon={<Trophy size={22} />}
          title="No leaderboard entries yet"
          description="Rankings will appear here once problem solutions are submitted."
          action={
            <Link to="/problems" className="btn-primary text-xs">
              Explore problems
            </Link>
          }
          secondaryAction={
            <button type="button" onClick={retry} className="btn-secondary text-xs">
              Refresh
            </button>
          }
        />
      ) : status === 'ready' && processedEntries.length === 0 ? (
        <EmptyState
          icon={<Search size={20} strokeWidth={1.5} />}
          title="No coders found"
          description={`No coder matches "${searchQuery}". Try another name or handle.`}
          compact
          action={(
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="btn-secondary apple-press py-1.5 text-xs"
            >
              Reset search
            </button>
          )}
        />
      ) : status === 'ready' ? (
        <div className="space-y-6">
          {/* Top 3 Podium Showcase */}
          {topThree.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
              {topThree.map((person, idx) => {
                const rankNum = idx + 1;
                const isGold = rankNum === 1;
                const isSilver = rankNum === 2;
                const isBronze = rankNum === 3;

                const badgeBg = isGold
                  ? 'bg-amber-500/10 text-amber-500 border-amber-500/25'
                  : isSilver
                  ? 'bg-zinc-500/10 text-secondary border-[var(--ca-border)]'
                  : 'bg-orange-500/10 text-orange-500 border-orange-500/25';

                const icon = isGold ? (
                  <Crown size={15} className="text-amber-400" />
                ) : (
                  <Medal size={15} className={isSilver ? 'text-muted' : 'text-orange-400'} />
                );

                const isCurrentUser = person.handle === '@you';

                return (
                  <div
                    key={person.handle}
                    className="overview-card-interactive relative rounded-2xl border p-5 transition duration-200"
                    style={{
                      borderColor: isGold
                        ? 'color-mix(in srgb, var(--ca-accent-solid) 35%, var(--ca-border))'
                        : 'var(--ca-border)',
                      background: isGold
                        ? 'linear-gradient(180deg, color-mix(in srgb, var(--ca-accent-solid) 6%, var(--ca-surface)), var(--ca-surface))'
                        : 'var(--ca-surface)',
                    }}
                  >
                    {/* Header: Rank + Icon + Points */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-mono font-medium tabular-nums ${badgeBg}`}
                        >
                          {icon}
                          <span>0{rankNum}</span>
                        </span>
                        {isCurrentUser && (
                          <span
                            className="rounded-md px-2 py-0.5 text-xs font-medium"
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 14%, transparent)',
                              color: 'var(--ca-accent-solid)',
                            }}
                          >
                            You
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono font-medium text-primary tabular-nums">
                        {person.score.toLocaleString()} pts
                      </span>
                    </div>

                    {/* Middle: User Identity */}
                    <div className="mt-4 flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-xs font-medium text-primary"
                      >
                        {person.initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-primary">{person.name}</p>
                        <p className="truncate text-xs text-muted">{person.handle}</p>
                      </div>
                    </div>

                    {/* Footer: Metrics */}
                    <div
                      className="mt-4 flex items-center justify-between border-t pt-3 text-xs tabular-nums"
                      style={{ borderColor: 'var(--ca-border)' }}
                    >
                      <div className="flex items-center gap-1.5 text-muted">
                        <span className="text-xs">Solved</span>
                        <span className="font-medium text-primary">
                          {person.solved}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-muted">
                        <Flame size={14} strokeWidth={1.5} className="text-orange-500 shrink-0" />
                        <span className="font-medium text-primary">
                          {person.streak}d streak
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Remaining Rankings List (Rank 4+) */}
          {remaining.length > 0 && (
            <div
              className="rounded-xl border overflow-hidden"
              style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
            >
              <div
                className="flex items-center justify-between px-5 py-3 border-b text-xs font-medium text-muted"
                style={{ borderColor: 'var(--ca-border)' }}
              >
                <div className="flex items-center gap-6">
                  <span className="w-8">Rank</span>
                  <span>Coder</span>
                </div>
                <div className="flex items-center gap-6 sm:gap-12">
                  <span className="hidden sm:inline">Solved</span>
                  <span className="hidden sm:inline">Streak</span>
                  <span className="w-16 text-right">Points</span>
                </div>
              </div>

              <div className="divide-y" style={{ borderColor: 'var(--ca-border)' }}>
                {remaining.map((person, idx) => {
                  const rank = idx + 4;
                  const isCurrentUser = person.handle === '@you';

                  return (
                    <div
                      key={person.handle}
                      className="group flex items-center justify-between px-5 py-3 hover:bg-[var(--ca-surface-muted)] transition-colors"
                    >
                      {/* Left: Rank & Coder Identity */}
                      <div className="flex items-center gap-6 min-w-0">
                        <span className="w-8 font-mono text-xs font-medium text-muted tabular-nums">
                          {String(rank).padStart(2, '0')}
                        </span>
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-xs font-medium text-primary"
                          >
                            {person.initials}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-xs font-medium text-primary">
                                {person.name}
                              </p>
                              {isCurrentUser && (
                                <span
                                  className="rounded-md px-1.5 py-0.5 text-xs font-medium"
                                  style={{
                                    backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 14%, transparent)',
                                    color: 'var(--ca-accent-solid)',
                                  }}
                                >
                                  You
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-muted">{person.handle}</p>
                          </div>
                        </div>
                      </div>

                      {/* Right: Metrics & Score Pill */}
                      <div className="flex items-center gap-6 sm:gap-12 shrink-0 tabular-nums">
                        <span className="hidden sm:inline text-xs font-medium text-muted">
                          {person.solved}
                        </span>
                        <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-muted">
                          <Flame size={12} strokeWidth={1.5} className="text-orange-500" />
                          <span>{person.streak}d</span>
                        </span>
                        <span
                          className="w-20 text-right font-mono text-xs font-medium text-primary px-2.5 py-1 rounded-md"
                          style={{
                            background: 'var(--ca-surface-muted)',
                            color: 'var(--ca-accent-solid)',
                          }}
                        >
                          {person.score.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default memo(Leaderboard);
