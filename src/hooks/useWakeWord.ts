import { useCallback, useEffect, useRef, useState } from 'react';
import { isJarvisSpeaking, subscribeSpeakingState } from '../utils/speech';
import { extractCommandAfterWakeWord, parseVoiceCommand, type VoiceCommandIntent } from '../utils/voiceCommands';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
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
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export type WakeWordStatus = 'off' | 'listening' | 'paused_for_speech' | 'unsupported' | 'denied' | 'error';

interface UseWakeWordOptions {
  enabled: boolean;
  onCommand: (intent: VoiceCommandIntent, rawTranscript: string) => void;
  onToggleEnabled: (enabled: boolean) => void;
}

export function useWakeWord({ enabled, onCommand, onToggleEnabled }: UseWakeWordOptions) {
  const supported = getSpeechRecognitionCtor() !== null;
  const [status, setStatus] = useState<WakeWordStatus>(supported ? (enabled ? 'listening' : 'off') : 'unsupported');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastHeard, setLastHeard] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const enabledRef = useRef(enabled);
  const speakingRef = useRef(isJarvisSpeaking());
  const onCommandRef = useRef(onCommand);
  const restartTimerRef = useRef<number | null>(null);
  const lastCommandTsRef = useRef<number>(0);

  enabledRef.current = enabled;
  onCommandRef.current = onCommand;

  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    if (rec) {
      recognitionRef.current = null;
      try {
        rec.onend = null;
        rec.onerror = null;
        rec.onresult = null;
        rec.stop();
      } catch {
        // Ignore stop error
      }
    }
  }, []);

  const startRecognition = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setStatus('unsupported');
      return;
    }
    if (!enabledRef.current || speakingRef.current) {
      return;
    }
    if (recognitionRef.current) return;

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onstart = () => {
        setErrorMessage(null);
        setStatus('listening');
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = (res?.[0]?.transcript || '').trim();
          if (!text) continue;
          if (res.isFinal) {
            const intent = parseVoiceCommand(text, { requireWakeWord: true });
            const now = Date.now();
            if (intent && now - lastCommandTsRef.current > 900) {
              lastCommandTsRef.current = now;
              setLastHeard(text);
              setInterimTranscript('');
              onCommandRef.current(intent, text);
            }
          } else {
            const partialWake = extractCommandAfterWakeWord(text);
            if (partialWake !== null) {
              interim = text;
            }
          }
        }
        setInterimTranscript(interim);
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const code = event?.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setStatus('denied');
          setErrorMessage('Microphone permission was blocked. Allow microphone access in your browser bar.');
          onToggleEnabled(false);
          stopRecognition();
          return;
        }
        if (code === 'audio-capture') {
          setStatus('error');
          setErrorMessage('No microphone was detected on this PC.');
          onToggleEnabled(false);
          stopRecognition();
          return;
        }
        // Ignore transient 'no-speech' / 'aborted' — onend handles restart cleanly
      };

      rec.onend = () => {
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
        }
        if (enabledRef.current && !speakingRef.current) {
          restartTimerRef.current = window.setTimeout(() => {
            startRecognition();
          }, 400);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setStatus('error');
      setErrorMessage('Could not start voice listener in this browser.');
    }
  }, [onToggleEnabled, stopRecognition]);

  // Pause listening whenever Jarvis is speaking to prevent self-trigger echo
  useEffect(() => {
    const unsubscribe = subscribeSpeakingState((speaking) => {
      speakingRef.current = speaking;
      if (!enabledRef.current || !supported) return;
      if (speaking) {
        stopRecognition();
        setInterimTranscript('');
        setStatus('paused_for_speech');
      } else {
        restartTimerRef.current = window.setTimeout(() => {
          if (enabledRef.current && !speakingRef.current) {
            startRecognition();
          }
        }, 450);
      }
    });
    return unsubscribe;
  }, [startRecognition, stopRecognition, supported]);

  // Start / stop based on enabled flag
  useEffect(() => {
    if (!supported) {
      setStatus('unsupported');
      return;
    }
    if (!enabled) {
      stopRecognition();
      setInterimTranscript('');
      setStatus('off');
      return;
    }
    if (speakingRef.current) {
      setStatus('paused_for_speech');
      return;
    }
    startRecognition();
    return () => {
      stopRecognition();
    };
  }, [enabled, supported, startRecognition, stopRecognition]);

  return {
    supported,
    status,
    interimTranscript,
    lastHeard,
    errorMessage,
  };
}
