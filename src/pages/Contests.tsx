import { Fragment, useEffect, useState, useMemo } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Code2,
  Crown,
  Flame,
  GraduationCap,
  Medal,
  RefreshCw,
  Search,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { contestService } from '../services/contestService';
import { leaderboardService, type CollegeLeaderboardEntry, type LeaderboardEntry } from '../services';
import type { Contest } from '../types/contest';
import { useAuth } from '../context/AuthContext';
import { requestAppFullscreen } from '../lib/fullscreen';
import EmptyState from '../components/ui/EmptyState';
import HubHeader from '../components/ui/HubHeader';
import Leaderboard from './Leaderboard';

type MainContestTab = 'college-contest' | 'campus-arena' | 'leaderboard';
type CampusArenaSubTab = 'campus-cup' | 'college-students' | 'campus-clash' | 'study-groups';

function resolveMainTab(tabParam: string | null): MainContestTab {
  if (tabParam === 'campus-arena') return 'campus-arena';
  if (tabParam === 'leaderboard') return 'leaderboard';
  return 'college-contest';
}

function ContestCountdown({ startTime }: { startTime: string }) {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const target = new Date(startTime).getTime();
  const diff = Math.max(0, target - now);
  const segments = [
    { value: Math.floor(diff / (1000 * 60 * 60 * 24)), label: 'Days', accent: false },
    { value: Math.floor((diff / (1000 * 60 * 60)) % 24), label: 'Hours', accent: false },
    { value: Math.floor((diff / (1000 * 60)) % 60), label: 'Mins', accent: false },
    { value: Math.floor((diff / 1000) % 60), label: 'Secs', accent: true },
  ];

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {segments.map(({ value, label, accent }, index) => (
        <Fragment key={label}>
          {index > 0 && <span className="font-mono text-xl font-medium text-muted">:</span>}
          <div
            className="flex flex-col items-center justify-center p-3 sm:p-4 rounded-xl border bg-black/5 dark:bg-white/5 min-w-[64px] sm:min-w-[72px]"
            style={{ borderColor: 'var(--ca-border)' }}
          >
            <span
              className={`font-mono text-xl sm:text-3xl font-semibold tabular-nums ${
                accent ? 'text-amber-500' : 'text-primary'
              }`}
            >
              {String(value).padStart(2, '0')}
            </span>
            <span className="text-xs font-medium text-muted mt-0.5">{label}</span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}

export default function Contests() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  // Tab State
  const [activeMainTab, setActiveMainTab] = useState<MainContestTab>(() =>
    resolveMainTab(searchParams.get('tab'))
  );
  const [arenaSubTab, setArenaSubTab] = useState<CampusArenaSubTab>('campus-cup');

  useEffect(() => {
    if (location.pathname.startsWith('/contests')) {
      setActiveMainTab(resolveMainTab(searchParams.get('tab')));
    }
  }, [location.pathname, searchParams]);

  // Weekly Contest State
  const [contests, setContests] = useState<Contest[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [registeredMap, setRegisteredMap] = useState<Record<string, boolean>>(() => {
    try {
      const stored = localStorage.getItem('prismcode_registered_contests');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  // Campus Arena State
  const [colleges, setColleges] = useState<CollegeLeaderboardEntry[]>([]);
  const [collegesLoading, setCollegesLoading] = useState(false);
  const [selectedCollege, setSelectedCollege] = useState<string>('');
  const [collegeStudents, setCollegeStudents] = useState<LeaderboardEntry[]>([]);

  // Coming Soon Waitlist State
  const [clashEmail, setClashEmail] = useState('');
  const [clashSubscribed, setClashSubscribed] = useState(false);
  const [groupEmail, setGroupEmail] = useState('');
  const [groupSubscribed, setGroupSubscribed] = useState(false);

  const userCollege = (user as any)?.university || '';

  // Synchronize URL search params
  const handleTabChange = (tab: MainContestTab) => {
    setActiveMainTab(tab);
    setSearchParams({ tab });
  };

  useEffect(() => {
    let mounted = true;
    const fetchContests = async () => {
      try {
        setStatus('loading');
        const list = await contestService.listContests();
        if (mounted) {
          setContests(list);
          setStatus('ready');
        }
      } catch {
        if (mounted) setStatus('error');
      }
    };
    fetchContests();

    return () => {
      mounted = false;
    };
  }, []);

  // Fetch Colleges for Campus Arena
  useEffect(() => {
    let mounted = true;
    setCollegesLoading(true);
    leaderboardService
      .listColleges()
      .then((data) => {
        if (!mounted) return;
        setColleges(data);
        if (data.length > 0) {
          const matchUser = userCollege && data.find((c) => c.collegeName.toLowerCase() === userCollege.toLowerCase());
          setSelectedCollege(matchUser ? matchUser.collegeName : data[0].collegeName);
        } else if (userCollege) {
          setSelectedCollege(userCollege);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setCollegesLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [userCollege]);

  // Fetch College Students when selectedCollege changes
  useEffect(() => {
    if (!selectedCollege) {
      setCollegeStudents([]);
      return;
    }
    let mounted = true;
    leaderboardService
      .listCollegeStudents(selectedCollege)
      .then((data) => {
        if (mounted) setCollegeStudents(data);
      })
      .catch(() => {
        if (mounted) setCollegeStudents([]);
      });

    return () => {
      mounted = false;
    };
  }, [selectedCollege]);

  const handleRegister = (contestId: string) => {
    setRegisteredMap((prev) => {
      const next = { ...prev, [contestId]: !prev[contestId] };
      try {
        localStorage.setItem('prismcode_registered_contests', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleEnterContest = async (e: React.MouseEvent, contestId: string) => {
    e.preventDefault();
    await requestAppFullscreen();
    navigate(`/contests/${contestId}`);
  };

  const nextUpcoming = useMemo(() => {
    return contests.find((c) => c.status === 'upcoming' || c.status === 'active') || contests[0];
  }, [contests]);

  const filteredContests = useMemo(() => {
    return contests.filter((c) => {
      if (filter === 'upcoming') return c.status === 'upcoming' || c.status === 'active';
      if (filter === 'completed') return c.status === 'completed';
      return true;
    });
  }, [contests, filter]);

  const topThreeColleges = colleges.slice(0, 3);
  const remainingColleges = colleges.slice(3);

  return (
    <div className="page-content space-y-8">
      <HubHeader
        badge={(
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Trophy size={12} />
              Weekly Weekend Arena
            </span>
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
                color: 'var(--ca-accent-solid)',
                borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
              }}
            >
              <ShieldCheck size={12} />
              Live Proctored
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <GraduationCap size={12} />
              Campus Cup
            </span>
          </div>
        )}
        title="College Contests & Campus Arena"
        description="Conduct weekly proctored rounds for your campus, represent your college, and climb the national leaderboards."
      />

      {/* Primary Switcher: College Contest vs Campus Arena vs Leaderboard */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-4" style={{ borderColor: 'var(--ca-border)' }}>
        <button
          type="button"
          onClick={() => handleTabChange('college-contest')}
          className={`apple-press flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-medium transition-colors border ${
            activeMainTab === 'college-contest'
              ? 'text-[var(--ca-accent-text)]'
              : 'text-muted hover:text-primary'
          }`}
          style={{
            backgroundColor: activeMainTab === 'college-contest' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
            borderColor: activeMainTab === 'college-contest' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
          }}
        >
          <GraduationCap size={15} />
          <span>College Contest</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('campus-arena')}
          className={`apple-press flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-medium transition-colors border ${
            activeMainTab === 'campus-arena'
              ? 'text-[var(--ca-accent-text)]'
              : 'text-muted hover:text-primary'
          }`}
          style={{
            backgroundColor: activeMainTab === 'campus-arena' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
            borderColor: activeMainTab === 'campus-arena' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
          }}
        >
          <Trophy size={15} className={activeMainTab === 'campus-arena' ? 'text-current' : 'text-amber-500'} />
          <span>Campus Arena</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('leaderboard')}
          className={`apple-press flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-medium transition-colors border ${
            activeMainTab === 'leaderboard'
              ? 'text-[var(--ca-accent-text)]'
              : 'text-muted hover:text-primary'
          }`}
          style={{
            backgroundColor: activeMainTab === 'leaderboard' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
            borderColor: activeMainTab === 'leaderboard' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
          }}
        >
          <Crown size={15} className={activeMainTab === 'leaderboard' ? 'text-current' : 'text-amber-500'} />
          <span>Leaderboard</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* SECTION 1: COLLEGE CONTEST (CONDUCT WEEKLY ROUNDS)      */}
      {/* ======================================================== */}
      {activeMainTab === 'college-contest' && (
        <div className="space-y-8">
          {/* Featured Next / Live Contest Hero Banner */}
          {nextUpcoming && (
            <div
              className="relative overflow-hidden rounded-2xl border p-6 sm:p-8"
              style={{
                borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 35%, var(--ca-border))',
                background: 'var(--ca-surface)',
              }}
            >
              <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
                <div className="space-y-3 max-w-xl">
                  <div className="flex items-center gap-2">
                    {nextUpcoming.status === 'active' ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-rose-500/15 text-rose-500 border border-rose-500/30">
                        <span className="h-2 w-2 rounded-full bg-rose-500" />
                        Live Now
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 12%, transparent)',
                          color: 'var(--ca-accent-solid)',
                          borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 28%, transparent)',
                        }}
                      >
                        <Calendar size={13} />
                        College Weekly Round
                      </span>
                    )}
                    <span className="text-xs text-muted font-mono">
                      Every Saturday & Sunday &bull; 48-Hour Weekend Window
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-semibold text-primary tracking-tight">
                    {nextUpcoming.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-muted leading-relaxed">
                    {nextUpcoming.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--ca-accent-solid)' }}>
                      <ShieldCheck size={14} />
                      <span>Proctored Weekend Window (Fullscreen & Tab Monitor)</span>
                    </span>
                    <span className="text-muted/50">&bull;</span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-500 font-semibold">
                      <GraduationCap size={14} />
                      <span>Points Accumulate for Your Campus</span>
                    </span>
                    <span className="text-muted/50">&bull;</span>
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      <Clock size={14} />
                      <span>90m Solve Time &bull; Zero Penalty</span>
                    </span>
                  </div>
                </div>

                {/* Live Countdown Clock */}
                <div className="w-full lg:w-auto flex flex-col items-center sm:items-end gap-4 shrink-0">
                  <ContestCountdown startTime={nextUpcoming.startTime} />

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    {nextUpcoming.status === 'active' ? (
                      <button
                        type="button"
                        onClick={(e) => handleEnterContest(e, nextUpcoming.id)}
                        className="btn-primary apple-press inline-flex items-center justify-center gap-2 rounded-xl font-medium py-2.5 px-6 text-xs"
                      >
                        <Zap size={14} />
                        <span>Enter Proctored Arena</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRegister(nextUpcoming.id)}
                          className={`apple-press inline-flex items-center justify-center gap-2 rounded-xl py-2.5 px-5 text-xs font-medium transition-colors ${
                            registeredMap[nextUpcoming.id]
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500'
                              : 'btn-primary'
                          }`}
                        >
                          {registeredMap[nextUpcoming.id] ? (
                            <>
                              <ShieldCheck size={14} />
                              <span>Registered</span>
                            </>
                          ) : (
                            <>
                              <Calendar size={14} />
                              <span>Register with College</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleEnterContest(e, nextUpcoming.id)}
                          className="btn-secondary apple-press inline-flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-xs font-medium"
                        >
                          <span>Preview Arena</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Contests Schedule & Archive */}
          <div className="space-y-5 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(
                  [
                    { key: 'all', label: 'All Rounds' },
                    { key: 'upcoming', label: 'Upcoming' },
                    { key: 'completed', label: 'Completed Archive' },
                  ] as const
                ).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`apple-press rounded-xl px-4 py-2 text-xs font-medium transition-colors border ${
                      filter === key
                        ? 'text-[var(--ca-accent-text)]'
                        : 'text-muted hover:text-primary'
                    }`}
                    style={{
                      backgroundColor: filter === key ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
                      borderColor: filter === key ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredContests.length === 0 ? (
              <EmptyState
                icon={<Trophy size={22} />}
                title="No contests match your filter"
                description="Switch filter tab to see upcoming or completed contest rounds."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredContests.map((contest) => {
                  const isPast = contest.status === 'completed';
                  const isLive = contest.status === 'active';

                  return (
                    <div
                      key={contest.id}
                      className="group overview-card-interactive relative flex flex-col justify-between rounded-xl border p-5 sm:p-6 transition-colors"
                      style={{
                        background: 'var(--ca-surface)',
                        borderColor: isLive ? 'rgba(239, 68, 68, 0.4)' : 'var(--ca-border)',
                      }}
                    >
                      <div className="space-y-3">
                        {/* Status badge & timing */}
                        <div className="flex items-center justify-between gap-2">
                          {isLive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-rose-500/10 text-rose-500 border border-rose-500/20">
                              Live now
                            </span>
                          ) : isPast ? (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium text-muted border"
                              style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
                            >
                              Completed
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium border"
                              style={{
                                backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
                                color: 'var(--ca-accent-solid)',
                                borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                              }}
                            >
                              Upcoming
                            </span>
                          )}

                          <span className="font-mono text-xs text-muted">
                            Sat & Sun Window
                          </span>
                        </div>

                        {/* Title */}
                        <h3 className="text-base font-medium text-primary group-hover:text-[var(--ca-accent-solid)] transition-colors">
                          {contest.title}
                        </h3>

                        {/* Context / Description */}
                        <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                          {contest.description}
                        </p>

                        {/* Problem breakdown pills */}
                        <div className="flex items-center gap-1.5 pt-1">
                          {contest.problems.map((p, idx) => (
                            <span
                              key={p.id}
                              className="px-2 py-0.5 rounded-sm text-xs font-mono font-medium bg-black/5 dark:bg-white/5 text-muted border border-black/5 dark:border-white/5"
                              title={`${p.title} (${p.difficulty} - ${p.points} pts)`}
                            >
                              Q{idx + 1}
                            </span>
                          ))}
                          <span className="text-xs text-muted ml-1">
                            &bull; 90m proctored window
                          </span>
                        </div>
                      </div>

                      {/* Card Action Footer */}
                      <div
                        className="mt-5 pt-4 border-t flex items-center justify-between text-xs"
                        style={{ borderColor: 'var(--ca-border)' }}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--ca-accent-solid)' }}>
                          <ShieldCheck size={13} />
                          <span>Campus Cup Graded</span>
                        </span>

                        <button
                          type="button"
                          onClick={(e) => handleEnterContest(e, contest.id)}
                          className="btn-primary apple-press inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-4 text-xs font-medium"
                        >
                          {isPast ? 'Scoreboard & Review' : isLive ? 'Enter Arena' : 'Enter Contest'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SECTION 2: CAMPUS ARENA (LEADERBOARDS & COMMUNITY)       */}
      {/* ======================================================== */}
      {activeMainTab === 'campus-arena' && (
        <div className="space-y-6">
          {/* Sub-tab Navigation */}
          <div className="flex flex-wrap items-center gap-2 border-b pb-4" style={{ borderColor: 'var(--ca-border)' }}>
            <button
              type="button"
              onClick={() => setArenaSubTab('campus-cup')}
              className={`apple-press flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors border ${
                arenaSubTab === 'campus-cup'
                  ? 'text-[var(--ca-accent-text)]'
                  : 'text-muted hover:text-primary'
              }`}
              style={{
                backgroundColor: arenaSubTab === 'campus-cup' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
                borderColor: arenaSubTab === 'campus-cup' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
              }}
            >
              <Trophy size={13} className={arenaSubTab === 'campus-cup' ? 'text-current' : 'text-amber-500'} />
              <span>Campus Cup (Colleges Leaderboard)</span>
            </button>

            <button
              type="button"
              onClick={() => setArenaSubTab('college-students')}
              className={`apple-press flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors border ${
                arenaSubTab === 'college-students'
                  ? 'text-[var(--ca-accent-text)]'
                  : 'text-muted hover:text-primary'
              }`}
              style={{
                backgroundColor: arenaSubTab === 'college-students' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
                borderColor: arenaSubTab === 'college-students' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
              }}
            >
              <GraduationCap size={13} />
              <span>College Coders (Campus Standings)</span>
            </button>

            <button
              type="button"
              onClick={() => setArenaSubTab('campus-clash')}
              className={`apple-press flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors border ${
                arenaSubTab === 'campus-clash'
                  ? 'text-[var(--ca-accent-text)]'
                  : 'text-muted hover:text-primary'
              }`}
              style={{
                backgroundColor: arenaSubTab === 'campus-clash' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
                borderColor: arenaSubTab === 'campus-clash' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
              }}
            >
              <Swords size={13} className={arenaSubTab === 'campus-clash' ? 'text-current' : 'text-rose-500'} />
              <span>Campus Rivalry Clash</span>
              <span className="rounded-full px-1.5 py-0.5 text-xs font-medium bg-amber-500/15 text-amber-500 border border-amber-500/20">
                Soon
              </span>
            </button>

            <button
              type="button"
              onClick={() => setArenaSubTab('study-groups')}
              className={`apple-press flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors border ${
                arenaSubTab === 'study-groups'
                  ? 'text-[var(--ca-accent-text)]'
                  : 'text-muted hover:text-primary'
              }`}
              style={{
                backgroundColor: arenaSubTab === 'study-groups' ? 'var(--ca-accent-solid)' : 'var(--ca-surface)',
                borderColor: arenaSubTab === 'study-groups' ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
              }}
            >
              <Users size={13} className={arenaSubTab === 'study-groups' ? 'text-current' : 'text-sky-500'} />
              <span>College Study Groups</span>
              <span className="rounded-full px-1.5 py-0.5 text-xs font-medium bg-amber-500/15 text-amber-500 border border-amber-500/20">
                Soon
              </span>
            </button>
          </div>

          {/* SUBTAB A: CAMPUS CUP (COLLEGES LEADERBOARD) */}
          {arenaSubTab === 'campus-cup' && (
            <div className="space-y-6">
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl border"
                style={{
                  borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 30%, var(--ca-border))',
                  background: 'var(--ca-surface)',
                }}
              >
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-semibold text-primary">National Campus Cup 2026</h2>
                  <p className="text-xs text-muted max-w-xl leading-relaxed">
                    Colleges ranked by collective algorithmic progress. Every challenge solved and contest point earned by verified students boosts your campus on the leaderboard.
                  </p>
                </div>
                <Link
                  to="/profile"
                  className="btn-primary py-2 px-4 text-xs font-medium shrink-0"
                >
                  <GraduationCap size={14} />
                  <span>Set Your College in Profile</span>
                </Link>
              </div>

              {collegesLoading ? (
                <div className="p-8 text-center text-xs text-muted">
                  <RefreshCw size={16} className="animate-spin mx-auto mb-2" style={{ color: 'var(--ca-accent-solid)' }} />
                  <span>Loading campus standings…</span>
                </div>
              ) : topThreeColleges.length === 0 && remainingColleges.length === 0 ? (
                <EmptyState
                  icon={<GraduationCap size={22} />}
                  title="No colleges on the leaderboard yet"
                  description="Set your college in your profile and solve challenges to represent your campus in the Campus Cup."
                  action={
                    <Link to="/profile" className="btn-primary text-xs">
                      Set My College
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-6">
                  {/* Top 3 Colleges Podium */}
                  {topThreeColleges.length > 0 && (
                    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                      {topThreeColleges.map((college, idx) => {
                        const rankNum = idx + 1;
                        const isGold = rankNum === 1;
                        const isSilver = rankNum === 2;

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

                        return (
                          <div
                            key={college.collegeName}
                            onClick={() => {
                              setSelectedCollege(college.collegeName);
                              setArenaSubTab('college-students');
                            }}
                            className="group overview-card-interactive relative flex flex-col justify-between p-5 rounded-xl border transition-colors cursor-pointer"
                            style={{
                              background: 'var(--ca-surface)',
                              borderColor: isGold
                                ? 'color-mix(in srgb, #f59e0b 35%, var(--ca-border))'
                                : 'var(--ca-border)',
                            }}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <span
                                  className={`flex h-8 w-8 items-center justify-center rounded-xl border text-xs font-semibold ${badgeBg}`}
                                >
                                  {icon}
                                </span>
                                <div>
                                  <p className="font-semibold text-sm text-primary group-hover:text-[var(--ca-accent-solid)] transition-colors">
                                    {college.collegeName}
                                  </p>
                                  <span className="text-xs text-muted">
                                    Top: {college.topStudent.name} ({college.topStudent.points} pts)
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="mt-5 flex items-end justify-between border-t pt-3" style={{ borderColor: 'var(--ca-border)' }}>
                              <div className="space-y-0.5">
                                <span className="text-xs font-medium text-muted">Campus solved</span>
                                <p className="text-xs font-medium text-primary tabular-nums">
                                  {college.totalSolved} problems ({college.studentCount} students)
                                </p>
                              </div>
                              <div className="text-right">
                                <span className="text-xs font-medium text-muted">Campus points</span>
                                <p className="font-mono text-base font-semibold text-primary tabular-nums">
                                  {college.totalPoints.toLocaleString()}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Remaining Colleges Table */}
                  {remainingColleges.length > 0 && (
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
                          <span>College / University</span>
                        </div>
                        <div className="flex items-center gap-8 sm:gap-14">
                          <span className="hidden sm:inline">Active Coders</span>
                          <span className="hidden sm:inline">Problems Solved</span>
                          <span className="w-20 text-right">Points</span>
                        </div>
                      </div>

                      <div className="divide-y" style={{ borderColor: 'var(--ca-border)' }}>
                        {remainingColleges.map((college, idx) => (
                          <div
                            key={college.collegeName}
                            onClick={() => {
                              setSelectedCollege(college.collegeName);
                              setArenaSubTab('college-students');
                            }}
                            className="cursor-pointer group flex items-center justify-between px-5 py-3 hover:bg-[var(--ca-surface-muted)] transition-colors"
                          >
                            <div className="flex items-center gap-6 min-w-0">
                              <span className="w-8 font-mono text-xs font-medium text-muted tabular-nums">
                                {String(idx + 4).padStart(2, '0')}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-primary group-hover:text-[var(--ca-accent-solid)] transition-colors">
                                  {college.collegeName}
                                </p>
                                <p className="text-xs text-muted">
                                  Top: {college.topStudent.name} ({college.topStudent.points} pts)
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-8 sm:gap-14 shrink-0">
                              <span className="hidden sm:inline text-xs font-medium text-muted tabular-nums">
                                {college.studentCount} students
                              </span>
                              <span className="hidden sm:inline text-xs font-medium text-muted tabular-nums">
                                {college.totalSolved} solved
                              </span>
                              <span
                                className="w-20 text-right font-mono text-xs font-semibold text-primary tabular-nums px-2.5 py-1 rounded-lg"
                                style={{
                                  background: 'color-mix(in srgb, var(--ca-accent-solid) 10%, var(--ca-surface-muted))',
                                  color: 'var(--ca-accent-solid)',
                                }}
                              >
                                {college.totalPoints.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB B: COLLEGE CODERS (CAMPUS STANDINGS) */}
          {arenaSubTab === 'college-students' && (
            <div className="space-y-6">
              {/* College Selector Header */}
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl border"
                style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <GraduationCap size={18} style={{ color: 'var(--ca-accent-solid)' }} />
                    <h2 className="text-base sm:text-lg font-semibold text-primary">
                      {selectedCollege ? `${selectedCollege} Campus Standings` : 'Campus Coders'}
                    </h2>
                  </div>
                  <p className="text-xs text-muted">
                    Individual rankings of students representing {selectedCollege || 'their campus'}.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {userCollege && selectedCollege !== userCollege && (
                    <button
                      type="button"
                      onClick={() => setSelectedCollege(userCollege)}
                      className="apple-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
                        color: 'var(--ca-accent-solid)',
                        borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                      }}
                    >
                      <GraduationCap size={13} />
                      <span>Switch to My College ({userCollege})</span>
                    </button>
                  )}

                  <select
                    value={selectedCollege}
                    onChange={(e) => setSelectedCollege(e.target.value)}
                    className="h-9 px-3 rounded-xl border text-xs bg-transparent text-primary outline-hidden"
                    style={{ borderColor: 'var(--ca-border)' }}
                  >
                    {colleges.map((c) => (
                      <option key={c.collegeName} value={c.collegeName}>{c.collegeName}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Students table */}
              {collegeStudents.length === 0 ? (
                <EmptyState
                  icon={<GraduationCap size={22} />}
                  title={selectedCollege ? `No coders registered for ${selectedCollege} yet` : 'No campus coders registered yet'}
                  description="Be the first to represent your campus by setting your college in your Profile."
                  action={
                    <Link to="/profile" className="btn-primary text-xs">
                      Set My College
                    </Link>
                  }
                />
              ) : (
                <div
                  className="rounded-xl border overflow-hidden"
                  style={{ borderColor: 'var(--ca-border)', background: 'var(--ca-surface)' }}
                >
                  <div
                    className="flex items-center justify-between px-5 py-3 border-b text-xs font-medium text-muted"
                    style={{ borderColor: 'var(--ca-border)' }}
                  >
                    <div className="flex items-center gap-6">
                      <span className="w-8">Campus Rank</span>
                      <span>Student Coder</span>
                    </div>
                    <div className="flex items-center gap-6 sm:gap-12">
                      <span className="hidden sm:inline">Solved</span>
                      <span className="hidden sm:inline">Streak</span>
                      <span className="w-16 text-right">Points</span>
                    </div>
                  </div>

                  <div className="divide-y" style={{ borderColor: 'var(--ca-border)' }}>
                    {collegeStudents.map((person, idx) => {
                      const rank = idx + 1;
                      const isGold = rank === 1;
                      const isSilver = rank === 2;
                      const isBronze = rank === 3;

                      return (
                        <div
                          key={person.handle}
                          className="group flex items-center justify-between px-5 py-3 hover:bg-[var(--ca-surface-muted)] transition-colors"
                        >
                          <div className="flex items-center gap-6 min-w-0">
                            <span className="w-8 font-mono text-xs font-medium text-muted tabular-nums flex items-center gap-1">
                              {isGold ? (
                                <Crown size={14} className="text-amber-400" />
                              ) : isSilver ? (
                                <Medal size={14} className="text-muted" />
                              ) : isBronze ? (
                                <Medal size={14} className="text-orange-400" />
                              ) : null}
                              <span>{String(rank).padStart(2, '0')}</span>
                            </span>

                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-xs font-medium text-primary"
                              >
                                {person.initials}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-primary">
                                  {person.name}
                                </p>
                                <p className="truncate text-xs text-muted">{person.handle}</p>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-6 sm:gap-12 shrink-0">
                            <span className="hidden sm:inline text-xs font-medium text-muted tabular-nums">
                              {person.solved}
                            </span>
                            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-muted tabular-nums">
                              <Flame size={11} className="text-orange-500" />
                              <span>{person.streak}d</span>
                            </span>
                            <span
                              className="w-16 text-right font-mono text-xs font-semibold text-primary tabular-nums px-2 py-0.5 rounded-lg"
                              style={{
                                background: 'color-mix(in srgb, var(--ca-accent-solid) 10%, var(--ca-surface-muted))',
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
          )}

          {/* SUBTAB C: CAMPUS RIVALRY CLASH (COMING SOON) */}
          {arenaSubTab === 'campus-clash' && (
            <div className="page-content relative min-h-[50vh] w-full max-w-4xl mx-auto px-4 py-8 flex flex-col justify-center items-center space-y-8">
              <div className="text-center space-y-3 max-w-xl mx-auto">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Clock size={13} />
                  <span>Coming Soon · In Active Development</span>
                </div>

                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-primary leading-tight">
                  Campus Rivalry Clash
                </h2>

                <p className="text-xs sm:text-sm text-muted leading-relaxed max-w-lg mx-auto">
                  Challenge your rival campus to a head-to-head algorithm sprint. Match up against coders from other engineering colleges, track live team momentum, and compare campus standings.
                </p>
              </div>

              <div
                className="w-full max-w-xl rounded-2xl p-6 sm:p-8 border text-center space-y-6"
                style={{
                  backgroundColor: 'var(--ca-surface)',
                  borderColor: 'var(--ca-border)',
                }}
              >
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500 border border-rose-500/20 mx-auto">
                  <Swords size={24} />
                </div>

                <div className="space-y-2">
                  <h3 className="text-lg font-medium text-primary">Head-to-Head College Showdowns are Launching Soon</h3>
                  <p className="text-xs text-muted leading-relaxed">
                    Pick your rival university, trigger real-time duel notifications, rally batchmates on WhatsApp, and earn campus cup multipliers.
                  </p>
                </div>

                {clashSubscribed ? (
                  <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-medium">
                    <CheckCircle2 size={16} />
                    <span>You're on the early access list. We'll notify you as soon as Campus Clash goes live.</span>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (clashEmail.trim().includes('@')) setClashSubscribed(true);
                    }}
                    className="flex flex-col sm:flex-row items-center justify-center gap-2 max-w-md mx-auto"
                  >
                    <input
                      type="email"
                      required
                      value={clashEmail}
                      onChange={(e) => setClashEmail(e.target.value)}
                      placeholder="College email for early access"
                      className="w-full px-4 py-2.5 rounded-xl border text-xs text-primary placeholder:text-muted focus:outline-hidden focus:ring-1 focus:ring-[var(--ca-accent-solid)] transition-colors"
                      style={{
                        backgroundColor: 'var(--ca-surface-muted)',
                        borderColor: 'var(--ca-border)',
                      }}
                    />
                    <button
                      type="submit"
                      className="btn-primary apple-press w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl font-medium text-xs"
                    >
                      <Bell size={13} />
                      <span>Notify Me</span>
                    </button>
                  </form>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-center gap-3 text-xs">
                  <Link
                    to="/problems"
                    className="inline-flex items-center gap-1.5 font-medium text-muted hover:text-primary transition-colors"
                  >
                    <span>Browse Problems</span>
                    <ArrowRight size={12} />
                  </Link>
                  <span className="text-muted">&bull;</span>
                  <Link
                    to="/interview"
                    className="inline-flex items-center gap-1.5 font-medium text-muted hover:text-primary transition-colors"
                  >
                    <span>Mock Interview</span>
                    <ArrowRight size={12} />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* SUBTAB D: COLLEGE STUDY GROUPS (COMING SOON) */}
          {arenaSubTab === 'study-groups' && (
            <div className="page-content relative min-h-[50vh] w-full max-w-4xl mx-auto px-4 py-8 flex flex-col justify-center items-center space-y-8">
              <div className="text-center space-y-3 max-w-xl mx-auto">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Clock size={13} />
                  <span>Coming Soon · In Active Development</span>
                </div>

                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-primary leading-tight">
                  College Study Groups & Squads
                </h2>

                <p className="text-xs sm:text-sm text-muted leading-relaxed max-w-lg mx-auto">
                  Form dedicated algorithmic study circles with your college batchmates. Set weekly problem-solving goals, tackle shared problem-of-the-day challenges, and track peer velocity.
                </p>
              </div>

              <div
                className="w-full max-w-xl rounded-2xl p-6 sm:p-8 border text-center space-y-6"
                style={{
                  backgroundColor: 'var(--ca-surface)',
                  borderColor: 'var(--ca-border)',
                }}
              >
                <div
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl border mx-auto"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 12%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                    color: 'var(--ca-accent-solid)',
                  }}
                >
                  <Users size={24} />
                </div>

                <div className="space-y-2">
                  <h3 className="text-lg font-medium text-primary">Campus Study Circles are Coming Soon</h3>
                  <p className="text-xs text-muted leading-relaxed">
                    Features include weekly collective sprint targets (e.g. 50 DP problems), pinned daily challenge threads, member leaderboards, and batchmate invitation links.
                  </p>
                </div>

                {groupSubscribed ? (
                  <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-medium">
                    <CheckCircle2 size={16} />
                    <span>You're on the early access list. We'll notify you as soon as Study Groups launch.</span>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (groupEmail.trim().includes('@')) setGroupSubscribed(true);
                    }}
                    className="flex flex-col sm:flex-row items-center justify-center gap-2 max-w-md mx-auto"
                  >
                    <input
                      type="email"
                      required
                      value={groupEmail}
                      onChange={(e) => setGroupEmail(e.target.value)}
                      placeholder="Email for early group access"
                      className="w-full px-4 py-2.5 rounded-xl border text-xs text-primary placeholder:text-muted focus:outline-hidden focus:ring-1 focus:ring-[var(--ca-accent-solid)] transition-colors"
                      style={{
                        backgroundColor: 'var(--ca-surface-muted)',
                        borderColor: 'var(--ca-border)',
                      }}
                    />
                    <button
                      type="submit"
                      className="btn-primary apple-press w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl font-medium text-xs"
                    >
                      <Bell size={13} />
                      <span>Notify Me</span>
                    </button>
                  </form>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-center gap-3 text-xs">
                  <Link
                    to="/problems"
                    className="inline-flex items-center gap-1.5 font-medium text-muted hover:text-primary transition-colors"
                  >
                    <span>Browse Problems</span>
                    <ArrowRight size={12} />
                  </Link>
                  <span className="text-muted">&bull;</span>
                  <Link
                    to="/interview"
                    className="inline-flex items-center gap-1.5 font-medium text-muted hover:text-primary transition-colors"
                  >
                    <span>Mock Interview</span>
                    <ArrowRight size={12} />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* SECTION 3: GLOBAL CODERS LEADERBOARD                     */}
      {/* ======================================================== */}
      {activeMainTab === 'leaderboard' && <Leaderboard embedded />}
    </div>
  );
}
