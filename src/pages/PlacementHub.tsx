import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Brain,
  Briefcase,
  CheckCircle2,
  Cpu,
  Database,
  GraduationCap,
  History,
  Layers,
  Play,
  RotateCcw,
  Search,
  Terminal,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { usePlacementAssessments } from '../data/placement/assessments';
import { PLACEMENT_COMPANIES } from '../data/placement/companies';
import { CompanyAssessment, CompanyCategory } from '../types/placement';
import { clearActiveSession, getPlacementHistory, getStoredActiveSession } from '../lib/placement/progress';
import CompanyCard from '../components/placement/CompanyCard';
import AptitudePracticeTab from '../components/placement/curriculum/AptitudePracticeTab';
import CsFundamentalsTab from '../components/placement/curriculum/CsFundamentalsTab';
import SqlPracticeTab from '../components/placement/curriculum/SqlPracticeTab';
import ResumeHrPrepTab from '../components/placement/curriculum/ResumeHrPrepTab';

export default function PlacementHub() {
  const navigate = useNavigate();
  const { data: assessments, error: catalogError } = usePlacementAssessments();

  const [currentHubTab, setCurrentHubTab] = useState<'oa_mocks' | 'aptitude' | 'cs_core' | 'sql_arena' | 'resume_hr'>('oa_mocks');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'all' | CompanyCategory>('all');
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [activeSession, setActiveSession] = useState(() => getStoredActiveSession());
  const [switchModalAssessment, setSwitchModalAssessment] = useState<CompanyAssessment | null>(null);

  // Sync activeSession whenever window focus or state changes
  useEffect(() => {
    setActiveSession(getStoredActiveSession());
  }, []);

  const history = useMemo(() => getPlacementHistory(), []);

  // Compute best percentile per assessment from history
  const bestScores = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of history) {
      if (!map[h.assessmentId] || h.percentage > map[h.assessmentId]) {
        map[h.assessmentId] = h.percentage;
      }
    }
    return map;
  }, [history]);

  // Telemetry summary
  const totalAttempts = history.length;
  const avgScore =
    totalAttempts > 0
      ? Math.round(
          history.reduce((acc, curr) => acc + curr.percentage, 0) / totalAttempts
        )
      : 0;

  // Compute available companies according to category filter
  const availableCompanies = useMemo(() => {
    const all = Object.values(PLACEMENT_COMPANIES);
    if (selectedCategoryFilter === 'all') return all;
    return all.filter((c) => c.category === selectedCategoryFilter);
  }, [selectedCategoryFilter]);

  const handleCategoryChange = (cat: 'all' | CompanyCategory) => {
    setSelectedCategoryFilter(cat);
    if (cat !== 'all' && selectedCompanyFilter !== 'all') {
      const comp = PLACEMENT_COMPANIES[selectedCompanyFilter as keyof typeof PLACEMENT_COMPANIES];
      if (comp && comp.category !== cat) {
        setSelectedCompanyFilter('all');
      }
    }
  };

  // Filter assessments
  const filteredAssessments = useMemo(() => {
    return assessments.filter((a) => {
      const compCategory = PLACEMENT_COMPANIES[a.companyId]?.category;
      if (selectedCategoryFilter !== 'all' && compCategory !== selectedCategoryFilter) {
        return false;
      }
      if (selectedCompanyFilter !== 'all' && a.companyId !== selectedCompanyFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = a.title.toLowerCase().includes(q);
        const matchesCompany = a.companyName.toLowerCase().includes(q);
        const matchesTrack = a.track.toLowerCase().includes(q);
        const matchesTags = a.tags.some((t) => t.toLowerCase().includes(q));
        return matchesTitle || matchesCompany || matchesTrack || matchesTags;
      }
      return true;
    });
  }, [assessments, selectedCategoryFilter, selectedCompanyFilter, searchQuery]);

  const activeAssessmentObj = useMemo(() => {
    if (!activeSession) return null;
    return assessments.find((a) => a.id === activeSession.assessmentId) || null;
  }, [activeSession, assessments]);

  const handleLaunch = (assessmentId: string) => {
    // If an assessment is currently ongoing and user clicked a DIFFERENT mock, confirm switch
    if (activeSession && activeSession.startedAt > 0 && !activeSession.isCompleted && activeSession.assessmentId !== assessmentId) {
      const target = assessments.find((a) => a.id === assessmentId);
      if (target) {
        setSwitchModalAssessment(target);
        return;
      }
    }
    navigate(`/placement/${assessmentId}`);
  };

  const handleResumeActive = () => {
    if (activeSession) {
      navigate(`/placement/${activeSession.assessmentId}`);
    }
  };

  const handleDiscardActive = () => {
    clearActiveSession();
    setActiveSession(null);
  };

  return (
    <div className="page-content mx-auto w-full max-w-[1440px] px-4 pb-12 pt-6 sm:px-6 lg:px-8 space-y-8">
      {/* Top Hub Curriculum & Mode Selector */}
      <div
        className="flex items-center gap-2 overflow-x-auto pb-2 border-b"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        {[
          {
            id: 'oa_mocks' as const,
            label: 'Company OA Simulations',
            icon: GraduationCap,
            badge: `${assessments.length} Full Mocks`,
          },
          {
            id: 'aptitude' as const,
            label: 'Aptitude Mastery',
            icon: Brain,
            badge: 'Quant · Logical · Verbal',
          },
          {
            id: 'cs_core' as const,
            label: 'Core CS Fundamentals',
            icon: Cpu,
            badge: 'OS · DBMS · CN · OOP',
          },
          {
            id: 'sql_arena' as const,
            label: 'SQL Practice Arena',
            icon: Database,
            badge: '5 Schemas',
          },
          {
            id: 'resume_hr' as const,
            label: 'ATS Resume & HR Round',
            icon: UserCheck,
            badge: 'STAR Blueprint',
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = currentHubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCurrentHubTab(tab.id)}
              className={`apple-press flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors border ${
                isActive
                  ? 'btn-primary'
                  : 'text-muted hover:text-primary hover:bg-[var(--ca-surface-muted)]'
              }`}
              style={{
                backgroundColor: isActive ? undefined : 'var(--ca-surface)',
                borderColor: isActive ? undefined : 'var(--ca-border)',
              }}
            >
              <Icon size={16} strokeWidth={1.5} className={isActive ? 'text-white' : 'text-muted'} />
              <span>{tab.label}</span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded-md font-medium ${
                  isActive ? 'bg-white/20 text-white' : 'bg-[var(--ca-surface-muted)] text-muted'
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {currentHubTab === 'aptitude' && <AptitudePracticeTab />}
      {currentHubTab === 'cs_core' && <CsFundamentalsTab />}
      {currentHubTab === 'sql_arena' && <SqlPracticeTab />}
      {currentHubTab === 'resume_hr' && <ResumeHrPrepTab />}

      {currentHubTab === 'oa_mocks' && (
        <>
          {/* Resume Banner (if an unfinished session exists) */}
          {activeSession && !activeSession.isCompleted && (
            <div
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border p-4 sm:p-5 transition-colors"
              style={{
                borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 35%, var(--ca-border))',
                backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 8%, var(--ca-surface))',
              }}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--ca-surface-muted)] text-primary border border-[var(--ca-border)]">
                  <Play size={16} strokeWidth={1.5} />
                </div>
                <div>
                  <div className="text-xs font-medium" style={{ color: 'var(--ca-accent-solid)' }}>
                    Unfinished Mock in Progress
                  </div>
                  <div className="text-sm font-medium text-primary">
                    {activeAssessmentObj?.title || 'Assessment in progress'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={handleDiscardActive}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium text-muted hover:text-rose-500 transition-colors"
                  style={{ borderColor: 'var(--ca-border)' }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={handleResumeActive}
                  className="btn-primary inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-medium"
                >
                  <span>Resume Test</span>
                  <ArrowRight size={14} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}

          {/* Hero Showcase Banner */}
          <div
            className="relative overflow-hidden rounded-2xl border p-6 sm:p-8 md:p-10"
            style={{
              borderColor: 'var(--ca-border)',
              background: 'var(--ca-surface)',
            }}
          >
            <div className="max-w-3xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-md border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-2.5 py-1 text-xs font-medium text-secondary">
                <GraduationCap size={14} strokeWidth={1.5} className="text-muted" />
                <span>Campus Recruitment &amp; OA Simulator</span>
              </div>

              <h1 className="font-display text-2xl sm:text-4xl font-medium tracking-tight text-primary">
                Ace Mass-Recruiter &amp; Mid-Size OAs
              </h1>

              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                Multi-section assessments with section locks, countdown timers, negative marking, and raw{' '}
                <span className="font-medium text-primary">stdin/stdout</span> coding execution matching{' '}
                TCS NQT, Infosys, Accenture, Wipro, Cognizant, Zoho, Persistent, and Capgemini.
              </p>
            </div>

            {/* Telemetry Stats Strip */}
            <div
              className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t pt-6 tabular-nums"
              style={{ borderColor: 'var(--ca-border)' }}
            >
              <div
                className="rounded-xl border p-4 transition-colors hover:border-[var(--ca-border-strong)]"
                style={{
                  borderColor: 'var(--ca-border)',
                  backgroundColor: 'var(--ca-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-medium text-muted">Company Mocks</div>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--ca-surface)] text-muted border border-[var(--ca-border)]">
                    <GraduationCap size={14} strokeWidth={1.5} />
                  </div>
                </div>
                <div className="mt-2 font-display text-2xl font-medium text-primary">
                  {assessments.length}
                </div>
                <div className="mt-0.5 text-xs text-muted">Mass Recruiters + Mid-Size</div>
              </div>

              <div
                className="rounded-xl border p-4 transition-colors hover:border-[var(--ca-border-strong)]"
                style={{
                  borderColor: 'var(--ca-border)',
                  backgroundColor: 'var(--ca-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-medium text-muted">Attempts Taken</div>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--ca-surface)] text-muted border border-[var(--ca-border)]">
                    <CheckCircle2 size={14} strokeWidth={1.5} />
                  </div>
                </div>
                <div className="mt-2 font-display text-2xl font-medium text-primary">
                  {totalAttempts}
                </div>
                <div className="mt-0.5 text-xs text-muted">Saved in browser storage</div>
              </div>

              <div
                className="rounded-xl border p-4 transition-colors hover:border-[var(--ca-border-strong)]"
                style={{
                  borderColor: 'var(--ca-border)',
                  backgroundColor: 'var(--ca-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-medium text-muted">Avg Score</div>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--ca-surface)] text-muted border border-[var(--ca-border)]">
                    <Trophy size={14} strokeWidth={1.5} />
                  </div>
                </div>
                <div className="mt-2 font-display text-2xl font-medium text-emerald-500">
                  {avgScore > 0 ? `${avgScore}%` : '—'}
                </div>
                <div className="mt-0.5 text-xs text-muted">National benchmark</div>
              </div>

              <div
                className="rounded-xl border p-4 transition-colors hover:border-[var(--ca-border-strong)]"
                style={{
                  borderColor: 'var(--ca-border)',
                  backgroundColor: 'var(--ca-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-medium text-muted">Past Reports</div>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--ca-surface)] text-muted border border-[var(--ca-border)]">
                    <History size={14} strokeWidth={1.5} />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-display text-2xl font-medium text-primary">
                    {totalAttempts}
                  </span>
                  <button
                    type="button"
                    disabled={totalAttempts === 0}
                    onClick={() => setIsHistoryOpen(true)}
                    className="apple-press inline-flex items-center gap-1 text-xs font-medium hover:opacity-80 disabled:opacity-40 transition-opacity"
                    style={{ color: 'var(--ca-accent-solid)' }}
                  >
                    <span>View All</span>
                    <ArrowRight size={12} strokeWidth={1.5} />
                  </button>
                </div>
                <div className="mt-0.5 text-xs text-muted">Scorecard archive</div>
              </div>
            </div>
          </div>

          {/* Category Switcher Tabs */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
              <span className="text-xs font-medium text-muted shrink-0 mr-1">Category:</span>
              <button
                type="button"
                onClick={() => handleCategoryChange('all')}
                className={`apple-press rounded-lg px-4 py-1.5 font-medium whitespace-nowrap border transition-colors ${
                  selectedCategoryFilter === 'all'
                    ? 'btn-primary'
                    : 'text-muted hover:text-primary'
                }`}
                style={{
                  backgroundColor: selectedCategoryFilter === 'all' ? undefined : 'var(--ca-surface)',
                  borderColor: selectedCategoryFilter === 'all' ? undefined : 'var(--ca-border)',
                }}
              >
                All Companies ({assessments.length})
              </button>
              <button
                type="button"
                onClick={() => handleCategoryChange('mass_recruiter')}
                className={`rounded-lg px-4 py-1.5 font-medium whitespace-nowrap border transition-colors ${
                  selectedCategoryFilter === 'mass_recruiter'
                    ? 'btn-primary'
                    : 'text-muted hover:text-primary'
                }`}
                style={{
                  backgroundColor: selectedCategoryFilter === 'mass_recruiter' ? undefined : 'var(--ca-surface)',
                  borderColor: selectedCategoryFilter === 'mass_recruiter' ? undefined : 'var(--ca-border)',
                }}
              >
                Mass Recruiters (TCS, Infy, Wipro, Accenture, Cognizant)
              </button>
              <button
                type="button"
                onClick={() => handleCategoryChange('mid_size')}
                className={`rounded-lg px-4 py-1.5 font-medium whitespace-nowrap border transition-colors ${
                  selectedCategoryFilter === 'mid_size'
                    ? 'btn-primary'
                    : 'text-muted hover:text-primary'
                }`}
                style={{
                  backgroundColor: selectedCategoryFilter === 'mid_size' ? undefined : 'var(--ca-surface)',
                  borderColor: selectedCategoryFilter === 'mid_size' ? undefined : 'var(--ca-border)',
                }}
              >
                Mid-Size Recruiters (Zoho, Persistent, Capgemini)
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {/* Company Pill Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedCompanyFilter('all')}
                  className={`rounded-lg px-4 py-1.5 font-medium whitespace-nowrap border transition-colors ${
                    selectedCompanyFilter === 'all'
                      ? 'btn-primary'
                      : 'text-muted hover:text-primary'
                  }`}
                  style={{
                    backgroundColor: selectedCompanyFilter === 'all' ? undefined : 'var(--ca-surface)',
                    borderColor: selectedCompanyFilter === 'all' ? undefined : 'var(--ca-border)',
                  }}
                >
                  All in Category
                </button>

                {availableCompanies.map((comp) => {
                  const isSelected = selectedCompanyFilter === comp.id;
                  return (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => setSelectedCompanyFilter(comp.id)}
                      className={`rounded-lg px-4 py-1.5 font-medium whitespace-nowrap border transition-colors ${
                        isSelected
                          ? 'btn-primary'
                          : 'text-muted hover:text-primary'
                      }`}
                      style={{
                        backgroundColor: isSelected ? undefined : 'var(--ca-surface)',
                        borderColor: isSelected ? undefined : 'var(--ca-border)',
                      }}
                    >
                      {comp.shortName}
                    </button>
                  );
                })}
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted opacity-60" />
                <input
                  type="text"
                  placeholder="Search company or track"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border pl-8 pr-3 py-1.5 text-xs text-primary placeholder:text-muted focus:outline-hidden focus:ring-1 focus:ring-[var(--ca-accent-solid)] transition-colors"
                  style={{
                    backgroundColor: 'var(--ca-surface)',
                    borderColor: 'var(--ca-border)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Assessment Cards Grid */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {catalogError && <p role="alert" className="text-rose-500">{catalogError}</p>}
            {filteredAssessments.map((assessment) => (
              <CompanyCard
                key={assessment.id}
                assessment={assessment}
                onStart={handleLaunch}
                bestAttemptPercentile={bestScores[assessment.id]}
                isActiveSession={activeSession?.assessmentId === assessment.id && activeSession.startedAt > 0 && !activeSession.isCompleted}
              />
            ))}
          </div>
        </>
      )}

      {/* Switch Mock Confirmation Modal */}
      {switchModalAssessment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div
            className="apple-glass-sheet w-full max-w-md rounded-2xl border p-6 space-y-4"
            style={{ borderColor: 'var(--ca-border)' }}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20">
                <AlertCircle size={18} strokeWidth={1.5} />
              </div>
              <div>
                <h3 className="text-sm font-medium text-primary">Switch Active Assessment?</h3>
                <p className="text-xs text-muted">You have a mock currently in progress.</p>
              </div>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              You are currently taking <span className="font-medium text-primary">{activeAssessmentObj?.title || 'an assessment'}</span>. Launching{' '}
              <span className="font-medium text-primary">{switchModalAssessment.title}</span> will switch your active session to this new assessment.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSwitchModalAssessment(null)}
                className="btn-secondary rounded-lg px-4 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = switchModalAssessment.id;
                  setSwitchModalAssessment(null);
                  clearActiveSession();
                  navigate(`/placement/${targetId}`);
                }}
                className="btn-primary rounded-lg px-4 py-1.5 text-xs font-medium"
              >
                Switch to {switchModalAssessment.companyName}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
      {isHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div
            className="apple-glass-sheet w-full max-w-xl rounded-2xl border p-6 max-h-[80vh] flex flex-col"
            style={{
              borderColor: 'var(--ca-border)',
            }}
          >
            <div
              className="flex items-center justify-between border-b pb-3"
              style={{ borderColor: 'var(--ca-border)' }}
            >
              <h3 className="font-display text-base font-medium text-primary flex items-center gap-2">
                <History size={16} strokeWidth={1.5} className="text-muted" />
                <span>Placement Mock History</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
                className="text-xs font-medium text-muted hover:text-primary transition-colors"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto space-y-2.5">
              {history.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted">
                  No mock assessment attempts recorded yet. Take an assessment to see your scorecards here.
                </div>
              ) : (
                history.map((h) => {
                  const companyObj = Object.values(PLACEMENT_COMPANIES).find((c) =>
                    h.assessmentTitle.toLowerCase().includes(c.shortName.toLowerCase()) ||
                    h.assessmentTitle.toLowerCase().includes(c.name.toLowerCase())
                  );
                  return (
                    <div
                      key={h.id}
                      className="rounded-xl border p-4 flex items-center justify-between gap-3 transition-colors hover:border-[var(--ca-border-strong)] tabular-nums"
                      style={{
                        borderColor: 'var(--ca-border)',
                        backgroundColor: 'var(--ca-surface-muted)',
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-display text-xs font-medium text-white"
                          style={{ backgroundColor: companyObj?.brandColor || 'var(--ca-accent-solid)' }}
                        >
                          {companyObj?.shortName?.charAt(0) || h.assessmentTitle.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-primary truncate">
                            {h.assessmentTitle}
                          </div>
                          <div className="text-xs text-muted">
                            Score: {h.totalScore}/{h.maxScore} ({h.percentage}%) &middot;{' '}
                            {new Date(h.completedAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-display text-base font-medium text-emerald-500">
                          {h.percentage}%
                        </span>
                        <div className="text-xs text-muted font-medium">{h.verdictTier.trackName}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
