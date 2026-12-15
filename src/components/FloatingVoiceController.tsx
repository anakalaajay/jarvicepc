import React, { useEffect, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, X } from 'lucide-react';
import type { WakeWordStatus } from '../hooks/useWakeWord';

interface FloatingVoiceControllerProps {
  enabled: boolean;
  supported: boolean;
  status: WakeWordStatus;
  interimTranscript: string;
  lastHeard: string;
  errorMessage: string | null;
  onToggleEnabled: (enabled: boolean) => void;
  onManualVoiceCommand: (transcript: string) => void;
}

const EXAMPLE_COMMANDS = [
  'Hey Jarvis, add call design team to my list',
  'Hey Jarvis, start 25 minute focus timer',
  'Hey Jarvis, what is on my schedule today',
  'Hey Jarvis, play my playlist',
];

export const FloatingVoiceController: React.FC<FloatingVoiceControllerProps> = ({
  enabled,
  supported,
  status,
  interimTranscript,
  lastHeard,
  errorMessage,
  onToggleEnabled,
  onManualVoiceCommand,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [typedCommand, setTypedCommand] = useState('');

  // Ctrl+Shift+J shortcut toggles the quick voice command drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setDrawerOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = typedCommand.trim();
    if (!cleaned) return;
    onManualVoiceCommand(cleaned);
    setTypedCommand('');
  };

  const statusLabel =
    status === 'listening'
      ? 'Listening · "Hey Jarvis"'
      : status === 'paused_for_speech'
        ? 'Jarvis speaking…'
        : status === 'denied'
          ? 'Mic blocked'
          : !supported
            ? 'Voice commands'
            : 'Hey Jarvis · Off';

  return (
    <div className="fixed right-5 bottom-5 z-40 flex flex-col items-end gap-2.5">
      {/* Live interim transcript ribbon */}
      {interimTranscript && (
        <div
          aria-live="polite"
          className="glass-panel-strong max-w-[320px] rounded-full px-4 py-2 font-body text-[12.5px] text-[#0f172a] shadow-lg"
        >
          “{interimTranscript}”
        </div>
      )}

      {/* Expandable Voice Command Drawer */}
      {drawerOpen && (
        <div
          data-testid="voice-command-drawer"
          className="glass-panel-strong w-[min(360px,calc(100vw-3rem))] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-body text-[12px] font-medium text-[#0f172a]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Hands-free &ldquo;Hey Jarvis&rdquo;</span>
            </span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close voice commands"
              className="rounded-full p-1 text-[hsl(215,25%,32%)] hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#0f172a]/10 bg-white/70 px-3.5 py-2.5">
            <div>
              <b className="block font-body text-[13px] font-medium text-[#0f172a]">
                Always listening for &ldquo;Hey Jarvis&rdquo;
              </b>
              <small className="font-body text-[11.5px] text-[hsl(215,25%,32%)]">
                {supported
                  ? 'Auto-pauses while Jarvis speaks · Ctrl+Shift+J'
                  : 'Browser Speech Recognition unavailable — type a command below'}
              </small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              disabled={!supported}
              aria-label="Toggle always listening Hey Jarvis wake word"
              data-testid="wake-word-switch"
              onClick={() => onToggleEnabled(!enabled)}
              className={`relative inline-flex h-[24px] w-[44px] shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-40 ${
                enabled ? 'bg-black' : 'bg-[#cbd5e1]'
              }`}
            >
              <span
                className={`inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow-sm transition-transform ${
                  enabled ? 'translate-x-[23px]' : 'translate-x-[3px]'
                }`}
              />
            </button>
          </div>

          {errorMessage && (
            <p className="mt-2.5 mb-0 rounded-xl bg-[#fdf1f2] px-3 py-2 font-body text-[12px] text-[#9f3d48]">
              {errorMessage}
            </p>
          )}

          {lastHeard && (
            <p className="mt-2.5 mb-0 truncate font-body text-[11.5px] text-[hsl(215,25%,32%)]">
              Last heard: <span className="text-[#0f172a]">“{lastHeard}”</span>
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-3.5 flex h-[40px] items-center rounded-full border border-[#0f172a]/15 bg-white/90 p-1 pl-3.5">
            <label htmlFor="manual-voice-command" className="sr-only">
              Type a Hey Jarvis command
            </label>
            <input
              id="manual-voice-command"
              type="text"
              value={typedCommand}
              onChange={(e) => setTypedCommand(e.target.value)}
              placeholder="Try: add buy coffee to my list"
              className="min-w-0 flex-1 bg-transparent font-body text-[12.5px] text-[#0f172a] placeholder-[#64748b] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!typedCommand.trim()}
              aria-label="Run voice command"
              className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-black text-white disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-3 space-y-1">
            {EXAMPLE_COMMANDS.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => onManualVoiceCommand(example)}
                className="block w-full truncate rounded-lg px-2.5 py-1.5 text-left font-body text-[11.5px] text-[hsl(215,25%,32%)] transition-colors hover:bg-[#0f172a]/6 hover:text-[#0f172a]"
              >
                “{example}”
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Compact Floating Voice Pill */}
      <div className="flex items-center gap-1.5 rounded-full border border-white/85 bg-white/82 p-1.5 pl-3.5 shadow-lg backdrop-blur-xl">
        <button
          type="button"
          onClick={() => setDrawerOpen((prev) => !prev)}
          data-testid="floating-voice-drawer-btn"
          className="font-body text-[12px] font-medium text-[#0f172a] transition-opacity hover:opacity-75"
        >
          {statusLabel}
        </button>

        <button
          type="button"
          onClick={() => {
            if (!supported) {
              setDrawerOpen(true);
            } else {
              onToggleEnabled(!enabled);
            }
          }}
          aria-label={enabled ? 'Pause Hey Jarvis microphone' : 'Enable Hey Jarvis microphone'}
          data-testid="floating-voice-mic-btn"
          className={`grid h-9 w-9 place-items-center rounded-full transition-transform duration-200 hover:scale-[1.05] ${
            enabled && status === 'listening'
              ? 'bg-black text-white'
              : 'border border-[#0f172a]/15 bg-white text-[#0f172a]'
          }`}
        >
          {enabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
};
