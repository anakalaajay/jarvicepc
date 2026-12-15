import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TodayBriefingView } from './components/TodayBriefingView';
import { TasksView } from './components/TasksView';
import { PlaylistAlertsView } from './components/PlaylistAlertsView';
import { SettingsView } from './components/SettingsView';
import type {
  AudioTrack,
  BriefingLog,
  JarvisSettings,
  JarvisTask,
  JarvisView,
  RoutineStepStatus,
  TaskCategory,
  TaskSource,
  TimedAlert,
  WeatherCityKey,
  WeatherState,
} from './types/jarvis';
import {
  addUniqueAlert,
  buildAlertScript,
  buildMorningScripts,
  buildOfflineReply,
  CITY_COORDS,
  createBriefingLog,
  createTask,
  DEFAULT_SETTINGS,
  findDueAlerts,
  getFirstOpenNextMove,
  getOpenTasks,
  getWeatherInfo,
  reorderItems,
  STORAGE_KEYS,
} from './utils/jarvisLogic';
import {
  fetchOpenRouterStatus,
  generateOpenRouterMorningGreeting,
  queryOpenRouter,
} from './utils/openrouter';
import { speakText, stopSpeaking } from './utils/speech';
import { safeReadStorage, safeWriteStorage } from './utils/storage';

const PAGE_TITLES: Record<JarvisView, string> = {
  briefing: 'Today briefing',
  tasks: 'Night-before & moves',
  playlist: 'Playlist & alerts',
  settings: 'Settings & setup',
};

export default function App() {
  const [activeView, setActiveView] = useState<JarvisView>('briefing');
  const [tasks, setTasks] = useState<JarvisTask[]>(() =>
    safeReadStorage<JarvisTask[]>(STORAGE_KEYS.tasks, [])
  );
  const [logs, setLogs] = useState<BriefingLog[]>(() =>
    safeReadStorage<BriefingLog[]>(STORAGE_KEYS.logs, [])
  );
  const [alerts, setAlerts] = useState<TimedAlert[]>(() =>
    safeReadStorage<TimedAlert[]>(STORAGE_KEYS.alerts, [])
  );
  const [settings, setSettings] = useState<JarvisSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...safeReadStorage<Partial<JarvisSettings>>(STORAGE_KEYS.settings, {}),
  }));

  const [tracks, setTracks] = useState<AudioTrack[]>([]);
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [weather, setWeather] = useState<WeatherState>({
    temp: null,
    feels: null,
    description: 'Finding your forecast',
    place: CITY_COORDS.guntur.label,
    code: null,
    iconKind: 'partly',
    loading: true,
    error: null,
  });

  const [routineRunning, setRoutineRunning] = useState(false);
  const [routineSteps, setRoutineSteps] = useState<
    [RoutineStepStatus, RoutineStepStatus, RoutineStepStatus]
  >(['ready', 'ready', 'ready']);
  const routineAbortRef = useRef(false);

  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [askLoading, setAskLoading] = useState(false);
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tracksRef = useRef<AudioTrack[]>(tracks);
  tracksRef.current = tracks;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  // Persist tasks, logs, alerts, settings
  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.tasks, tasks);
  }, [tasks]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.logs, logs);
  }, [logs]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.alerts, alerts);
  }, [alerts]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.settings, settings);
  }, [settings]);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      tracksRef.current.forEach((t) => URL.revokeObjectURL(t.url));
      stopSpeaking();
    };
  }, []);

  // Check whether server-side OPENROUTER_API_KEY secret is configured
  useEffect(() => {
    void fetchOpenRouterStatus().then((status) => {
      setServerKeyConfigured(status.serverKeyConfigured);
    });
  }, []);

  // Online / Offline listeners
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Fetch local weather via Open-Meteo
  const fetchWeather = useCallback(
    async (cityOverride?: WeatherCityKey): Promise<WeatherState> => {
      const targetCity = cityOverride ?? settings.city;
      setWeather((prev) => ({ ...prev, loading: true, error: null }));

      let lat = CITY_COORDS.guntur.lat;
      let lon = CITY_COORDS.guntur.lon;
      let place = CITY_COORDS.guntur.label;

      if (targetCity === 'hyderabad') {
        lat = CITY_COORDS.hyderabad.lat;
        lon = CITY_COORDS.hyderabad.lon;
        place = CITY_COORDS.hyderabad.label;
      } else if (targetCity === 'auto' && 'geolocation' in navigator) {
        const pos = await new Promise<GeolocationPosition | null>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (p) => resolve(p),
            () => resolve(null),
            { timeout: 2500, maximumAge: 3600000 }
          );
        });
        if (pos) {
          lat = pos.coords.latitude;
          lon = pos.coords.longitude;
          place = 'Your location';
        }
      }

      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code&timezone=auto`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Weather unavailable');
        const data = (await response.json()) as {
          current: {
            temperature_2m: number;
            apparent_temperature: number;
            weather_code: number;
          };
        };
        const info = getWeatherInfo(data.current.weather_code);
        const nextWeather: WeatherState = {
          temp: Math.round(data.current.temperature_2m),
          feels: Math.round(data.current.apparent_temperature),
          description: info.description,
          place,
          code: data.current.weather_code,
          iconKind: info.iconKind,
          loading: false,
          error: null,
        };
        setWeather(nextWeather);
        return nextWeather;
      } catch {
        const fallback: WeatherState = {
          temp: null,
          feels: null,
          description: 'Forecast unavailable',
          place,
          code: null,
          iconKind: 'cloud',
          loading: false,
          error: 'Could not reach Open-Meteo right now.',
        };
        setWeather(fallback);
        return fallback;
      }
    },
    [settings.city]
  );

  useEffect(() => {
    void fetchWeather();
  }, [fetchWeather]);

  // Audio playback controls
  const playTrackAt = useCallback(
    (index: number) => {
      const list = tracksRef.current;
      const audio = audioRef.current;
      if (!list.length || !audio) return;
      const safeIndex = ((index % list.length) + list.length) % list.length;
      setCurrentTrackIndex(safeIndex);
      audio.src = list[safeIndex].url;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          showToast('Click play to start audio playback in this browser.');
        });
    },
    [showToast]
  );

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || tracks.length === 0) {
      showToast('Add a local audio track to get started.');
      return;
    }
    if (audio.paused) {
      if (currentTrackIndex < 0) {
        playTrackAt(0);
      } else {
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => showToast('This audio file could not be played.'));
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [tracks.length, currentTrackIndex, playTrackAt, showToast]);

  const handleNextTrack = useCallback(() => {
    if (tracks.length === 0) return;
    playTrackAt(currentTrackIndex < 0 ? 0 : currentTrackIndex + 1);
  }, [tracks.length, currentTrackIndex, playTrackAt]);

  const handlePrevTrack = useCallback(() => {
    if (tracks.length === 0) return;
    playTrackAt(currentTrackIndex <= 0 ? tracks.length - 1 : currentTrackIndex - 1);
  }, [tracks.length, currentTrackIndex, playTrackAt]);

  const handleAddFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('audio/'));
      if (files.length === 0) {
        showToast('Please select audio files (MP3, WAV, M4A, OGG).');
        return;
      }

      const newTracks: AudioTrack[] = files.map((file) => {
        const url = URL.createObjectURL(file);
        const track: AudioTrack = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name.replace(/\.[^.]+$/, ''),
          url,
          duration: 0,
        };
        const probe = new Audio();
        probe.src = url;
        probe.addEventListener(
          'loadedmetadata',
          () => {
            setTracks((prev) =>
              prev.map((item) =>
                item.id === track.id ? { ...item, duration: probe.duration } : item
              )
            );
          },
          { once: true }
        );
        return track;
      });

      setTracks((prev) => [...prev, ...newTracks]);
      showToast(
        `${newTracks.length} track${newTracks.length === 1 ? '' : 's'} added to your wake-up playlist.`
      );
    },
    [showToast]
  );

  const handleRemoveTrack = useCallback((index: number) => {
    const audio = audioRef.current;
    setTracks((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((_, idx) => idx !== index);
    });
    setCurrentTrackIndex((prevIdx) => {
      if (prevIdx === index) {
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
        }
        setIsPlaying(false);
        return -1;
      }
      if (prevIdx > index) return prevIdx - 1;
      return prevIdx;
    });
  }, []);

  const handleReorderTracks = useCallback((fromIndex: number, toIndex: number) => {
    setTracks((prev) => reorderItems(prev, fromIndex, toIndex));
    setCurrentTrackIndex((prevIdx) => {
      if (prevIdx === fromIndex) return toIndex;
      if (fromIndex < prevIdx && toIndex >= prevIdx) return prevIdx - 1;
      if (fromIndex > prevIdx && toIndex <= prevIdx) return prevIdx + 1;
      return prevIdx;
    });
  }, []);

  const handleClearPlaylist = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
    }
    tracksRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    setTracks([]);
    setCurrentTrackIndex(-1);
    setIsPlaying(false);
    showToast('Playlist cleared.');
  }, [showToast]);

  // Save spoken briefing log
  const appendLog = useCallback((title: string, script: string) => {
    const entry = createBriefingLog(title, script);
    setLogs((prev) => [entry, ...prev].slice(0, 12));
  }, []);

  const handleReplayScript = useCallback(
    (script: string) => {
      void speakText(script, { rate: settings.rate, pitch: settings.pitch });
      showToast('Speaking briefing aloud…');
    },
    [settings.rate, settings.pitch, showToast]
  );

  // Morning Routine 3-step sequence
  const handleStopRoutine = useCallback(() => {
    routineAbortRef.current = true;
    stopSpeaking();
    setRoutineRunning(false);
    setRoutineSteps(['ready', 'ready', 'ready']);
    showToast('Morning routine stopped.');
  }, [showToast]);

  const handleRunRoutine = useCallback(async () => {
    if (routineRunning) return;
    routineAbortRef.current = false;
    setRoutineRunning(true);
    setRoutineSteps(['in_progress', 'ready', 'ready']);

    const latestWeather = weather.temp === null ? await fetchWeather() : weather;
    if (routineAbortRef.current) return;

    const [fallbackStep1, step2, step3] = buildMorningScripts(
      latestWeather,
      tasks,
      tracksRef.current,
      currentTrackIndex
    );

    // Step 1: Greeting + Weather (uses OpenRouter when a key is configured, falls back to local Tenglish)
    let step1 = fallbackStep1;
    if (settings.apiKey.trim() || serverKeyConfigured) {
      try {
        const aiGreeting = await generateOpenRouterMorningGreeting(
          settings,
          latestWeather,
          tasks
        );
        if (aiGreeting.reply) {
          step1 = aiGreeting.reply;
        }
      } catch {
        // Keep local Tenglish greeting seamlessly if OpenRouter is unreachable
      }
    }
    if (routineAbortRef.current) return;

    await speakText(step1, { rate: settings.rate, pitch: settings.pitch });
    if (routineAbortRef.current) return;
    setRoutineSteps(['complete', 'in_progress', 'ready']);

    // Step 2: Pending Night-Before To-Dos & Next Moves
    await speakText(step2, { rate: settings.rate, pitch: settings.pitch });
    if (routineAbortRef.current) return;
    setRoutineSteps(['complete', 'complete', 'in_progress']);

    // Step 3: Wake-Up Playlist
    if (tracksRef.current.length > 0) {
      playTrackAt(currentTrackIndex >= 0 ? currentTrackIndex : 0);
    }
    await speakText(step3, { rate: settings.rate, pitch: settings.pitch });
    if (routineAbortRef.current) return;

    setRoutineSteps(['complete', 'complete', 'complete']);
    appendLog('Morning routine', `${step1} ${step2} ${step3}`);
    setRoutineRunning(false);
    showToast('Your morning routine is complete.');
  }, [
    routineRunning,
    weather,
    fetchWeather,
    tasks,
    currentTrackIndex,
    settings,
    serverKeyConfigured,
    playTrackAt,
    appendLog,
    showToast,
  ]);

  // Ask Jarvis (OpenRouter + Web Speech)
  const handleAskJarvis = useCallback(
    async (question: string) => {
      setAskLoading(true);
      setAskAnswer('Jarvis is putting a thought together…');

      let reply: string;
      let succeeded = true;
      const hasOpenRouterKey = Boolean(settings.apiKey.trim()) || serverKeyConfigured;
      if (!hasOpenRouterKey) {
        reply = buildOfflineReply(question, weather, tasks);
      } else {
        try {
          const result = await queryOpenRouter(question, settings, weather, tasks);
          reply = result.reply;
          if (result.usedFallbackModel) {
            showToast(`Replied using fallback model (${result.model}).`);
          }
        } catch (err) {
          succeeded = false;
          const detail = err instanceof Error && err.message ? err.message : 'Could not reach OpenRouter right now.';
          reply = `OpenRouter error: ${detail}`;
          showToast(detail);
        }
      }

      setAskAnswer(reply);
      setAskLoading(false);
      if (succeeded) {
        appendLog(`Ask Jarvis: ${question.slice(0, 36)}`, reply);
        void speakText(reply, { rate: settings.rate, pitch: settings.pitch });
      }
    },
    [settings, serverKeyConfigured, weather, tasks, appendLog, showToast]
  );

  // Task handlers
  const handleAddTask = useCallback(
    (text: string, category: TaskCategory, dueTime?: string, source: TaskSource = 'manual') => {
      const next = createTask(text, category, dueTime, source);
      setTasks((prev) => [next, ...prev]);
      showToast('Added to your list.');
    },
    [showToast]
  );

  const handleToggleTask = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, done: !t.done, updatedAt: new Date().toISOString() } : t
      )
    );
  }, []);

  const handleDeleteTask = useCallback(
    (id: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      showToast('Removed from your list.');
    },
    [showToast]
  );

  // Timed Alert handlers & scheduler
  const triggerSpokenAlert = useCallback(
    async (labelTime: string) => {
      const latestWeather = weather.temp === null ? await fetchWeather() : weather;
      const summary = buildAlertScript(new Date(), latestWeather, tasks);
      appendLog(`Scheduled alert (${labelTime})`, summary);
      void speakText(summary, { rate: settings.rate, pitch: settings.pitch });

      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('Jarvis PC · Scheduled update', {
          body: `${
            latestWeather.temp !== null
              ? `${latestWeather.temp}° · ${latestWeather.description}`
              : 'Weather update'
          } · ${getOpenTasks(tasks).length} open items`,
        });
      }
    },
    [weather, fetchWeather, tasks, appendLog, settings.rate, settings.pitch]
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = new Date();
      const due = findDueAlerts(alerts, now);
      if (due.length === 0) return;

      const dayKey = now.toDateString();
      const dueIds = new Set(due.map((a) => a.id));
      setAlerts((prev) =>
        prev.map((a) => (dueIds.has(a.id) ? { ...a, lastRun: dayKey } : a))
      );

      for (const alert of due) {
        void triggerSpokenAlert(alert.time);
      }
    }, 15000);

    return () => window.clearInterval(interval);
  }, [alerts, triggerSpokenAlert]);

  const handleAddAlert = useCallback(
    (time: string) => {
      const result = addUniqueAlert(alerts, time);
      if (!result.added) {
        showToast(`An alert for ${time} is already scheduled.`);
        return;
      }
      setAlerts(result.alerts);
      showToast(`Daily alert set for ${time}.`);
      if ('Notification' in window && Notification.permission === 'default') {
        void Notification.requestPermission();
      }
    },
    [alerts, showToast]
  );

  const handleToggleAlert = useCallback((id: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))
    );
  }, []);

  const handleDeleteAlert = useCallback(
    (id: string) => {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      showToast('Alert removed.');
    },
    [showToast]
  );

  // Settings handlers
  const handleSaveSettings = useCallback(
    (next: JarvisSettings) => {
      const cityChanged = next.city !== settings.city;
      setSettings(next);
      showToast('Your AI & assistant settings are saved.');
      if (cityChanged) {
        void fetchWeather(next.city);
      }
    },
    [settings.city, fetchWeather, showToast]
  );

  const handleUpdateVoice = useCallback(
    (partial: Pick<JarvisSettings, 'rate' | 'pitch'>) => {
      setSettings((prev) => ({ ...prev, ...partial }));
    },
    []
  );

  const handleTestVoice = useCallback(() => {
    void speakText(
      'Hello Anji! Nenu Jarvis. Nee voice settings super ga set ayyayi. Have a wonderful day!',
      { rate: settings.rate, pitch: settings.pitch }
    );
    showToast('Playing Jarvis voice preview…');
  }, [settings.rate, settings.pitch, showToast]);

  const handleSelectView = useCallback((view: JarvisView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Derived date values
  const now = new Date();
  const formattedDate = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(now);
  const dayNumber = String(now.getDate()).padStart(2, '0');
  const openTaskCount = getOpenTasks(tasks).length;
  const firstNextMove = getFirstOpenNextMove(tasks);

  return (
    <div className="relative min-h-screen">
      {/* Ambient Frosted Glows */}
      <div className="ambient-orb ambient-one" aria-hidden="true" />
      <div className="ambient-orb ambient-two" aria-hidden="true" />
      <div className="ambient-orb ambient-three" aria-hidden="true" />

      {/* Persistent Audio Element */}
      <audio
        ref={audioRef}
        onEnded={() => {
          if (tracksRef.current.length > 1) {
            playTrackAt(currentTrackIndex + 1);
          } else {
            setIsPlaying(false);
          }
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* App Shell */}
      <div className="mx-auto grid min-h-screen max-w-[1560px] grid-cols-1 gap-[26px] p-3 md:grid-cols-[248px_minmax(0,1fr)] md:p-[22px]">
        <Sidebar
          activeView={activeView}
          onSelectView={handleSelectView}
          openTaskCount={openTaskCount}
          isOnline={isOnline}
        />

        <main className="mx-auto flex w-full max-w-[1150px] min-w-0 flex-col pb-24 md:pb-4">
          {/* Top Bar */}
          <header className="mb-5 flex h-[52px] items-center justify-between px-0.5">
            <div className="flex items-center gap-2 md:hidden">
              <span className="brand-mark-bg grid h-7 w-7 place-items-center rounded-[10px] text-[14px] text-white">
                ✳
              </span>
              <strong className="font-heading text-[18px] font-extrabold tracking-[-0.8px] text-[#203146]">
                jarvis<span className="text-[#50b9b4]">pc</span>
              </strong>
            </div>

            <div className="hidden items-center gap-2.5 text-[12px] text-[#91a0b0] md:flex">
              <span>Workspace</span>
              <span aria-hidden="true" className="text-[#c2ccd5]">
                /
              </span>
              <strong className="font-semibold text-[#52657a]">
                {PAGE_TITLES[activeView]}
              </strong>
            </div>

            <div className="flex items-center gap-3">
              <span className="tabular-nums text-[12px] font-medium text-[#75869a]">
                {formattedDate}
              </span>
              <button
                type="button"
                onClick={() => handleSelectView('settings')}
                aria-label="Open settings"
                className="grid h-[36px] w-[36px] place-items-center rounded-[12px] border border-white/85 bg-white/65 text-[#6f8295] transition-colors hover:bg-white hover:text-[#2c4358]"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Active View */}
          <div className="flex-1">
            {activeView === 'briefing' && (
              <TodayBriefingView
                dayNumber={dayNumber}
                weather={weather}
                onRefreshWeather={() => {
                  void fetchWeather();
                  showToast('Refreshing your local forecast…');
                }}
                firstNextMove={firstNextMove}
                onNavigate={handleSelectView}
                routineRunning={routineRunning}
                routineSteps={routineSteps}
                onRunRoutine={() => void handleRunRoutine()}
                onStopRoutine={handleStopRoutine}
                logs={logs}
                onReplayScript={handleReplayScript}
                onAskJarvis={handleAskJarvis}
                askAnswer={askAnswer}
                askLoading={askLoading}
                openRouterConnected={Boolean(settings.apiKey.trim()) || serverKeyConfigured}
                activeModel={settings.model}
              />
            )}

            {activeView === 'tasks' && (
              <TasksView
                tasks={tasks}
                onAddTask={handleAddTask}
                onToggleTask={handleToggleTask}
                onDeleteTask={handleDeleteTask}
              />
            )}

            {activeView === 'playlist' && (
              <PlaylistAlertsView
                tracks={tracks}
                currentTrackIndex={currentTrackIndex}
                isPlaying={isPlaying}
                onAddFiles={handleAddFiles}
                onPlayTrack={playTrackAt}
                onTogglePlay={handleTogglePlay}
                onNextTrack={handleNextTrack}
                onPrevTrack={handlePrevTrack}
                onRemoveTrack={handleRemoveTrack}
                onReorderTracks={handleReorderTracks}
                onClearPlaylist={handleClearPlaylist}
                alerts={alerts}
                onAddAlert={handleAddAlert}
                onToggleAlert={handleToggleAlert}
                onDeleteAlert={handleDeleteAlert}
                onTestAlert={(alert) => {
                  void triggerSpokenAlert(alert.time);
                  showToast(`Testing ${alert.time} spoken alert…`);
                }}
              />
            )}

            {activeView === 'settings' && (
              <SettingsView
                settings={settings}
                serverKeyConfigured={serverKeyConfigured}
                onSaveSettings={handleSaveSettings}
                onUpdateVoice={handleUpdateVoice}
                onTestVoice={handleTestVoice}
                onNotify={showToast}
              />
            )}
          </div>

          {/* Quiet Footer */}
          <footer className="mt-7 flex items-center justify-between px-1 pt-2 text-[11px] text-[#92a0ad]">
            <span>Made for your mornings, Anji.</span>
            <span className="hidden items-center gap-2 sm:flex">
              <span className="h-[5px] w-[5px] rounded-full bg-[#59c7a9]" aria-hidden="true" />
              A little more clarity, every day.
            </span>
          </footer>
        </main>
      </div>

      {/* Toast Notification */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-[12px] border border-white/90 bg-white/92 px-4 py-2.5 text-[12px] font-medium text-[#4a6277] shadow-[0_10px_30px_rgba(42,70,99,0.14)] backdrop-blur-md transition-all duration-200 md:right-6 md:bottom-6 md:left-auto md:translate-x-0 ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
      >
        {toast ?? ''}
      </div>
    </div>
  );
}
