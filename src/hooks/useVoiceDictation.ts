import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied.';
    case 'audio-capture':
      return 'No microphone was found.';
    case 'no-speech':
      return 'No speech was detected. Try speaking again.';
    case 'network':
      return 'Voice dictation requires a network connection.';
    default:
      return 'Voice dictation stopped unexpectedly.';
  }
}

/**
 * Browser Web Speech API dictation hook streaming live transcripts into text inputs.
 */
export function useVoiceDictation({
  onTranscript,
}: {
  onTranscript: (fullText: string) => void;
}) {
  const ctor = getSpeechRecognitionCtor();
  const isSupported = Boolean(ctor);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseTextRef = useRef('');
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const stop = useCallback(() => {
    const active = recognitionRef.current;
    recognitionRef.current = null;
    setListening(false);
    if (active) {
      try {
        active.stop();
      } catch {
        // Ignore already-stopped instance errors
      }
    }
  }, []);

  const start = useCallback((existingText = '') => {
    const Recognition = getSpeechRecognitionCtor();
    if (!Recognition) {
      setError('Voice dictation is not supported in this browser.');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort cleanup errors
      }
      recognitionRef.current = null;
    }

    setError('');
    baseTextRef.current = existingText.trim();

    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const part = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalChunk += part;
        } else {
          interimChunk += part;
        }
      }
      const spoken = `${finalChunk}${interimChunk}`.trim();
      const prefix = baseTextRef.current;
      const combined = prefix && spoken ? `${prefix} ${spoken}` : spoken || prefix;
      onTranscriptRef.current(combined);
    };

    recognition.onerror = (event) => {
      if (event.error === 'aborted') return;
      setError(mapSpeechError(event.error));
      setListening(false);
      recognitionRef.current = null;
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setError('Could not start voice dictation.');
    }
  }, []);

  const toggle = useCallback(
    (existingText = '') => {
      if (listening) {
        stop();
      } else {
        start(existingText);
      }
    },
    [listening, start, stop],
  );

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore unmount cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    isSupported,
    listening,
    error,
    clearError: () => setError(''),
    start,
    stop,
    toggle,
  };
}
