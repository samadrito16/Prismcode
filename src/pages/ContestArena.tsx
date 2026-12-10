import { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  Crown,
  Eye,
  GraduationCap,
  Maximize2,
  Medal,
  ShieldAlert,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { contestService } from '../services/contestService';
import type { Contest, ContestParticipantStanding } from '../types/contest';
import { useAuth } from '../context/AuthContext';
import { CardSkeleton } from '../components/ui/LoadingSkeleton';
import FocusGuardBanner from '../components/interview/FocusGuardBanner';
import { FocusedAiCoach } from '../components/ai/FocusedAiCoach';
import { LiveDebriefButton } from '../components/ai/LiveDebriefButton';
import {
  isAppFullscreen,
  requestAppFullscreen,
  onFullscreenChange,
  exitAppFullscreen,
} from '../lib/fullscreen';

export default function ContestArena() {
  const { contestId } = useParams<{ contestId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [contest, setContest] = useState<Contest | null>(null);
  const [standings, setStandings] = useState<ContestParticipantStanding[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [activeTab, setActiveTab] = useState<'problems' | 'scoreboard'>('problems');
  const [collegeFilter, setCollegeFilter] = useState<string>('all');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isContestFinished, setIsContestFinished] = useState(() => {
    try {
      return localStorage.getItem(`prismcode_contest_finished_${contestId}`) === 'true';
    } catch {
      return false;
    }
  });
  const [finishReason, setFinishReason] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`prismcode_contest_finish_reason_${contestId}`) || null;
    } catch {
      return null;
    }
  });
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);

  // Proctoring Telemetry State
  const [tabSwitches, setTabSwitches] = useState<number>(0);
  const [tabSwitchAlert, setTabSwitchAlert] = useState<number | null>(null);
  const [fullscreenExits, setFullscreenExits] = useState<number>(() => {
    try {
      const stored = sessionStorage.getItem(`prismcode_contest_fs_exits_${contestId}`);
      return stored ? parseInt(stored, 10) : 0;
    } catch {
      return 0;
    }
  });
  const [fullscreenExitAlert, setFullscreenExitAlert] = useState<boolean>(false);
  const [isFullscreenActive, setIsFullscreenActive] = useState<boolean>(() => isAppFullscreen());

  const [userSolves, setUserSolves] = useState<Record<string, { status: 'accepted' | 'wrong_answer'; elapsedMinutes: number }>>(() => {
    try {
      const stored = localStorage.getItem(`prismcode_contest_solves_${contestId}`);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const userCollege = (user as any)?.university || '';
  const isFinishedRef = useRef(isContestFinished);
  isFinishedRef.current = isContestFinished;

  // Intercept keyboard shortcuts (Ctrl+K, Cmd+K, Alt+Left/Right) for proctored lockdown
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  // Monitor visibilitychange / Tab switching
  useEffect(() => {
    if (isContestFinished) return;

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        if (isFinishedRef.current) return;

        setTabSwitches((prev) => {
          const nextCount = prev + 1;

          // Auto-submit if candidate switches tabs 4 times
          if (nextCount >= 4) {
            setIsContestFinished(true);
            const reason = 'Auto-submitted: Exceeded maximum allowed tab switches (4)';
            setFinishReason(reason);
            try {
              localStorage.setItem(`prismcode_contest_finished_${contestId}`, 'true');
              localStorage.setItem(`prismcode_contest_finish_reason_${contestId}`, reason);
            } catch {}
            if (document.fullscreenElement) {
              document.exitFullscreen().catch(() => {});
            }
            return nextCount;
          }

          setTabSwitchAlert(nextCount);
          return nextCount;
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isContestFinished, contestId]);

  // Monitor Fullscreen status & auto-submit on 3rd exit
  useEffect(() => {
    const unsubscribe = onFullscreenChange((isFs) => {
      setIsFullscreenActive(isFs);

      if (!isFs && !isFinishedRef.current) {
        setFullscreenExits((prev) => {
          const nextCount = prev + 1;
          try {
            sessionStorage.setItem(`prismcode_contest_fs_exits_${contestId}`, String(nextCount));
          } catch {}

          // Auto-submit if candidate exits fullscreen 3 times
          if (nextCount >= 3) {
            setIsContestFinished(true);
            const reason = 'Auto-submitted: Exceeded maximum allowed fullscreen exits (3)';
            setFinishReason(reason);
            setFullscreenExitAlert(false);
            try {
              localStorage.setItem(`prismcode_contest_finished_${contestId}`, 'true');
              localStorage.setItem(`prismcode_contest_finish_reason_${contestId}`, reason);
            } catch {}
            return nextCount;
          }

          setFullscreenExitAlert(true);
          return nextCount;
        });
      } else {
        setFullscreenExitAlert(false);
      }
    });

    return unsubscribe;
  }, [contestId]);

  const handleEnterFullscreen = async () => {
    const ok = await requestAppFullscreen();
    if (ok) {
      setIsFullscreenActive(true);
      setFullscreenExitAlert(false);
    }
  };

  const handleOpenProblem = async (e: React.MouseEvent, problemId: string) => {
    e.preventDefault();
    if (!isAppFullscreen()) {
      await requestAppFullscreen();
    }
    navigate(`/workspace/${problemId}?contestId=${contest?.id || contestId}`);
  };

  const handleFinishContest = () => {
    setIsContestFinished(true);
    setShowFinishConfirm(false);
    const reason = 'Contest session completed! Final scores and Campus Cup standings recorded.';
    setFinishReason(reason);
    try {
      localStorage.setItem(`prismcode_contest_finished_${contestId}`, 'true');
      localStorage.setItem(`prismcode_contest_finish_reason_${contestId}`, reason);
    } catch {}
    exitAppFullscreen().catch(() => {});
  };

  // Load contest metadata & scoreboard & refresh local solves
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (!contestId) return;
      try {
        setStatus('loading');
        const [c, s] = await Promise.all([
          contestService.getContest(contestId),
          contestService.getStandings(contestId),
        ]);
        if (mounted) {
          setContest(c);
          if (c?.status === 'completed') setIsContestFinished(true);
          setStandings(s);
          setStatus('ready');
        }
      } catch {
        if (mounted) setStatus('error');
      }
    };
    load();

    // Sync latest solves from localStorage
    try {
      const stored = localStorage.getItem(`prismcode_contest_solves_${contestId}`);
      if (stored) setUserSolves(JSON.parse(stored));
    } catch {}

    const timer = setInterval(() => {
      if (!isFinishedRef.current) {
        setElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);

    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [contestId]);

  useEffect(() => {
    if (!contest || contest.status === 'completed') return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const refresh = async () => {
      try {
        const latest = await contestService.getContest(contest.id);
        if (!cancelled && latest?.status === 'completed') {
          setContest(latest);
          setIsContestFinished(true);
          return;
        }
      } catch {
        // The existing contest remains visible while completion is checked again.
      }
      if (!cancelled) timer = setTimeout(refresh, 15_000);
    };
    const untilEnd = Date.parse(contest.endTime) - Date.now();
    if (!Number.isFinite(untilEnd)) return;
    timer = setTimeout(refresh, Math.min(Math.max(0, untilEnd + 500), 2_147_000_000));
    return () => { cancelled = true; clearTimeout(timer); };
  }, [contest]);

  const totalPossiblePoints = useMemo(() => {
    return contest?.problems.reduce((sum, p) => sum + p.points, 0) || 1800;
  }, [contest]);

  const myScore = useMemo(() => {
    let score = 0;
    if (!contest) return 0;
    contest.problems.forEach((p) => {
      if (userSolves[p.problemId]?.status === 'accepted') {
        score += p.points;
      }
    });
    return score;
  }, [contest, userSolves]);

  const formattedTimer = useMemo(() => {
    const standardSolveLimitSeconds = 90 * 60; // 90 minutes solve time
    const remaining = Math.max(0, standardSolveLimitSeconds - elapsedSeconds);
    const m = Math.floor(remaining / 60);
    const s = remaining % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [elapsedSeconds]);

  const collegesList = useMemo(() => {
    const set = new Set<string>();
    standings.forEach((s) => {
      if (s.university) set.add(s.university);
    });
    return Array.from(set);
  }, [standings]);

  const filteredStandings = useMemo(() => {
    if (collegeFilter === 'all') return standings;
    const q = collegeFilter.toLowerCase();
    const list = standings.filter((s) => s.university && s.university.toLowerCase().includes(q));
    return list.map((s, idx) => ({ ...s, rank: idx + 1 }));
  }, [standings, collegeFilter]);

  if (status === 'loading') {
    return (
      <div className="mx-auto max-w-[1240px] px-4 py-8 space-y-6">
        <CardSkeleton rows={4} />
      </div>
    );
  }

  if (!contest) {
    return (
      <div className="mx-auto max-w-[1240px] px-4 py-12 text-center space-y-4">
        <h2 className="text-xl font-medium text-primary">Contest Not Found</h2>
        <Link to="/contests" className="btn-primary text-xs py-2 px-4">
          Back to Contests
        </Link>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col text-primary"
      style={{ background: 'var(--ca-canvas)' }}
    >
      {/* 1. FocusGuard Proctoring Alert Banner */}
      {tabSwitchAlert && !isContestFinished && (
        <FocusGuardBanner
          tabSwitches={tabSwitchAlert}
          onDismiss={() => setTabSwitchAlert(null)}
        />
      )}

      {/* 2. Fullscreen Exit Alert Banner (Strike system: 3 exits = auto-submit) */}
      {fullscreenExitAlert && !isContestFinished && (
        <div className="w-full bg-rose-500/15 border-b border-rose-500/30 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between font-medium">
          <div className="flex items-center gap-2">
            <ShieldAlert size={16} strokeWidth={1.5} className="text-rose-500 shrink-0" />
            <span>
              Proctoring Alert: Fullscreen exited ({fullscreenExits}/3 strikes). Live contests must remain in fullscreen mode. Exiting fullscreen mode 3 times automatically submits your contest.
            </span>
          </div>
          <button
            type="button"
            onClick={handleEnterFullscreen}
            className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-medium transition-colors shrink-0 ml-3"
          >
            Re-enter Fullscreen ({3 - fullscreenExits} strikes remaining)
          </button>
        </div>
      )}

      {/* 3. Auto-Submit / Finished Banner */}
      {isContestFinished && (
        <div
          className="w-full px-4 py-3 text-center text-xs font-medium flex items-center justify-center gap-3"
          style={{ background: 'var(--ca-accent-solid)', color: 'var(--ca-accent-text)' }}
        >
          <CheckCircle2 size={16} strokeWidth={1.5} />
          <span>
            {finishReason || 'Contest session completed. Final scores and Campus Cup standings recorded.'}
          </span>
          <Link
            to="/contests"
            className="apple-press ml-2 px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg font-medium transition-colors text-xs"
            style={{ color: 'var(--ca-accent-text)' }}
          >
            Return to Contests Hub
          </Link>
        </div>
      )}

      <div className="mx-auto max-w-[1280px] w-full px-4 py-5 sm:px-6 lg:px-8 space-y-6 flex-1">
        {/* Sticky Top Proctored Header Bar */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-xl border"
          style={{ background: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
        >
          <div className="flex items-center gap-3">
            <Link
              to="/contests"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-muted hover:text-primary transition-colors"
              style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
              title="Back to Contests"
            >
              <ArrowLeft size={16} strokeWidth={1.5} />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-medium text-primary tracking-tight">
                  {contest.title}
                </h1>
                <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                  Proctored arena
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted mt-0.5">
                <span className="font-mono">Saturday &amp; Sunday Window</span>
                {userCollege && (
                  <>
                    <span>&bull;</span>
                    <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--ca-accent-solid)' }}>
                      <GraduationCap size={12} strokeWidth={1.5} />
                      {userCollege}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Proctoring Status & Timer */}
          <div className="flex flex-wrap items-center gap-3 self-end sm:self-center tabular-nums">
            {/* Proctoring Live Telemetry Badge */}
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium"
              style={{
                borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 32%, transparent)',
                backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
                color: 'var(--ca-accent-solid)',
              }}
            >
              <ShieldCheck size={14} strokeWidth={1.5} className="shrink-0" />
              <span>Tabs: {tabSwitches}/4</span>
              <span className="text-muted/40">&bull;</span>
              <span>FS Exits: {fullscreenExits}/3</span>
              <span className="text-muted/40">&bull;</span>
              <span>{isFullscreenActive ? 'Fullscreen' : 'Windowed'}</span>
            </div>

            {/* Score Display */}
            <div className="text-right pr-2">
              <span className="text-xs font-medium text-muted block">Score</span>
              <span className="font-mono text-sm sm:text-base font-medium text-primary">
                {myScore} <span className="text-muted text-xs font-normal">/ {totalPossiblePoints} pts</span>
              </span>
            </div>

            {/* Live Solve Countdown */}
            <div className="flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock size={14} strokeWidth={1.5} />
              <span className="font-mono text-sm sm:text-base font-medium">
                {formattedTimer}
              </span>
            </div>

            {/* Fullscreen Button */}
            {!isFullscreenActive && (
              <button
                type="button"
                onClick={handleEnterFullscreen}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors text-primary hover:bg-black/5 dark:hover:bg-white/5"
                style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
                title="Enter Fullscreen"
              >
                <Maximize2 size={14} strokeWidth={1.5} />
                <span className="hidden sm:inline">Fullscreen</span>
              </button>
            )}

            {/* Finish Contest Button */}
            {!isContestFinished && (
              <button
                type="button"
                onClick={() => setShowFinishConfirm(true)}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs transition-colors"
              >
                Finish Contest
              </button>
            )}
          </div>
        </div>

        {/* Fullscreen Mandatory Lockdown Gate: strictly prohibits using contest while windowed */}
        {!isFullscreenActive && !isContestFinished && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs select-none">
            <div
              className="apple-glass-sheet max-w-md w-full rounded-2xl border p-6 sm:p-7 space-y-5 text-center"
              style={{ borderColor: 'var(--ca-border)' }}
            >
              <div className="mx-auto w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-500">
                <ShieldAlert size={24} strokeWidth={1.5} />
              </div>

              <div className="space-y-2">
                <h3 className="text-lg font-medium text-primary tracking-tight">
                  Fullscreen Lockdown Required
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  Contest arena requires <span className="font-medium text-primary">Exclusive Fullscreen Mode</span>. External screen switching and windowed solving are prohibited.
                </p>
              </div>

              <div className="p-4 rounded-xl border bg-amber-500/10 border-amber-500/25 text-left text-xs space-y-1.5 tabular-nums">
                <div className="flex items-center justify-between font-medium text-amber-700 dark:text-amber-400">
                  <span>Proctoring strike counter</span>
                  <span className="font-mono">{fullscreenExits} / 3 strikes</span>
                </div>
                <p className="text-xs text-muted">
                  Exiting fullscreen mode 3 times automatically submits and seals your contest score.
                </p>
              </div>

              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleEnterFullscreen}
                  className="btn-primary w-full py-3 px-4 rounded-lg text-xs font-medium flex items-center justify-center gap-2"
                >
                  <Maximize2 size={16} strokeWidth={1.5} />
                  <span>Enter Fullscreen Mode</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinishContest}
                  className="w-full py-2 px-4 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-500/10 transition-colors"
                >
                  Abandon &amp; Auto-Submit Contest
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Arena Navigation Tabs */}
        <div className="flex items-center gap-2 border-b pb-4" style={{ borderColor: 'var(--ca-border)' }}>
          <button
            type="button"
            onClick={() => setActiveTab('problems')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeTab === 'problems'
                ? 'btn-primary'
                : 'text-muted hover:text-primary border'
            }`}
            style={activeTab === 'problems' ? {} : { background: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
          >
            <Code2 size={14} strokeWidth={1.5} />
            <span>Contest Problems ({contest.problems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scoreboard')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeTab === 'scoreboard'
                ? 'btn-primary'
                : 'text-muted hover:text-primary border'
            }`}
            style={activeTab === 'scoreboard' ? {} : { background: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
          >
            <Trophy size={14} strokeWidth={1.5} />
            <span>Live Scoreboard</span>
          </button>
        </div>

        {/* PROBLEMS TAB */}
        {activeTab === 'problems' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {contest.problems.map((prob, idx) => {
                const diffColors = {
                  Easy: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
                  Medium: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
                  Hard: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
                }[prob.difficulty];

                const userSolve = userSolves[prob.problemId];
                const isAccepted = userSolve?.status === 'accepted';

                return (
                  <div
                    key={prob.id}
                    className="rounded-xl border p-5 sm:p-6 transition-colors flex flex-col justify-between"
                    style={{
                      background: 'var(--ca-surface)',
                      borderColor: isAccepted ? 'rgba(16, 185, 129, 0.4)' : 'var(--ca-border)',
                    }}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 tabular-nums">
                        <span className="font-mono text-xs font-medium text-muted">
                          Problem 0{idx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-sm text-xs font-medium border ${diffColors}`}>
                            {prob.difficulty}
                          </span>
                          <span
                            className="font-mono text-xs font-medium text-primary px-2 py-0.5 rounded-sm border"
                            style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
                          >
                            {prob.points} pts
                          </span>
                        </div>
                      </div>

                      <h3 className="text-base font-medium text-primary">
                        {prob.title}
                      </h3>

                      {isAccepted ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20 tabular-nums">
                          <CheckCircle2 size={14} strokeWidth={1.5} />
                          <span>Solved (+{userSolve.elapsedMinutes}m)</span>
                        </div>
                      ) : (
                        <p className="text-xs text-muted">
                          Solve challenge and submit to unlock {prob.points} points.
                        </p>
                      )}
                    </div>

                    {contest.status === 'completed' && <div className="mt-4">
                      <LiveDebriefButton scope={{ contestId: contest.id }} page={{
                        problemId: prob.problemId, title: prob.title,
                        result: userSolve ? `Solved in ${userSolve.elapsedMinutes} minutes.` : 'No solve recorded.',
                      }} />
                      <FocusedAiCoach mode="debrief" title="Contest Upsolving"
                        scope={{ contestId: contest.id, problemId: prob.problemId }}
                        logs={JSON.stringify({ title: prob.title, difficulty: prob.difficulty, result: userSolve })}
                        actions={[{ label: 'Upsolve with AI', prompt: 'Explain a reasonable approach for this completed contest problem and suggest how to practice it. Use only known results, and do not invent submission details.' }]} />
                    </div>}
                    <div className="mt-5 pt-4 border-t flex items-center justify-between tabular-nums" style={{ borderColor: 'var(--ca-border)' }}>
                      <span className="text-xs text-muted font-mono">
                        {prob.solvedCount > 0 ? `${prob.solvedCount} solves` : 'Open challenge'}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => handleOpenProblem(e, prob.problemId)}
                        className={`inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg text-xs font-medium transition-colors ${
                          isAccepted
                            ? 'border text-muted hover:text-primary hover:bg-black/5 dark:hover:bg-white/5'
                            : 'btn-primary'
                        }`}
                        style={isAccepted ? { background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' } : {}}
                      >
                        {isAccepted ? 'Review Solution' : 'Solve Challenge'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SCOREBOARD TAB */}
        {activeTab === 'scoreboard' && (
          <div className="space-y-5">
            {/* College Filter Toolbar */}
            <div
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border"
              style={{ background: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
            >
              <div className="flex items-center gap-2">
                <GraduationCap size={16} strokeWidth={1.5} className="text-muted shrink-0" />
                <span className="text-xs font-medium text-primary">Filter Campus Standings:</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCollegeFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    collegeFilter === 'all'
                      ? 'btn-primary'
                      : 'text-muted hover:text-primary border'
                  }`}
                  style={collegeFilter === 'all' ? {} : { background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
                >
                  All Universities
                </button>

                {userCollege && (
                  <button
                    type="button"
                    onClick={() => setCollegeFilter(userCollege)}
                    className={`apple-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      collegeFilter.toLowerCase() === userCollege.toLowerCase()
                        ? 'btn-primary'
                        : 'border'
                    }`}
                    style={
                      collegeFilter.toLowerCase() === userCollege.toLowerCase()
                        ? undefined
                        : {
                            color: 'var(--ca-accent-solid)',
                            backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
                            borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 30%, transparent)',
                          }
                    }
                  >
                    <GraduationCap size={14} strokeWidth={1.5} />
                    <span>My College ({userCollege})</span>
                  </button>
                )}

                <select
                  value={collegeFilter}
                  onChange={(e) => setCollegeFilter(e.target.value)}
                  className="h-8 px-2.5 rounded-lg border text-xs text-primary outline-hidden focus:ring-1 focus:ring-[var(--ca-accent-solid)]"
                  style={{ background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
                >
                  <option value="all">Select Specific Campus...</option>
                  {collegesList.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Standings Table */}
            <div
              className="rounded-xl border overflow-hidden"
              style={{ background: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
            >
              <div
                className="flex items-center justify-between px-5 py-3 border-b text-xs font-medium text-muted"
                style={{ borderColor: 'var(--ca-border)' }}
              >
                <div className="flex items-center gap-6">
                  <span className="w-8">Rank</span>
                  <span>Contestant &amp; Campus</span>
                </div>
                <div className="flex items-center gap-8 sm:gap-14">
                  <span className="hidden sm:inline">Problems (Q1-Q4)</span>
                  <span className="hidden sm:inline">Solve Time</span>
                  <span className="w-16 text-right">Score</span>
                </div>
              </div>

              {filteredStandings.length === 0 ? (
                <div className="p-8 text-center text-muted text-xs">
                  <Trophy size={24} strokeWidth={1.5} className="mx-auto mb-2 text-muted opacity-50" />
                  <p className="font-medium text-primary">No submissions recorded yet for this contest.</p>
                  <p className="mt-1">Solve the contest challenges to appear on the live scoreboard.</p>
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--ca-border)' }}>
                {filteredStandings.map((participant) => {
                  const isGold = participant.rank === 1;
                  const isSilver = participant.rank === 2;
                  const isBronze = participant.rank === 3;

                  return (
                    <div
                      key={participant.userId}
                      className="flex items-center justify-between px-5 py-3 hover:bg-black/5 dark:hover:bg-white/5 transition-colors tabular-nums"
                    >
                      {/* Rank & Identity */}
                      <div className="flex items-center gap-5 min-w-0">
                        <span className="w-8 font-mono text-xs font-medium flex items-center gap-1">
                          {isGold ? (
                            <Crown size={14} strokeWidth={1.5} className="text-amber-500" />
                          ) : isSilver ? (
                            <Medal size={14} strokeWidth={1.5} className="text-muted" />
                          ) : isBronze ? (
                            <Medal size={14} strokeWidth={1.5} className="text-amber-700" />
                          ) : null}
                          <span className="text-primary">{String(participant.rank).padStart(2, '0')}</span>
                        </span>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-xs font-medium text-primary">
                              {participant.displayName}
                            </p>
                            <span className="text-xs text-muted">@{participant.handle}</span>
                          </div>
                          {participant.university && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--ca-accent-solid)' }}>
                              <GraduationCap size={12} strokeWidth={1.5} />
                              {participant.university}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Problem breakdown & Score */}
                      <div className="flex items-center gap-8 sm:gap-14 shrink-0">
                        <div className="hidden sm:flex items-center gap-1.5 font-mono text-xs">
                          {Object.entries(participant.problemResults).map(([qid, res]) => (
                            <span
                              key={qid}
                              className={`px-1.5 py-0.5 rounded-sm text-xs font-medium ${
                                res.status === 'accepted'
                                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                                  : res.status === 'wrong_answer'
                                  ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                                  : 'text-muted border'
                              }`}
                              style={res.status === 'unattempted' ? { background: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' } : {}}
                              title={res.status === 'accepted' ? `Solved at ${res.solvedAtMinutes}m` : res.status}
                            >
                              {res.status === 'accepted' ? '✓' : res.status === 'wrong_answer' ? '✗' : '-'}
                            </span>
                          ))}
                        </div>

                        <span className="hidden sm:inline font-mono text-xs text-muted">
                          {participant.totalTimeMinutes}m
                        </span>

                        <span
                          className="w-20 text-right font-mono text-xs font-medium border px-2.5 py-1 rounded-md"
                          style={{
                            color: 'var(--ca-accent-solid)',
                            backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
                            borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                          }}
                        >
                          {participant.totalScore}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Finish Contest Confirmation Modal */}
      {showFinishConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div
            className="apple-glass-sheet max-w-md w-full rounded-2xl border p-6 space-y-4"
            style={{ borderColor: 'var(--ca-border)' }}
          >
            <h3 className="text-base font-medium text-primary">Finish and Submit Contest?</h3>
            <p className="text-xs text-muted leading-relaxed">
              Are you ready to submit your contest attempt? Your score of <span className="font-medium text-primary tabular-nums">{myScore} pts</span> will be locked in and added to your campus total for the National Campus Cup.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowFinishConfirm(false)}
                className="btn-secondary px-4 py-2 rounded-lg text-xs font-medium"
              >
                Continue Solving
              </button>
              <button
                type="button"
                onClick={handleFinishContest}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white transition-colors"
              >
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
