import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { ArrowLeft, Mic, MicOff, Save, SendHorizontal, Square, Trophy } from 'lucide-react';
import { useAi } from '../context/AiContext';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useLiveCoach } from '../hooks/useLiveCoach';
import { SystemDesignCanvas } from '../components/interview/SystemDesignCanvas';
import { InteractiveInterviewScorecard } from '../components/interview/InterviewScorecardView';
import {
  completeInteractiveInterview, getInteractiveInterview, getInterviewOptions, interviewUrl, saveInterviewWork,
  streamInterviewTurn, type InterviewWork,
} from '../services/interactiveInterviewService';
import type { CodingWork, InterviewPhase, SessionDetail, SystemDesignCanvasState } from '../../backend/src/shared/interview/types';

const phases: Record<InterviewPhase, string> = {
  clarify: 'Clarify requirements', approach: 'Discuss the approach', coding_or_design: 'Code or design', follow_up: 'Follow-up questions',
};
const emptyCoding: CodingWork = { language: 'javascript', code: '' };

function InterviewRoom({ initial, liveEnabled }: { initial: SessionDetail; liveEnabled: boolean }) {
  const [detail, setDetail] = useState(initial);
  const [canvas, setCanvas] = useState<SystemDesignCanvasState | undefined>(() => initial.session.canvasState
    ?? (initial.design && { nodes: [], edges: [], capacity: initial.design.capacity }));
  const [coding, setCoding] = useState<CodingWork>(() => initial.session.codingWork
    ?? { ...emptyCoding, code: initial.coding?.starterCode.javascript ?? '' });
  const [text, setText] = useState('');
  const [pending, setPending] = useState('');
  const [streamed, setStreamed] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<'turn' | 'grade' | 'save' | 'voice'>();
  const [gradeOpen, setGradeOpen] = useState(false);
  const request = useRef<AbortController>();
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { status, refreshStatus } = useAi();
  const { theme, liveCoachVoice } = useApp();
  const { pathname } = useLocation();
  const { session, design, coding: problem } = detail;
  const isDesign = session.kind === 'system_design';
  const locked = status?.isProctoredSession === true;
  const completed = session.status === 'completed';
  const learnerTurns = session.transcript.filter(item => item.role === 'learner').length;
  const work: InterviewWork = isDesign && canvas ? { canvasState: canvas } : { codingWork: coding };

  const reload = useCallback(async () => {
    try {
      const result = await getInteractiveInterview(initial.session.id);
      setDetail(result);
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not refresh the transcript.'); }
  }, [initial.session.id]);
  const live = useLiveCoach({
    route: pathname, routeLocked: false, accountLocked: locked, userId: user?.id, voice: liveCoachVoice,
    deeperReasoning: false, interviewSessionId: session.id, onInterviewTurn: () => void reload(),
    onEnd: () => { void refreshStatus(); },
  });

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { transcriptEnd.current?.scrollIntoView({ block: 'nearest' }); }, [session.transcript.length, streamed]);

  async function run(action: 'turn' | 'grade' | 'save' | 'voice') {
    if (request.current || completed || locked || action === 'turn' && !text.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(action); setError(''); setNotice('');
    try {
      if (action === 'turn') {
        const utterance = text.trim();
        setPending(utterance); setStreamed('');
        const result = await streamInterviewTurn(session.id, utterance, work, chunk => setStreamed(previous => previous + chunk), controller.signal);
        setDetail(result); setText('');
      } else if (action === 'grade') {
        live.stop();
        setDetail(await completeInteractiveInterview(session.id, work, controller.signal));
        setGradeOpen(false);
      } else {
        const result = await saveInterviewWork(session.id, work, controller.signal);
        setDetail(result);
        if (action === 'voice') await live.start();
        else setNotice('Work saved.');
      }
      if (action === 'turn' || action === 'grade') void refreshStatus();
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'The interview request failed.');
    } finally {
      if (request.current === controller) request.current = undefined;
      if (!controller.signal.aborted) { setBusy(undefined); setPending(''); setStreamed(''); }
    }
  }

  const voiceActive = live.phase !== 'idle';
  const turnsExhausted = learnerTurns >= detail.maxTurns;
  const canUseVoice = liveEnabled && !turnsExhausted;
  return <div className="flex h-full flex-col overflow-y-auto bg-[var(--ca-bg)]">
    <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ca-border)] bg-[var(--ca-surface)] px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Link to="/interview" className="btn-secondary inline-flex items-center gap-2 text-xs"><ArrowLeft size={15} /> Interview hub</Link>
        <div className="min-w-0"><p className="text-xs text-muted">{isDesign ? 'System Design Studio' : 'Interactive AI Coding Interview'}</p>
          <h1 className="truncate text-base font-medium text-primary">{design?.title ?? problem?.title ?? 'Interactive interview'}</h1></div>
      </div>
      {!completed && <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary text-xs" disabled={Boolean(busy) || locked || voiceActive} onClick={() => void run('save')}>
          <Save size={14} /> {busy === 'save' ? 'Saving…' : 'Save work'}
        </button>
        <button type="button" className="btn-primary text-xs" disabled={Boolean(busy) || locked || !learnerTurns} onClick={() => setGradeOpen(true)}>
          <Trophy size={14} /> {busy === 'grade' ? 'Preparing scorecard…' : 'Complete interview'}
        </button>
      </div>}
    </header>
    <div className="mx-auto w-full max-w-[1560px] space-y-4 p-4 sm:p-6">
      {locked && !completed && <p role="alert" className="rounded-lg border border-amber-500/40 p-3 text-sm text-amber-600">Finish your proctored session before continuing this interview.</p>}
      {notice && <p role="status" className="text-sm text-muted">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-rose-500/40 p-3 text-sm text-rose-500">{error}</p>}
      {gradeOpen && !completed && <section aria-label="Confirm interview completion" className="space-y-2 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4">
        <p className="text-sm text-primary">Submit your final work and transcript for the five-dimension scorecard? {isDesign ? '4 credits.' : '2 credits.'}</p>
        <div className="flex gap-2">
          <button type="button" className="btn-primary text-xs" disabled={Boolean(busy)} onClick={() => void run('grade')}>Score my interview</button>
          <button type="button" className="btn-secondary text-xs" disabled={Boolean(busy)} onClick={() => setGradeOpen(false)}>Keep working</button>
        </div>
      </section>}
      {completed && session.rubricReport && <InteractiveInterviewScorecard rubric={session.rubricReport} />}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
        <section className="min-w-0 space-y-4 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4">
          <details open className="space-y-2 text-sm">
            <summary className="cursor-pointer font-medium text-primary">Interview brief</summary>
            <p className="whitespace-pre-wrap text-muted">{design?.brief ?? problem?.description ?? 'The original prompt for this session is unavailable.'}</p>
            {design && <><ul className="list-disc space-y-1 pl-5 text-muted">{design.targets.map(item => <li key={item}>{item}</li>)}</ul>
              <p className="text-xs text-muted">{design.checkpoints.join(' · ')}</p></>}
            {problem && <>
              <ul className="list-disc space-y-1 pl-5 text-muted">{problem.constraints.map(item => <li key={item}>{item}</li>)}</ul>
              {problem.examples.slice(0, 2).map(({ input, output }) => <pre key={input} className="overflow-auto rounded-lg bg-[var(--ca-surface-muted)] p-2 text-xs text-muted">{input + '\nExpected output: ' + output}</pre>)}
            </>}
          </details>
          {isDesign && canvas && <SystemDesignCanvas value={canvas} onChange={setCanvas} readOnly={completed || locked || Boolean(busy)} />}
          {!isDesign && <>
            <label className="inline-flex items-center gap-2 text-xs text-muted">Language
              <select aria-label="Coding language" className="rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface)] p-2 text-primary"
                value={coding.language} disabled={completed || locked || Boolean(busy)} onChange={event => {
                  const language = event.target.value as CodingWork['language'];
                  setCoding({ language, code: coding.code === (problem?.starterCode[coding.language] ?? '') ? problem?.starterCode[language] ?? '' : coding.code });
                }}>
                <option value="javascript">JavaScript</option><option value="typescript">TypeScript</option><option value="python">Python</option>
              </select>
            </label>
            <div className="overflow-hidden rounded-lg border border-[var(--ca-border)]">
              <Editor height="430px" language={coding.language} value={coding.code} theme={theme === 'dark' ? 'vs-dark' : 'light'}
                onChange={code => setCoding(current => ({ ...current, code: code ?? '' }))}
                options={{ minimap: { enabled: false }, readOnly: completed || locked || Boolean(busy), ariaLabel: 'Interview code',
                  automaticLayout: true, quickSuggestions: false, suggestOnTriggerCharacters: false }} />
            </div>
          </>}
        </section>
        <section className="min-w-0 space-y-3 rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface)] p-4" aria-label="AI interviewer">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="text-sm font-medium text-primary">AI interviewer</h2>
            <span className="text-xs text-muted">{completed ? 'Completed' : phases[detail.phase] + ' · ' + learnerTurns + '/' + detail.maxTurns + ' turns'}</span>
          </div>
          <div className="max-h-[42vh] min-h-36 space-y-2 overflow-y-auto overscroll-contain" aria-label="Interview transcript">
            {!session.transcript.length && <p className="rounded-lg bg-[var(--ca-surface-muted)] p-3 text-sm text-muted">Start by stating what you would clarify about the problem.</p>}
            {session.transcript.map((item, index) => <div key={item.timestamp + index} className={'rounded-lg px-3 py-2 text-sm '
              + (item.role === 'learner' ? 'ml-5 bg-indigo-500/10' : 'mr-5 bg-[var(--ca-surface-muted)]')}>
              <p className="mb-1 text-xs font-medium text-muted">{item.role === 'learner' ? 'You' : 'Interviewer'}</p>
              <p className="whitespace-pre-wrap break-words text-primary">{item.text}</p>
            </div>)}
            {pending && <div className="ml-5 rounded-lg bg-indigo-500/10 p-3 text-sm text-primary">{pending}</div>}
            {streamed && <div className="mr-5 rounded-lg bg-[var(--ca-surface-muted)] p-3 text-sm text-primary">{streamed}</div>}
            {busy === 'turn' && !streamed && <p role="status" className="text-xs text-muted">Interviewer is responding…</p>}
            <div ref={transcriptEnd} />
          </div>
          {!completed && <>
            {voiceActive ? <div className="flex flex-wrap items-center gap-2">
              <span role="status" className="text-xs text-muted">{live.phase === 'connecting' ? 'Connecting microphone…' : live.muted ? 'Microphone muted' : 'Microphone live'}</span>
              <button type="button" className="btn-secondary text-xs" disabled={live.phase !== 'ready'} onClick={live.toggleMute}>
                {live.muted ? <Mic size={14} /> : <MicOff size={14} />} {live.muted ? 'Unmute' : 'Mute'}</button>
              <button type="button" className="btn-secondary text-xs" onClick={() => { live.stop(); void reload(); }}><Square size={14} /> End voice</button>
            </div> : canUseVoice && <button type="button" className="btn-secondary text-xs" disabled={Boolean(busy) || locked}
              onClick={() => void run('voice')}><Mic size={14} /> Start voice interview</button>}
            {voiceActive && live.billing && <p className="text-xs text-muted">{live.billing.currentRatePerMin} credit/min · {live.billing.creditsRemaining} remaining</p>}
            {live.message && <p role="status" className="text-xs text-muted">{live.message}</p>}
            {turnsExhausted ? <p className="text-xs text-muted">You’ve reached the turn limit. Complete the interview to review your scorecard.</p>
              : <form className="space-y-2" onSubmit={event => { event.preventDefault(); void run('turn'); }}>
                <textarea aria-label="Your interview response" maxLength={1800} rows={3} value={text}
                  placeholder="Explain your reasoning or ask a clarifying question…"
                  disabled={voiceActive || locked || Boolean(busy)} onChange={event => setText(event.target.value)}
                  className="w-full rounded-lg border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-2.5 text-sm text-primary" />
                <button type="submit" className="btn-primary text-xs" disabled={!text.trim() || voiceActive || locked || Boolean(busy)}>
                  <SendHorizontal size={14} /> Send response · 2 credits</button>
              </form>}
          </>}
        </section>
      </div>
    </div>
  </div>;
}

export default function InteractiveInterviewStudio() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { pathname } = useLocation();
  const [loaded, setLoaded] = useState<{ id: string; result: SessionDetail; live: boolean }>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!sessionId) return;
    const controller = new AbortController();
    setError('');
    Promise.all([getInteractiveInterview(sessionId, controller.signal), getInterviewOptions(controller.signal).catch(() => undefined)])
      .then(([result, options]) => {
        if (!controller.signal.aborted) setLoaded({ id: sessionId, result, live: options?.liveEnabled ?? false });
      }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [sessionId]);
  if (error || !sessionId) return <div className="p-6"><p role="alert" className="text-rose-500">{error || 'Interview session not found.'}</p>
    <Link to="/interview" className="mt-3 inline-flex btn-secondary">Interview hub</Link></div>;
  if (!loaded || loaded.id !== sessionId) return <p className="p-6 text-sm text-muted" role="status">Loading interview…</p>;
  const expected = interviewUrl(loaded.result.session.kind, sessionId);
  if (pathname.replace(/\/$/, '') !== expected) return <div className="p-6"><Link to={expected} replace className="btn-primary">Open interview workspace</Link></div>;
  return <InterviewRoom key={sessionId} initial={loaded.result} liveEnabled={loaded.live} />;
}
