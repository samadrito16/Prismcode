import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { LiveMediaClient } from '../lib/ai/liveMediaClient';

interface Billing {
  creditsUsedInSession: number;
  creditsRemaining: number;
  currentRatePerMin: number;
}

export interface LiveInterviewCaption {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  finished: boolean;
  timestamp: number;
}

type ServerEvent =
  | { type: 'ready'; voice: string; maxSessionSeconds: number }
  | ({ type: 'billing_tick' } & Billing)
  | { type: 'error'; message: string }
  | { type: 'audio'; data: string }
  | { type: 'caption'; role: 'user' | 'assistant'; text: string; finished?: boolean; id?: number; replace?: boolean }
  | { type: 'speech_end'; id: number }
  | { type: 'interaction_status'; status: 'IN_PROGRESS' | 'IDLE' }
  | { type: 'interrupted' | 'utterance_complete' | 'turn_complete' };

export function useLiveInterview() {
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'ready' | 'finishing'>('idle');
  const [captions, setCaptions] = useState<LiveInterviewCaption[]>([]);
  const [muted, setMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [billing, setBilling] = useState<Billing>();
  const [expiresAt, setExpiresAt] = useState<number>();
  const [error, setError] = useState('');

  const connection = useRef<{ abort: AbortController; media: LiveMediaClient; socket?: WebSocket; ready: boolean }>();
  const captionCounter = useRef(0);
  const activeCaptionIds = useRef<{ user?: number; assistant?: number }>({});

  const stop = useCallback(() => {
    const active = connection.current;
    if (!active) return;
    connection.current = undefined;
    active.abort.abort();
    active.media.dispose();
    active.socket?.close();
    setPhase('idle');
    setMuted(false);
    setMicLevel(0);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const toggleMute = useCallback(() => {
    setMuted((previous) => {
      const next = !previous;
      connection.current?.media.setMuted(next);
      return next;
    });
  }, []);

  const start = useCallback(async (_sessionId: string, liveContextId?: string) => {
    if (connection.current) return;
    setError('');
    setCaptions([]);
    captionCounter.current = 0;
    activeCaptionIds.current = {};
    setPhase('connecting');
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      setError('Live interview needs microphone support over a secure connection.');
      setPhase('idle');
      return;
    }
    const media = new LiveMediaClient();
    const active: { abort: AbortController; media: LiveMediaClient; socket?: WebSocket; ready: boolean } =
      { abort: new AbortController(), media, ready: false };
    connection.current = active;

    try {
      await media.startMic((data, rms) => {
        if (connection.current !== active || active.socket?.readyState !== WebSocket.OPEN) return;
        active.socket.send(JSON.stringify({ type: 'audio', data }));
        setMicLevel(rms);
      });
      const { token } = await apiRequest<{ token: string }>('/ai/live/session', {
        method: 'POST',
        body: JSON.stringify({ mockInterview: { sessionId: liveContextId || _sessionId } }),
        signal: active.abort.signal,
        silent: true,
      });
      if (connection.current !== active) return;
      const base = import.meta.env.VITE_API_BASE_URL || '/api';
      const url = new URL(base.replace(/\/$/, '') + '/ai/live', window.location.href);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(url, ['prismcode-live', `ticket.${token}`]);
      active.socket = socket;

      socket.onmessage = (event) => {
        const message = JSON.parse(event.data) as ServerEvent;
        if (message.type === 'ready') {
          active.ready = true;
          setPhase('ready');
          setExpiresAt(Date.now() + message.maxSessionSeconds * 1000);
        } else if (message.type === 'billing_tick') {
          setBilling({
            creditsUsedInSession: message.creditsUsedInSession,
            creditsRemaining: message.creditsRemaining,
            currentRatePerMin: message.currentRatePerMin,
          });
        } else if (message.type === 'audio') {
          media.play(message.data);
        } else if (message.type === 'caption') {
          const role = message.role;
          const id = message.id ?? activeCaptionIds.current[role] ?? ++captionCounter.current;
          if (message.id === undefined) activeCaptionIds.current[role] = id;
          setCaptions((previous) => {
            const index = previous.findIndex((caption) => caption.id === id);
            if (index >= 0) {
              const next = [...previous];
              next[index] = { ...next[index], text: message.replace ? message.text : `${next[index].text}${message.text}`, finished: Boolean(message.finished) };
              return next;
            }
            return [...previous, { id, role, text: message.text, finished: Boolean(message.finished), timestamp: Date.now() }];
          });
          if (message.finished) activeCaptionIds.current[role] = undefined;
        } else if (message.type === 'turn_complete') {
          activeCaptionIds.current.assistant = undefined;
          setThinking(false);
        } else if (message.type === 'interaction_status') {
          setThinking(message.status === 'IN_PROGRESS');
        } else if (message.type === 'error') {
          setError(message.message);
        }
      };
      socket.onerror = () => setError('Live interview connection failed.');
      socket.onclose = () => {
        if (connection.current === active) {
          connection.current = undefined;
          active.media.dispose();
          setPhase('idle');
        }
      };
    } catch (caught) {
      if (connection.current === active) {
        connection.current = undefined;
        media.dispose();
        setPhase('idle');
      }
      setError(caught instanceof Error ? caught.message : 'Could not start live interview.');
    }
  }, []);

  return {
    phase,
    captions,
    muted,
    micLevel,
    thinking,
    billing,
    expiresAt,
    error,
    start,
    stop,
    toggleMute,
  };
}
