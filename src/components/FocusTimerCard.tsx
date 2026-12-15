import React from 'react';
import { Moon, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import type { FocusMode, FocusStats, JarvisTask } from '../types/jarvis';
import { formatCountdown } from '../utils/jarvisLogic';

interface FocusTimerCardProps {
  mode: FocusMode;
  durationMin: number;
  remainingSec: number;
  running: boolean;
  stats: FocusStats;
  activeTask?: JarvisTask;
  nightReviewDoneToday: boolean;
  isEvening: boolean;
  onSelectPreset: (minutes: number, mode: FocusMode) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onOpenNightReview: () => void;
}

const PRESETS: Array<{ label: string; minutes: number; mode: FocusMode }> = [
  { label: '25m', minutes: 25, mode: 'focus' },
  { label: '45m', minutes: 45, mode: 'focus' },
  { label: '60m', minutes: 60, mode: 'focus' },
  { label: '5m break', minutes: 5, mode: 'break' },
];

export const FocusTimerCard: React.FC<FocusTimerCardProps> = ({
  mode,
  durationMin,
  remainingSec,
  running,
  stats,
  activeTask,
  nightReviewDoneToday,
  isEvening,
  onSelectPreset,
  onToggleRun,
  onReset,
  onOpenNightReview,
}) => {
  const totalSec = Math.max(1, durationMin * 60);
  const progressPct = Math.min(100, Math.max(0, ((totalSec - remainingSec) / totalSec) * 100));

  return (
    <section
      aria-label="Focus timer and evening review"
      data-testid="focus-timer-card"
      className="glass-panel mt-6 p-6 sm:p-8"
    >
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(260px,0.8fr)]">
        {/* Left: Countdown & Controls */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
              <Timer className="h-3.5 w-3.5 text-[#0f172a]" />
              <span>{mode === 'break' ? 'Short reset' : 'Deep focus session'}</span>
            </span>
            <span className="tabular-nums font-body text-[12px] text-[hsl(215,25%,32%)]">
              {stats.completedSessions} session{stats.completedSessions === 1 ? '' : 's'} today
              {stats.totalMinutes > 0 ? ` · ${stats.totalMinutes}m` : ''}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-6">
            <strong
              data-testid="focus-countdown"
              className="font-display tabular-nums text-[60px] leading-[0.9] font-normal tracking-[-0.04em] text-[#0f172a] sm:text-[68px]"
            >
              {formatCountdown(remainingSec)}
            </strong>

            <div className="flex flex-wrap items-center gap-2">
              {PRESETS.map((preset) => {
                const selected = preset.minutes === durationMin && preset.mode === mode;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onSelectPreset(preset.minutes, preset.mode)}
                    aria-pressed={selected}
                    className={`rounded-full px-3.5 py-1.5 font-body text-[12px] font-medium transition-colors ${
                      selected
                        ? 'bg-black text-white'
                        : 'border border-[#0f172a]/15 bg-white/75 text-[#0f172a] hover:bg-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hairline progress bar */}
          <div className="mt-5 h-[3px] w-full overflow-hidden rounded-full bg-[#0f172a]/10">
            <div
              className="h-full rounded-full bg-[#0f172a] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onToggleRun}
              data-testid="focus-toggle-btn"
              className="primary-cta inline-flex min-h-[42px] items-center gap-2 px-6 font-body text-[13px] font-medium"
            >
              {running ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause focus</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{remainingSec < totalSec ? 'Resume focus' : 'Start focus'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Reset focus timer"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[12.5px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.02] hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>

            {activeTask && (
              <span className="min-w-0 truncate font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                Linked to <strong className="font-medium text-[#0f172a]">{activeTask.text}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Right: Night-Before Review Ritual */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#0f172a]/10 bg-white/60 p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-body text-[12px] font-medium text-[#0f172a]">
                <Moon className="h-3.5 w-3.5" />
                <span>Night-before ritual</span>
              </span>
              <span className="font-body text-[11.5px] text-[hsl(215,25%,32%)]">
                {nightReviewDoneToday
                  ? 'Set for tomorrow'
                  : isEvening
                    ? 'Ready for tonight'
                    : '3 quick steps'}
              </span>
            </div>

            <h4 className="font-display mt-2.5 mb-1 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
              Plan tomorrow calmly.
            </h4>
            <p className="m-0 font-body text-[13px] leading-relaxed text-[hsl(215,25%,32%)]">
              Clear today&apos;s unfinished tasks, lock your #1 morning priority, and confirm your 5:00–9:00 AM wake-up voice and playlist.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenNightReview}
            data-testid="open-night-review-btn"
            className="mt-5 inline-flex min-h-[40px] w-fit items-center gap-2 rounded-full border border-[#0f172a]/15 bg-white px-5 font-body text-[12.5px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.03]"
          >
            <Moon className="h-3.5 w-3.5" />
            <span>{nightReviewDoneToday ? 'Revisit night review' : 'Start night-before review'}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
