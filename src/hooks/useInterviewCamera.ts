import { useCallback, useEffect, useRef, useState } from 'react';

const SAMPLE_INTERVAL_MS = 5_000;
const MAX_SNAPSHOTS = 6;
const MAX_FRAME_EDGE = 480;
const MAX_BASE64_LENGTH = 60_000;

export function useInterviewCamera(available: boolean) {
  const previewRef = useRef<HTMLVideoElement>(null);
  const frames = useRef<string[]>([]);
  const request = useRef<AbortController>();
  const [stream, setStream] = useState<MediaStream>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const release = useCallback(() => {
    request.current?.abort();
    request.current = undefined;
    frames.current = [];
  }, []);

  const stop = useCallback(() => {
    release();
    setStream(undefined);
    setPending(false);
    setError('');
  }, [release]);

  useEffect(() => release, [release]);
  useEffect(() => {
    if (!available) stop();
  }, [available, stop]);

  const start = async () => {
    if (!available || request.current) return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access requires a supported browser and a secure connection.');
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      });
      const stopTracks = () => camera.getTracks().forEach((track) => track.stop());
      if (controller.signal.aborted) {
        stopTracks();
        return;
      }
      controller.signal.addEventListener('abort', stopTracks, { once: true });
      const track = camera.getVideoTracks()[0];
      if (!track || track.readyState !== 'live') throw new Error('Camera unavailable');
      track.addEventListener('ended', () => {
        if (request.current !== controller) return;
        stop();
        setError('The camera disconnected. Your voice interview can continue.');
      }, { once: true, signal: controller.signal });
      setStream(camera);
    } catch {
      if (controller.signal.aborted) return;
      stop();
      setError('Camera access was unavailable. Your voice interview can continue.');
    } finally {
      if (request.current === controller) setPending(false);
    }
  };

  useEffect(() => {
    const video = previewRef.current;
    const controller = request.current;
    if (!video || !stream || !controller) return;
    video.srcObject = stream;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const sample = () => {
      if (controller.signal.aborted || !context || !video.videoWidth || !video.videoHeight
        || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
        || !stream.getVideoTracks().some((track) => track.readyState === 'live')) return;
      const factor = Math.min(1, MAX_FRAME_EDGE / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * factor));
      canvas.height = Math.max(1, Math.round(video.videoHeight * factor));
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/jpeg', 0.6);
      const prefix = 'data:image/jpeg;base64,';
      if (!image.startsWith(prefix)) return;
      const frame = image.slice(prefix.length);
      if (!frame || frame.length > MAX_BASE64_LENGTH || frames.current.includes(frame)) return;
      frames.current = [...frames.current.slice(1 - MAX_SNAPSHOTS), frame];
    };
    video.addEventListener('loadeddata', sample, { once: true });
    const timer = window.setInterval(sample, SAMPLE_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      video.removeEventListener('loadeddata', sample);
      video.srcObject = null;
    };
  }, [stream]);

  const takeForReport = () => {
    const snapshots = stream && request.current ? frames.current : undefined;
    stop();
    return snapshots;
  };

  return { previewRef, enabled: Boolean(stream), pending, error, start, stop, takeForReport };
}
