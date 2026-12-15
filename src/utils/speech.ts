import type { StudioVoiceName, VoiceEngine } from '../types/jarvis';

export interface SpeakOptions {
  rate: number;
  pitch: number;
  engine?: VoiceEngine;
  studioVoice?: StudioVoiceName;
  style?: string;
}

export interface SpeakResult {
  spoken: boolean;
  started: boolean;
  blocked: boolean;
  usedEngine?: VoiceEngine;
}

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let isCurrentlySpeaking = false;

const speakingListeners = new Set<(speaking: boolean) => void>();

function setSpeakingState(speaking: boolean): void {
  if (isCurrentlySpeaking === speaking) return;
  isCurrentlySpeaking = speaking;
  speakingListeners.forEach((cb) => cb(speaking));
}

export function subscribeSpeakingState(listener: (speaking: boolean) => void): () => void {
  speakingListeners.add(listener);
  return () => {
    speakingListeners.delete(listener);
  };
}

export function isJarvisSpeaking(): boolean {
  return isCurrentlySpeaking;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function cleanupStudioAudio(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.removeAttribute('src');
      activeAudio.load();
    } catch {
      // Ignore cleanup errors
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
}

export function stopSpeaking(): void {
  cleanupStudioAudio();
  if (isSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
  setSpeakingState(false);
}

function scoreEnglishVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();

  if (!lang.startsWith('en')) {
    return -1;
  }

  let score = 10;

  if (name.includes('natural') || name.includes('neural')) score += 60;
  if (name.includes('online')) score += 20;

  if (
    name.includes('ryan') ||
    name.includes('guy') ||
    name.includes('aria') ||
    name.includes('jenny') ||
    name.includes('google us english') ||
    name.includes('google uk english') ||
    name.includes('daniel') ||
    name.includes('samantha')
  ) {
    score += 35;
  }

  if (lang === 'en-us' || lang === 'en-gb') score += 15;
  else if (lang === 'en-in' || lang === 'en-au') score += 10;

  if (voice.default) score += 4;
  return score;
}

export function pickBestEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;

  for (const voice of voices) {
    const score = scoreEnglishVoice(voice);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return best;
}

function loadVoicesWithWait(timeoutMs = 350): Promise<SpeechSynthesisVoice[]> {
  if (!isSpeechSupported()) return Promise.resolve([]);
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) {
    return Promise.resolve(existing);
  }

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener?.('voiceschanged', handleChange);
      resolve(window.speechSynthesis.getVoices());
    };
    const handleChange = () => {
      if (window.speechSynthesis.getVoices().length > 0) {
        finish();
      }
    };
    const timer = window.setTimeout(finish, timeoutMs);
    window.speechSynthesis.addEventListener?.('voiceschanged', handleChange);
  });
}

async function speakWithStudioTts(
  text: string,
  options: SpeakOptions,
  detectAutoplayBlock: boolean
): Promise<SpeakResult | null> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || !navigator.onLine) {
    return null;
  }

  cleanupStudioAudio();
  const controller = new AbortController();
  activeAbortController = controller;

  const timeoutId = window.setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch('/api/voice/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text.slice(0, 1200),
        voice: options.studioVoice || 'Charon',
        style: options.style || 'Warm, calm, natural English desktop assistant',
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (!res.ok) {
      return null;
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('audio')) {
      return null;
    }

    const blob = await res.blob();
    if (controller.signal.aborted || blob.size < 100) {
      return null;
    }

    const objectUrl = URL.createObjectURL(blob);
    activeAudioUrl = objectUrl;
    const audio = new Audio(objectUrl);
    activeAudio = audio;
    audio.playbackRate = Math.min(1.35, Math.max(0.75, Number(options.rate) || 1));

    setSpeakingState(true);

    return await new Promise<SpeakResult>((resolve) => {
      let settled = false;
      const done = (result: SpeakResult) => {
        if (settled) return;
        settled = true;
        if (activeAudio === audio) {
          cleanupStudioAudio();
        } else {
          URL.revokeObjectURL(objectUrl);
        }
        setSpeakingState(false);
        resolve(result);
      };

      audio.onended = () => done({ spoken: true, started: true, blocked: false, usedEngine: 'studio' });
      audio.onerror = () => done({ spoken: false, started: false, blocked: false, usedEngine: 'studio' });

      audio
        .play()
        .catch((err: unknown) => {
          const name = (err as { name?: string })?.name || '';
          const blocked = name === 'NotAllowedError' || detectAutoplayBlock;
          done({ spoken: false, started: false, blocked, usedEngine: 'studio' });
        });
    });
  } catch {
    window.clearTimeout(timeoutId);
    setSpeakingState(false);
    return null;
  } finally {
    if (activeAbortController === controller) {
      activeAbortController = null;
    }
  }
}

async function speakWithBrowserSpeech(
  text: string,
  options: SpeakOptions,
  detectAutoplayBlock: boolean
): Promise<SpeakResult> {
  if (!isSpeechSupported()) {
    return { spoken: false, started: false, blocked: false, usedEngine: 'browser' };
  }

  const voices = await loadVoicesWithWait();
  window.speechSynthesis.cancel();

  return new Promise((resolve) => {
    let settled = false;
    let started = false;

    const finish = (result: SpeakResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      if (startCheckTimer !== null) {
        window.clearTimeout(startCheckTimer);
      }
      setSpeakingState(false);
      resolve({ ...result, usedEngine: 'browser' });
    };

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = Math.min(1.4, Math.max(0.6, Number(options.rate) || 1));
    utterance.pitch = Math.min(1.4, Math.max(0.6, Number(options.pitch) || 1));

    const preferred = pickBestEnglishVoice(voices);
    if (preferred) {
      utterance.voice = preferred;
      utterance.lang = preferred.lang || 'en-US';
    }

    utterance.onstart = () => {
      started = true;
      setSpeakingState(true);
    };

    utterance.onend = () => {
      finish({ spoken: true, started: true, blocked: false });
    };

    utterance.onerror = (event) => {
      const errCode = (event as SpeechSynthesisErrorEvent | undefined)?.error || '';
      const isBlocked = errCode === 'not-allowed' || (!started && detectAutoplayBlock);
      finish({ spoken: !isBlocked, started, blocked: isBlocked });
    };

    const estimatedMs = Math.max(2200, Math.min(20000, text.length * 80));
    const safetyTimer = window.setTimeout(() => {
      finish({
        spoken: started || !detectAutoplayBlock,
        started,
        blocked: detectAutoplayBlock && !started,
      });
    }, estimatedMs);

    let startCheckTimer: number | null = null;

    try {
      setSpeakingState(true);
      window.speechSynthesis.speak(utterance);

      if (detectAutoplayBlock) {
        startCheckTimer = window.setTimeout(() => {
          if (!started && !window.speechSynthesis.speaking) {
            window.speechSynthesis.cancel();
            finish({ spoken: false, started: false, blocked: true });
          }
        }, 900);
      } else if (voices.length === 0) {
        startCheckTimer = window.setTimeout(() => {
          if (!started && !window.speechSynthesis.speaking) {
            finish({ spoken: true, started: false, blocked: false });
          }
        }, 450);
      }
    } catch {
      finish({ spoken: false, started: false, blocked: detectAutoplayBlock });
    }
  });
}

export async function speakTextWithResult(
  text: string,
  options: SpeakOptions,
  detectAutoplayBlock = false
): Promise<SpeakResult> {
  const cleanText = text.trim();
  if (!cleanText) {
    return { spoken: false, started: false, blocked: false };
  }

  const wantsStudio = (options.engine ?? 'studio') === 'studio';
  if (wantsStudio) {
    const studioResult = await speakWithStudioTts(cleanText, options, detectAutoplayBlock);
    if (studioResult) {
      // If studio audio played or was strictly blocked by autoplay, honor that result directly
      if (studioResult.spoken || studioResult.blocked) {
        return studioResult;
      }
    }
  }

  return speakWithBrowserSpeech(cleanText, options, detectAutoplayBlock);
}

export async function speakText(text: string, options: SpeakOptions): Promise<boolean> {
  const result = await speakTextWithResult(text, options, false);
  return result.spoken;
}

export async function fetchStudioVoiceStatus(): Promise<{
  studioVoiceAvailable: boolean;
  voices: StudioVoiceName[];
  defaultVoice: StudioVoiceName;
}> {
  try {
    const res = await fetch('/api/voice/status');
    if (!res.ok) throw new Error('status error');
    return (await res.json()) as {
      studioVoiceAvailable: boolean;
      voices: StudioVoiceName[];
      defaultVoice: StudioVoiceName;
    };
  } catch {
    return {
      studioVoiceAvailable: false,
      voices: ['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr'],
      defaultVoice: 'Charon',
    };
  }
}
