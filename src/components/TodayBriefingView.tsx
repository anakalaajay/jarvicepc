import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Clock,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Sun,
  SunMedium,
} from 'lucide-react';
import type {
  BriefingLog,
  JarvisTask,
  JarvisView,
  RoutineStepStatus,
  WeatherIconKind,
  WeatherState,
} from '../types/jarvis';

interface TodayBriefingViewProps {
  dayNumber: string;
  weather: WeatherState;
  onRefreshWeather: () => void;
  firstNextMove?: JarvisTask;
  onNavigate: (view: JarvisView) => void;
  routineRunning: boolean;
  routineSteps: [RoutineStepStatus, RoutineStepStatus, RoutineStepStatus];
  onRunRoutine: () => void;
  onStopRoutine: () => void;
  logs: BriefingLog[];
  onReplayScript: (script: string) => void;
  onAskJarvis: (question: string) => Promise<void>;
  askAnswer: string | null;
  askLoading: boolean;
  openRouterConnected: boolean;
  activeModel: string;
}

const STEP_META = [
  { num: '01', title: 'Good morning, Anji', subtitle: 'Weather & a warm hello' },
  { num: '02', title: "Today's priorities", subtitle: 'Your tasks & next moves' },
  { num: '03', title: 'Wake-up playlist', subtitle: 'Your personal soundtrack' },
];

function WeatherSymbol({ kind }: { kind: WeatherIconKind }) {
  const baseClass = 'h-7 w-7 text-[#e6b45a]';
  switch (kind) {
    case 'sun':
      return <Sun className={baseClass} />;
    case 'partly':
      return <SunMedium className={baseClass} />;
    case 'rain':
      return <CloudRain className="h-7 w-7 text-[#67a7d6]" />;
    case 'storm':
      return <CloudLightning className="h-7 w-7 text-[#8e85d6]" />;
    case 'snow':
      return <CloudSnow className="h-7 w-7 text-[#7fb7e2]" />;
    default:
      return <Cloud className="h-7 w-7 text-[#93abc0]" />;
  }
}

export const TodayBriefingView: React.FC<TodayBriefingViewProps> = ({
  dayNumber,
  weather,
  onRefreshWeather,
  firstNextMove,
  onNavigate,
  routineRunning,
  routineSteps,
  onRunRoutine,
  onStopRoutine,
  logs,
  onReplayScript,
  onAskJarvis,
  askAnswer,
  askLoading,
  openRouterConnected,
  activeModel,
}) => {
  const [question, setQuestion] = useState('');

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || askLoading) return;
    setQuestion('');
    await onAskJarvis(trimmed);
  };

  return (
    <section aria-label="Today briefing" className="animate-view-enter">
      {/* Welcome Row */}
      <div className="mt-4 mb-6 flex items-center justify-between gap-4 px-0.5">
        <div>
          <div className="flex items-center gap-[9px] text-[10px] font-bold tracking-[1.45px] text-[#7d91a3]">
            <span className="h-px w-[22px] bg-[#63bdb6]" aria-hidden="true" />
            YOUR PERSONAL COMMAND CENTER
          </div>
          <h1 className="font-heading mt-[11px] mb-[7px] text-[clamp(30px,3.6vw,42px)] leading-[1.18] font-semibold tracking-[-1.6px] text-[#25384c]">
            Good morning, <span className="text-[#56aaa7]">Anji.</span>
          </h1>
          <p className="m-0 text-[13.5px] text-[#7f8ea0]">
            A little clarity for the day ahead. Jarvis is ready when you are.
          </p>
        </div>

        <div
          aria-label={`Day ${dayNumber}`}
          className="flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center rounded-full border border-white/85 bg-white/55 text-[#536d83] shadow-[0_8px_24px_rgba(66,99,135,0.08)] sm:h-[75px] sm:w-[75px]"
        >
          <span className="font-heading tabular-nums text-[20px] leading-none font-bold sm:text-[23px]">
            {dayNumber}
          </span>
          <small className="mt-1 text-[7.5px] font-bold tracking-[1px] text-[#93a3b2]">
            YOUR DAY
          </small>
        </div>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 gap-[17px] lg:grid-cols-[minmax(0,1.6fr)_minmax(265px,0.86fr)]">
        {/* Hero Morning Routine Card */}
        <article className="glass-panel hero-card-surface relative overflow-hidden p-5 sm:px-[27px] sm:pt-[25px] sm:pb-[22px]">
          <div className="relative z-10 flex justify-between">
            <div className="max-w-[245px] sm:max-w-[390px]">
              <div className="flex items-center gap-[7px] text-[10px] font-bold tracking-[1.3px] text-[#58a8a4]">
                <span className="live-dot h-[6px] w-[6px] rounded-full" aria-hidden="true" />
                MORNING ROUTINE
              </div>
              <h2 className="font-heading mt-3.5 mb-2 text-[24px] leading-[1.24] font-semibold tracking-[-0.8px] text-[#2b4051] sm:text-[27px]">
                Make space for
                <br />
                <em className="not-italic text-[#58a9a6]">a better day.</em>
              </h2>
              <p className="m-0 text-[12px] leading-relaxed text-[#8392a0]">
                Weather, priorities, and a moment to wake up — in that order.
              </p>
            </div>

            {/* Sun & Orbital Rings Art */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-3 -right-4 h-[130px] w-[145px] scale-[0.68] opacity-60 sm:top-1 sm:right-[7%] sm:scale-100 sm:opacity-100"
            >
              <div className="sun-core absolute top-[28px] left-[40px] h-[56px] w-[56px] rounded-full" />
              <div className="sun-ring absolute top-[24px] left-[9px] h-[66px] w-[118px] -rotate-[28deg]" />
              <div className="sun-ring absolute top-[14px] -left-[6px] h-[85px] w-[147px] rotate-[31deg]" />
              <span className="absolute top-[8px] right-[17px] text-[13px] text-[#75c3bf]">✦</span>
              <span className="absolute bottom-[12px] left-[19px] text-[17px] text-[#d2b9e9]">✧</span>
            </div>
          </div>

          {/* 3 Routine Steps */}
          <div className="relative z-10 mt-6 border-t border-[#678297]/12">
            {STEP_META.map((step, idx) => {
              const status = routineSteps[idx];
              const isCurrent = status === 'in_progress';
              const isDone = status === 'complete';
              const statusLabel = isCurrent
                ? 'IN PROGRESS'
                : isDone
                  ? 'COMPLETE'
                  : 'READY';

              return (
                <div
                  key={step.num}
                  data-testid={`routine-step-${idx}`}
                  data-status={status}
                  className="flex min-h-[56px] items-center gap-3 border-b border-[#678297]/10 py-2 transition-colors"
                >
                  <span
                    className={`font-heading tabular-nums grid h-[29px] w-[29px] shrink-0 place-items-center rounded-[9px] text-[10px] font-bold transition-all ${
                      isCurrent
                        ? 'bg-[#58bcb1] text-white shadow-[0_4px_12px_rgba(88,188,177,0.35)]'
                        : isDone
                          ? 'bg-[#e3f3ec] text-[#49a886]'
                          : 'bg-white/70 text-[#91a2b0]'
                    }`}
                  >
                    {step.num}
                  </span>
                  <div className="min-w-0">
                    <b className="block text-[12px] font-semibold text-[#42576b]">{step.title}</b>
                    <small className="mt-0.5 block text-[11px] text-[#8d9ca8]">{step.subtitle}</small>
                  </div>
                  <span
                    className={`ml-auto text-[9.5px] font-bold tracking-[0.8px] whitespace-nowrap ${
                      isCurrent
                        ? 'text-[#399f96]'
                        : isDone
                          ? 'text-[#49a886]'
                          : 'text-[#96a5b2]'
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Hero CTA */}
          <div className="relative z-10 mt-[18px] flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRunRoutine}
              disabled={routineRunning}
              className="primary-cta inline-flex min-h-[42px] items-center gap-2 rounded-[11px] px-4 text-[12px] font-bold whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{routineRunning ? 'Running routine…' : 'Run morning routine'}</span>
              <ArrowUpRight className="ml-0.5 h-4 w-4 shrink-0" />
            </button>

            {routineRunning ? (
              <button
                type="button"
                onClick={onStopRoutine}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[11px] border border-[#d6e2ea] bg-white/70 px-3.5 text-[11.5px] font-semibold text-[#5a7084] transition-colors hover:bg-white"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <span className="text-[11px] text-[#8f9eaa]">About a minute, at your pace</span>
            )}
          </div>
        </article>

        {/* Right Column: Weather + Next Move */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-2">
          {/* Weather Card */}
          <article className="glass-panel weather-card-surface flex flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
                  OUTSIDE RIGHT NOW
                </span>
                <h3 className="font-heading mt-1.5 text-[15px] font-semibold text-[#40566a]">
                  Your local weather
                </h3>
              </div>
              <WeatherSymbol kind={weather.iconKind} />
            </div>

            <div className="my-4 flex items-center gap-3.5">
              <strong
                data-testid="weather-temp"
                className="font-heading tabular-nums text-[44px] leading-[0.95] font-medium tracking-[-2px] text-[#354d61]"
              >
                {weather.temp !== null ? `${weather.temp}°` : '--°'}
              </strong>
              <div className="min-w-0">
                <b className="block truncate text-[12px] font-semibold text-[#536d80]">
                  {weather.loading ? 'Updating forecast…' : weather.description}
                </b>
                <small className="mt-1 block truncate text-[11px] text-[#8f9eaa]">
                  {weather.place}
                </small>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#6d8699]/12 pt-3 text-[11px] text-[#8c9ca9]">
              <span>
                Feels like{' '}
                <b className="tabular-nums font-semibold text-[#5c7285]">
                  {weather.feels !== null ? `${weather.feels}°` : '--°'}
                </b>
              </span>
              <button
                type="button"
                onClick={onRefreshWeather}
                disabled={weather.loading}
                className="inline-flex items-center gap-1 font-bold text-[#42a29e] transition-colors hover:text-[#257d7c] disabled:opacity-60"
              >
                <span>Refresh</span>
                <RefreshCw className={`h-3 w-3 ${weather.loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </article>

          {/* Next Move Card */}
          <article className="glass-panel quick-card-surface flex items-start gap-3.5 p-5">
            <div className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[11px] bg-[#e3daf9]/70 text-[#8f74b8]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
                YOUR NEXT MOVE
              </span>
              <p
                data-testid="next-move-preview"
                className="font-heading mt-2 mb-2 text-[13.5px] leading-[1.45] font-semibold text-[#475e71]"
              >
                {firstNextMove ? firstNextMove.text : 'Add a next move to see it here.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#42a29e] transition-colors hover:text-[#257d7c]"
              >
                <span>View your list</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        </div>
      </div>

      {/* Recent Briefings */}
      <div className="mt-7 mb-3 flex items-end justify-between px-0.5">
        <div>
          <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
            YOUR PERSONAL HISTORY
          </span>
          <h2 className="font-heading mt-1 text-[18px] font-semibold tracking-[-0.4px] text-[#25384c]">
            Recent briefings
          </h2>
        </div>
        <span className="text-[11px] text-[#8f9eaa]">Saved on this device</span>
      </div>

      <div data-testid="briefing-log" className="glass-panel min-h-[76px] px-4 py-1 sm:px-5">
        {logs.length === 0 ? (
          <div className="flex min-h-[68px] items-center justify-center gap-3 py-3 text-left text-[#8c9ca9]">
            <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] bg-[#e4eff3]/80 text-[#7fa0a0]">
              <Clock className="h-4 w-4" />
            </span>
            <div>
              <strong className="block text-[12px] font-semibold text-[#66798c]">
                Your mornings, remembered.
              </strong>
              <p className="mt-0.5 text-[11px] text-[#93a2af]">
                Run a routine and your spoken briefing will appear here.
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#6d8699]/12">
            {logs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 py-3"
              >
                <span className="grid h-[30px] w-[30px] place-items-center rounded-[10px] bg-[#e5f5f0] text-[#48ac96]">
                  <Clock className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <strong className="block text-[12px] font-semibold text-[#475d72]">
                    {log.title}
                  </strong>
                  <small className="mt-0.5 block truncate text-[11px] text-[#8d9ca9]">
                    <span className="tabular-nums">{log.time}</span> · {log.preview}
                  </small>
                </div>
                <button
                  type="button"
                  onClick={() => onReplayScript(log.script)}
                  aria-label={`Replay ${log.title} from ${log.time}`}
                  className="inline-flex items-center gap-1 rounded-[9px] border border-[#6e9ea4]/25 bg-white/65 px-2.5 py-1.5 text-[11px] font-bold text-[#449f9c] transition-colors hover:bg-white"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>Replay</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ask Jarvis Command Bar */}
      <section className="glass-panel ask-card-surface mt-5 grid grid-cols-1 items-center gap-4 p-5 lg:grid-cols-[1fr_minmax(300px,1.2fr)]">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-[#def1ed] text-[#40a99f]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
              A QUICK QUESTION?
            </span>
            <h2 className="font-heading my-0.5 text-[15px] font-semibold text-[#3a5166]">
              Ask Jarvis anything.
            </h2>
            <p className="m-0 text-[11.5px] text-[#8897a6]">
              {openRouterConnected ? (
                <>
                  OpenRouter connected · <span className="font-medium text-[#4a8e8a]">{activeModel}</span>
                </>
              ) : (
                <>
                  Get a concise Tenglish answer, spoken out loud ·{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    className="font-semibold text-[#42a29e] underline-offset-2 hover:underline"
                  >
                    Add OpenRouter key
                  </button>
                </>
              )}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAskSubmit}
          className="flex h-[44px] items-center rounded-[12px] border border-[#d8e3eb]/90 bg-white/85 p-1 shadow-[0_3px_10px_rgba(52,84,107,0.04)]"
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
            className="min-w-0 flex-1 bg-transparent px-3 text-[12.5px] text-[#354c61] placeholder-[#98a6b3] focus:outline-none"
          />
          <button
            type="submit"
            disabled={askLoading || !question.trim()}
            className="inline-flex h-full items-center gap-1.5 rounded-[9px] bg-[#52b6ad] px-3.5 text-[11.5px] font-bold whitespace-nowrap text-white transition-colors hover:bg-[#43a69d] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>{askLoading ? 'Thinking…' : 'Ask Jarvis'}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </form>

        {askAnswer && (
          <div
            aria-live="polite"
            data-testid="ask-answer"
            className="col-span-full flex items-start justify-between gap-3 rounded-[12px] bg-[#e8f6f2]/80 px-4 py-3 text-[12.5px] leading-relaxed text-[#455e72]"
          >
            <p className="m-0">{askAnswer}</p>
            {!askLoading && (
              <button
                type="button"
                onClick={() => onReplayScript(askAnswer)}
                aria-label="Replay Jarvis answer"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/75 px-2.5 py-1 text-[11px] font-bold text-[#3f9d98] hover:bg-white"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Speak</span>
              </button>
            )}
          </div>
        )}
      </section>
    </section>
  );
};
