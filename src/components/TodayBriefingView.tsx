import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Clock,
  ListChecks,
  Music2,
  Play,
  RefreshCw,
  Square,
  Sun,
  SunMedium,
  Volume2,
} from 'lucide-react';
import type {
  BriefingLog,
  FocusMode,
  FocusStats,
  JarvisTask,
  JarvisView,
  RoutineStepStatus,
  WeatherIconKind,
  WeatherState,
  WorkspaceBriefingState,
} from '../types/jarvis';
import {
  formatLiveClock,
  getLocalDateKey,
  isInMorningAutoWindow,
} from '../utils/jarvisLogic';
import { WorkspaceBriefingCard } from './WorkspaceBriefingCard';
import { FocusTimerCard } from './FocusTimerCard';

interface TodayBriefingViewProps {
  now: Date;
  dayNumber: string;
  weather: WeatherState;
  onRefreshWeather: () => void;
  firstNextMove?: JarvisTask;
  openTaskCount: number;
  trackCount: number;
  isPlayingMusic: boolean;
  onNavigate: (view: JarvisView) => void;
  routineRunning: boolean;
  routineSteps: [RoutineStepStatus, RoutineStepStatus, RoutineStepStatus];
  onRunRoutine: () => void;
  onStopRoutine: () => void;
  autoMorningGreet: boolean;
  onToggleAutoMorningGreet: (enabled: boolean) => void;
  lastAutoGreetDate: string;
  lastAutoGreetTime: string;
  autoplayBlockedPending: boolean;
  onPlayPendingAutoGreet: () => void;
  logs: BriefingLog[];
  onReplayScript: (script: string) => void;
  onAskJarvis: (question: string) => Promise<void>;
  askAnswer: string | null;
  askLoading: boolean;
  openRouterConnected: boolean;
  activeModel: string;
  userName: string;
  isSignedIn: boolean;
  workspace: WorkspaceBriefingState;
  authLoading: boolean;
  onConnectGoogle: () => void;
  onRefreshWorkspace: () => void;
  onSpeakAgenda: () => void;
  focusMode: FocusMode;
  focusDurationMin: number;
  focusRemainingSec: number;
  focusRunning: boolean;
  focusStats: FocusStats;
  nightReviewDoneToday: boolean;
  onSelectFocusPreset: (minutes: number, mode: FocusMode) => void;
  onToggleFocusRun: () => void;
  onResetFocus: () => void;
  onOpenNightReview: () => void;
}

function WeatherSymbol({ kind }: { kind: WeatherIconKind }) {
  const baseClass = 'h-6 w-6 text-[#0f172a]';
  switch (kind) {
    case 'sun':
      return <Sun className={baseClass} />;
    case 'partly':
      return <SunMedium className={baseClass} />;
    case 'rain':
      return <CloudRain className={baseClass} />;
    case 'storm':
      return <CloudLightning className={baseClass} />;
    case 'snow':
      return <CloudSnow className={baseClass} />;
    default:
      return <Cloud className={baseClass} />;
  }
}

export const TodayBriefingView: React.FC<TodayBriefingViewProps> = ({
  now,
  dayNumber,
  weather,
  onRefreshWeather,
  firstNextMove,
  openTaskCount,
  trackCount,
  isPlayingMusic,
  onNavigate,
  routineRunning,
  routineSteps,
  onRunRoutine,
  onStopRoutine,
  autoMorningGreet,
  onToggleAutoMorningGreet,
  lastAutoGreetDate,
  lastAutoGreetTime,
  autoplayBlockedPending,
  onPlayPendingAutoGreet,
  logs,
  onReplayScript,
  onAskJarvis,
  askAnswer,
  askLoading,
  openRouterConnected,
  activeModel,
  isSignedIn,
  workspace,
  authLoading,
  onConnectGoogle,
  onRefreshWorkspace,
  onSpeakAgenda,
  focusMode,
  focusDurationMin,
  focusRemainingSec,
  focusRunning,
  focusStats,
  nightReviewDoneToday,
  onSelectFocusPreset,
  onToggleFocusRun,
  onResetFocus,
  onOpenNightReview,
}) => {
  const [question, setQuestion] = useState('');

  const liveClockFull = formatLiveClock(now, true);
  const liveClockShort = formatLiveClock(now, false);
  const inMorningWindow = isInMorningAutoWindow(now);
  const todayKey = getLocalDateKey(now);
  const greetedToday = lastAutoGreetDate === todayKey;

  const autoStatusText = !autoMorningGreet
    ? 'PAUSED'
    : routineRunning && routineSteps[0] === 'in_progress'
      ? 'SPEAKING NOW'
      : greetedToday && lastAutoGreetTime
        ? `GREETED · ${lastAutoGreetTime}`
        : inMorningWindow
          ? 'LIVE · 5–9 AM'
          : 'QUIET · 5–9 AM ONLY';

  const priorityStatusText =
    routineRunning && routineSteps[1] === 'in_progress'
      ? 'READING ALOUD'
      : openTaskCount > 0
        ? `${openTaskCount} OPEN`
        : 'ALL CLEAR';

  const trackStatusText =
    routineRunning && routineSteps[2] === 'in_progress'
      ? 'STARTING'
      : isPlayingMusic
        ? 'PLAYING'
        : trackCount > 0
          ? `${trackCount} TRACK${trackCount === 1 ? '' : 'S'}`
          : 'NONE LOADED';

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || askLoading) return;
    setQuestion('');
    await onAskJarvis(trimmed);
  };

  return (
    <section
      id="command-center"
      aria-label="Today briefing"
      className="scroll-mt-24"
    >
      {/* Editorial Section Header */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#0f172a]/10 pb-6">
        <div>
          <p className="m-0 font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
            Command Center · Day {dayNumber} ·{' '}
            <span data-testid="live-clock" className="tabular-nums text-[#0f172a]">
              {liveClockFull}
            </span>
          </p>
          <h2 className="font-display mt-2 mb-0 text-[38px] leading-[1.02] font-normal tracking-[-0.03em] text-[#0f172a] sm:text-[46px]">
            Today&apos;s live briefing.
          </h2>
        </div>

        <div className="flex items-center gap-3">
          {routineRunning ? (
            <button
              type="button"
              onClick={onStopRoutine}
              className="inline-flex items-center gap-2 rounded-full border border-[#0f172a]/20 bg-white px-5 py-2.5 font-body text-[13px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.03]"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop voice</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRunRoutine}
              className="pill-cta-sm whitespace-nowrap"
            >
              Run live briefing
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Editorial Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.9fr)]">
        {/* Live Voice Schedule & Status Panel */}
        <article className="glass-panel flex flex-col justify-between p-6 sm:p-8">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display m-0 text-[30px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
                Automatic morning voice
              </h3>
              <span
                data-testid="auto-window-status"
                className="font-body text-[12px] font-medium tracking-[0.04em] text-[hsl(215,25%,32%)]"
              >
                {autoStatusText}
              </span>
            </div>
            <p className="mt-2 mb-0 max-w-[540px] font-body text-[14px] leading-[1.6] text-[hsl(215,25%,32%)]">
              Speaks naturally in English once each morning between 5:00 AM and 9:00 AM when your PC opens, then stays silent until tomorrow.
            </p>

            {autoplayBlockedPending && (
              <button
                type="button"
                onClick={onPlayPendingAutoGreet}
                className="mt-5 flex w-full items-center justify-between gap-3 rounded-xl border border-[#0f172a]/15 bg-[#f8fafc] px-4 py-3 text-left font-body text-[13px] font-medium text-[#0f172a] transition-colors hover:bg-[#f1f5f9]"
              >
                <span className="inline-flex items-center gap-2">
                  <Volume2 className="h-4 w-4 shrink-0" />
                  <span>Morning greeting ready — click to hear Jarvis speak.</span>
                </span>
                <span className="shrink-0 underline underline-offset-4">Play now</span>
              </button>
            )}
          </div>

          {/* Real-Time Status Rows (No Static READY Checklist) */}
          <div className="mt-6 divide-y divide-[#0f172a]/10 border-t border-[#0f172a]/10">
            {/* Row 1: 5:00 AM - 9:00 AM Auto-Voice Window */}
            <div
              data-testid="live-morning-window-row"
              className="flex items-center gap-3.5 py-4"
            >
              <Volume2 className="h-4 w-4 shrink-0 text-[#0f172a]" />
              <div className="min-w-0 flex-1">
                <b className="block font-body text-[14px] font-medium text-[#0f172a]">
                  Morning window (5:00 AM – 9:00 AM)
                </b>
                <small className="mt-0.5 block font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                  {!autoMorningGreet
                    ? 'Auto-greet paused · trigger manually anytime'
                    : greetedToday
                      ? `Spoken automatically today at ${lastAutoGreetTime || liveClockShort}`
                      : inMorningWindow
                        ? 'Active window · speaks once on startup'
                        : 'Quiet right now · arms tomorrow at 5:00 AM'}
                </small>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoMorningGreet}
                aria-label="Toggle automatic morning greeting between 5 AM and 9 AM"
                data-testid="auto-morning-toggle"
                onClick={() => onToggleAutoMorningGreet(!autoMorningGreet)}
                className={`relative inline-flex h-[24px] w-[44px] shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  autoMorningGreet ? 'bg-black' : 'bg-[#cbd5e1]'
                }`}
              >
                <span
                  className={`inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow-sm transition-transform ${
                    autoMorningGreet ? 'translate-x-[23px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>

            {/* Row 2: Live Open Priorities */}
            <div
              data-testid="live-priorities-row"
              className="flex items-center gap-3.5 py-4"
            >
              <ListChecks className="h-4 w-4 shrink-0 text-[#0f172a]" />
              <div className="min-w-0 flex-1">
                <b className="block font-body text-[14px] font-medium text-[#0f172a]">
                  Today&apos;s live priorities
                </b>
                <small className="mt-0.5 block truncate font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                  {openTaskCount > 0
                    ? firstNextMove
                      ? `Next up: ${firstNextMove.text}`
                      : `${openTaskCount} open item${openTaskCount === 1 ? '' : 's'} queued for your briefing`
                    : 'No pending tasks right now'}
                </small>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="ml-auto shrink-0 font-body text-[12px] font-medium text-[#0f172a] underline-offset-4 hover:underline"
              >
                {priorityStatusText}
              </button>
            </div>

            {/* Row 3: Live Wake-Up Playlist */}
            <div
              data-testid="live-playlist-row"
              className="flex items-center gap-3.5 pt-4"
            >
              <Music2 className="h-4 w-4 shrink-0 text-[#0f172a]" />
              <div className="min-w-0 flex-1">
                <b className="block font-body text-[14px] font-medium text-[#0f172a]">
                  Wake-up soundtrack
                </b>
                <small className="mt-0.5 block font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                  {isPlayingMusic
                    ? 'Playing your local wake-up music'
                    : trackCount > 0
                      ? `${trackCount} local audio track${trackCount === 1 ? '' : 's'} loaded on this PC`
                      : 'Optional · load local MP3 tracks in Playlist'}
                </small>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('playlist')}
                className="ml-auto shrink-0 font-body text-[12px] font-medium text-[#0f172a] underline-offset-4 hover:underline"
              >
                {trackStatusText}
              </button>
            </div>
          </div>
        </article>

        {/* Right Column: Weather + Next Move */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-2">
          {/* Weather Card */}
          <article className="glass-panel flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="block font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
                  Outside right now
                </span>
                <h3 className="font-display mt-1 text-[24px] leading-tight font-normal text-[#0f172a]">
                  Local weather
                </h3>
              </div>
              <WeatherSymbol kind={weather.iconKind} />
            </div>

            <div className="my-5 flex items-baseline gap-4">
              <strong
                data-testid="weather-temp"
                className="font-display tabular-nums text-[56px] leading-[0.9] font-normal tracking-[-0.04em] text-[#0f172a]"
              >
                {weather.temp !== null ? `${weather.temp}°` : '--°'}
              </strong>
              <div className="min-w-0">
                <b className="block truncate font-body text-[14px] font-medium text-[#0f172a]">
                  {weather.loading ? 'Updating forecast…' : weather.description}
                </b>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  title="Change weather city in Settings"
                  className="mt-1 block max-w-full truncate text-left font-body text-[12.5px] text-[hsl(215,25%,32%)] underline-offset-4 hover:text-[#0f172a] hover:underline"
                >
                  {weather.place}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#0f172a]/10 pt-3.5 font-body text-[12.5px] text-[hsl(215,25%,32%)]">
              <span>
                Feels like{' '}
                <b className="tabular-nums font-medium text-[#0f172a]">
                  {weather.feels !== null ? `${weather.feels}°` : '--°'}
                </b>
              </span>
              <button
                type="button"
                onClick={onRefreshWeather}
                disabled={weather.loading}
                className="inline-flex items-center gap-1.5 font-medium text-[#0f172a] transition-opacity hover:opacity-70 disabled:opacity-50"
              >
                <span>Refresh</span>
                <RefreshCw className={`h-3.5 w-3.5 ${weather.loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </article>

          {/* Next Move Card */}
          <article className="glass-panel flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
                  Your next move
                </span>
                {firstNextMove && firstNextMove.source !== 'manual' && (
                  <span className="font-body text-[11px] font-medium text-[hsl(215,25%,32%)]">
                    Via {firstNextMove.source}
                  </span>
                )}
              </div>
              <p
                data-testid="next-move-preview"
                className="font-display mt-3 mb-0 text-[26px] leading-[1.15] font-normal tracking-[-0.02em] text-[#0f172a]"
              >
                {firstNextMove ? firstNextMove.text : 'Add a next move to see it here.'}
              </p>
            </div>

            <div className="mt-5 border-t border-[#0f172a]/10 pt-3.5">
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="inline-flex items-center gap-1.5 font-body text-[13px] font-medium text-[#0f172a] transition-opacity hover:opacity-70"
              >
                <span>Open tasks &amp; MCP queue</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        </div>
      </div>

      {/* Google Calendar & Gmail Morning Briefing */}
      <WorkspaceBriefingCard
        workspace={workspace}
        authLoading={authLoading}
        onConnectGoogle={onConnectGoogle}
        onRefreshWorkspace={onRefreshWorkspace}
        onSpeakAgenda={onSpeakAgenda}
      />

      {/* Focus Timer & Night-Before Review Ritual */}
      <FocusTimerCard
        mode={focusMode}
        durationMin={focusDurationMin}
        remainingSec={focusRemainingSec}
        running={focusRunning}
        stats={focusStats}
        activeTask={firstNextMove}
        nightReviewDoneToday={nightReviewDoneToday}
        isEvening={now.getHours() >= 19}
        onSelectPreset={onSelectFocusPreset}
        onToggleRun={onToggleFocusRun}
        onReset={onResetFocus}
        onOpenNightReview={onOpenNightReview}
      />

      {/* Ask Jarvis Command Bar */}
      <section className="glass-panel mt-6 grid grid-cols-1 items-center gap-5 p-6 sm:p-8 lg:grid-cols-[1fr_minmax(320px,1.25fr)]">
        <div>
          <span className="block font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
            Instant voice answer
          </span>
          <h3 className="font-display mt-1 mb-1 text-[30px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
            Ask Jarvis anything.
          </h3>
          <p className="m-0 font-body text-[13px] text-[hsl(215,25%,32%)]">
            {openRouterConnected ? (
              <>
                OpenRouter connected · <span className="font-medium text-[#0f172a]">{activeModel}</span>
              </>
            ) : (
              <>
                Concise English answer spoken aloud ·{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="font-medium text-[#0f172a] underline underline-offset-4 hover:opacity-75"
                >
                  Add OpenRouter key
                </button>
              </>
            )}
          </p>
        </div>

        <form
          onSubmit={handleAskSubmit}
          className="flex h-[50px] items-center rounded-full border border-[#0f172a]/15 bg-white p-1.5 pl-5"
        >
          <label htmlFor="ask-jarvis-input" className="sr-only">
            Ask Jarvis a question
          </label>
          <input
            id="ask-jarvis-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What should I focus on today?"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent font-body text-[14px] text-[#0f172a] placeholder-[#64748b] focus:outline-none"
          />
          <button
            type="submit"
            disabled={askLoading || !question.trim()}
            className="inline-flex h-full items-center gap-1.5 rounded-full bg-black px-5 font-body text-[13px] font-medium whitespace-nowrap text-white transition-transform duration-200 hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>{askLoading ? 'Thinking…' : 'Ask Jarvis'}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </form>

        {askAnswer && (
          <div
            aria-live="polite"
            data-testid="ask-answer"
            className="col-span-full flex items-start justify-between gap-4 rounded-2xl border border-[#0f172a]/10 bg-[#f8fafc] px-5 py-4 font-body text-[14px] leading-[1.6] text-[#0f172a]"
          >
            <p className="m-0">{askAnswer}</p>
            {!askLoading && (
              <button
                type="button"
                onClick={() => onReplayScript(askAnswer)}
                aria-label="Replay Jarvis answer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white px-3.5 py-1.5 font-body text-[12px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.03]"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Speak</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Recent Briefings */}
      <div className="mt-10 mb-4 flex items-end justify-between gap-4">
        <div>
          <span className="block font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
            Personal history
          </span>
          <h3 className="font-display mt-1 mb-0 text-[30px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
            Recent briefings
          </h3>
        </div>
        <span className="font-body text-[12.5px] text-[hsl(215,25%,32%)]">
          {isSignedIn ? 'Synced to your account' : 'Saved on this device'}
        </span>
      </div>

      <div data-testid="briefing-log" className="glass-panel min-h-[84px] px-6 py-2">
        {logs.length === 0 ? (
          <div className="flex min-h-[76px] items-center justify-center gap-3 py-4 text-left text-[hsl(215,25%,32%)]">
            <Clock className="h-4 w-4 shrink-0 text-[#0f172a]" />
            <div>
              <strong className="block font-body text-[14px] font-medium text-[#0f172a]">
                Your mornings, remembered.
              </strong>
              <p className="mt-0.5 mb-0 font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                Morning auto-greetings and manual briefings appear here with instant replay.
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#0f172a]/10">
            {logs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-4"
              >
                <div className="min-w-0">
                  <strong className="block font-body text-[14px] font-medium text-[#0f172a]">
                    {log.title}
                  </strong>
                  <small className="mt-1 block truncate font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                    <span className="tabular-nums">{log.time}</span> · {log.preview}
                  </small>
                </div>
                <button
                  type="button"
                  onClick={() => onReplayScript(log.script)}
                  aria-label={`Replay ${log.title} from ${log.time}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white px-4 py-1.5 font-body text-[12px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.03]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>Replay</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
