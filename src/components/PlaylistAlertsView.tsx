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
    <section aria-label="Playlist and alerts" className="animate-view-enter">
      {/* Page Intro */}
      <div className="mt-4 mb-6 flex items-center justify-between gap-4 px-0.5">
        <div>
          <div className="flex items-center gap-[9px] text-[10px] font-bold tracking-[1.45px] text-[#7d91a3]">
            <span className="h-px w-[22px] bg-[#63bdb6]" aria-hidden="true" />
            START THE DAY YOUR WAY
          </div>
          <h1 className="font-heading mt-[11px] mb-[7px] text-[clamp(29px,3.5vw,41px)] leading-[1.2] font-semibold tracking-[-1.6px] text-[#25384c]">
            A soundtrack <span className="text-[#56aaa7]">for waking up.</span>
          </h1>
          <p className="m-0 text-[13.5px] text-[#7f8ea0]">
            Choose a few tracks and let the morning find its rhythm.
          </p>
        </div>

        <div className="glass-panel flex shrink-0 items-center gap-2.5 px-3.5 py-2.5">
          <Music className="h-5 w-5 text-[#55aaa5]" />
          <div>
            <b className="tabular-nums block text-[12px] font-semibold text-[#4e6478]">
              {tracks.length} track{tracks.length === 1 ? '' : 's'}
            </b>
            <small className="block text-[10px] text-[#92a0ac]">Stored in this session</small>
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(275px,0.85fr)]">
        {/* Left: Wake-Up Playlist */}
        <article className="glass-panel flex flex-col p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
                YOUR PERSONAL MIX
              </span>
              <h2 className="font-heading mt-0.5 text-[16px] font-semibold tracking-[-0.3px] text-[#3e5367]">
                The wake-up playlist
              </h2>
            </div>
            <button
              type="button"
              onClick={onClearPlaylist}
              disabled={tracks.length === 0}
              className="text-[11px] font-semibold text-[#8a9ba8] transition-colors hover:text-[#d5636f] disabled:opacity-45"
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
            className={`mt-4 mb-3 flex cursor-pointer items-center gap-3 rounded-[13px] border border-dashed p-3.5 transition-colors ${
              isDraggingFiles
                ? 'border-[#4dbbae] bg-[#ddf5f0]'
                : 'border-[#5ba6a9]/35 bg-[#f0faf8]/60 hover:border-[#6ebdb7] hover:bg-[#e6f8f4]/80'
            }`}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#def2ed] text-[#40a398]">
              <Upload className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <b className="block text-[12px] font-semibold text-[#556c80]">Drop your music here</b>
              <small className="mt-0.5 block text-[10.5px] text-[#8f9eaa]">
                or click to browse · MP3, M4A, WAV and more
              </small>
            </div>
            <span className="ml-auto shrink-0 rounded-[8px] border border-[#649da1]/25 bg-white/70 px-2.5 py-1.5 text-[10.5px] font-semibold text-[#479693]">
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
              <div className="flex min-h-[150px] items-center justify-center gap-3 text-left text-[#91a0ad]">
                <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] bg-[#e4eff3]/75 text-[#88a4a4]">
                  <Music className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block text-[12px] font-semibold text-[#6b7e91]">
                    A little music goes a long way.
                  </strong>
                  <p className="mt-0.5 text-[11px] text-[#96a4b0]">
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
                    className={`flex items-center gap-2 border-b border-[#708c9f]/12 py-2.5 last:border-b-0 ${
                      dragIndex === idx ? 'opacity-45' : ''
                    }`}
                  >
                    <GripVertical
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 cursor-grab text-[#a2b0ba]"
                    />
                    <span
                      className={`tabular-nums grid h-6 w-6 shrink-0 place-items-center rounded-[7px] text-[10px] font-bold ${
                        isActive
                          ? 'bg-[#55b6ad] text-white'
                          : 'bg-[#e4eff2]/80 text-[#6c8396]'
                      }`}
                    >
                      {isActive && isPlaying ? '♫' : String(idx + 1).padStart(2, '0')}
                    </span>

                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[12px] font-semibold text-[#4e6478]">
                        {track.name}
                      </b>
                      <small className="tabular-nums block text-[10px] text-[#92a0ac]">
                        {formatDuration(track.duration)}
                      </small>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onReorderTracks(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label={`Move ${track.name} up`}
                        className="rounded p-1 text-[#8497a5] hover:bg-white/60 disabled:opacity-30"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderTracks(idx, idx + 1)}
                        disabled={idx === tracks.length - 1}
                        aria-label={`Move ${track.name} down`}
                        className="rounded p-1 text-[#8497a5] hover:bg-white/60 disabled:opacity-30"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => (isActive ? onTogglePlay() : onPlayTrack(idx))}
                        aria-label={isActive && isPlaying ? `Pause ${track.name}` : `Play ${track.name}`}
                        className="rounded p-1.5 text-[#499e9a] hover:bg-white/65"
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
                        className="rounded p-1.5 text-[#98a6b2] hover:bg-[#fdeeef] hover:text-[#d5636f]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Player Bar */}
          <div className="mt-3 flex items-center gap-2.5 rounded-[13px] border border-white/85 bg-[#edf6f6]/80 px-3 py-2.5">
            <button
              type="button"
              onClick={onPrevTrack}
              aria-label="Previous track"
              className="rounded-lg p-1.5 text-[#758a99] transition-colors hover:bg-white/65 hover:text-[#354d61]"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause playlist' : 'Play playlist'}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[#54b8af] text-white shadow-[0_4px_10px_rgba(84,184,175,0.28)] transition-transform hover:scale-105"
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
              className="rounded-lg p-1.5 text-[#758a99] transition-colors hover:bg-white/65 hover:text-[#354d61]"
            >
              <SkipForward className="h-4 w-4" />
            </button>

            <div className="ml-1 min-w-0 flex-1">
              <small className="block text-[8.5px] font-bold tracking-[0.8px] text-[#92a0ac]">
                NOW PLAYING
              </small>
              <b className="mt-0.5 block truncate text-[12px] font-semibold text-[#4d6478]">
                {currentTrack ? currentTrack.name : 'Your playlist is waiting'}
              </b>
            </div>

            <Volume2 aria-hidden="true" className="h-4 w-4 shrink-0 text-[#6aa6a3]" />
          </div>
        </article>

        {/* Right: Timed Alerts */}
        <aside className="glass-panel self-start p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[12px] bg-[#fff0e4] text-[#dc9e65]">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
                GENTLE REMINDERS
              </span>
              <h2 className="font-heading mt-0.5 text-[16px] font-semibold text-[#3e5367]">
                Timed alerts
              </h2>
            </div>
          </div>

          <p className="my-3.5 text-[12px] leading-relaxed text-[#8797a5]">
            Let Jarvis give you a spoken weather and task update at a time that works for you.
          </p>

          <form onSubmit={handleAlertSubmit} className="mt-4">
            <label
              htmlFor="alert-time-input"
              className="mb-1.5 block text-[11px] font-semibold text-[#687c8e]"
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
                className="min-w-0 flex-1 rounded-[10px] border border-[#d4e1e9]/90 bg-white/70 px-2.5 text-[12.5px] text-[#455c70]"
              />
              <button
                type="submit"
                className="primary-cta inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-[10px] px-3 text-[11.5px] font-bold whitespace-nowrap"
              >
                <span>Add alert</span>
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          <div data-testid="alert-list" className="mt-4">
            {alerts.length === 0 ? (
              <div className="flex min-h-[84px] items-center justify-center gap-3 text-left text-[#91a0ad]">
                <span className="grid h-[32px] w-[32px] shrink-0 place-items-center rounded-[10px] bg-[#e4eff3]/75 text-[#88a4a4]">
                  <Bell className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block text-[12px] font-semibold text-[#6b7e91]">
                    No alerts scheduled.
                  </strong>
                  <p className="mt-0.5 text-[11px] text-[#96a4b0]">
                    Add a time for a gentle daily reminder.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#708c9f]/12">
                {alerts.map((alert) => (
                  <div key={alert.id} className="flex items-center gap-2.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleAlert(alert.id)}
                      aria-label={alert.enabled ? `Pause ${alert.time} alert` : `Enable ${alert.time} alert`}
                      aria-pressed={alert.enabled}
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-[9px] transition-colors ${
                        alert.enabled
                          ? 'bg-[#fff0e3] text-[#d99a64]'
                          : 'bg-[#edf2f6] text-[#9aa8b4]'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <strong
                        className={`font-heading tabular-nums block text-[13px] font-semibold ${
                          alert.enabled ? 'text-[#50667a]' : 'text-[#9aa8b4] line-through'
                        }`}
                      >
                        {alert.time}
                      </strong>
                      <small className="block text-[10.5px] text-[#92a0ac]">
                        {alert.enabled ? 'Weather + task briefing' : 'Paused'}
                      </small>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTestAlert(alert)}
                      aria-label={`Test alert for ${alert.time}`}
                      className="rounded-md px-2 py-1 text-[10.5px] font-semibold text-[#479c98] hover:bg-white/70"
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAlert(alert.id)}
                      aria-label={`Remove alert for ${alert.time}`}
                      className="rounded-md p-1 text-[#9aa7b3] hover:bg-[#fdeeef] hover:text-[#d5636f]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-start gap-2 rounded-[11px] bg-[#f8f6ef]/80 p-3 text-[#c79b65]">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p className="m-0 text-[10.5px] leading-relaxed text-[#878b83]">
              Keep this page open (or installed as a desktop app) for timed alerts to speak automatically.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
};
