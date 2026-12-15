import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Clock,
  GripVertical,
  Music,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { AudioTrack, TimedAlert } from '../types/jarvis';
import { formatDuration } from '../utils/jarvisLogic';

interface PlaylistAlertsViewProps {
  tracks: AudioTrack[];
  currentTrackIndex: number;
  isPlaying: boolean;
  onAddFiles: (files: FileList | File[]) => void;
  onPlayTrack: (index: number) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onRemoveTrack: (index: number) => void;
  onReorderTracks: (fromIndex: number, toIndex: number) => void;
  onClearPlaylist: () => void;
  alerts: TimedAlert[];
  onAddAlert: (time: string) => void;
  onToggleAlert: (id: string) => void;
  onDeleteAlert: (id: string) => void;
  onTestAlert: (alert: TimedAlert) => void;
}

export const PlaylistAlertsView: React.FC<PlaylistAlertsViewProps> = ({
  tracks,
  currentTrackIndex,
  isPlaying,
  onAddFiles,
  onPlayTrack,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onRemoveTrack,
  onReorderTracks,
  onClearPlaylist,
  alerts,
  onAddAlert,
  onToggleAlert,
  onDeleteAlert,
  onTestAlert,
}) => {
  const [alertTime, setAlertTime] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  const handleAlertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTime) return;
    onAddAlert(alertTime);
    setAlertTime('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDropFiles = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  const currentTrack =
    currentTrackIndex >= 0 && currentTrackIndex < tracks.length ? tracks[currentTrackIndex] : null;

  return (
    <section aria-label="Playlist and alerts">
      {/* Editorial Page Intro */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#0f172a]/10 pb-6">
        <div>
          <p className="m-0 font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
            Start the day your way
          </p>
          <h1 className="font-display mt-2 mb-1.5 text-[42px] leading-[0.98] font-normal tracking-[-0.03em] text-[#0f172a] sm:text-[54px]">
            A soundtrack <em className="not-italic">for waking up.</em>
          </h1>
          <p className="m-0 font-body text-[15px] leading-[1.6] text-[hsl(215,25%,32%)]">
            Choose a few tracks and let the morning find its rhythm.
          </p>
        </div>

        <div className="glass-panel flex shrink-0 items-center gap-3 px-5 py-3">
          <Music className="h-5 w-5 text-[#0f172a]" />
          <div>
            <b className="tabular-nums block font-body text-[13.5px] font-medium text-[#0f172a]">
              {tracks.length} track{tracks.length === 1 ? '' : 's'}
            </b>
            <small
              data-testid="playlist-persistence-label"
              className="block font-body text-[11.5px] text-[hsl(215,25%,32%)]"
            >
              Saved on this PC · survives restarts
            </small>
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.9fr)]">
        {/* Left: Wake-Up Playlist */}
        <article className="glass-panel flex flex-col p-6 sm:p-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
                Your personal mix
              </span>
              <h2 className="font-display mt-0.5 mb-0 text-[28px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
                The wake-up playlist
              </h2>
            </div>
            <button
              type="button"
              onClick={onClearPlaylist}
              disabled={tracks.length === 0}
              className="font-body text-[12px] font-medium text-[hsl(215,25%,32%)] underline-offset-4 transition-colors hover:text-[#0f172a] hover:underline disabled:opacity-45"
            >
              Clear list
            </button>
          </div>

          {/* Drop / Browse Zone */}
          <label
            htmlFor="audio-files-input"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFiles(true);
            }}
            onDragLeave={() => setIsDraggingFiles(false)}
            onDrop={handleDropFiles}
            className={`mt-5 mb-4 flex cursor-pointer items-center gap-3.5 rounded-2xl border border-dashed p-4 transition-colors ${
              isDraggingFiles
                ? 'border-[#0f172a] bg-white/85'
                : 'border-[#0f172a]/22 bg-white/55 hover:border-[#0f172a]/45 hover:bg-white/75'
            }`}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/85 text-[#0f172a]">
              <Upload className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <b className="block font-body text-[13.5px] font-medium text-[#0f172a]">
                Drop your music here
              </b>
              <small className="mt-0.5 block font-body text-[12px] text-[hsl(215,25%,32%)]">
                or click to browse · MP3, M4A, WAV and more
              </small>
            </div>
            <span className="ml-auto shrink-0 rounded-full border border-[#0f172a]/15 bg-white/85 px-3.5 py-1.5 font-body text-[12px] font-medium text-[#0f172a]">
              Choose files
            </span>
            <input
              id="audio-files-input"
              type="file"
              accept="audio/*"
              multiple
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          {/* Track List */}
          <div data-testid="track-list" className="min-h-[164px] max-h-[280px] flex-1 overflow-y-auto">
            {tracks.length === 0 ? (
              <div className="flex min-h-[150px] items-center justify-center gap-3 text-left text-[hsl(215,25%,32%)]">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/75 text-[#0f172a]">
                  <Music className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block font-body text-[13.5px] font-medium text-[#0f172a]">
                    A little music goes a long way.
                  </strong>
                  <p className="mt-0.5 mb-0 font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                    Add local audio files to build your wake-up playlist.
                  </p>
                </div>
              </div>
            ) : (
              tracks.map((track, idx) => {
                const isActive = idx === currentTrackIndex;
                return (
                  <div
                    key={track.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== idx) {
                        onReorderTracks(dragIndex, idx);
                      }
                      setDragIndex(null);
                    }}
                    onDragEnd={() => setDragIndex(null)}
                    className={`flex items-center gap-2.5 border-b border-[#0f172a]/10 py-3 last:border-b-0 ${
                      dragIndex === idx ? 'opacity-45' : ''
                    }`}
                  >
                    <GripVertical
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 cursor-grab text-[hsl(215,25%,32%)]/60"
                    />
                    <span
                      className={`tabular-nums grid h-7 w-7 shrink-0 place-items-center rounded-full font-body text-[11px] font-medium ${
                        isActive
                          ? 'bg-black text-white'
                          : 'border border-[#0f172a]/12 bg-white/75 text-[#0f172a]'
                      }`}
                    >
                      {isActive && isPlaying ? '♫' : String(idx + 1).padStart(2, '0')}
                    </span>

                    <div className="min-w-0 flex-1">
                      <b className="block truncate font-body text-[13.5px] font-medium text-[#0f172a]">
                        {track.name}
                      </b>
                      <small className="tabular-nums block font-body text-[11.5px] text-[hsl(215,25%,32%)]">
                        {formatDuration(track.duration)}
                      </small>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onReorderTracks(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label={`Move ${track.name} up`}
                        className="rounded-full p-1.5 text-[hsl(215,25%,32%)] hover:bg-[#0f172a]/8 hover:text-[#0f172a] disabled:opacity-30"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderTracks(idx, idx + 1)}
                        disabled={idx === tracks.length - 1}
                        aria-label={`Move ${track.name} down`}
                        className="rounded-full p-1.5 text-[hsl(215,25%,32%)] hover:bg-[#0f172a]/8 hover:text-[#0f172a] disabled:opacity-30"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => (isActive ? onTogglePlay() : onPlayTrack(idx))}
                        aria-label={isActive && isPlaying ? `Pause ${track.name}` : `Play ${track.name}`}
                        className="rounded-full p-1.5 text-[#0f172a] hover:bg-[#0f172a]/8"
                      >
                        {isActive && isPlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveTrack(idx)}
                        aria-label={`Remove ${track.name}`}
                        className="rounded-full p-1.5 text-[hsl(215,25%,32%)] hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Frosted Player Bar */}
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/85 bg-white/75 px-4 py-3">
            <button
              type="button"
              onClick={onPrevTrack}
              aria-label="Previous track"
              className="rounded-full p-1.5 text-[hsl(215,25%,32%)] transition-colors hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause playlist' : 'Play playlist'}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black text-white transition-transform duration-200 hover:scale-[1.05]"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={onNextTrack}
              aria-label="Next track"
              className="rounded-full p-1.5 text-[hsl(215,25%,32%)] transition-colors hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
            >
              <SkipForward className="h-4 w-4" />
            </button>

            <div className="ml-1 min-w-0 flex-1">
              <small className="block font-body text-[10.5px] font-medium tracking-[0.06em] text-[hsl(215,25%,32%)] uppercase">
                Now playing
              </small>
              <b className="mt-0.5 block truncate font-body text-[13.5px] font-medium text-[#0f172a]">
                {currentTrack ? currentTrack.name : 'Your playlist is waiting'}
              </b>
            </div>

            <Volume2 aria-hidden="true" className="h-4 w-4 shrink-0 text-[#0f172a]" />
          </div>
        </article>

        {/* Right: Timed Alerts */}
        <aside className="glass-panel self-start p-6 sm:p-7">
          <div className="flex items-center gap-3.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
                Gentle reminders
              </span>
              <h2 className="font-display mt-0.5 mb-0 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
                Timed alerts
              </h2>
            </div>
          </div>

          <p className="my-4 font-body text-[13.5px] leading-relaxed text-[hsl(215,25%,32%)]">
            Let Jarvis give you a spoken weather and task update at a time that works for you.
          </p>

          <form onSubmit={handleAlertSubmit} className="mt-4">
            <label
              htmlFor="alert-time-input"
              className="mb-1.5 block font-body text-[12px] font-medium text-[#0f172a]"
            >
              Time of day
            </label>
            <div className="flex gap-2">
              <input
                id="alert-time-input"
                type="time"
                value={alertTime}
                onChange={(e) => setAlertTime(e.target.value)}
                required
                className="min-w-0 flex-1 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[13px] text-[#0f172a]"
              />
              <button
                type="submit"
                className="primary-cta inline-flex min-h-[40px] shrink-0 items-center gap-1.5 px-4 font-body text-[12.5px] font-medium whitespace-nowrap"
              >
                <span>Add alert</span>
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          <div data-testid="alert-list" className="mt-5">
            {alerts.length === 0 ? (
              <div className="flex min-h-[84px] items-center justify-center gap-3 text-left text-[hsl(215,25%,32%)]">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/75 text-[#0f172a]">
                  <Bell className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block font-body text-[13.5px] font-medium text-[#0f172a]">
                    No alerts scheduled.
                  </strong>
                  <p className="mt-0.5 mb-0 font-body text-[12px] text-[hsl(215,25%,32%)]">
                    Add a time for a gentle daily reminder.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#0f172a]/10">
                {alerts.map((alert) => (
                  <div key={alert.id} className="flex items-center gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => onToggleAlert(alert.id)}
                      aria-label={alert.enabled ? `Pause ${alert.time} alert` : `Enable ${alert.time} alert`}
                      aria-pressed={alert.enabled}
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors ${
                        alert.enabled
                          ? 'bg-black text-white'
                          : 'border border-[#0f172a]/15 bg-white/75 text-[hsl(215,25%,32%)]'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <strong
                        className={`font-display tabular-nums block text-[22px] leading-none font-normal ${
                          alert.enabled ? 'text-[#0f172a]' : 'text-[hsl(215,25%,32%)]/55 line-through'
                        }`}
                      >
                        {alert.time}
                      </strong>
                      <small className="mt-1 block font-body text-[11.5px] text-[hsl(215,25%,32%)]">
                        {alert.enabled ? 'Weather + task briefing' : 'Paused'}
                      </small>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTestAlert(alert)}
                      aria-label={`Test alert for ${alert.time}`}
                      className="rounded-full border border-[#0f172a]/15 bg-white/80 px-3 py-1 font-body text-[11.5px] font-medium text-[#0f172a] hover:bg-white"
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAlert(alert.id)}
                      aria-label={`Remove alert for ${alert.time}`}
                      className="rounded-full p-1.5 text-[hsl(215,25%,32%)] hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-white/80 bg-white/65 p-3.5 text-[#0f172a]">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p className="m-0 font-body text-[12px] leading-relaxed text-[hsl(215,25%,32%)]">
              Keep this page open (or installed as a desktop app) for timed alerts to speak automatically.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
};
