import React from 'react';
import { ArrowRight, Clock, Play } from 'lucide-react';
import { CompanyAssessment } from '../../types/placement';
import { PLACEMENT_COMPANIES } from '../../data/placement/companies';

interface CompanyCardProps {
  assessment: CompanyAssessment;
  onStart: (assessmentId: string) => void;
  bestAttemptPercentile?: number;
  isActiveSession?: boolean;
}

export default function CompanyCard({
  assessment,
  onStart,
  bestAttemptPercentile,
  isActiveSession,
}: CompanyCardProps) {
  const company = PLACEMENT_COMPANIES[assessment.companyId];

  return (
    <div
      className="group overview-card-interactive relative flex flex-col justify-between rounded-xl border p-5 transition-colors hover:border-[var(--ca-border-strong)]"
      style={{
        backgroundColor: 'var(--ca-surface)',
        borderColor: isActiveSession
          ? 'color-mix(in srgb, var(--ca-accent-solid) 65%, transparent)'
          : 'var(--ca-border)',
      }}
    >
      {/* Top Banner & Company Brand */}
      <div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-display text-sm font-medium text-white"
              style={{ backgroundColor: company?.brandColor || '#3b82f6' }}
            >
              {assessment.companyName.charAt(0)}
            </div>
            <div>
              <h3 className="font-display text-base font-medium text-primary">
                {company?.shortName || assessment.companyName}
              </h3>
              <p className="text-xs text-muted font-medium">
                {assessment.track}
              </p>
            </div>
          </div>
        </div>

        {/* Assessment Title & Description */}
        <div className="mt-4">
          <h4 className="font-medium text-sm text-primary">
            {assessment.title}
          </h4>
          <p className="mt-1.5 text-xs text-muted line-clamp-2 leading-relaxed">
            {assessment.description}
          </p>
        </div>

        {/* Meta badges: Duration, Marks, Sections */}
        <div
          className="mt-4 grid grid-cols-3 gap-2 rounded-lg p-2.5 text-center border tabular-nums"
          style={{
            borderColor: 'var(--ca-border)',
            backgroundColor: 'var(--ca-surface-muted)',
          }}
        >
          <div>
            <div className="text-xs text-muted">Duration</div>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-xs font-medium text-primary">
              <Clock size={12} strokeWidth={1.5} className="text-muted" />
              {assessment.totalDurationMinutes}m
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">Total Marks</div>
            <div className="mt-0.5 text-xs font-medium text-primary">
              {assessment.totalMarks} pts
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">Sections</div>
            <div className="mt-0.5 text-xs font-medium text-primary">
              {assessment.sections.length} Rounds
            </div>
          </div>
        </div>
      </div>

      {/* Footer & CTA */}
      <div
        className="mt-5 pt-3 border-t flex items-center justify-between"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        <div>
          {bestAttemptPercentile !== undefined ? (
            <div className="flex items-center gap-1.5 text-xs tabular-nums">
              <span className="text-xs text-muted">Best:</span>
              <span className="font-medium text-emerald-500">
                {bestAttemptPercentile}%
              </span>
            </div>
          ) : isActiveSession ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-500">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              In Progress
            </span>
          ) : (
            <span className="text-xs text-muted opacity-70">Not Attempted</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onStart(assessment.id)}
          className={`apple-press inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
            isActiveSession
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
              : 'btn-primary'
          }`}
        >
          {isActiveSession ? (
            <>
              <Play size={14} strokeWidth={1.5} />
              <span>Resume Mock</span>
            </>
          ) : (
            <>
              <span>Launch Mock</span>
              <ArrowRight size={14} strokeWidth={1.5} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
