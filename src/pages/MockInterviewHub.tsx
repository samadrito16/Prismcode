import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Clock, FileText, History, Loader2, Mic, MicOff, Play, Trash2, Upload } from 'lucide-react';
import HubHeader from '../components/ui/HubHeader';
import { useLiveInterview } from '../hooks/useLiveInterview';
import {
  mockInterviewApi,
  type InterviewLevel,
  type InterviewType,
  type StoredInterviewSession,
  type StoredResumeRecord,
} from '../lib/mockInterviewApi';

type GithubPreview = Awaited<ReturnType<typeof mockInterviewApi.inspectProfiles>>['github'];
type LinkedinPreview = Awaited<ReturnType<typeof mockInterviewApi.inspectProfiles>>['linkedin'];

export default function MockInterviewHub() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const live = useLiveInterview();

  const [resumes, setResumes] = useState<StoredResumeRecord[]>([]);
  const [sessions, setSessions] = useState<StoredInterviewSession[]>([]);
  const [role, setRole] = useState('Software Engineer');
  const [level, setLevel] = useState<InterviewLevel>('mid');
  const [interviewType, setInterviewType] = useState<InterviewType>('mixed');
  const [resumeId, setResumeId] = useState(searchParams.get('resumeId') || '');
  const [jobDescription, setJobDescription] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [linkedinText, setLinkedinText] = useState('');
  const [githubPreview, setGithubPreview] = useState<GithubPreview>(null);
  const [linkedinPreview, setLinkedinPreview] = useState<LinkedinPreview>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');
  const [activeSessionId, setActiveSessionId] = useState('');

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
      const result = await mockInterviewApi.inspectProfiles({
        githubUrl: githubUrl || undefined,
        linkedinUrl: linkedinUrl || undefined,
      });
      setGithubPreview(result.github);
      setLinkedinPreview(result.linkedin);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not inspect profiles.');
    } finally {
      setInspecting(false);
    }
  };

  const handleStart = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setStarting(true);
    try {
      const { session, liveContextId } = await mockInterviewApi.prepareLiveInterview({
        resumeId: resumeId || undefined,
        role,
        level,
        interviewType,
        jobDescription: jobDescription || undefined,
        githubUrl: githubUrl || undefined,
        githubSummary: githubPreview?.status === 'ok' ? githubPreview : undefined,
        linkedinUrl: linkedinUrl || undefined,
        linkedinText: linkedinText || undefined,
        linkedinSummary: linkedinPreview?.status === 'ok' ? linkedinPreview : undefined,
      });
      setActiveSessionId(session.id);
      await live.start(session.id, liveContextId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not start live interview.');
    } finally {
      setStarting(false);
    }
  };

  const finishInterview = async () => {
    if (!activeSessionId) return;
    setFinishing(true);
    live.stop();
    try {
      const transcript = live.captions
        .filter((caption) => caption.text.trim())
        .map((caption) => ({
          role: caption.role === 'assistant' ? 'interviewer' as const : 'candidate' as const,
          content: caption.text.trim(),
          timestamp: caption.timestamp,
        }));
      await mockInterviewApi.completeLiveInterview(activeSessionId, transcript);
      navigate(`/mock-interview/report/${activeSessionId}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not generate the interview report.');
    } finally {
      setFinishing(false);
    }
  };

  const deleteSession = async (id: string) => {
    try {
      await mockInterviewApi.deleteSession(id);
      setSessions((previous) => previous.filter((session) => session.id !== id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete session.');
    }
  };

  const liveActive = live.phase === 'connecting' || live.phase === 'ready';

  return (
    <div className="page-content mx-auto w-full max-w-[1440px] px-4 pb-16 pt-6 sm:px-6 lg:px-8 space-y-8">
      <HubHeader
        badge={<span className="inline-flex items-center gap-2 rounded-md border border-[var(--ca-border)] px-2.5 py-1 text-xs"><Mic size={14} /> Live Voice Only</span>}
        title="AI Mock Interview"
        description="Practice resume, GitHub, LinkedIn, and role-tailored interviews with real-time voice and captured transcripts."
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
              <div className="text-sm font-semibold text-primary">Live Mock Interview</div>
              <div className="text-xs text-muted">{live.phase === 'connecting' ? 'Connecting...' : live.thinking ? 'Interviewer is thinking...' : 'Listening'}</div>
            </div>
            {live.billing && <div className="text-xs text-muted">{live.billing.creditsRemaining} credits remaining</div>}
            {live.expiresAt && <div className="text-xs text-muted">{Math.max(0, Math.ceil((live.expiresAt - Date.now()) / 60000))} min remaining</div>}
          </div>

          <div className="max-h-[420px] overflow-y-auto space-y-3 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4">
            {live.captions.length === 0 ? (
              <p className="text-xs text-muted">The interviewer will greet you and begin shortly.</p>
            ) : live.captions.map((caption) => (
              <div key={caption.id} className={caption.role === 'assistant' ? 'mr-12' : 'ml-12'}>
                <div className="mb-1 text-[11px] font-medium text-muted">{caption.role === 'assistant' ? 'AI interviewer' : 'You'}</div>
                <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] px-3 py-2 text-sm text-primary">{caption.text}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={live.toggleMute} className="inline-flex items-center gap-2 rounded-xl border border-[var(--ca-border)] px-4 py-2.5 text-sm text-primary">
              {live.muted ? <MicOff size={16} /> : <Mic size={16} />} {live.muted ? 'Unmute' : 'Mute'}
            </button>
            <div className="h-2 w-32 overflow-hidden rounded-full bg-[var(--ca-surface-muted)]"><div className="h-full bg-emerald-400 transition-all" style={{ width: `${Math.min(100, live.micLevel * 300)}%` }} /></div>
            <button type="button" disabled={finishing} onClick={() => void finishInterview()} className="ml-auto rounded-xl px-4 py-2.5 text-sm font-medium text-white" style={{ backgroundColor: 'var(--ca-accent-solid)' }}>
              {finishing ? <Loader2 className="animate-spin" size={16} /> : 'Finish & Generate Report'}
            </button>
            <button type="button" onClick={live.stop} className="rounded-xl border border-[var(--ca-border)] px-4 py-2.5 text-sm text-secondary">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleStart} className="lg:col-span-7 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-medium text-secondary">Target Role
                <input required value={role} onChange={(event) => setRole(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-secondary">Experience Level
                <select value={level} onChange={(event) => setLevel(event.target.value as InterviewLevel)} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary">
                  <option value="intern">Intern</option><option value="junior">Junior</option><option value="mid">Mid-Level</option><option value="senior">Senior</option><option value="staff">Staff / Principal</option>
                </select>
              </label>
              <label className="space-y-1.5 text-xs font-medium text-secondary">Interview Focus
                <select value={interviewType} onChange={(event) => setInterviewType(event.target.value as InterviewType)} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary">
                  <option value="mixed">Mixed</option><option value="technical">Technical Deep Dive</option><option value="system_design">System Design</option><option value="behavioral">Behavioral</option><option value="hr">HR Screen</option>
                </select>
              </label>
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
              <label className="space-y-1.5 text-xs font-medium text-secondary">GitHub Profile URL (optional)
                <input value={githubUrl} onChange={(event) => setGithubUrl(event.target.value)} placeholder="https://github.com/username" className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-secondary">LinkedIn Profile URL (optional)
                <input value={linkedinUrl} onChange={(event) => setLinkedinUrl(event.target.value)} placeholder="https://linkedin.com/in/username" className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] px-3.5 py-2.5 text-sm text-primary" />
              </label>
            </div>

            <button type="button" onClick={() => void inspectProfiles()} disabled={inspecting} className="inline-flex items-center gap-2 rounded-xl border border-[var(--ca-border)] px-3.5 py-2 text-xs font-medium text-primary">
              {inspecting ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} Inspect Profile
            </button>

            {githubPreview?.status === 'ok' && (
              <div className="rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-3 text-xs text-secondary">
                GitHub: {githubPreview.username} · {githubPreview.publicRepos} public repos · {githubPreview.repos.map((repo) => repo.name).join(', ') || 'No public repositories'}
              </div>
            )}
            {githubPreview?.warning && <p className="text-xs text-amber-400">{githubPreview.warning}</p>}
            {linkedinPreview?.status === 'blocked' && (
              <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <p className="text-xs text-amber-300">{linkedinPreview.message}</p>
                <label className="block text-xs font-medium text-secondary">Paste LinkedIn Profile Text (optional)
                  <textarea value={linkedinText} onChange={(event) => setLinkedinText(event.target.value)} rows={5} className="mt-1.5 w-full rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-3 text-sm text-primary" />
                </label>
              </div>
            )}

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
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted"><Clock size={12} />{new Date(session.startedAt).toLocaleDateString()}</div>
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
