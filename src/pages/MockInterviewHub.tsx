import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ClipboardList, Clock, FileText, GraduationCap, History, Layers3, Loader2, Mic, MicOff, Play, Rocket, Target, Trash2, Upload, Video, VideoOff } from 'lucide-react';
import HubHeader from '../components/ui/HubHeader';
import { SpeakerContributions } from '../components/interview/SpeakerContributions';
import InterviewerPersonaSelector from '../components/interview/InterviewerPersonaSelector';
import { getInterviewFormat, INTERVIEW_FORMATS } from '../lib/mockInterviewFormats';
import { COMPANY_INTERVIEW_SIMULATIONS, type CompanySimulation, getCompanySimulationLabel } from '../lib/companyInterviewSimulations';
import { getInterviewerPersonaLabel } from '../lib/interview/personas';
import type { InterviewerPersonaId } from '../types/interview';
import { computeInterviewPracticeSignals } from '../lib/interview/practiceSignals';
import { useInterviewCamera } from '../hooks/useInterviewCamera';
import { useLiveInterview } from '../hooks/useLiveInterview';
import {
  mockInterviewApi,
  type InterviewFormat,
  type InterviewLevel,
  type InterviewType,
  type StoredInterviewSession,
  type StoredResumeRecord,
} from '../lib/mockInterviewApi';

type GithubPreview = Awaited<ReturnType<typeof mockInterviewApi.inspectProfiles>>['github'];
type LinkedinPreview = Awaited<ReturnType<typeof mockInterviewApi.inspectProfiles>>['linkedin'];
type RepositoryPreview = Awaited<ReturnType<typeof mockInterviewApi.inspectProfiles>>['repository'];
type ProjectPagePreview = Awaited<ReturnType<typeof mockInterviewApi.inspectProfiles>>['project'];
type ProfileInspection = Awaited<ReturnType<typeof mockInterviewApi.inspectProfiles>>;

function projectInputsKey(githubUrl: string, githubRepoUrl: string, projectUrl: string): string {
  return [githubUrl.trim(), githubRepoUrl.trim(), projectUrl.trim()].join('\u0000');
}

export default function MockInterviewHub() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reportRequest = useRef<AbortController>();
  const reportDraft = useRef<{
    sessionId: string;
    transcript: Parameters<typeof mockInterviewApi.completeLiveInterview>[1];
    snapshots: Parameters<typeof mockInterviewApi.completeLiveInterview>[2];
    practiceSignals: Parameters<typeof mockInterviewApi.completeLiveInterview>[4];
  }>();
  const [voice, setVoice] = useState('Charon');

  const [resumes, setResumes] = useState<StoredResumeRecord[]>([]);
  const [sessions, setSessions] = useState<StoredInterviewSession[]>([]);
  const [role, setRole] = useState('Software Engineer');
  const [level, setLevel] = useState<InterviewLevel>('mid');
  const [interviewType, setInterviewType] = useState<InterviewType>('mixed');
  const [format, setFormat] = useState<InterviewFormat>('panel');
  const live = useLiveInterview(format === 'panel' ? undefined : voice);
  const camera = useInterviewCamera(live.phase === 'ready');
  const [companySimulation, setCompanySimulation] = useState<CompanySimulation>('big_tech_loop');
  const [personaId, setPersonaId] = useState<InterviewerPersonaId>('standard');
  const [practiceSignalsEnabled, setPracticeSignalsEnabled] = useState(false);
  const [panelSize, setPanelSize] = useState<2 | 3>(3);
  const [activeSetup, setActiveSetup] = useState<StoredInterviewSession>();
  const [resumeId, setResumeId] = useState(searchParams.get('resumeId') || '');
  const [jobDescription, setJobDescription] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [projectUrl, setProjectUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [linkedinText, setLinkedinText] = useState('');
  const [githubPreview, setGithubPreview] = useState<GithubPreview>(null);
  const [repositoryPreview, setRepositoryPreview] = useState<RepositoryPreview>(null);
  const [projectPreview, setProjectPreview] = useState<ProjectPagePreview>(null);
  const [projectContextId, setProjectContextId] = useState('');
  const [inspectedProjectInputs, setInspectedProjectInputs] = useState('');
  const [linkedinPreview, setLinkedinPreview] = useState<LinkedinPreview>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [reportFailed, setReportFailed] = useState(false);
  const [error, setError] = useState('');
  const [activeSessionId, setActiveSessionId] = useState('');
  const [activeLiveContextId, setActiveLiveContextId] = useState('');

  const rememberProfileInspection = (result: ProfileInspection, inputKey: string) => {
    setGithubPreview(result.github);
    setRepositoryPreview(result.repository);
    setProjectPreview(result.project);
    setProjectContextId(result.projectContextId);
    setInspectedProjectInputs(inputKey);
    setLinkedinPreview(result.linkedin);
  };

  const invalidateProjectInspection = () => {
    setGithubPreview(null);
    setRepositoryPreview(null);
    setProjectPreview(null);
    setProjectContextId('');
    setInspectedProjectInputs('');
  };

  useEffect(() => () => reportRequest.current?.abort(), []);

  useEffect(() => {
    let active = true;
    Promise.all([mockInterviewApi.listResumes(), mockInterviewApi.listSessions()])
      .then(([resumesData, sessionsData]) => {
        if (!active) return;
        setResumes(resumesData.resumes);
        if (!searchParams.get('resumeId') && resumesData.resumes[0]) setResumeId(resumesData.resumes[0].id);
        setSessions(sessionsData.sessions);
      })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Failed to load mock interviews.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [searchParams]);

  const uploadResume = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const { resume } = await mockInterviewApi.uploadResume(file);
      setResumes((previous) => [resume, ...previous.filter((item) => item.id !== resume.id)]);
      setResumeId(resume.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not upload resume.');
    } finally {
      setUploading(false);
    }
  };

  const inspectProfiles = async () => {
    setError('');
    setInspecting(true);
    try {
      const inputKey = projectInputsKey(githubUrl, githubRepoUrl, projectUrl);
      const result = await mockInterviewApi.inspectProfiles({
        githubUrl: githubUrl || undefined,
        githubRepoUrl: githubRepoUrl || undefined,
        projectUrl: projectUrl || undefined,
        linkedinUrl: linkedinUrl || undefined,
      });
      rememberProfileInspection(result, inputKey);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not inspect profiles.');
    } finally {
      setInspecting(false);
    }
  };

  const handleStart = async (event: React.FormEvent) => {
    event.preventDefault();
    live.primeAudio?.();
    setError('');
    setStarting(true);
    try {
      let currentProjectContextId = projectContextId;
      const inputKey = projectInputsKey(githubUrl, githubRepoUrl, projectUrl);
      if ((githubUrl || githubRepoUrl || projectUrl) && inspectedProjectInputs !== inputKey) {
        const inspection = await mockInterviewApi.inspectProfiles({
          githubUrl: githubUrl || undefined,
          githubRepoUrl: githubRepoUrl || undefined,
          projectUrl: projectUrl || undefined,
          linkedinUrl: linkedinUrl || undefined,
        });
        rememberProfileInspection(inspection, inputKey);
        currentProjectContextId = inspection.projectContextId;
      }
      const { session, liveContextId } = await mockInterviewApi.prepareLiveInterview({
        resumeId: resumeId || undefined,
        role,
        level,
        interviewType: format === 'hr' ? 'hr' : interviewType,
        personaId: format === 'panel' || format === 'group_discussion' ? 'standard' : personaId,
        practiceSignalsEnabled,
        format,
        companySimulation,
        panelSize: format === 'panel' ? panelSize : undefined,
        jobDescription: jobDescription || undefined,
        githubUrl: githubUrl || undefined,
        githubRepoUrl: githubRepoUrl || undefined,
        projectUrl: projectUrl || undefined,
        projectContextId: currentProjectContextId || undefined,
        linkedinUrl: linkedinUrl || undefined,
        linkedinText: linkedinText || undefined,
        linkedinSummary: linkedinPreview?.status === 'ok' ? linkedinPreview : undefined,
      });
      setActiveSessionId(session.id);
      setActiveLiveContextId(liveContextId);
      setActiveSetup(session);
      if (session.practiceSignalsEnabled) await live.start(session.id, liveContextId, undefined, false, true);
      else await live.start(session.id, liveContextId);
    } catch (caught) {
      live.stop();
      setError(caught instanceof Error ? caught.message : 'Could not start live interview.');
    } finally {
      setStarting(false);
    }
  };

  const retryLiveInterview = () => {
    if (!activeSessionId || !activeLiveContextId) return;
    live.primeAudio?.();
    if (activeSetup?.practiceSignalsEnabled) {
      void live.start(activeSessionId, activeLiveContextId, undefined, true, true);
    } else {
      void live.start(activeSessionId, activeLiveContextId, undefined, true);
    }
  };

  const finishInterview = async () => {
    if (!activeSessionId || reportRequest.current) return;
    const request = new AbortController();
    reportRequest.current = request;
    setFinishing(true);
    setReportFailed(false);
    setError('');
    try {
      if (reportDraft.current?.sessionId !== activeSessionId) {
        const snapshots = camera.takeForReport();
        const captions = await live.finish();
        if (request.signal.aborted) return;
        reportDraft.current = {
          sessionId: activeSessionId,
          snapshots,
          practiceSignals: activeSetup?.practiceSignalsEnabled ? computeInterviewPracticeSignals(captions) : [],
          transcript: captions.filter(caption => caption.text.trim()).map(caption => ({
            role: caption.role === 'assistant' ? 'interviewer' : 'candidate',
            content: caption.text.trim(),
            timestamp: caption.timestamp,
          })),
        };
      }
      const { transcript, snapshots, practiceSignals } = reportDraft.current;
      await mockInterviewApi.completeLiveInterview(activeSessionId, transcript, snapshots, request.signal, practiceSignals);
      reportDraft.current = undefined;
      navigate(`/mock-interview/report/${activeSessionId}`);
    } catch (caught) {
      if (!request.signal.aborted) {
        setReportFailed(true);
        setError(caught instanceof Error ? caught.message : 'Could not generate the interview report.');
      }
    } finally {
      reportRequest.current = undefined;
      if (!request.signal.aborted) setFinishing(false);
    }
  };

  const cancelInterview = () => {
    reportDraft.current = undefined;
    setReportFailed(false);
    camera.stop();
    live.stop();
    setActiveSessionId('');
    setActiveLiveContextId('');
    setActiveSetup(undefined);
  };

  const deleteSession = async (id: string) => {
    try {
      await mockInterviewApi.deleteSession(id);
      setSessions((previous) => previous.filter((session) => session.id !== id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete session.');
    }
  };

  const liveActive = live.phase !== 'idle' || finishing || Boolean(activeSessionId);
  const activeFormat = activeSetup ? getInterviewFormat(activeSetup) : format;
  const activeSimulation = activeSetup?.companySimulation ?? companySimulation;
  const activeSimulationDetails = COMPANY_INTERVIEW_SIMULATIONS[activeSimulation];
  const speakers = activeSetup?.speakers ?? [];
  const hostLabel = activeFormat === 'group_discussion' ? 'AI group' : activeFormat === 'panel' ? 'AI panel' : 'Interviewer';
  const liveStatus = finishing ? 'Preparing your report…'
    : live.phase === 'connecting' ? 'Connecting…'
    : live.phase === 'idle' ? 'Voice session ended'
    : live.interviewerSpeaking ? `${hostLabel} speaking`
    : live.candidateSpeaking ? 'Listening to your answer'
    : live.thinking ? `${hostLabel} thinking…`
    : live.muted ? 'Microphone muted' : 'Your turn';

  return (
    <div className="page-content mx-auto w-full max-w-[1440px] px-4 pb-16 pt-6 sm:px-6 lg:px-8 space-y-8">
      <HubHeader
        title="Live Interview"
        description="Practice leadership, big-tech, startup, and campus-placement interviews with real-time voice and transcript-based coaching."
        actions={(
          <button type="button" onClick={() => navigate('/mock-interview/debrief')} className="inline-flex items-center gap-2 rounded-xl border border-[var(--ca-border)] px-3.5 py-2 text-sm font-medium text-primary hover:border-[var(--ca-border-strong)]">
            <ClipboardList size={16} /> Post-interview debrief
          </button>
        )}
      />

      {(error || live.error) && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-400">
          <AlertCircle size={18} /> <span>{error || live.error}</span>
        </div>
      )}

      {liveActive ? (
        <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-primary">{activeSimulationDetails.label} <span className="font-normal text-muted">· {INTERVIEW_FORMATS[activeFormat].label}</span></div>
              <div className="text-xs text-muted">{activeSimulationDetails.description}</div>
              <div role="status" className="text-xs text-muted">{liveStatus}</div>
              {activeFormat !== 'panel' && activeFormat !== 'group_discussion' && (
                <div className="text-xs text-muted">Interviewer style: {getInterviewerPersonaLabel(activeSetup?.personaId)}</div>
              )}
            </div>
            {live.billing && <div className="text-xs text-muted">{live.billing.creditsRemaining} credits remaining</div>}
            {live.expiresAt && <div className="text-xs text-muted">{Math.max(0, Math.ceil((live.expiresAt - Date.now()) / 60000))} min remaining</div>}
          </div>

          {speakers.length > 0 && (
            <ul aria-label="AI participants" className="flex flex-wrap gap-2">
              {speakers.map((speaker) => (
                <li key={speaker.name} className="rounded-lg border border-[var(--ca-border)] px-3 py-2 text-xs text-secondary">
                  <span className="font-semibold text-primary">{speaker.name}</span> · {speaker.role}
                </li>
              ))}
            </ul>
          )}
          <div className="max-h-[420px] overflow-y-auto space-y-3 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4">
            {live.captions.length === 0 ? (
              <p className="text-xs text-muted">The interviewer will greet you and begin shortly.</p>
            ) : live.captions.map((caption) => (
              <div key={caption.id} className={caption.role === 'assistant' ? 'mr-12' : 'ml-12'}>
                <div className="mb-1 text-[11px] font-medium text-muted">
                  {caption.role === 'assistant' ? hostLabel : 'You'}{caption.interrupted ? ' · Interrupted' : ''}
                </div>
                <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm text-primary">
                  {caption.role === 'assistant' && speakers.length
                    ? <SpeakerContributions text={caption.text} speakers={speakers} />
                    : caption.text}
                </div>
              </div>
            ))}
          </div>

          {live.phase === 'ready' && !finishing && (
            <section aria-labelledby="interview-camera-heading" className="flex flex-wrap items-start gap-4 rounded-xl border border-[var(--ca-border)] p-4">
              {camera.enabled && (
                <video
                  ref={camera.previewRef}
                  aria-label="Your camera preview"
                  autoPlay
                  muted
                  playsInline
                  className="aspect-video w-full max-w-56 rounded-lg bg-black object-contain [transform:scaleX(-1)]"
                />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <h2 id="interview-camera-heading" className="text-sm font-semibold text-primary">Camera feedback</h2>
                <p className="max-w-xl text-xs leading-relaxed text-secondary">
                  Get optional tips on camera gaze and posture. Up to six snapshots are sent to the AI when you finish.
                  Turn off the camera to discard the snapshots. Your report saves the tips only.
                </p>
                {camera.error && <p role="status" className="text-xs text-rose-400">{camera.error}</p>}
                <button
                  type="button"
                  onClick={() => camera.enabled || camera.pending ? camera.stop() : void camera.start()}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--ca-border)] px-3 py-2 text-xs font-medium text-primary"
                >
                  {camera.enabled || camera.pending ? <VideoOff size={15} /> : <Video size={15} />}
                  {camera.pending ? 'Cancel camera request' : camera.enabled ? 'Turn off camera' : 'Turn on camera'}
                </button>
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={live.toggleMute} disabled={live.phase !== 'ready' || finishing} className="inline-flex items-center gap-2 rounded-xl border border-[var(--ca-border)] px-4 py-2.5 text-sm text-primary disabled:opacity-50">
              {live.muted ? <MicOff size={16} /> : <Mic size={16} />} {live.muted ? 'Unmute' : 'Mute'}
            </button>
            <div className="h-2 w-32 overflow-hidden rounded-full bg-[var(--ca-surface-muted)]"><div className="h-full bg-emerald-400 transition-all" style={{ width: `${Math.min(100, live.micLevel * 300)}%` }} /></div>
            {(live.phase === 'idle' || live.error) && !finishing && !reportFailed && activeLiveContextId && (
              <button type="button" onClick={retryLiveInterview} className="rounded-xl border border-[var(--ca-border)] px-4 py-2.5 text-sm text-primary">
                Retry interviewer
              </button>
            )}
            <button type="button" disabled={finishing || live.phase === 'connecting' || (!reportFailed && !live.captions.length)} onClick={() => void finishInterview()} className="ml-auto rounded-xl px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50" style={{ backgroundColor: 'var(--ca-accent-solid)' }}>
              {finishing ? <Loader2 className="animate-spin" size={16} /> : reportFailed ? 'Retry report' : 'Finish & Generate Report'}
            </button>
            <button type="button" disabled={finishing} onClick={cancelInterview} className="rounded-xl border border-[var(--ca-border)] px-4 py-2.5 text-sm text-secondary disabled:opacity-50">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleStart} className="lg:col-span-7 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 space-y-5">
            <fieldset className="space-y-3">
              <legend className="mb-1 text-sm font-semibold text-primary">Company-style simulation</legend>
              <p className="text-xs text-muted">Choose the interview style. You can still tailor the role, seniority, focus, and format below.</p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {(Object.keys(COMPANY_INTERVIEW_SIMULATIONS) as CompanySimulation[]).map((option) => {
                  const simulation = COMPANY_INTERVIEW_SIMULATIONS[option];
                  const selected = option === companySimulation;
                  const Icon = option === 'leadership_principles' ? Target
                    : option === 'big_tech_loop' ? Layers3
                    : option === 'startup_round' ? Rocket : GraduationCap;
                  return (
                    <label
                      key={option}
                      className={`relative flex cursor-pointer flex-col gap-3 rounded-xl border p-3 transition-colors ${selected ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface-muted)]' : 'border-[var(--ca-border)] hover:border-[var(--ca-border-strong)]'}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${selected ? 'text-white' : 'text-[var(--ca-accent-solid)]'}`} style={selected ? { backgroundColor: 'var(--ca-accent-solid)' } : { backgroundColor: 'var(--ca-surface-muted)' }}>
                          <Icon size={16} />
                        </span>
                        <input
                          type="radio"
                          name="companySimulation"
                          value={option}
                          checked={selected}
                          onChange={() => {
                            setCompanySimulation(option);
                            setInterviewType(simulation.focus);
                            setFormat(option === 'big_tech_loop' ? 'panel' : 'one_on_one');
                            if (option === 'big_tech_loop') setPanelSize(3);
                            if (option === 'campus_placement') setLevel('intern');
                          }}
                          aria-label={simulation.label}
                        />
                      </span>
                      <span>
                        <span className="block text-xs font-semibold text-primary">{simulation.label}</span>
                        <span className="mt-1 block text-[10px] font-medium uppercase tracking-wide text-muted">{simulation.category}</span>
                      </span>
                      <span className="text-[11px] leading-relaxed text-secondary">{simulation.description}</span>
                      {simulation.recommended && <span className="self-start rounded-full px-2 py-0.5 text-[9px] font-semibold" style={{ color: 'var(--ca-accent-solid)', backgroundColor: 'var(--ca-surface)' }}>Suggested</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="mb-1 text-sm font-semibold text-primary">Interview format</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(INTERVIEW_FORMATS) as InterviewFormat[]).map((option) => (
                  <label key={option} className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 ${option === format ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface-muted)]' : 'border-[var(--ca-border)]'}`}>
                    <input type="radio" name="interviewFormat" value={option} checked={option === format} onChange={() => setFormat(option)} className="mt-0.5" />
                    <span>
                      <span className="block text-xs font-semibold text-primary">{INTERVIEW_FORMATS[option].label}</span>
                      <span className="block text-xs leading-relaxed text-muted">{INTERVIEW_FORMATS[option].detail}</span>
                    </span>
                  </label>
                ))}
              </div>
              {format === 'panel' && (
                <p className="text-xs text-muted">Each panelist has a distinct AI voice. They react to one another and test how you weigh competing priorities.</p>
              )}
              {format === 'group_discussion' && (
                <p className="text-xs text-muted">AI participants share a voice and introduce themselves by name when they speak.</p>
              )}
              {format === 'panel' && (
                <label className="block text-xs font-medium text-secondary">
                  Panel size
                  <select value={panelSize} onChange={(event) => setPanelSize(event.target.value === '2' ? 2 : 3)} className="ml-3 rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3 py-2 text-primary">
                    <option value={2}>2 interviewers</option><option value={3}>3 interviewers</option>
                  </select>
                </label>
              )}
            </fieldset>
            {format !== 'panel' && format !== 'group_discussion' && (
              <InterviewerPersonaSelector value={personaId} onChange={setPersonaId} />
            )}
            <label className="flex items-start gap-3 rounded-xl border p-4 text-xs text-secondary" style={{ borderColor: 'var(--ca-border)', backgroundColor: 'var(--ca-surface)' }}>
              <input
                type="checkbox"
                checked={practiceSignalsEnabled}
                onChange={(event) => setPracticeSignalsEnabled(event.target.checked)}
                className="mt-0.5 accent-[var(--ca-accent-solid)]"
              />
              <span>
                <span className="block font-medium text-primary">Include optional speech-timing practice signals</span>
                <span className="mt-1 block leading-relaxed">Your private report can show response timing and changes in speaking pace with transcript evidence. This is optional practice feedback; no raw audio is saved, and the observations do not change your interview score.</span>
              </span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-medium text-secondary">Target Role
                <input required value={role} onChange={(event) => setRole(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-secondary">Experience Level
                <select value={level} onChange={(event) => setLevel(event.target.value as InterviewLevel)} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary">
                  <option value="intern">Intern</option><option value="junior">Junior</option><option value="mid">Mid-Level</option><option value="senior">Senior</option><option value="staff">Staff / Principal</option>
                </select>
              </label>
              {format !== 'hr' && <label className="space-y-1.5 text-xs font-medium text-secondary">Interview Focus
                <select value={interviewType} onChange={(event) => setInterviewType(event.target.value as InterviewType)} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary">
                  <option value="mixed">Mixed</option><option value="technical">Technical Deep Dive</option><option value="system_design">System Design</option><option value="behavioral">Behavioral</option>
                </select>
              </label>}
              <label className="space-y-1.5 text-xs font-medium text-secondary">Resume
                <select value={resumeId} onChange={(event) => setResumeId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary">
                  <option value="">No resume</option>{resumes.map((resume) => <option key={resume.id} value={resume.id}>{resume.fileName}</option>)}
                </select>
              </label>
            </div>

            <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={(event) => void uploadResume(event.target.files?.[0])} />
            <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-[var(--ca-border)] px-3.5 py-2 text-xs font-medium text-primary">
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Upload Resume (PDF/DOCX/TXT)
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-medium text-secondary">GitHub Profile (optional)
                <input value={githubUrl} onChange={(event) => { setGithubUrl(event.target.value); invalidateProjectInspection(); }} placeholder="https://github.com/username" className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-secondary">Public Repository (optional)
                <input value={githubRepoUrl} onChange={(event) => { setGithubRepoUrl(event.target.value); invalidateProjectInspection(); }} placeholder="https://github.com/owner/repository" className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-secondary">Live Project or Portfolio URL (optional)
                <input value={projectUrl} onChange={(event) => { setProjectUrl(event.target.value); invalidateProjectInspection(); }} placeholder="https://your-project.example" className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-secondary">LinkedIn Profile URL (optional)
                <input value={linkedinUrl} onChange={(event) => setLinkedinUrl(event.target.value)} placeholder="https://linkedin.com/in/username" className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary" />
              </label>
            </div>
            <p className="text-xs leading-relaxed text-muted">A GitHub profile lets the interviewer inspect its public repositories; you can also choose a specific repository or deployed project. PR and file questions are matched to the GitHub profile you provide. Without that match, the interviewer asks what you personally built before probing.</p>

            <button type="button" onClick={() => void inspectProfiles()} disabled={inspecting} className="inline-flex items-center gap-2 rounded-xl border border-[var(--ca-border)] px-3.5 py-2 text-xs font-medium text-primary">
              {inspecting ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} Inspect GitHub & Project
            </button>

            {githubPreview?.status === 'ok' && (
              <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-xs text-secondary">
                GitHub: {githubPreview.username} · {githubPreview.publicRepos} public repos · {githubPreview.repos.map((repo) => repo.name).join(', ') || 'No public repositories'}
              </div>
            )}
            {githubPreview?.warning && <p className="text-xs text-amber-400">{githubPreview.warning}</p>}
            {repositoryPreview && (
              <div className="space-y-1 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-xs text-secondary">
                <p className="font-semibold text-primary">Repository deep-dive: {repositoryPreview.fullName}</p>
                <p>{repositoryPreview.authoredPullRequests.length
                  ? `Profile-attributed PRs: ${repositoryPreview.authoredPullRequests.map((pull) => `#${pull.number} ${pull.title}`).join(' · ')}`
                  : `Repository contribution status: ${repositoryPreview.authorship.replace(/_/g, ' ')}.`}</p>
                {repositoryPreview.architectureFiles.length > 0 && <p>Architecture/schema files: {repositoryPreview.architectureFiles.map((file) => `${file.path}${file.accountAttributed ? ' · profile-attributed' : ''}`).join(' · ')}</p>}
                <p className="text-muted">{repositoryPreview.note}</p>
              </div>
            )}
            {projectPreview && (
              <div className="space-y-1 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-xs text-secondary">
                <p className="font-semibold text-primary">Live project: {projectPreview.title || projectPreview.url}</p>
                {projectPreview.description && <p>{projectPreview.description}</p>}
                {projectPreview.linkedRepositories.length > 0 && <p>Linked source: {projectPreview.linkedRepositories.join(' · ')}</p>}
                {projectPreview.warning && <p className="text-amber-400">{projectPreview.warning}</p>}
              </div>
            )}
            {linkedinPreview?.status === 'blocked' && (
              <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <p className="text-xs text-amber-300">{linkedinPreview.message}</p>
                <label className="block text-xs font-medium text-secondary">Paste LinkedIn Profile Text (optional)
                  <textarea value={linkedinText} onChange={(event) => setLinkedinText(event.target.value)} rows={5} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-3 text-sm text-primary" />
                </label>
              </div>
            )}

            {format !== 'panel' && <label className="block space-y-1.5 text-xs font-medium text-secondary">Interviewer voice
              <select value={voice} onChange={event => setVoice(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2 text-sm text-primary">
                <option value="Charon">Charon</option>
                <option value="Aoede">Aoede</option>
                <option value="Puck">Puck</option>
              </select>
            </label>}
            <label className="block space-y-1.5 text-xs font-medium text-secondary">Optional Job Description
              <textarea value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} rows={3} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-sm text-primary" />
            </label>

            <button type="submit" disabled={starting} className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-medium text-white disabled:opacity-60" style={{ backgroundColor: 'var(--ca-accent-solid)' }}>
              {starting ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Start Live Mock Interview
            </button>
          </form>

          <div className="lg:col-span-5 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 space-y-4">
            <div className="flex items-center gap-2"><History size={18} /><h2 className="text-base font-semibold text-primary">Past Sessions & Reports</h2></div>
            {loading ? <p className="text-xs text-muted">Loading sessions...</p> : sessions.length === 0 ? <p className="text-xs text-muted">No live mock interviews yet.</p> : sessions.map((session) => (
              <div key={session.id} className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-primary">{session.role}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Clock size={12} />{new Date(session.startedAt).toLocaleDateString()}
                    {getCompanySimulationLabel(session.companySimulation) && <> · {getCompanySimulationLabel(session.companySimulation)}</>}
                    {' · '}{INTERVIEW_FORMATS[getInterviewFormat(session)].label}
                    {session.personaId && session.personaId !== 'standard' && <> · {getInterviewerPersonaLabel(session.personaId)}</>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {session.reportSummary
                    ? <button type="button" onClick={() => navigate(`/mock-interview/report/${session.id}`)} className="rounded-lg border border-[var(--ca-border)] px-3 py-1.5 text-xs text-primary">View Report</button>
                    : <span className="text-xs text-amber-400">In progress</span>}
                  <button type="button" aria-label="Delete session" onClick={() => void deleteSession(session.id)} className="p-1.5 text-muted"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
