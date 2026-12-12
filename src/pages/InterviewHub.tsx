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
import { ActiveInterviewRound, InterviewerPersonaId, InterviewPresetId } from '../types/interview';
import InterviewHistoryModal from '../components/interview/InterviewHistoryModal';
import InterviewerPersonaSelector from '../components/interview/InterviewerPersonaSelector';
import HubHeader from '../components/ui/HubHeader';
import { useAuth } from '../context/AuthContext';
import { getCoachStatus } from '../services/aiService';

export default function InterviewHub() {
  const navigate = useNavigate();
  const { status: authStatus, user } = useAuth();

  const [selectedPreset, setSelectedPreset] = useState<InterviewPresetId>('faang_standard');
  const [personaId, setPersonaId] = useState<InterviewerPersonaId>('standard');
  const [practiceSignalsEnabled, setPracticeSignalsEnabled] = useState(false);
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

    // Request fullscreen synchronously from the click gesture before doing preflight requests.
    const fullscreenRequest = typeof document !== 'undefined' && document.documentElement.requestFullscreen
      ? document.documentElement.requestFullscreen().catch(() => undefined)
      : Promise.resolve(undefined);

    try {
      if (authStatus !== 'authenticated' || !user) {
        throw new Error('Sign in before starting a timed coding round with the AI interviewer.');
      }
      const coach = await getCoachStatus();
      const rate = coach.liveCoach?.voiceCreditPerMinute ?? 1;
      if (!coach.globalEnabled || !coach.liveAvailable || !coach.liveCoach?.enabled || coach.disabledModes.live_coach) {
        throw new Error('The AI interviewer is temporarily unavailable. The timed round has not started.');
      }
      if (coach.credits.remaining < rate) {
        throw new Error(`At least ${rate} Live Coach credit is required to begin. The round uses ${rate} credit per minute.`);
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access is unavailable in this browser. The timed round has not started.');
      }
      let permissionStream: MediaStream;
      try {
        permissionStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        throw new Error('Microphone permission is required. The timed round has not started.');
      }
      permissionStream.getTracks().forEach(track => track.stop());

      await fullscreenRequest;
      const round = practiceSignalsEnabled
        ? await generateInterviewRound(pid, personaId, true)
        : await generateInterviewRound(pid, personaId);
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
    <div className="page-content mx-auto w-full max-w-[1440px] px-4 pb-12 pt-6 sm:px-6 lg:px-8 space-y-10">
      {launchError && <p role="alert" className="text-sm text-rose-500">{launchError}</p>}
      <HubHeader
        badge={(
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-medium border border-[var(--ca-border)] bg-[var(--ca-surface)] text-secondary">
            <Timer size={14} strokeWidth={1.5} className="text-muted" />
            <span>Simulated interview conditions</span>
          </div>
        )}
        title="Coding Round"
        description="Practice timed 45-to-60 minute rounds pairing 1 Warm-up and 1 Anchor problem in full-screen conditions with focus tracking and technical scorecards."
        actions={(
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 text-xs font-mono tabular-nums">
            <button
              type="button"
              onClick={() => setIsHistoryModalOpen(true)}
              className="apple-press flex items-center gap-3 rounded-xl p-3 border transition-colors group text-left cursor-pointer hover:border-[var(--ca-border-strong)]"
              style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}
              title="Click to view your complete interview attempt history"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--ca-surface-muted)] text-muted border border-[var(--ca-border)]">
                <Trophy size={16} strokeWidth={1.5} />
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-sans font-medium text-muted group-hover:text-[var(--ca-accent-solid)] transition-colors">
                  <span>Rounds completed</span>
                  <ExternalLink size={12} strokeWidth={1.5} className="opacity-60 group-hover:opacity-100" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium text-primary">{totalRounds}</span>
                  <span
                    className="text-xs font-sans font-medium group-hover:underline"
                    style={{ color: 'var(--ca-accent-solid)' }}
                  >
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
                <div className="text-xs font-sans font-medium text-muted">On track rate</div>
                <div className="text-sm font-medium text-emerald-500">{passRate}%</div>
              </div>
            </div>
          </div>
        )}
      />

      <div className="rounded-xl border px-4 py-3 text-xs text-secondary" style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}>
        Voice-only AI interviewer · microphone required · <strong className="text-primary">1 Live Coach credit per minute</strong>. Your transcript and separate reasoning feedback stay in this browser's interview history.
      </div>

      <label className="flex items-start gap-3 rounded-xl border p-4 text-xs text-secondary" style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}>
        <input
          type="checkbox"
          checked={practiceSignalsEnabled}
          onChange={(event) => setPracticeSignalsEnabled(event.target.checked)}
          className="mt-0.5 accent-[var(--ca-accent-solid)]"
        />
        <span>
          <span className="block font-medium text-primary">Include optional speech-timing practice signals</span>
          <span className="mt-1 block leading-relaxed">If enabled, your report can show response timing and changes in speaking pace with transcript evidence. This is private practice feedback; no raw audio or code activity trace is saved, and it does not change your technical score.</span>
        </span>
      </label>

      <div className="rounded-2xl border p-5" style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}>
        <InterviewerPersonaSelector value={personaId} onChange={setPersonaId} />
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
                className={`group overview-card-interactive rounded-2xl p-6 border cursor-pointer transition-colors flex flex-col justify-between space-y-6 relative overflow-hidden ${
                  isSelected
                    ? 'border-[var(--ca-accent-solid)]'
                    : 'hover:border-[var(--ca-border-strong)]'
                }`}
                style={{
                  backgroundColor: isSelected
                    ? 'color-mix(in srgb, var(--ca-accent-solid) 6%, var(--ca-surface))'
                    : 'var(--ca-surface)',
                  borderColor: isSelected ? 'var(--ca-accent-solid)' : 'var(--ca-border)',
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className="flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-medium border tabular-nums"
                      style={{
                        color: 'var(--ca-accent-solid)',
                        backgroundColor: 'color-mix(in srgb, var(--ca-accent-solid) 10%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--ca-accent-solid) 24%, transparent)',
                      }}
                    >
                      <Clock size={12} strokeWidth={1.5} />
                      {preset.durationMinutes} Minutes
                    </span>
                  </div>

                  <h3 className="text-lg font-medium text-primary group-hover:text-[var(--ca-accent-solid)] transition-colors">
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
                    className="btn-primary apple-press flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium"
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
    </div>
  );
}
