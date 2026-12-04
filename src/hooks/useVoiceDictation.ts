import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveMediaClient } from '../lib/ai/liveMediaClient';
import { apiRequest } from '../lib/api';

interface Recording {
  media: LiveMediaClient;
  controller: AbortController;
  chunks: string[];
  bytes: number;
  prefix: string;
  timer?: number;
  uploading: boolean;
}

const MAX_BYTES = 640000;

export function useVoiceDictation({ onTranscript }: { onTranscript: (text: string) => void }) {
  const active = useRef<Recording>();
  const callback = useRef(onTranscript);
  callback.current = onTranscript;
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const dispose = useCallback(() => {
    const recording = active.current;
    active.current = undefined;
    if (!recording) return;
    window.clearTimeout(recording.timer);
    recording.controller.abort();
    recording.media.dispose();
  }, []);
  useEffect(() => dispose, [dispose]);

  function stop() {
    dispose();
    setListening(false);
    setProcessing(false);
  }

  async function finish(recording: Recording) {
    if (active.current !== recording || recording.uploading) return;
    recording.uploading = true;
    window.clearTimeout(recording.timer);
    recording.media.dispose();
    setListening(false);
    if (!recording.bytes) {
      stop();
      return;
    }
    setProcessing(true);
    try {
      const pcm = btoa(recording.chunks.join(''));
      const { transcript } = await apiRequest<{ transcript: string }>('/ai/dictation', {
        method: 'POST', body: JSON.stringify({ pcm }), silent: true, signal: recording.controller.signal,
      });
      if (active.current !== recording) return;
      if (!transcript) setError('No clear speech was detected. Try speaking again.');
      else callback.current([recording.prefix, transcript].filter(Boolean).join(' ').slice(0, 1000));
    } catch (error) {
      if (active.current === recording) setError(error instanceof Error ? error.message : 'Voice transcription failed.');
    } finally {
      if (active.current === recording) stop();
    }
  }

  const toggle = async (existingText = '') => {
    if (active.current) {
      if (!active.current.uploading) await finish(active.current);
      return;
    }
    setError('');
    let recording: Recording | undefined;
    try {
      const session: Recording = {
        media: new LiveMediaClient(), controller: new AbortController(), chunks: [],
        bytes: 0, prefix: existingText.trim(), uploading: false,
      };
      recording = session;
      active.current = session;
      setListening(true);
      await session.media.startMic(frame => {
        if (active.current !== session || session.uploading) return;
        const bytes = atob(frame);
        if (session.bytes + bytes.length > MAX_BYTES) {
          void finish(session);
          return;
        }
        session.bytes += bytes.length;
        session.chunks.push(bytes);
      });
      if (active.current === session && !session.uploading) {
        session.timer = window.setTimeout(() => void finish(session), 20_000);
      }
    } catch {
      if (active.current !== recording || recording?.uploading) return;
      stop();
      setError('Could not access the microphone. Check your browser permissions.');
    }
  };

  return {
    isSupported: typeof window !== 'undefined' && Boolean(window.AudioContext && navigator.mediaDevices?.getUserMedia),
    listening, processing, error, toggle, stop, clearError: () => setError(''),
  };
}
