import React from 'react';
import { ArrowDown, Square, Volume2 } from 'lucide-react';
import type { WeatherState } from '../types/jarvis';
import {
  formatLiveClock,
  getTimeOfDayGreeting,
  isInMorningAutoWindow,
} from '../utils/jarvisLogic';

interface EditorialHeroProps {
  now: Date;
  weather: WeatherState;
  routineRunning: boolean;
  onRunRoutine: () => void;
  onStopRoutine: () => void;
  autoplayBlockedPending: boolean;
  onPlayPendingAutoGreet: () => void;
  onScrollToWorkspace: () => void;
}

export const EditorialHero: React.FC<EditorialHeroProps> = ({
  now,
  weather,
  routineRunning,
  onRunRoutine,
  onStopRoutine,
  autoplayBlockedPending,
  onPlayPendingAutoGreet,
  onScrollToWorkspace,
}) => {
  const timeGreeting = getTimeOfDayGreeting(now);
  const liveClock = formatLiveClock(now, false);
  const inMorningWindow = isInMorningAutoWindow(now);

  const weatherFragment =
    weather.temp !== null
      ? `${weather.temp}° with ${weather.description.toLowerCase()} in ${weather.place}.`
      : `checking local conditions for ${weather.place}.`;

  const scheduleFragment = inMorningWindow
    ? 'Morning auto-voice is active now (5:00 AM – 9:00 AM) and greets you aloud on startup.'
    : 'Automatic morning voice greets you aloud only between 5:00 AM and 9:00 AM, staying quiet the rest of the day.';

  return (
    <section
      aria-label="Editorial hero"
      className="relative flex min-h-[calc(100vh-84px)] w-full flex-col bg-transparent"
    >
      {/* Centered Editorial Hero Content (Staggered Entrance: 0s / 0.2s / 0.4s) */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 flex-col items-center justify-center px-6 pt-10 pb-20 text-center sm:px-8">
        <div className="flex max-w-[920px] flex-col items-center">
          {/* H1 — Instrument Serif 80px (48px mobile), line-height 0.95, letter-spacing -2.46px */}
          <h1 className="animate-fade-rise font-display m-0 text-[48px] leading-[0.95] font-normal tracking-[-2.46px] text-[#0f172a] text-balance md:text-[80px]">
            {timeGreeting}, <em className="not-italic">Boss.</em>
            <br />
            Have a <em className="not-italic">serene</em> day.
          </h1>

          {/* Subtext Paragraph — Inter 18px, max-width 670px, line-height 1.625, HSL(215, 25%, 32%) */}
          <p className="animate-fade-rise-delay-1 font-body mx-auto mt-7 mb-0 max-w-[670px] text-[16px] leading-[1.625] font-normal text-[hsl(215,25%,32%)] sm:text-[18px]">
            It&apos;s <span className="tabular-nums font-medium text-[#0f172a]">{liveClock}</span>{' '}
            — {weatherFragment} {scheduleFragment}
          </p>

          {/* Main Pill Action CTA — 48px below text, padding 20px 56px, 16px Medium */}
          <div className="animate-fade-rise-delay-2 mt-[48px] flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={onRunRoutine}
              disabled={routineRunning}
              className="pill-cta-hero whitespace-nowrap"
            >
              {routineRunning ? 'Speaking briefing…' : 'Greet me now'}
            </button>

            {routineRunning && (
              <button
                type="button"
                onClick={onStopRoutine}
                className="inline-flex items-center gap-2 rounded-full border border-[#0f172a]/20 bg-white/85 px-6 py-4 font-body text-[14px] font-medium text-[#0f172a] backdrop-blur-sm transition-transform duration-200 hover:scale-[1.03]"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </button>
            )}
          </div>

          {autoplayBlockedPending && (
            <button
              type="button"
              onClick={onPlayPendingAutoGreet}
              data-testid="autoplay-unlock-banner"
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#0f172a]/15 bg-white/85 px-5 py-2.5 font-body text-[13px] font-medium text-[#0f172a] backdrop-blur-sm transition-transform duration-200 hover:scale-[1.03]"
            >
              <Volume2 className="h-4 w-4 shrink-0" />
              <span>Your 5–9 AM morning greeting is ready — click to hear Jarvis</span>
            </button>
          )}
        </div>
      </div>

      {/* Quiet Bottom Cue to Live Command Center */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1280px] items-center justify-between px-6 pb-7 sm:px-8">
        <span className="tabular-nums font-body text-[13px] font-medium text-[hsl(215,25%,32%)]">
          Live · {formatLiveClock(now, true)}
        </span>
        <button
          type="button"
          onClick={onScrollToWorkspace}
          className="inline-flex items-center gap-1.5 bg-transparent p-0 font-body text-[13px] font-medium text-[#0f172a] transition-opacity hover:opacity-70"
        >
          <span>Command center</span>
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
};
