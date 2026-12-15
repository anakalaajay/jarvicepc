import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  Eye,
  EyeOff,
  LogOut,
  MapPin,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  CloudUserProfile,
  CustomLocation,
  JarvisSettings,
  McpPlugin,
  McpProvider,
  StudioVoiceName,
  VoiceEngine,
  WeatherCityKey,
} from '../types/jarvis';
import {
  generateBatScript,
  generatePs1Script,
  OPENROUTER_MODELS,
  STUDIO_VOICE_OPTIONS,
} from '../utils/jarvisLogic';
import { testOpenRouterConnection } from '../utils/openrouter';
import { searchCities } from '../utils/weather';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { McpSettingsCard } from './McpSettingsCard';

interface SettingsViewProps {
  settings: JarvisSettings;
  serverKeyConfigured: boolean;
  cloudUser: CloudUserProfile | null;
  authLoading: boolean;
  syncingCloud: boolean;
  mcpPlugins: McpPlugin[];
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => Promise<void>;
  onSaveSettings: (next: JarvisSettings) => void;
  onUpdateVoice: (
    partial: Partial<Pick<JarvisSettings, 'rate' | 'pitch' | 'voiceEngine' | 'studioVoice' | 'wakeWordEnabled'>>
  ) => void;
  onTestVoice: () => void;
  studioVoiceAvailable: boolean;
  wakeWordSupported: boolean;
  onAddMcpPlugin: (input: {
    name: string;
    provider: McpProvider;
    serverUrl: string;
    authHeaderName: string;
    authToken: string;
    toolName: string;
    autoQueueMoves: boolean;
  }) => Promise<void>;
  onTestMcpPlugin: (id: string) => Promise<void>;
  onSyncMcpPlugin: (id: string) => Promise<void>;
  onToggleMcpPlugin: (id: string, enabled: boolean) => Promise<void>;
  onDeleteMcpPlugin: (id: string) => Promise<void>;
  onRotateMcpToken: () => Promise<string | null>;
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
  cloudUser,
  authLoading,
  syncingCloud,
  mcpPlugins,
  onSignIn,
  onSignOut,
  onSyncNow,
  onSaveSettings,
  onUpdateVoice,
  onTestVoice,
  studioVoiceAvailable,
  wakeWordSupported,
  onAddMcpPlugin,
  onTestMcpPlugin,
  onSyncMcpPlugin,
  onToggleMcpPlugin,
  onDeleteMcpPlugin,
  onRotateMcpToken,
  onNotify,
}) => {
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [model, setModel] = useState(settings.model);
  const [city, setCity] = useState<WeatherCityKey>(settings.city);
  const [customLocation, setCustomLocation] = useState<CustomLocation | undefined>(
    settings.customLocation
  );
  const [cityQuery, setCityQuery] = useState(settings.customLocation?.label || '');
  const [cityResults, setCityResults] = useState<CustomLocation[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [cityError, setCityError] = useState('');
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
    setCustomLocation(settings.customLocation);
  }, [settings.apiKey, settings.model, settings.city, settings.customLocation]);

  const handleCitySearch = async () => {
    const q = cityQuery.trim();
    if (q.length < 2) {
      setCityError('Enter at least 2 letters to search your city or town.');
      return;
    }
    setSearchingCity(true);
    setCityError('');
    try {
      const results = await searchCities(q);
      setCityResults(results);
      if (results.length === 0) {
        setCityError(`No matching place found for "${q}". Try a nearby city name.`);
      }
    } catch {
      setCityError('Could not search cities right now. Check your connection.');
    } finally {
      setSearchingCity(false);
    }
  };

  const handleSelectCustomCity = (loc: CustomLocation) => {
    setCustomLocation(loc);
    setCityQuery(loc.label);
    setCityResults([]);
    setCityError('');
    setCity('custom');
    onSaveSettings({
      ...settings,
      apiKey: apiKey.trim(),
      model,
      city: 'custom',
      customLocation: loc,
    });
    setSavedNotice(`Weather set to ${loc.label} ✓`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      apiKey: apiKey.trim(),
      model,
      city,
      customLocation,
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
    <section aria-label="Settings and setup">
      {/* Editorial Page Intro */}
      <div className="mb-8 border-b border-[#0f172a]/10 pb-6">
        <p className="m-0 font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
          Your assistant, your rules
        </p>
        <h1 className="font-display mt-2 mb-1.5 text-[42px] leading-[0.98] font-normal tracking-[-0.03em] text-[#0f172a] sm:text-[54px]">
          Make Jarvis <em className="not-italic">your own.</em>
        </h1>
        <p className="m-0 font-body text-[15px] leading-[1.6] text-[hsl(215,25%,32%)]">
          A few thoughtful settings to get everything feeling right.
        </p>
      </div>

      {/* Account & Cloud Sync Card */}
      <article
        aria-label="Account and cloud sync"
        data-testid="account-sync-card"
        className="glass-panel mb-6 flex flex-wrap items-center justify-between gap-4 p-6 sm:p-7"
      >
        <div className="flex items-center gap-4">
          {cloudUser?.photoUrl ? (
            <img
              src={cloudUser.photoUrl}
              alt={cloudUser.displayName || cloudUser.email}
              referrerPolicy="no-referrer"
              className="h-11 w-11 shrink-0 rounded-full border border-white/80 object-cover"
            />
          ) : (
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
              <Cloud className="h-5 w-5" />
            </div>
          )}
          <div>
            <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
              Account &amp; cloud sync
            </span>
            <h2 className="font-display mt-0.5 mb-0 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
              {cloudUser
                ? `Signed in as ${cloudUser.displayName || cloudUser.email}`
                : 'Sign in to sync your Jarvis workspace'}
            </h2>
            <p className="mt-1 mb-0 font-body text-[13px] text-[hsl(215,25%,32%)]">
              {cloudUser
                ? `${cloudUser.email} · Tasks, briefings, alerts, and MCP sync queue stay backed up to your account.`
                : 'Sign in with Google so any user can securely save tasks, voice preferences, scheduled alerts, and MCP feeds across devices.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {cloudUser ? (
            <>
              <button
                type="button"
                disabled={syncingCloud}
                onClick={() => void onSyncNow()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[12.5px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.02] hover:bg-white disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingCloud ? 'animate-spin' : ''}`} />
                <span>{syncingCloud ? 'Syncing…' : 'Sync now'}</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/65 px-4 font-body text-[12.5px] font-medium text-[hsl(215,25%,32%)] transition-colors hover:bg-white hover:text-[#0f172a]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignIn}
              data-testid="settings-sign-in"
              className="inline-flex h-[44px] items-center gap-3 rounded-full border border-[#747775]/40 bg-white px-5 font-body text-[13.5px] font-medium text-[#1f1f1f] shadow-sm transition-transform duration-200 hover:scale-[1.03] hover:bg-[#f8fafc] disabled:opacity-60"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="block h-[18px] w-[18px] shrink-0"
                aria-hidden="true"
              >
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
              <span>{authLoading ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </article>

      {/* Top 2-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* OpenRouter AI Card */}
        <article className="glass-panel p-6 sm:p-7">
          <div className="flex flex-wrap items-start gap-3.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
                AI connection
              </span>
              <h2 className="font-display mt-0.5 mb-0 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
                OpenRouter
              </h2>
              <p className="mt-1 mb-0 font-body text-[13px] text-[hsl(215,25%,32%)]">
                Connect your OpenRouter key for natural English morning greetings and Ask Jarvis answers.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0f172a]/12 bg-white/80 px-3 py-1 font-body text-[11.5px] font-medium whitespace-nowrap text-[#0f172a]">
              <Shield className="h-3 w-3" />
              {keyBadgeLabel}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 grid gap-4">
            <div>
              <label
                htmlFor="openrouter-api-key"
                className="mb-1.5 block font-body text-[12.5px] font-medium text-[#0f172a]"
              >
                OpenRouter API key
              </label>
              <div className="flex h-[44px] items-center rounded-full border border-[#0f172a]/15 bg-white/80 px-4">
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
                  className="min-w-0 flex-1 bg-transparent font-body text-[13px] text-[#0f172a] placeholder-[#64748b] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-body text-[12px] font-medium text-[#0f172a] hover:bg-[#0f172a]/8"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{showKey ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <small className="mt-1.5 block font-body text-[11.5px] leading-relaxed text-[hsl(215,25%,32%)]">
                {serverKeyConfigured
                  ? 'Server OPENROUTER_API_KEY is active. You can also save a personal browser key above to override it.'
                  : "Your key stays in this browser's local storage (or set OPENROUTER_API_KEY in Secrets) and is only sent to OpenRouter."}
              </small>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="model-select"
                  className="mb-1.5 block font-body text-[12.5px] font-medium text-[#0f172a]"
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
                  className="h-[44px] w-full rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[13px] text-[#0f172a]"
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
                  className="mb-1.5 block font-body text-[12.5px] font-medium text-[#0f172a]"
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
                  className="h-[44px] w-full rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[13px] text-[#0f172a]"
                >
                  <option value="guntur">Guntur, India</option>
                  <option value="hyderabad">Hyderabad, India</option>
                  <option value="custom">
                    {customLocation ? `Custom: ${customLocation.label}` : 'Search exact city / town…'}
                  </option>
                  <option value="auto">Browser GPS location</option>
                </select>
              </div>
            </div>

            {city === 'custom' && (
              <div className="rounded-2xl border border-white/85 bg-white/68 p-4">
                <label
                  htmlFor="city-search-input"
                  className="mb-1.5 block font-body text-[12px] font-medium text-[#0f172a]"
                >
                  Search your exact city or town
                </label>
                <div className="flex gap-2">
                  <input
                    id="city-search-input"
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleCitySearch();
                      }
                    }}
                    placeholder="e.g. Vijayawada, Tenali, Visakhapatnam…"
                    className="h-[40px] min-w-0 flex-1 rounded-full border border-[#0f172a]/15 bg-white/90 px-4 font-body text-[13px] text-[#0f172a] placeholder-[#64748b]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCitySearch()}
                    disabled={searchingCity}
                    className="primary-cta inline-flex h-[40px] shrink-0 items-center gap-1.5 px-4 font-body text-[12.5px] font-medium disabled:opacity-60"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>{searchingCity ? 'Searching…' : 'Find'}</span>
                  </button>
                </div>

                {cityError && (
                  <p className="mt-2 mb-0 font-body text-[12px] text-[#b4505b]">{cityError}</p>
                )}

                {cityResults.length > 0 && (
                  <div
                    data-testid="city-search-results"
                    className="mt-2.5 divide-y divide-[#0f172a]/10 overflow-hidden rounded-xl border border-[#0f172a]/12 bg-white/92"
                  >
                    {cityResults.map((loc) => (
                      <button
                        key={`${loc.label}-${loc.lat}-${loc.lon}`}
                        type="button"
                        onClick={() => handleSelectCustomCity(loc)}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-body text-[13px] text-[#0f172a] transition-colors hover:bg-[#0f172a]/5"
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0f172a]" />
                        <span className="truncate font-medium">{loc.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {customLocation && cityResults.length === 0 && (
                  <small className="mt-2 block font-body text-[11.5px] text-[hsl(215,25%,32%)]">
                    Active exact location: {customLocation.label} ({customLocation.lat.toFixed(2)}°,{' '}
                    {customLocation.lon.toFixed(2)}°)
                  </small>
                )}
              </div>
            )}

            {city === 'auto' && (
              <small className="-mt-1 block font-body text-[11.5px] leading-relaxed text-[hsl(215,25%,32%)]">
                Desktop PCs without built-in GPS often report your internet provider&apos;s city. For 100% exact weather, pick <strong className="font-medium text-[#0f172a]">Search exact city / town</strong> above.
              </small>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="primary-cta inline-flex min-h-[42px] items-center gap-1.5 px-5 font-body text-[13px] font-medium whitespace-nowrap"
              >
                <span>Save AI settings</span>
                <Check className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void handleTestOpenRouter()}
                disabled={testingOpenRouter}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[12.5px] font-medium whitespace-nowrap text-[#0f172a] transition-transform duration-200 hover:scale-[1.02] hover:bg-white disabled:opacity-60"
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
                <span data-testid="settings-saved" className="font-body text-[12.5px] font-medium text-[#0f172a]">
                  {savedNotice}
                </span>
              )}
            </div>

            {testResult && (
              <div
                data-testid="openrouter-test-result"
                className={`rounded-xl border px-3.5 py-2.5 font-body text-[12.5px] leading-relaxed ${
                  testResult.ok
                    ? 'border-[#0f172a]/12 bg-white/85 text-[#0f172a]'
                    : 'border-[#b4505b]/25 bg-[#fdf1f2]/90 text-[#9f3d48]'
                }`}
              >
                {testResult.text}
              </div>
            )}
          </form>
        </article>

        {/* Voice Settings Card */}
        <article className="glass-panel flex flex-col justify-between p-6 sm:p-7">
          <div>
            <div className="flex items-start gap-3.5">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
                <Volume2 className="h-4 w-4" />
              </div>
              <div>
                <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
                  Make it sound right
                </span>
                <h2 className="font-display mt-0.5 mb-0 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
                  Jarvis voice
                </h2>
                <p className="mt-1 mb-0 font-body text-[13px] text-[hsl(215,25%,32%)]">
                  Fine-tune how your assistant speaks aloud.
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-5">
              {/* Voice Engine Choice */}
              <div>
                <span className="mb-2 block font-body text-[12.5px] font-medium text-[#0f172a]">
                  Voice engine
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'studio' as VoiceEngine,
                        label: 'Studio AI Voice',
                        sub: studioVoiceAvailable ? 'Natural neural speech' : 'Auto fallback offline',
                      },
                      {
                        id: 'browser' as VoiceEngine,
                        label: 'Browser Voice',
                        sub: 'Instant offline speech',
                      },
                    ]
                  ).map((opt) => {
                    const active = (settings.voiceEngine ?? 'studio') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateVoice({ voiceEngine: opt.id })}
                        aria-pressed={active}
                        data-testid={`voice-engine-${opt.id}`}
                        className={`rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-black bg-black text-white'
                            : 'border-[#0f172a]/15 bg-white/75 text-[#0f172a] hover:bg-white'
                        }`}
                      >
                        <b className="block font-body text-[12.5px] font-medium">{opt.label}</b>
                        <small
                          className={`mt-0.5 block font-body text-[11px] ${
                            active ? 'text-white/75' : 'text-[hsl(215,25%,32%)]'
                          }`}
                        >
                          {opt.sub}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Studio Voice Persona */}
              {(settings.voiceEngine ?? 'studio') === 'studio' && (
                <div>
                  <label
                    htmlFor="studio-voice-select"
                    className="mb-1.5 block font-body text-[12.5px] font-medium text-[#0f172a]"
                  >
                    Studio voice persona
                  </label>
                  <select
                    id="studio-voice-select"
                    value={settings.studioVoice || 'Charon'}
                    onChange={(e) =>
                      onUpdateVoice({ studioVoice: e.target.value as StudioVoiceName })
                    }
                    className="h-[42px] w-full rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[13px] text-[#0f172a]"
                  >
                    {STUDIO_VOICE_OPTIONS.map((v) => (
                      <option key={v.value} value={v.value}>
                        {v.label} · {v.tone}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Always-listening Hey Jarvis Toggle */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#0f172a]/10 bg-white/65 px-4 py-3">
                <div>
                  <b className="block font-body text-[12.5px] font-medium text-[#0f172a]">
                    Always listening (&ldquo;Hey Jarvis&rdquo;)
                  </b>
                  <small className="font-body text-[11.5px] text-[hsl(215,25%,32%)]">
                    {wakeWordSupported
                      ? 'Hands-free commands · auto-pauses when Jarvis talks'
                      : 'Speech Recognition not supported in this browser'}
                  </small>
                </div>
                <button
                  type="button"
                  role="switch"
                  disabled={!wakeWordSupported}
                  aria-checked={Boolean(settings.wakeWordEnabled)}
                  aria-label="Enable always listening Hey Jarvis wake word"
                  onClick={() =>
                    onUpdateVoice({ wakeWordEnabled: !settings.wakeWordEnabled })
                  }
                  className={`relative inline-flex h-[24px] w-[44px] shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-40 ${
                    settings.wakeWordEnabled ? 'bg-black' : 'bg-[#cbd5e1]'
                  }`}
                >
                  <span
                    className={`inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow-sm transition-transform ${
                      settings.wakeWordEnabled ? 'translate-x-[23px]' : 'translate-x-[3px]'
                    }`}
                  />
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="voice-rate"
                    className="font-body text-[12.5px] font-medium text-[#0f172a]"
                  >
                    Speaking rate
                  </label>
                  <output
                    htmlFor="voice-rate"
                    className="tabular-nums font-body text-[13px] font-medium text-[#0f172a]"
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
                <div className="mt-1.5 flex justify-between font-body text-[11px] text-[hsl(215,25%,32%)]">
                  <span>Slower</span>
                  <span>Faster</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="voice-pitch"
                    className="font-body text-[12.5px] font-medium text-[#0f172a]"
                  >
                    Voice pitch
                  </label>
                  <output
                    htmlFor="voice-pitch"
                    className="tabular-nums font-body text-[13px] font-medium text-[#0f172a]"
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
                <div className="mt-1.5 flex justify-between font-body text-[11px] text-[hsl(215,25%,32%)]">
                  <span>Lower</span>
                  <span>Higher</span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onTestVoice}
            className="mt-7 inline-flex min-h-[42px] w-fit items-center gap-2 rounded-full border border-[#0f172a]/15 bg-white/80 px-5 font-body text-[12.5px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.02] hover:bg-white"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Test Jarvis voice</span>
          </button>
        </article>
      </div>

      {/* MCP Plugins & Claude / ChatGPT Sync Card */}
      <McpSettingsCard
        plugins={mcpPlugins}
        cloudUser={cloudUser}
        onAddPlugin={onAddMcpPlugin}
        onTestPlugin={onTestMcpPlugin}
        onSyncPlugin={onSyncMcpPlugin}
        onTogglePlugin={onToggleMcpPlugin}
        onDeletePlugin={onDeleteMcpPlugin}
        onRotateMcpToken={onRotateMcpToken}
        onSignIn={onSignIn}
        onNotify={onNotify}
      />

      {/* Windows 11 Desktop Setup Card */}
      <article className="glass-panel windows-card-surface relative mt-6 flex items-start gap-4 overflow-hidden p-6 sm:p-7">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
          <Monitor className="h-5 w-5" />
        </div>

        <div className="relative z-10 min-w-0 flex-1">
          <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
            Take Jarvis with you
          </span>
          <h2 className="font-display mt-0.5 mb-1.5 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
            Your Windows 11 desktop setup
          </h2>
          <p className="m-0 max-w-[680px] font-body text-[13px] leading-relaxed text-[hsl(215,25%,32%)]">
            Install Jarvis PC as a standalone PWA from Edge or Chrome for a distraction-free Windows 11 desktop experience. Download a startup helper script below to auto-launch Jarvis with hands-free audio so it greets you aloud automatically between 5:00 AM and 9:00 AM on boot.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="primary-cta inline-flex min-h-[40px] items-center gap-1.5 px-4 font-body text-[12.5px] font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Install Jarvis PC</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadBat}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[12.5px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.02] hover:bg-white"
            >
              <span>Download startup helper (.bat)</span>
              <Download className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleDownloadPs1}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[12.5px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.02] hover:bg-white"
            >
              <span>PowerShell script (.ps1)</span>
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>

          <small className="mt-3 block font-body text-[12px] text-[hsl(215,25%,32%)]">{installHint}</small>
        </div>

        <Sparkles
          aria-hidden="true"
          className="pointer-events-none absolute top-4 right-6 hidden h-20 w-20 text-[#0f172a]/[0.06] sm:block"
        />
      </article>

      <div className="mt-5 flex items-center justify-center gap-2 text-center font-body text-[12px] text-[hsl(215,25%,32%)]">
        <Shield className="h-3.5 w-3.5 shrink-0 text-[#0f172a]" />
        <span>
          {cloudUser
            ? 'Your tasks, briefings, alerts, and MCP queue sync privately to your signed-in account. Local MP3 tracks stay on this device.'
            : 'Sign in with Google to sync your tasks, alerts, and MCP feed across devices. Local audio files are never uploaded.'}
        </span>
      </div>
    </section>
  );
};
