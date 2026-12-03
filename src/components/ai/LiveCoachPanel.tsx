import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Mic, MicOff, Minus, Monitor, MonitorOff, PhoneOff, Send, X } from 'lucide-react';
import { useAi } from '../../context/AiContext';
import { useAuth } from '../../context/AuthContext';

export function LiveCoachPanel() {
  const { liveCoach } = useAi();
  return liveCoach.open ? <LiveDialog /> : null;
}

function LiveDialog() {
  const { liveCoach: live, status } = useAi();
  const { user } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const lastCaption = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [now, setNow] = useState(Date.now);
  const ready = live.phase === 'ready';
  const connecting = live.phase === 'connecting';
  const unavailable = status?.liveCoach?.enabled === false || (live.debrief && status?.disabledModes.debrief);
  const seconds = live.expiresAt ? Math.max(0, Math.ceil((live.expiresAt - now) / 1000)) : undefined;
  const credits = live.billing?.creditsRemaining ?? status?.credits.remaining;
  const time = seconds === undefined ? '' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  useEffect(() => {
    const target = dialog.current;
    const focused = document.activeElement;
    target?.showModal();
    return () => {
      target?.close();
      if (focused instanceof HTMLElement && focused.isConnected) focused.focus();
    };
  }, []);

  useEffect(() => {
    const element = preview.current;
    if (element) element.srcObject = live.screen ?? null;
    return () => { if (element) element.srcObject = null; };
  }, [live.screen]);

  useEffect(() => {
    if (!ready) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ready]);

  useEffect(() => {
    lastCaption.current?.scrollIntoView({ block: 'nearest' });
  }, [live.captions]);

  function dismiss() {
    if (connecting) live.stop();
    live.collapse();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const question = text.trim();
    if (question && live.sendText(question)) setText('');
  }

  return (
    <dialog ref={dialog} aria-labelledby="live-coach-title"
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-[32rem] border-l border-[var(--ca-border)] bg-[var(--ca-surface)] p-0 text-primary shadow-xl backdrop:bg-black/55"
      onCancel={event => { event.preventDefault(); dismiss(); }}>
      <div className="flex h-full flex-col">
        <header className="space-y-3 border-b border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ca-surface)]"><Mic size={18} /></span>
              <div><h2 id="live-coach-title" className="font-medium">{live.debrief ? 'Live Debrief' : 'Live Coach'}</h2><p className="text-xs text-muted">{ready ? 'Live session' : connecting ? 'Connecting' : 'Voice and screen assistance'}</p></div>
            </div>
            <button type="button" className="btn-secondary" onClick={dismiss} aria-label={ready ? 'Minimize Live Coach' : 'Close Live Coach'}>
              {ready ? <Minus size={16} /> : <X size={16} />}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span>{live.billing?.currentRatePerMin === 2 ? 'Screen + Voice · 2 credits/min' : 'Voice · 1 credit/min'}</span>
            {credits !== undefined && <span>{credits} credits left</span>}
            {time && <span aria-label="Session time remaining">{time} left</span>}
            <Link className="themed-link underline" to="/settings" onClick={dismiss}>{live.voice} voice</Link>
          </div>
        </header>
        {live.message && <p role="status" className="border-b border-[var(--ca-border)] p-4 text-sm text-muted">{live.message}</p>}
        {ready ? <>
          {live.screen && <div className="flex items-center gap-3 border-b border-[var(--ca-border)] p-3 text-xs text-muted">
            <video ref={preview} muted playsInline autoPlay className="max-h-20 w-32 rounded border border-[var(--ca-border)] object-contain" />
            {live.billing?.currentRatePerMin === 2 ? 'Sharing your selected screen' : 'Starting screen sharing…'}
          </div>}
          <div className="flex-1 space-y-3 overflow-auto p-4 text-sm" role="log" aria-live="polite">
            {live.captions.length === 0 && <div className="rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-5"><p className="font-medium text-primary">Ready when you are</p><p className="mt-1 text-muted">Ask a question out loud or type below.</p></div>}
            {live.captions.map((caption, index) => <article key={`${caption.timestamp}-${index}`}
              className="space-y-2 rounded-2xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] p-4">
              <div className="flex justify-between gap-2 text-xs text-muted">
                <span>{caption.role === 'user' ? 'You' : 'PrismCode AI'}</span>
                <time dateTime={new Date(caption.timestamp).toISOString()}>
                  {new Date(caption.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </time>
              </div>
              <p className="whitespace-pre-wrap break-words">{caption.text}</p>
            </article>)}
            <div ref={lastCaption} />
          </div>
          <div className="space-y-3 border-t border-[var(--ca-border)] bg-[var(--ca-surface)] p-5">
            <form onSubmit={submit} className="flex gap-2">
              <input value={text} onChange={event => setText(event.target.value)} maxLength={4096} aria-label="Your question"
                className="min-w-0 flex-1 rounded border border-[var(--ca-border)] bg-[var(--ca-canvas)] px-2 text-sm" placeholder="Type a follow-up" />
              <button type="submit" className="btn-primary" disabled={!text.trim()} aria-label="Send question"><Send size={15} /></button>
            </form>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={live.toggleMute}>
                {live.muted ? <MicOff size={15} /> : <Mic size={15} />} {live.muted ? 'Unmute' : 'Mute'}
              </button>
              <span aria-hidden="true" title="Microphone level" className="my-auto h-2 w-2 rounded-full bg-current text-muted"
                style={{ opacity: live.muted ? 0.2 : Math.min(1, 0.25 + live.micLevel * 9) }} />
              <button type="button" className="btn-secondary text-xs" onClick={() => void live.toggleScreen()} disabled={live.screenPending}>
                {live.screen ? <MonitorOff size={15} /> : <Monitor size={15} />} {live.screen ? 'Stop sharing' : 'Share screen'}
              </button>
              <button type="button" className="btn-secondary ml-auto text-xs" onClick={() => { setText(''); live.stop(); }}>
                <PhoneOff size={15} /> End Live
              </button>
            </div>
          </div>
        </> : <div className="space-y-4 p-4 text-sm">
          <p>Live Coach sends microphone audio and typed messages to Gemini. If you choose to share a screen, window, or tab, its images are sent too.</p>
          {live.debrief && <p>Starting a debrief also sends a summary of this scorecard.</p>}
          <p className="text-muted">Screen sharing costs 2 credits per minute. Live Coach disconnects after two minutes of inactivity.</p>
          {!live.debrief && <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={live.sharePage} disabled={connecting}
              onChange={event => live.setSharePage(event.target.checked)} />
            Include context from the active PrismCode page, such as your current code and run summary.
          </label>}
          {live.locked ? <p role="status">Live Coach is disabled during proctored sessions.</p>
            : !user ? <Link className="themed-link underline" to="/login" onClick={dismiss}>Sign in to use Live Coach</Link>
              : unavailable ? <p role="status">Live Coach is temporarily unavailable.</p>
                : credits === 0 ? <p role="status">You need at least one credit to start.</p>
                  : connecting ? <button type="button" className="btn-secondary" onClick={() => live.stop()}>Cancel connection</button>
                    : <button type="button" className="btn-primary" onClick={() => void live.start()}><Mic size={15} /> Start Live</button>}
        </div>}
      </div>
    </dialog>
  );
}
