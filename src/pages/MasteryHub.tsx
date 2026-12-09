import React, { useMemo } from 'react';
import { useMasteryProgress } from '../lib/mastery/progress';
import { getProblemsGroupedByPattern, SUPPORTED_PATTERNS } from '../lib/mastery/catalog';
import PatternHubCard from '../components/mastery/PatternHubCard';
import HubHeader from '../components/ui/HubHeader';

export default function MasteryHub() {
  const { store, getOverallStats } = useMasteryProgress();
  const groupedProblems = useMemo(() => getProblemsGroupedByPattern(), []);
  const stats = useMemo(() => getOverallStats(), [store]);

  const completionPercent = Math.round(
    (stats.completedBlueprints / stats.totalBlueprints) * 100
  );

  return (
    <div className="page-content space-y-10">
      <HubHeader
        kicker="Algorithmic blueprints"
        title="Master Fundamental Blueprints"
        description={`${stats.totalBlueprints} foundational blueprints across 5 core algorithmic patterns with subgoal architectures, line-by-line annotations, and active drills.`}
        actions={(
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 text-xs text-muted font-medium tabular-nums">
            <div className="flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1 text-emerald-600 dark:text-emerald-400 font-medium border border-emerald-500/20">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>{stats.verifiedCodes} Verified</span>
            </div>
            <span className="text-muted/30 hidden sm:inline">&bull;</span>
            <span>{stats.completedBlueprints} of {stats.totalBlueprints} studied</span>
            <div className="progress-track w-24">
              <div
                className="progress-fill"
                style={{ width: `${completionPercent}%` }}
              />
            </div>
            <span className="w-8 text-right font-medium text-primary">{completionPercent}%</span>
          </div>
        )}
      />

      {/* 5 Ordered Pattern Tracks */}
      <div className="space-y-12 sm:space-y-14">
        {SUPPORTED_PATTERNS.map((patternId, index) => (
          <PatternHubCard
            key={patternId}
            patternId={patternId}
            index={index}
            problems={groupedProblems[patternId] || []}
            progressMap={store.problems}
          />
        ))}
      </div>
    </div>
  );
}
