export interface SpeakOptions {
  rate: number;
  pitch: number;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (isSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(text: string, options: SpeakOptions): Promise<boolean> {
  if (!isSpeechSupported()) {
    return Promise.resolve(false);
  }

  window.speechSynthesis.cancel();

  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      resolve(ok);
    };

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = Math.min(1.5, Math.max(0.5, Number(options.rate) || 1));
    utterance.pitch = Math.min(1.5, Math.max(0.5, Number(options.pitch) || 1));

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => /te-IN/i.test(v.lang)) ||
      voices.find((v) => /en/i.test(v.lang));
    if (preferred) {
      utterance.voice = preferred;
    }

    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(true);

    // Safety fallback in case headless browsers or muted speech engines never fire onend
    const estimatedMs = Math.max(1800, Math.min(18000, text.length * 75));
    const safetyTimer = window.setTimeout(() => finish(true), estimatedMs);

    try {
      window.speechSynthesis.speak(utterance);
      // In environments without voices (e.g. headless Chromium), resolve quickly after a brief beat
      if (voices.length === 0) {
        window.setTimeout(() => {
          if (!window.speechSynthesis.speaking) {
            finish(true);
          }
        }, 450);
      }
    } catch {
      finish(false);
    }
  });
}
