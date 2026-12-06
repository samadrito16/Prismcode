import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Play,
  Timer,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import { INTERVIEW_PRESETS } from '../data/interview/presets';
import { generateInterviewRound } from '../data/interview/roundGenerator';
import { computeInterviewScorecard } from '../lib/interview/scoring';
import {
  getInterviewHistory,
  getStoredActiveRound,
  saveInterviewHistoryItem,
  saveStoredActiveRound,
} from '../lib/interview/progress';
import { ActiveInterviewRound, InterviewPresetId } from '../types/interview';
import { InteractiveInterviewLaunch } from '../components/interview/InteractiveInterviewLaunch';
import InterviewHistoryModal from '../components/interview/InterviewHistoryModal';

export default function InterviewHub() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'proctored' | 'coding_interactive' | 'system_design'>('proctored');

  const [selectedPreset, setSelectedPreset] = useState<InterviewPresetId>('faang_standard');
  const [launchError, setLaunchError] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Auto-submit any unfinished round if candidate is on Hub (since they are out of full-screen)
  useEffect(() => {
    const existing = getStoredActiveRound();
    if (existing?.hasStarted && !existing.isCompleted) {
      const finished: ActiveInterviewRound = {
        ...existing,
        isCompleted: true,
        submittedAt: Date.now(),
        autoSubmitReason: 'Auto-submitted: Left the interview',
      };
      const scorecard = computeInterviewScorecard(finished);
      saveInterviewHistoryItem(scorecard);
      saveStoredActiveRound(null);
    }
  }, []);

  const history = useMemo(() => getInterviewHistory(), []);

  // Compute telemetry summary from history
  const totalRounds = history.length;
  const passedRounds = history.filter(
    (h) => h.verdict === 'STRONG HIRE' || h.verdict === 'HIRE'
  ).length;
  const passRate = totalRounds > 0 ? Math.round((passedRounds / totalRounds) * 100) : 0;

  const handleLaunchRound = async (presetId?: InterviewPresetId) => {
    setIsGenerating(true);
    setLaunchError('');
    const pid = presetId || selectedPreset;

    // Request fullscreen on user gesture
    if (typeof document !== 'undefined' && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }

    try {
      const round = await generateInterviewRound(pid);
      saveStoredActiveRound(round);
      navigate(`/interview/${round.id}`);
    } catch (error) {
      void document.exitFullscreen?.().catch(() => {});
      setLaunchError(error instanceof Error ? error.message : 'Could not start this round.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 lg:px-9 space-y-10 animate-in fade-in duration-300">
      <nav aria-label="Interview modes" className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-1">
        {([['proctored', 'Proctored Timed Rounds'], ['coding_interactive', 'Interactive AI Coding Interview'],
          ['system_design', 'System Design Studio']] as const).map(([id, title]) =>
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}
            className={'rounded-lg px-3 py-2 text-sm ' + (mode === id ? 'bg-[var(--ca-accent-solid)] text-[var(--ca-accent-text)]' : 'text-muted hover:text-primary')}>
            {title}
          </button>)}
      </nav>
      {mode !== 'proctored' ? <InteractiveInterviewLaunch key={mode} kind={mode} /> : <>
      {launchError && <p role="alert" className="text-sm text-rose-500">{launchError}</p>}
      <div
        className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b"
        style={{ borderColor: 'var(--ca-border)' }}
      >
        <div className="max-w-4xl space-y-3">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-medium border border-[var(--ca-border)] bg-[var(--ca-surface)] text-secondary">
            <Timer size={14} strokeWidth={1.5} className="text-muted" />
            <span>Simulated interview conditions</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-medium tracking-tight text-primary">
            Mock Technical Interview
          </h1>
          <p className="text-sm text-muted leading-relaxed">
            Face timed 45-to-60 minute rounds pairing 1 Warm-up and 1 Anchor problem in full-screen proctored conditions with focus tracking and Big-O scorecards.
          </p>
        </div>

        {/* Telemetry Stats Strip */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 text-xs font-mono shrink-0 tabular-nums">
          {/* Clickable Rounds Completed Tile (Opens Attempt History Modal) */}
          <button
            type="button"
            onClick={() => setIsHistoryModalOpen(true)}
            className="flex items-center gap-3 rounded-xl p-3 border transition-colors group text-left cursor-pointer hover:border-[var(--ca-border-strong)]"
            style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}
            title="Click to view your complete interview attempt history"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--ca-surface-muted)] text-muted border border-[var(--ca-border)]">
              <Trophy size={16} strokeWidth={1.5} />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-sans font-medium text-muted group-hover:text-indigo-400 transition-colors">
                <span>Rounds completed</span>
                <ExternalLink size={12} strokeWidth={1.5} className="opacity-60 group-hover:opacity-100" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-medium text-primary">{totalRounds}</span>
                <span className="text-xs font-sans text-indigo-400 font-medium group-hover:underline">
                  View History →
                </span>
              </div>
            </div>
          </button>

          <div
            className="flex items-center gap-2.5 rounded-xl p-3 border"
            style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--ca-surface-muted)] text-muted border border-[var(--ca-border)]">
              <TrendingUp size={16} strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-xs font-sans font-medium text-muted">Hire rate</div>
              <div className="text-sm font-medium text-emerald-500">{passRate}%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Presets Selection Section */}
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-medium text-primary">Select Interview Format</h2>
          <p className="text-xs text-muted">Choose your desired round length and evaluation benchmark.</p>
        </div>

        {/* 3 Clean Preset Cards (No P1/P2 difficulty labels, no divider line, no focus guard pill) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {INTERVIEW_PRESETS.map((preset) => {
            const isSelected = selectedPreset === preset.id;
            return (
              <div
                key={preset.id}
                onClick={() => setSelectedPreset(preset.id)}
                className={`group rounded-2xl p-6 border cursor-pointer transition-colors flex flex-col justify-between space-y-6 relative overflow-hidden ${
                  isSelected
                    ? 'border-[var(--ca-accent-solid)] bg-indigo-500/5'
                    : 'hover:border-[var(--ca-border-strong)]'
                }`}
                style={{
                  backgroundColor: isSelected ? undefined : 'var(--ca-surface)',
                  borderColor: isSelected ? undefined : 'var(--ca-border)',
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-medium text-indigo-500 bg-indigo-500/10 border border-indigo-500/20 tabular-nums">
                      <Clock size={12} strokeWidth={1.5} />
                      {preset.durationMinutes} Minutes
                    </span>
                  </div>

                  <h3 className="text-lg font-medium text-primary group-hover:text-indigo-400 transition-colors">
                    {preset.title}
                  </h3>
                  <p className="text-xs text-muted leading-relaxed">
                    {preset.description}
                  </p>
                </div>

                {/* Clean Start Round Action without horizontal divider line or focus guard */}
                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLaunchRound(preset.id);
                    }}
                    disabled={isGenerating}
                    className="btn-primary flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium"
                  >
                    <Play size={14} strokeWidth={1.5} />
                    <span>Start Round</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interview Attempt History Modal (Opened by clicking Rounds Completed) */}
      <InterviewHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        history={history}
      />
      </>}
    </div>
  );
}
