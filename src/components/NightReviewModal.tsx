import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Moon, Music2, Sparkles, Volume2, X } from 'lucide-react';
import type { JarvisTask } from '../types/jarvis';

interface NightReviewModalProps {
  open: boolean;
  tasks: JarvisTask[];
  trackCount: number;
  autoMorningGreet: boolean;
  onClose: () => void;
  onToggleTask: (id: string) => void;
  onSetTomorrowPriority: (text: string, existingTaskId?: string) => void;
  onToggleAutoMorningGreet: (enabled: boolean) => void;
  onCompleteReview: (priorityTaskId: string | null) => void;
}

export const NightReviewModal: React.FC<NightReviewModalProps> = ({
  open,
  tasks,
  trackCount,
  autoMorningGreet,
  onClose,
  onToggleTask,
  onSetTomorrowPriority,
  onToggleAutoMorningGreet,
  onCompleteReview,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customPriority, setCustomPriority] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  if (!open) return null;

  const openTasks = tasks.filter((t) => !t.done);
  const completedCount = tasks.filter((t) => t.done).length;

  const handleStepTwoContinue = () => {
    const trimmed = customPriority.trim();
    if (trimmed) {
      onSetTomorrowPriority(trimmed);
      setCustomPriority('');
    } else if (selectedTaskId) {
      const match = openTasks.find((t) => t.id === selectedTaskId);
      if (match && match.category !== 'next_move') {
        onSetTomorrowPriority(match.text, match.id);
      }
    }
    setStep(3);
  };

  const handleFinish = () => {
    onCompleteReview(selectedTaskId);
    setStep(1);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="night-review-title"
      data-testid="night-review-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/35 p-4 backdrop-blur-md"
    >
      <div className="glass-panel-strong relative w-full max-w-[600px] p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close night-before review"
          className="absolute top-5 right-5 rounded-full p-2 text-[hsl(215,25%,32%)] hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
          <Moon className="h-3.5 w-3.5 text-[#0f172a]" />
          <span>Night-Before Review · Step {step} of 3</span>
        </div>

        {step === 1 && (
          <div className="mt-4">
            <h2
              id="night-review-title"
              className="font-display m-0 text-[34px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]"
            >
              Wrap up today&apos;s list.
            </h2>
            <p className="mt-2 mb-5 font-body text-[13.5px] leading-relaxed text-[hsl(215,25%,32%)]">
              Check off anything you finished today. Unchecked items automatically stay queued for tomorrow morning.
            </p>

            <div className="max-h-[240px] divide-y divide-[#0f172a]/10 overflow-y-auto rounded-2xl border border-[#0f172a]/10 bg-white/65 px-4">
              {tasks.length === 0 ? (
                <p className="py-6 text-center font-body text-[13px] text-[hsl(215,25%,32%)]">
                  No tasks on your list yet — you&apos;re starting fresh for tomorrow.
                </p>
              ) : (
                tasks.slice(0, 10).map((task) => (
                  <label
                    key={task.id}
                    className="flex cursor-pointer items-center gap-3 py-3 font-body text-[13.5px] text-[#0f172a]"
                  >
                    <input
                      type="checkbox"
                      checked={task.done}
                      onChange={() => onToggleTask(task.id)}
                      className="h-4 w-4 rounded border-[#0f172a]/30 accent-black"
                    />
                    <span className={task.done ? 'text-[hsl(215,25%,32%)]/60 line-through' : ''}>
                      {task.text}
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="mt-6 flex items-center justify-between gap-3">
              <span className="font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                {completedCount} done · {openTasks.length} carrying into tomorrow
              </span>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="primary-cta inline-flex min-h-[42px] items-center gap-2 px-5 font-body text-[13px] font-medium"
              >
                <span>Next: #1 Priority</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-4">
            <h2
              id="night-review-title"
              className="font-display m-0 text-[34px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]"
            >
              Lock tomorrow&apos;s #1 Next Move.
            </h2>
            <p className="mt-2 mb-5 font-body text-[13.5px] leading-relaxed text-[hsl(215,25%,32%)]">
              Jarvis will spotlight this priority first during your 5:00–9:00 AM morning briefing.
            </p>

            <label
              htmlFor="night-review-priority-input"
              className="mb-1.5 block font-body text-[12.5px] font-medium text-[#0f172a]"
            >
              Type a fresh #1 Next Move for tomorrow
            </label>
            <input
              id="night-review-priority-input"
              type="text"
              value={customPriority}
              onChange={(e) => {
                setCustomPriority(e.target.value);
                if (e.target.value.trim()) setSelectedTaskId(null);
              }}
              placeholder="e.g. Finish Q2 client proposal before 11 AM"
              maxLength={140}
              className="h-[44px] w-full rounded-full border border-[#0f172a]/15 bg-white/85 px-4 font-body text-[13.5px] text-[#0f172a] placeholder-[#64748b] focus:border-[#0f172a] focus:outline-none"
            />

            {openTasks.length > 0 && (
              <div className="mt-4">
                <span className="mb-2 block font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
                  Or pick an existing open task
                </span>
                <div className="max-h-[150px] space-y-1.5 overflow-y-auto">
                  {openTasks.slice(0, 6).map((task) => {
                    const active = selectedTaskId === task.id;
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => {
                          setSelectedTaskId(task.id);
                          setCustomPriority('');
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left font-body text-[13px] transition-colors ${
                          active
                            ? 'border-black bg-black text-white'
                            : 'border-[#0f172a]/12 bg-white/70 text-[#0f172a] hover:bg-white'
                        }`}
                      >
                        <span className="truncate">{task.text}</span>
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[13px] font-medium text-[#0f172a]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleStepTwoContinue}
                className="primary-cta inline-flex min-h-[42px] items-center gap-2 px-5 font-body text-[13px] font-medium"
              >
                <span>Next: Arm morning</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-4">
            <h2
              id="night-review-title"
              className="font-display m-0 text-[34px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]"
            >
              Confirm your 5:00–9:00 AM wake-up.
            </h2>
            <p className="mt-2 mb-5 font-body text-[13.5px] leading-relaxed text-[hsl(215,25%,32%)]">
              Everything is saved locally on your PC so Jarvis greets you smoothly the moment you turn on your computer tomorrow morning.
            </p>

            <div className="divide-y divide-[#0f172a]/10 rounded-2xl border border-[#0f172a]/10 bg-white/65 px-4">
              <div className="flex items-center justify-between gap-3 py-4">
                <div className="flex items-center gap-3">
                  <Volume2 className="h-4 w-4 text-[#0f172a]" />
                  <div>
                    <b className="block font-body text-[13.5px] font-medium text-[#0f172a]">
                      Automatic 5:00–9:00 AM voice greeting
                    </b>
                    <small className="font-body text-[12px] text-[hsl(215,25%,32%)]">
                      {autoMorningGreet ? 'Armed for tomorrow morning' : 'Currently paused'}
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoMorningGreet}
                  aria-label="Arm automatic 5 to 9 AM greeting"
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

              <div className="flex items-center justify-between gap-3 py-4">
                <div className="flex items-center gap-3">
                  <Music2 className="h-4 w-4 text-[#0f172a]" />
                  <div>
                    <b className="block font-body text-[13.5px] font-medium text-[#0f172a]">
                      Permanent wake-up playlist
                    </b>
                    <small className="font-body text-[12px] text-[hsl(215,25%,32%)]">
                      {trackCount > 0
                        ? `${trackCount} track${trackCount === 1 ? '' : 's'} saved permanently on this PC`
                        : 'No MP3 tracks saved yet — add songs anytime in Playlist'}
                    </small>
                  </div>
                </div>
                <span className="font-body text-[12px] font-medium text-[#0f172a]">
                  {trackCount > 0 ? 'Ready' : 'Optional'}
                </span>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[13px] font-medium text-[#0f172a]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleFinish}
                data-testid="finish-night-review-btn"
                className="primary-cta inline-flex min-h-[42px] items-center gap-2 px-6 font-body text-[13px] font-medium"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Complete night review</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
