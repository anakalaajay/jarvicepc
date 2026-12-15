import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  Monitor,
  Play,
  Plus,
  Shield,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { JarvisSettings, WeatherCityKey } from '../types/jarvis';
import {
  generateBatScript,
  generatePs1Script,
  OPENROUTER_MODELS,
} from '../utils/jarvisLogic';
import { testOpenRouterConnection } from '../utils/openrouter';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface SettingsViewProps {
  settings: JarvisSettings;
  serverKeyConfigured: boolean;
  onSaveSettings: (next: JarvisSettings) => void;
  onUpdateVoice: (partial: Pick<JarvisSettings, 'rate' | 'pitch'>) => void;
  onTestVoice: () => void;
  onNotify: (message: string) => void;
}

function triggerFileDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  serverKeyConfigured,
  onSaveSettings,
  onUpdateVoice,
  onTestVoice,
  onNotify,
}) => {
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [model, setModel] = useState(settings.model);
  const [city, setCity] = useState<WeatherCityKey>(settings.city);
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [testingOpenRouter, setTestingOpenRouter] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [installHint, setInstallHint] = useState(
    'For automatic startup, place the downloaded helper in your Windows Startup folder.'
  );

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    setApiKey(settings.apiKey);
    setModel(settings.model);
    setCity(settings.city);
  }, [settings.apiKey, settings.model, settings.city]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      apiKey: apiKey.trim(),
      model,
      city,
    });
    setSavedNotice('Saved on this device ✓');
    setTestResult(null);
  };

  const handleTestOpenRouter = async () => {
    if (!apiKey.trim() && !serverKeyConfigured) {
      setTestResult({
        ok: false,
        text: 'Paste an OpenRouter key above (or configure OPENROUTER_API_KEY in Secrets) first.',
      });
      return;
    }
    setTestingOpenRouter(true);
    setTestResult(null);
    try {
      const res = await testOpenRouterConnection(apiKey.trim(), model);
      setTestResult({
        ok: true,
        text: `${res.reply} (${res.model}${res.usedFallbackModel ? ' · fallback' : ''})`,
      });
      onNotify('OpenRouter connection verified.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OpenRouter connection failed.';
      setTestResult({ ok: false, text: message });
      onNotify('Could not verify OpenRouter key.');
    } finally {
      setTestingOpenRouter(false);
    }
  };

  const handleInstallClick = async () => {
    if (isInstalled) {
      onNotify('Jarvis PC is already installed on this device.');
      return;
    }
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onNotify('Jarvis PC installed as a standalone app.');
      }
      return;
    }
    if (isIOS) {
      setInstallHint('In Safari, tap Share → Add to Home Screen to install Jarvis PC.');
      onNotify('Tap Share → Add to Home Screen in Safari.');
      return;
    }
    setInstallHint(
      'In Edge or Chrome on Windows 11, click the Install icon in the address bar or open browser menu → Apps → Install Jarvis PC.'
    );
    onNotify('Open your browser address bar install icon to install Jarvis PC.');
  };

  const handleDownloadBat = () => {
    const script = generateBatScript(window.location.origin);
    triggerFileDownload('jarvis-pc-startup.bat', script);
    onNotify('Downloaded Windows startup .bat helper.');
  };

  const handleDownloadPs1 = () => {
    const script = generatePs1Script(window.location.origin);
    triggerFileDownload('jarvis-pc-startup.ps1', script);
    onNotify('Downloaded Windows PowerShell startup script.');
  };

  const hasAnyKey = Boolean(apiKey.trim()) || serverKeyConfigured;
  const keyBadgeLabel = apiKey.trim()
    ? 'Saved on this device'
    : serverKeyConfigured
      ? 'Server key active'
      : 'Stored privately';

  return (
    <section aria-label="Settings and setup" className="animate-view-enter">
      {/* Page Intro */}
      <div className="mt-4 mb-6 px-0.5">
        <div className="flex items-center gap-[9px] text-[10px] font-bold tracking-[1.45px] text-[#7d91a3]">
          <span className="h-px w-[22px] bg-[#63bdb6]" aria-hidden="true" />
          YOUR ASSISTANT, YOUR RULES
        </div>
        <h1 className="font-heading mt-[11px] mb-[7px] text-[clamp(29px,3.5vw,41px)] leading-[1.2] font-semibold tracking-[-1.6px] text-[#25384c]">
          Make Jarvis <span className="text-[#56aaa7]">your own.</span>
        </h1>
        <p className="m-0 text-[13.5px] text-[#7f8ea0]">
          A few thoughtful settings to get everything feeling right.
        </p>
      </div>

      {/* Top 2-Column Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        {/* OpenRouter AI Card */}
        <article className="glass-panel p-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[12px] bg-[#eee9fb] text-[#8e74b8]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
                AI CONNECTION
              </span>
              <h2 className="font-heading mt-0.5 text-[16px] font-semibold text-[#3e5367]">
                OpenRouter
              </h2>
              <p className="mt-1 text-[11.5px] text-[#8898a6]">
                Connect your OpenRouter key for Tenglish morning briefings and Ask Jarvis answers.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#eaf5ef] px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap text-[#5e8f7a]">
              <Shield className="h-3 w-3" />
              {keyBadgeLabel}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 grid gap-3">
            <div>
              <label
                htmlFor="openrouter-api-key"
                className="mb-1.5 block text-[11.5px] font-bold text-[#5e7284]"
              >
                OpenRouter API key
              </label>
              <div className="flex h-[41px] items-center rounded-[10px] border border-[#d4e1e9]/90 bg-white/65 px-2.5">
                <input
                  id="openrouter-api-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setSavedNotice('');
                    setTestResult(null);
                  }}
                  placeholder={
                    serverKeyConfigured
                      ? 'Using server OPENROUTER_API_KEY (optional override)'
                      : 'sk-or-v1-…'
                  }
                  autoComplete="off"
                  className="min-w-0 flex-1 bg-transparent text-[12px] text-[#40566a] placeholder-[#9eaab6] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#449d99] hover:bg-white/70"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{showKey ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <small className="mt-1 block text-[10.5px] leading-relaxed text-[#909eaa]">
                {serverKeyConfigured
                  ? 'Server OPENROUTER_API_KEY is active. You can also save a personal browser key above to override it.'
                  : "Your key stays in this browser's local storage (or set OPENROUTER_API_KEY in Secrets) and is only sent to OpenRouter."}
              </small>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="model-select"
                  className="mb-1.5 block text-[11.5px] font-bold text-[#5e7284]"
                >
                  Preferred model
                </label>
                <select
                  id="model-select"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setSavedNotice('');
                  }}
                  className="h-[41px] w-full rounded-[10px] border border-[#d4e1e9]/90 bg-white/65 px-2.5 text-[12px] text-[#40566a]"
                >
                  {OPENROUTER_MODELS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="city-select"
                  className="mb-1.5 block text-[11.5px] font-bold text-[#5e7284]"
                >
                  Weather location
                </label>
                <select
                  id="city-select"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value as WeatherCityKey);
                    setSavedNotice('');
                  }}
                  className="h-[41px] w-full rounded-[10px] border border-[#d4e1e9]/90 bg-white/65 px-2.5 text-[12px] text-[#40566a]"
                >
                  <option value="guntur">Guntur, India</option>
                  <option value="hyderabad">Hyderabad, India</option>
                  <option value="auto">Use browser location</option>
                </select>
              </div>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                className="primary-cta inline-flex min-h-[40px] items-center gap-1.5 rounded-[11px] px-4 text-[12px] font-bold whitespace-nowrap"
              >
                <span>Save AI settings</span>
                <Check className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void handleTestOpenRouter()}
                disabled={testingOpenRouter}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[11px] border border-[#5baba8]/30 bg-white/70 px-3.5 text-[11.5px] font-bold whitespace-nowrap text-[#449692] transition-colors hover:bg-[#e8f6f2] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {testingOpenRouter
                    ? 'Testing…'
                    : hasAnyKey
                      ? 'Test OpenRouter'
                      : 'Test connection'}
                </span>
              </button>

              {savedNotice && (
                <span data-testid="settings-saved" className="text-[11.5px] font-semibold text-[#489f86]">
                  {savedNotice}
                </span>
              )}
            </div>

            {testResult && (
              <div
                data-testid="openrouter-test-result"
                className={`rounded-[10px] px-3 py-2 text-[11.5px] leading-relaxed ${
                  testResult.ok
                    ? 'bg-[#e7f6f1] text-[#367d6a]'
                    : 'bg-[#fdf1f2] text-[#b4505b]'
                }`}
              >
                {testResult.text}
              </div>
            )}
          </form>
        </article>

        {/* Voice Settings Card */}
        <article className="glass-panel flex flex-col justify-between p-5">
          <div>
            <div className="flex items-start gap-3">
              <div className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[12px] bg-[#def3ec] text-[#48a18a]">
                <Volume2 className="h-4 w-4" />
              </div>
              <div>
                <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
                  MAKE IT SOUND RIGHT
                </span>
                <h2 className="font-heading mt-0.5 text-[16px] font-semibold text-[#3e5367]">
                  Jarvis voice
                </h2>
                <p className="mt-1 text-[11.5px] text-[#8898a6]">
                  Fine-tune how your assistant speaks aloud.
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-5">
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="voice-rate"
                    className="text-[11.5px] font-bold text-[#5e7284]"
                  >
                    Speaking rate
                  </label>
                  <output
                    htmlFor="voice-rate"
                    className="tabular-nums text-[12px] font-bold text-[#499e9a]"
                  >
                    {settings.rate.toFixed(1)}×
                  </output>
                </div>
                <input
                  id="voice-rate"
                  type="range"
                  min={0.7}
                  max={1.3}
                  step={0.05}
                  value={settings.rate}
                  onChange={(e) =>
                    onUpdateVoice({ rate: Number(e.target.value), pitch: settings.pitch })
                  }
                  className="jarvis-slider mt-2.5 h-1.5 w-full cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-[10px] text-[#96a4b0]">
                  <span>Slower</span>
                  <span>Faster</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="voice-pitch"
                    className="text-[11.5px] font-bold text-[#5e7284]"
                  >
                    Voice pitch
                  </label>
                  <output
                    htmlFor="voice-pitch"
                    className="tabular-nums text-[12px] font-bold text-[#499e9a]"
                  >
                    {settings.pitch.toFixed(1)}
                  </output>
                </div>
                <input
                  id="voice-pitch"
                  type="range"
                  min={0.7}
                  max={1.3}
                  step={0.05}
                  value={settings.pitch}
                  onChange={(e) =>
                    onUpdateVoice({ rate: settings.rate, pitch: Number(e.target.value) })
                  }
                  className="jarvis-slider mt-2.5 h-1.5 w-full cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-[10px] text-[#96a4b0]">
                  <span>Lower</span>
                  <span>Higher</span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onTestVoice}
            className="mt-6 inline-flex min-h-[40px] w-fit items-center gap-2 rounded-[10px] border border-[#5baba8]/30 bg-white/65 px-4 text-[11.5px] font-bold text-[#479693] transition-colors hover:bg-[#e8f6f2]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Test Jarvis voice</span>
          </button>
        </article>
      </div>

      {/* Windows 11 Desktop Setup Card */}
      <article className="glass-panel windows-card-surface relative mt-4 flex items-start gap-4 overflow-hidden p-5">
        <div className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[12px] bg-[#e4edf9] text-[#6d91bf]">
          <Monitor className="h-5 w-5" />
        </div>

        <div className="relative z-10 min-w-0 flex-1">
          <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
            TAKE JARVIS WITH YOU
          </span>
          <h2 className="font-heading mt-1 mb-1.5 text-[16px] font-semibold text-[#3d5368]">
            Your Windows 11 desktop setup
          </h2>
          <p className="m-0 max-w-[650px] text-[12px] leading-relaxed text-[#7f8f9e]">
            Install Jarvis PC as a standalone PWA from Edge or Chrome for a distraction-free Windows 11 desktop experience. Download a startup helper script below to launch Jarvis automatically when Windows boots.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[#5baba8]/30 bg-white/75 px-3.5 text-[11.5px] font-bold text-[#449692] transition-colors hover:bg-[#e8f6f2]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Install Jarvis PC</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadBat}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11.5px] font-semibold text-[#479693] transition-colors hover:bg-white/60 hover:underline"
            >
              <span>Download startup helper (.bat)</span>
              <Download className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleDownloadPs1}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11.5px] font-semibold text-[#479693] transition-colors hover:bg-white/60 hover:underline"
            >
              <span>PowerShell script (.ps1)</span>
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>

          <small className="mt-2.5 block text-[10.5px] text-[#8d9ca8]">{installHint}</small>
        </div>

        <Sparkles
          aria-hidden="true"
          className="pointer-events-none absolute top-4 right-6 hidden h-20 w-20 text-[#5ab7ae]/12 sm:block"
        />
      </article>

      <div className="mt-4 flex items-center justify-center gap-2 text-center text-[11px] text-[#8b9aa8]">
        <Shield className="h-3.5 w-3.5 shrink-0 text-[#55aaa5]" />
        <span>
          Your tasks, settings, and audio files stay on this device. Local audio tracks are never uploaded.
        </span>
      </div>
    </section>
  );
};
