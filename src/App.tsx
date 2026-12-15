import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { EditorialHero } from './components/EditorialHero';
import { EditorialNav } from './components/EditorialNav';
import { TodayBriefingView } from './components/TodayBriefingView';
import { TasksView } from './components/TasksView';
import { PlaylistAlertsView } from './components/PlaylistAlertsView';
import { SettingsView } from './components/SettingsView';
import { NightReviewModal } from './components/NightReviewModal';
import { FloatingVoiceController } from './components/FloatingVoiceController';
import type {
  AudioTrack,
  BriefingLog,
  CloudUserProfile,
  FocusMode,
  FocusStats,
  JarvisSettings,
  JarvisTask,
  JarvisView,
  McpPlugin,
  McpProvider,
  McpSyncItem,
  NightReviewRecord,
  RoutineStepStatus,
  TaskCategory,
  TaskSource,
  TimedAlert,
  WeatherCityKey,
  WeatherState,
  WorkspaceBriefingState,
} from './types/jarvis';
import {
  addUniqueAlert,
  buildAlertScript,
  buildBossMorningGreeting,
  buildMorningScripts,
  buildOfflineReply,
  buildWorkspaceBriefingSummary,
  CITY_COORDS,
  createBriefingLog,
  createTask,
  DEFAULT_SETTINGS,
  findDueAlerts,
  formatLiveClock,
  getFirstOpenNextMove,
  getLocalDateKey,
  getOpenTasks,
  getWeatherInfo,
  reorderItems,
  shouldTriggerAutoMorningGreet,
  STORAGE_KEYS,
} from './utils/jarvisLogic';
import {
  fetchOpenRouterStatus,
  generateOpenRouterMorningGreeting,
  queryOpenRouter,
} from './utils/openrouter';
import {
  fetchStudioVoiceStatus,
  speakText,
  speakTextWithResult,
  stopSpeaking,
  type SpeakOptions,
} from './utils/speech';
import { safeReadStorage, safeWriteStorage } from './utils/storage';
import { reverseGeocodeCoords } from './utils/weather';
import {
  auth,
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  logOut,
  signInWithGoogle,
  subscribeWorkspaceToken,
} from './lib/firebase';
import { fetchWorkspaceBriefing, WorkspaceAuthError } from './utils/workspaceApi';
import {
  clearMediaVault,
  deleteMediaTrackFromVault,
  loadSavedMediaTracks,
  persistMediaTrackOrder,
  saveMediaTrackToVault,
  updateMediaTrackDuration,
} from './utils/mediaVault';
import { useWakeWord } from './hooks/useWakeWord';
import { parseVoiceCommand, type VoiceCommandIntent } from './utils/voiceCommands';
import {
  createCloudAlert,
  createCloudLog,
  createCloudMcpPlugin,
  createCloudTask,
  deleteCloudAlert,
  deleteCloudMcpItem,
  deleteCloudMcpPlugin,
  deleteCloudTask,
  fetchCloudBootstrap,
  importCloudMcpPayload,
  mergeLocalToCloud,
  queueCloudMcpItem,
  rotateCloudMcpToken,
  saveCloudSettings,
  syncCloudMcpPlugin,
  testCloudMcpPlugin,
  updateCloudAlert,
  updateCloudMcpPlugin,
  updateCloudTask,
  type CloudBootstrapPayload,
} from './utils/cloudApi';
import {
  extractMcpSyncItemsFromPayload,
  getSampleMcpSyncItems,
} from './utils/mcpProtocol';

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
  const [mcpPlugins, setMcpPlugins] = useState<McpPlugin[]>(() =>
    safeReadStorage<McpPlugin[]>(STORAGE_KEYS.mcpPlugins, [])
  );
  const [mcpSyncItems, setMcpSyncItems] = useState<McpSyncItem[]>(() =>
    safeReadStorage<McpSyncItem[]>(STORAGE_KEYS.mcpSyncItems, [])
  );

  const [cloudUser, setCloudUser] = useState<CloudUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [syncingMcp, setSyncingMcp] = useState(false);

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

  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  const [lastAutoGreetDate, setLastAutoGreetDate] = useState<string>(() =>
    safeReadStorage<string>(STORAGE_KEYS.lastAutoGreetDate, '')
  );
  const [lastAutoGreetTime, setLastAutoGreetTime] = useState<string>(() =>
    safeReadStorage<string>(STORAGE_KEYS.lastAutoGreetTime, '')
  );
  const [pendingAutoGreetScript, setPendingAutoGreetScript] = useState<string | null>(null);
  const autoGreetInFlightRef = useRef(false);

  const [routineRunning, setRoutineRunning] = useState(false);
  const [routineSteps, setRoutineSteps] = useState<
    [RoutineStepStatus, RoutineStepStatus, RoutineStepStatus]
  >(['ready', 'ready', 'ready']);
  const routineAbortRef = useRef(false);

  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [askLoading, setAskLoading] = useState(false);
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);
  const [studioVoiceAvailable, setStudioVoiceAvailable] = useState(true);

  // Google Calendar & Gmail Live Briefing State (real API data only, never seeded/fake)
  const [workspace, setWorkspace] = useState<WorkspaceBriefingState>({
    status: 'signed_out',
    events: [],
    messages: [],
    lastSyncedAt: null,
    error: null,
  });

  // Focus Timer & Night-Before Review State
  const [focusMode, setFocusMode] = useState<FocusMode>('focus');
  const [focusDurationMin, setFocusDurationMin] = useState<number>(25);
  const [focusRemainingSec, setFocusRemainingSec] = useState<number>(25 * 60);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);
  const focusEndAtRef = useRef<number | null>(null);

  const [focusStats, setFocusStats] = useState<FocusStats>(() => {
    const todayKey = getLocalDateKey(new Date());
    const stored = safeReadStorage<FocusStats>(STORAGE_KEYS.focusStats, {
      dateKey: todayKey,
      completedSessions: 0,
      totalMinutes: 0,
    });
    return stored.dateKey === todayKey
      ? stored
      : { dateKey: todayKey, completedSessions: 0, totalMinutes: 0 };
  });

  const [nightReview, setNightReview] = useState<NightReviewRecord>(() =>
    safeReadStorage<NightReviewRecord>(STORAGE_KEYS.nightReview, {
      lastCompletedDate: '',
      tomorrowPriorityId: null,
      completedAt: null,
    })
  );
  const [nightReviewOpen, setNightReviewOpen] = useState(false);

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const voiceSyncTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tracksRef = useRef<AudioTrack[]>(tracks);
  tracksRef.current = tracks;

  const latestLocalRef = useRef({ tasks, logs, alerts, settings });
  latestLocalRef.current = { tasks, logs, alerts, settings };

  const getSpeakOptions = useCallback(
    (): SpeakOptions => ({
      rate: settings.rate,
      pitch: settings.pitch,
      engine: settings.voiceEngine ?? 'studio',
      studioVoice: settings.studioVoice ?? 'Charon',
    }),
    [settings.rate, settings.pitch, settings.voiceEngine, settings.studioVoice]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  // Persist local cache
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

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.mcpPlugins, mcpPlugins);
  }, [mcpPlugins]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.mcpSyncItems, mcpSyncItems);
  }, [mcpSyncItems]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.lastAutoGreetDate, lastAutoGreetDate);
  }, [lastAutoGreetDate]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.lastAutoGreetTime, lastAutoGreetTime);
  }, [lastAutoGreetTime]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.focusStats, focusStats);
  }, [focusStats]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.nightReview, nightReview);
  }, [nightReview]);

  // Hydrate permanently saved MP3 wake-up playlist from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    void loadSavedMediaTracks().then((saved) => {
      if (cancelled || saved.length === 0) return;
      const hydrated: AudioTrack[] = saved.map((row) => ({
        id: row.id,
        name: row.name,
        url: URL.createObjectURL(row.blob),
        duration: row.duration,
      }));
      setTracks((prev) => {
        if (prev.length > 0) {
          hydrated.forEach((t) => URL.revokeObjectURL(t.url));
          return prev;
        }
        return hydrated;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Live 1-second system clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const applyCloudBootstrap = useCallback((data: CloudBootstrapPayload) => {
    setCloudUser(data.user);
    setTasks(data.tasks);
    setLogs(data.logs);
    setAlerts(data.alerts);
    setMcpPlugins(data.mcpPlugins);
    setMcpSyncItems(data.mcpSyncItems);
    if (data.settings) {
      setSettings((prev) => ({
        ...prev,
        ...data.settings,
      }));
    }
  }, []);

  // Firebase Auth listener -> sync with PostgreSQL backend
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCloudUser(null);
        return;
      }

      setSyncingCloud(true);
      try {
        const snapshot = latestLocalRef.current;
        const { apiKey: _unusedKey, ...syncableSettings } = snapshot.settings;
        const merged = await mergeLocalToCloud({
          tasks: snapshot.tasks,
          logs: snapshot.logs,
          alerts: snapshot.alerts,
          settings: syncableSettings,
        });
        applyCloudBootstrap(merged);
      } catch (err) {
        console.error('Cloud bootstrap error:', err);
        setCloudUser({
          uid: fbUser.uid,
          email: fbUser.email || '',
          displayName: fbUser.displayName || '',
          photoUrl: fbUser.photoURL || '',
          mcpTokenPrefix: null,
          hasMcpToken: false,
        });
        showToast('Signed in, but could not refresh cloud sync right now.');
      } finally {
        setSyncingCloud(false);
      }
    });

    return () => unsubscribe();
  }, [applyCloudBootstrap, showToast]);

  const refreshWorkspace = useCallback(
    async (explicitToken?: string | null) => {
      const token = explicitToken ?? getWorkspaceAccessToken();
      if (!token) {
        setWorkspace((prev) => ({
          ...prev,
          status: prev.status === 'auth_expired' ? 'auth_expired' : 'signed_out',
          events: [],
          messages: [],
          error: null,
        }));
        return;
      }

      setWorkspace((prev) => ({ ...prev, status: 'loading', error: null }));
      try {
        const result = await fetchWorkspaceBriefing(token, new Date());
        setWorkspace({
          status: 'ready',
          events: result.events,
          messages: result.messages,
          lastSyncedAt: new Date().toISOString(),
          error: null,
        });
      } catch (err) {
        if (err instanceof WorkspaceAuthError) {
          clearWorkspaceAccessToken();
          setWorkspace({
            status: 'auth_expired',
            events: [],
            messages: [],
            lastSyncedAt: null,
            error: err.message,
          });
          showToast('Google Workspace session expired — click Reconnect with Google.');
          return;
        }
        setWorkspace((prev) => ({
          ...prev,
          status: 'error',
          error: err instanceof Error ? err.message : 'Could not load Calendar & Gmail.',
        }));
      }
    },
    [showToast]
  );

  // Clear Workspace briefing data whenever the in-memory OAuth token is cleared
  useEffect(() => {
    return subscribeWorkspaceToken((token) => {
      if (!token) {
        setWorkspace({
          status: 'signed_out',
          events: [],
          messages: [],
          lastSyncedAt: null,
          error: null,
        });
      }
    });
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthLoading(true);
    try {
      const result = await signInWithGoogle();
      showToast('Signed in — syncing Jarvis, Calendar & Gmail…');
      if (result.accessToken) {
        void refreshWorkspace(result.accessToken);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        showToast('Google sign-in could not complete. Please allow popups and try again.');
      }
    } finally {
      setAuthLoading(false);
    }
  }, [refreshWorkspace, showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await logOut();
      setCloudUser(null);
      setWorkspace({
        status: 'signed_out',
        events: [],
        messages: [],
        lastSyncedAt: null,
        error: null,
      });
      setTasks([]);
      setLogs([]);
      setAlerts([]);
      setMcpPlugins([]);
      setMcpSyncItems([]);
      showToast('Signed out cleanly.');
    } catch {
      showToast('Could not sign out right now.');
    }
  }, [showToast]);

  const handleSyncNow = useCallback(async () => {
    if (!cloudUser) return;
    setSyncingCloud(true);
    try {
      const data = await fetchCloudBootstrap();
      applyCloudBootstrap(data);
      showToast('Workspace synced from your account.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sync failed right now.');
    } finally {
      setSyncingCloud(false);
    }
  }, [cloudUser, applyCloudBootstrap, showToast]);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      tracksRef.current.forEach((t) => URL.revokeObjectURL(t.url));
      stopSpeaking();
    };
  }, []);

  // Check server-side OpenRouter & Studio AI Voice availability
  useEffect(() => {
    void fetchOpenRouterStatus().then((status) => {
      setServerKeyConfigured(status.serverKeyConfigured);
    });
    void fetchStudioVoiceStatus().then((status) => {
      setStudioVoiceAvailable(status.studioVoiceAvailable);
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
    async (
      cityOverride?: WeatherCityKey,
      customOverride?: JarvisSettings['customLocation']
    ): Promise<WeatherState> => {
      const targetCity = cityOverride ?? settings.city;
      const targetCustom = customOverride ?? settings.customLocation;
      setWeather((prev) => ({ ...prev, loading: true, error: null }));

      let lat = CITY_COORDS.guntur.lat;
      let lon = CITY_COORDS.guntur.lon;
      let place = CITY_COORDS.guntur.label;

      if (targetCity === 'hyderabad') {
        lat = CITY_COORDS.hyderabad.lat;
        lon = CITY_COORDS.hyderabad.lon;
        place = CITY_COORDS.hyderabad.label;
      } else if (targetCity === 'custom' && targetCustom) {
        lat = targetCustom.lat;
        lon = targetCustom.lon;
        place = targetCustom.label;
      } else if (targetCity === 'auto') {
        if ('geolocation' in navigator) {
          const pos = await new Promise<GeolocationPosition | null>((resolve) => {
            navigator.geolocation.getCurrentPosition(
              (p) => resolve(p),
              () => resolve(null),
              { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
            );
          });
          if (pos) {
            lat = pos.coords.latitude;
            lon = pos.coords.longitude;
            place = await reverseGeocodeCoords(lat, lon);
          } else {
            place = `${CITY_COORDS.guntur.label} (location blocked)`;
            showToast('Browser location unavailable — pick your exact city in Settings.');
          }
        } else {
          place = `${CITY_COORDS.guntur.label} (fallback)`;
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
    [settings.city, settings.customLocation, showToast]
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

      const startOrder = tracksRef.current.length;
      const newTracks: AudioTrack[] = files.map((file, idx) => {
        const url = URL.createObjectURL(file);
        const track: AudioTrack = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name.replace(/\.[^.]+$/, ''),
          url,
          duration: 0,
        };

        void saveMediaTrackToVault({
          id: track.id,
          name: track.name,
          mimeType: file.type || 'audio/mpeg',
          size: file.size,
          duration: 0,
          sortOrder: startOrder + idx,
          addedAt: new Date().toISOString(),
          blob: file,
        });

        const probe = new Audio();
        probe.src = url;
        probe.addEventListener(
          'loadedmetadata',
          () => {
            const dur = Number.isFinite(probe.duration) ? probe.duration : 0;
            if (dur > 0) {
              void updateMediaTrackDuration(track.id, dur);
              setTracks((prev) =>
                prev.map((item) =>
                  item.id === track.id ? { ...item, duration: dur } : item
                )
              );
            }
          },
          { once: true }
        );
        return track;
      });

      setTracks((prev) => [...prev, ...newTracks]);
      showToast(
        `${newTracks.length} track${newTracks.length === 1 ? '' : 's'} saved permanently to your PC playlist.`
      );
    },
    [showToast]
  );

  const handleRemoveTrack = useCallback((index: number) => {
    const audio = audioRef.current;
    setTracks((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.url);
        void deleteMediaTrackFromVault(target.id);
      }
      const next = prev.filter((_, idx) => idx !== index);
      void persistMediaTrackOrder(next.map((t) => t.id));
      return next;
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
    setTracks((prev) => {
      const next = reorderItems(prev, fromIndex, toIndex);
      void persistMediaTrackOrder(next.map((t) => t.id));
      return next;
    });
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
    void clearMediaVault();
    setTracks([]);
    setCurrentTrackIndex(-1);
    setIsPlaying(false);
    showToast('Playlist cleared from this PC.');
  }, [showToast]);

  // Save spoken briefing log
  const appendLog = useCallback(
    (title: string, script: string) => {
      const entry = createBriefingLog(title, script);
      setLogs((prev) => [entry, ...prev].slice(0, 12));
      if (cloudUser) {
        void createCloudLog(entry).catch((err) => console.error('Cloud log sync failed:', err));
      }
    },
    [cloudUser]
  );

  const handleReplayScript = useCallback(
    (script: string) => {
      void speakText(script, getSpeakOptions());
      showToast('Speaking briefing aloud…');
    },
    [getSpeakOptions, showToast]
  );

  const handleSpeakAgenda = useCallback(() => {
    if (workspace.status !== 'ready') {
      showToast('Connect Google Calendar & Gmail first to hear your live agenda.');
      return;
    }
    const summary = buildWorkspaceBriefingSummary(workspace.events, workspace.messages);
    const script =
      summary ||
      'Your Google Calendar is clear today and you have no unread inbox messages, Boss.';
    appendLog('Calendar & Gmail briefing', script);
    void speakText(script, getSpeakOptions());
    showToast('Reading your live Calendar & Gmail highlights…');
  }, [workspace, appendLog, getSpeakOptions, showToast]);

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
    setPendingAutoGreetScript(null);
    setRoutineSteps(['in_progress', 'ready', 'ready']);

    const latestWeather = weather.temp === null ? await fetchWeather() : weather;
    if (routineAbortRef.current) return;

    const currentNow = new Date();
    const workspaceData =
      workspace.status === 'ready'
        ? { events: workspace.events, messages: workspace.messages }
        : undefined;
    const [fallbackStep1, step2, step3] = buildMorningScripts(
      latestWeather,
      tasks,
      tracksRef.current,
      currentTrackIndex,
      currentNow,
      workspaceData
    );

    let step1 = fallbackStep1;
    if (settings.apiKey.trim() || serverKeyConfigured) {
      try {
        const aiGreeting = await generateOpenRouterMorningGreeting(
          settings,
          latestWeather,
          tasks,
          formatLiveClock(currentNow, false)
        );
        if (aiGreeting.reply) {
          const wsExtra = workspaceData
            ? buildWorkspaceBriefingSummary(workspaceData.events, workspaceData.messages)
            : '';
          step1 = wsExtra ? `${aiGreeting.reply} ${wsExtra}` : aiGreeting.reply;
        }
      } catch {
        // Keep local natural English greeting seamlessly if OpenRouter is unreachable
      }
    }
    if (routineAbortRef.current) return;

    const voiceOpts = getSpeakOptions();
    await speakText(step1, voiceOpts);
    if (routineAbortRef.current) return;
    setRoutineSteps(['complete', 'in_progress', 'ready']);

    await speakText(step2, voiceOpts);
    if (routineAbortRef.current) return;
    setRoutineSteps(['complete', 'complete', 'in_progress']);

    if (tracksRef.current.length > 0) {
      playTrackAt(currentTrackIndex >= 0 ? currentTrackIndex : 0);
    }
    await speakText(step3, voiceOpts);
    if (routineAbortRef.current) return;

    setRoutineSteps(['complete', 'complete', 'complete']);
    appendLog('Morning briefing', `${step1} ${step2} ${step3}`);
    setRoutineRunning(false);
    showToast('Your briefing is complete, Boss.');
  }, [
    routineRunning,
    weather,
    fetchWeather,
    workspace,
    tasks,
    currentTrackIndex,
    settings,
    serverKeyConfigured,
    getSpeakOptions,
    playTrackAt,
    appendLog,
    showToast,
  ]);

  // Automatic Morning-Only Voice Greeting (Strictly 5:00 AM - 9:00 AM, once per morning)
  const triggerAutoMorningGreet = useCallback(async () => {
    if (autoGreetInFlightRef.current || routineRunning) return;
    const currentNow = new Date();
    const enabled = settings.autoMorningGreet !== false;
    if (!shouldTriggerAutoMorningGreet(currentNow, lastAutoGreetDate, enabled)) {
      return;
    }

    autoGreetInFlightRef.current = true;
    const todayKey = getLocalDateKey(currentNow);
    const spokenAt = formatLiveClock(currentNow, false);
    setLastAutoGreetDate(todayKey);
    setLastAutoGreetTime(spokenAt);

    try {
      const workspaceData =
        workspace.status === 'ready'
          ? { events: workspace.events, messages: workspace.messages }
          : undefined;
      let greetingScript = buildBossMorningGreeting(currentNow, weather, tasks, workspaceData);
      if (settings.apiKey.trim() || serverKeyConfigured) {
        try {
          const aiGreeting = await generateOpenRouterMorningGreeting(
            settings,
            weather,
            tasks,
            spokenAt
          );
          if (aiGreeting.reply) {
            const wsExtra = workspaceData
              ? buildWorkspaceBriefingSummary(workspaceData.events, workspaceData.messages)
              : '';
            greetingScript = wsExtra ? `${aiGreeting.reply} ${wsExtra}` : aiGreeting.reply;
          }
        } catch {
          // Use local natural English greeting seamlessly
        }
      }

      appendLog('Morning auto-greeting', greetingScript);
      const result = await speakTextWithResult(greetingScript, getSpeakOptions(), true);
      if (result.blocked) {
        setPendingAutoGreetScript(greetingScript);
      } else {
        setPendingAutoGreetScript(null);
      }
    } finally {
      autoGreetInFlightRef.current = false;
    }
  }, [
    routineRunning,
    settings,
    lastAutoGreetDate,
    workspace,
    weather,
    tasks,
    serverKeyConfigured,
    getSpeakOptions,
    appendLog,
  ]);

  // Run automatic 5:00 AM - 9:00 AM morning greeting once weather finishes loading (or after brief timeout)
  useEffect(() => {
    const enabled = settings.autoMorningGreet !== false;
    if (!shouldTriggerAutoMorningGreet(liveNow, lastAutoGreetDate, enabled)) {
      return;
    }
    if (weather.loading) {
      const fallbackTimer = window.setTimeout(() => {
        void triggerAutoMorningGreet();
      }, 2400);
      return () => window.clearTimeout(fallbackTimer);
    }
    void triggerAutoMorningGreet();
  }, [liveNow, lastAutoGreetDate, settings.autoMorningGreet, weather.loading, triggerAutoMorningGreet]);

  const handlePlayPendingAutoGreet = useCallback(() => {
    if (!pendingAutoGreetScript) return;
    const script = pendingAutoGreetScript;
    setPendingAutoGreetScript(null);
    void speakText(script, getSpeakOptions());
  }, [pendingAutoGreetScript, getSpeakOptions]);

  // If browser blocked un-gestured startup audio during 5-9 AM, speak immediately on first click/key
  useEffect(() => {
    if (!pendingAutoGreetScript) return;
    const unlock = () => {
      handlePlayPendingAutoGreet();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [pendingAutoGreetScript, handlePlayPendingAutoGreet]);

  const handleToggleAutoMorningGreet = useCallback(
    (enabled: boolean) => {
      setSettings((prev) => ({ ...prev, autoMorningGreet: enabled }));
      if (!enabled) {
        setPendingAutoGreetScript(null);
      }
      showToast(
        enabled
          ? 'Automatic morning greeting enabled for 5:00 AM – 9:00 AM.'
          : 'Automatic morning greeting paused.'
      );
    },
    [showToast]
  );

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
        void speakText(reply, getSpeakOptions());
      }
    },
    [settings, serverKeyConfigured, weather, tasks, appendLog, getSpeakOptions, showToast]
  );

  // Task handlers
  const handleAddTask = useCallback(
    (text: string, category: TaskCategory, dueTime?: string, source: TaskSource = 'manual') => {
      const next = createTask(text, category, dueTime, source);
      setTasks((prev) => [next, ...prev]);
      showToast('Added to your list.');
      if (cloudUser) {
        void createCloudTask({
          id: next.id,
          text: next.text,
          category: next.category,
          dueTime: next.dueTime,
          source: next.source,
          createdAt: next.createdAt,
        }).catch(() => showToast('Saved locally; cloud sync will retry.'));
      }
    },
    [cloudUser, showToast]
  );

  const handleToggleTask = useCallback(
    (id: string) => {
      let nextDone = false;
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          nextDone = !t.done;
          return { ...t, done: nextDone, updatedAt: new Date().toISOString() };
        })
      );
      if (cloudUser) {
        void updateCloudTask(id, { done: nextDone }).catch((err) =>
          console.error('Task toggle sync failed:', err)
        );
      }
    },
    [cloudUser]
  );

  const handleDeleteTask = useCallback(
    (id: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      showToast('Removed from your list.');
      if (cloudUser) {
        void deleteCloudTask(id).catch((err) => console.error('Task delete sync failed:', err));
      }
    },
    [cloudUser, showToast]
  );

  // Timed Alert handlers & scheduler
  const triggerSpokenAlert = useCallback(
    async (labelTime: string) => {
      const latestWeather = weather.temp === null ? await fetchWeather() : weather;
      const summary = buildAlertScript(new Date(), latestWeather, tasks);
      appendLog(`Scheduled alert (${labelTime})`, summary);
      void speakText(summary, getSpeakOptions());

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
    [weather, fetchWeather, tasks, appendLog, getSpeakOptions]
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
        if (cloudUser) {
          void updateCloudAlert(alert.id, { lastRun: dayKey }).catch(() => {});
        }
        void triggerSpokenAlert(alert.time);
      }
    }, 15000);

    return () => window.clearInterval(interval);
  }, [alerts, cloudUser, triggerSpokenAlert]);

  const handleAddAlert = useCallback(
    (time: string) => {
      const result = addUniqueAlert(alerts, time);
      if (!result.added) {
        showToast(`An alert for ${time} is already scheduled.`);
        return;
      }
      const created = result.alerts.find((a) => a.time === time);
      setAlerts(result.alerts);
      showToast(`Daily alert set for ${time}.`);
      if (cloudUser && created) {
        void createCloudAlert(created).catch((err) => console.error('Alert sync failed:', err));
      }
      if ('Notification' in window && Notification.permission === 'default') {
        void Notification.requestPermission();
      }
    },
    [alerts, cloudUser, showToast]
  );

  const handleToggleAlert = useCallback(
    (id: string) => {
      let nextEnabled = true;
      setAlerts((prev) =>
        prev.map((a) => {
          if (a.id !== id) return a;
          nextEnabled = !a.enabled;
          return { ...a, enabled: nextEnabled };
        })
      );
      if (cloudUser) {
        void updateCloudAlert(id, { enabled: nextEnabled }).catch(() => {});
      }
    },
    [cloudUser]
  );

  const handleDeleteAlert = useCallback(
    (id: string) => {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      showToast('Alert removed.');
      if (cloudUser) {
        void deleteCloudAlert(id).catch(() => {});
      }
    },
    [cloudUser, showToast]
  );

  // Settings handlers
  const handleSaveSettings = useCallback(
    (next: JarvisSettings) => {
      const locationChanged =
        next.city !== settings.city ||
        next.customLocation?.label !== settings.customLocation?.label ||
        next.customLocation?.lat !== settings.customLocation?.lat;
      setSettings(next);
      showToast(cloudUser ? 'Settings saved & synced to your account.' : 'Your AI & assistant settings are saved.');
      if (cloudUser) {
        const { apiKey: _unusedKey, ...syncable } = next;
        void saveCloudSettings(syncable).catch((err) => console.error('Settings sync failed:', err));
      }
      if (locationChanged) {
        void fetchWeather(next.city, next.customLocation);
      }
    },
    [cloudUser, settings.city, settings.customLocation, fetchWeather, showToast]
  );

  const handleUpdateVoice = useCallback(
    (
      partial: Partial<
        Pick<JarvisSettings, 'rate' | 'pitch' | 'voiceEngine' | 'studioVoice' | 'wakeWordEnabled'>
      >
    ) => {
      setSettings((prev) => {
        const updated = { ...prev, ...partial };
        if (cloudUser && (partial.rate !== undefined || partial.pitch !== undefined)) {
          if (voiceSyncTimerRef.current !== null) {
            window.clearTimeout(voiceSyncTimerRef.current);
          }
          voiceSyncTimerRef.current = window.setTimeout(() => {
            const { apiKey: _unusedKey, ...syncable } = updated;
            void saveCloudSettings(syncable).catch(() => {});
          }, 500);
        }
        return updated;
      });
    },
    [cloudUser]
  );

  const handleTestVoice = useCallback(() => {
    void speakText(
      'Hi Boss! Jarvis here. Your English voice settings sound clear and ready. Have a serene day ahead!',
      getSpeakOptions()
    );
    showToast(
      (settings.voiceEngine ?? 'studio') === 'studio'
        ? `Playing Studio AI voice (${settings.studioVoice || 'Charon'})…`
        : 'Playing browser voice preview…'
    );
  }, [getSpeakOptions, settings.voiceEngine, settings.studioVoice, showToast]);

  // --- Focus Timer Controls ---
  const handleSelectFocusPreset = useCallback((minutes: number, mode: FocusMode) => {
    focusEndAtRef.current = null;
    setFocusRunning(false);
    setFocusMode(mode);
    setFocusDurationMin(minutes);
    setFocusRemainingSec(minutes * 60);
  }, []);

  const handleToggleFocusRun = useCallback(() => {
    setFocusRunning((prev) => {
      if (prev) {
        focusEndAtRef.current = null;
        return false;
      }
      focusEndAtRef.current = Date.now() + focusRemainingSec * 1000;
      return true;
    });
  }, [focusRemainingSec]);

  const handleResetFocus = useCallback(() => {
    focusEndAtRef.current = null;
    setFocusRunning(false);
    setFocusRemainingSec(focusDurationMin * 60);
  }, [focusDurationMin]);

  const handleStartFocusPreset = useCallback(
    (minutes: number) => {
      const clamped = Math.min(90, Math.max(5, minutes));
      setFocusMode('focus');
      setFocusDurationMin(clamped);
      setFocusRemainingSec(clamped * 60);
      focusEndAtRef.current = Date.now() + clamped * 60 * 1000;
      setFocusRunning(true);
      showToast(`Started ${clamped}-minute deep focus session.`);
    },
    [showToast]
  );

  useEffect(() => {
    if (!focusRunning) return;
    const timer = window.setInterval(() => {
      const endAt = focusEndAtRef.current;
      if (!endAt) return;
      const nextSec = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setFocusRemainingSec(nextSec);

      if (nextSec <= 0) {
        focusEndAtRef.current = null;
        setFocusRunning(false);
        const todayKey = getLocalDateKey(new Date());
        if (focusMode === 'focus') {
          setFocusStats((prev) => ({
            dateKey: todayKey,
            completedSessions:
              prev.dateKey === todayKey ? prev.completedSessions + 1 : 1,
            totalMinutes:
              prev.dateKey === todayKey ? prev.totalMinutes + focusDurationMin : focusDurationMin,
          }));
          void speakText(
            `Nice work, Boss. Your ${focusDurationMin}-minute focus session is complete. Take a short break whenever you are ready.`,
            getSpeakOptions()
          );
          showToast(`Focus session complete (${focusDurationMin}m).`);
        } else {
          void speakText(
            'Break complete, Boss. Ready for your next deep focus session whenever you are.',
            getSpeakOptions()
          );
          showToast('Short break complete.');
        }
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [focusRunning, focusMode, focusDurationMin, getSpeakOptions, showToast]);

  // --- Night-Before Review Controls ---
  const handleSetTomorrowPriority = useCallback(
    (text: string, existingTaskId?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (existingTaskId) {
        setTasks((prev) => {
          const target = prev.find((t) => t.id === existingTaskId);
          if (!target) return prev;
          const promoted: JarvisTask = {
            ...target,
            category: 'next_move',
            done: false,
            updatedAt: new Date().toISOString(),
          };
          return [promoted, ...prev.filter((t) => t.id !== existingTaskId)];
        });
        return;
      }
      handleAddTask(trimmed, 'next_move', undefined, 'manual');
    },
    [handleAddTask]
  );

  const handleCompleteNightReview = useCallback(
    (priorityTaskId: string | null) => {
      const todayKey = getLocalDateKey(new Date());
      setNightReview({
        lastCompletedDate: todayKey,
        tomorrowPriorityId: priorityTaskId,
        completedAt: new Date().toISOString(),
      });
      showToast('Night-before review saved — tomorrow morning is all set.');
      void speakText(
        'Tomorrow is all set, Boss. Rest well, and I will greet you in the morning between 5 and 9 AM.',
        getSpeakOptions()
      );
    },
    [getSpeakOptions, showToast]
  );

  // --- MCP Plugins & Sync Queue Handlers ---
  const handleAddMcpPlugin = useCallback(
    async (input: {
      name: string;
      provider: McpProvider;
      serverUrl: string;
      authHeaderName: string;
      authToken: string;
      toolName: string;
      autoQueueMoves: boolean;
    }) => {
      if (cloudUser) {
        const { plugin } = await createCloudMcpPlugin(input);
        setMcpPlugins((prev) => [plugin, ...prev]);
        showToast(`${plugin.name} added to your MCP plugins.`);
        return;
      }

      const localPlugin: McpPlugin = {
        id: crypto.randomUUID(),
        name: input.name,
        provider: input.provider,
        serverUrl: input.serverUrl,
        authHeaderName: input.authHeaderName || 'Authorization',
        hasAuthToken: Boolean(input.authToken),
        authTokenHint: input.authToken ? `••••${input.authToken.slice(-4)}` : '',
        toolName: input.toolName,
        autoQueueMoves: input.autoQueueMoves,
        enabled: true,
        discoveredTools: [],
        lastSyncedAt: null,
        lastStatus: 'idle',
        lastError: '',
        createdAt: new Date().toISOString(),
      };
      setMcpPlugins((prev) => [localPlugin, ...prev]);
      showToast(`${localPlugin.name} saved locally — sign in with Google to run server-side MCP sync.`);
    },
    [cloudUser, showToast]
  );

  const handleTestMcpPlugin = useCallback(
    async (id: string) => {
      if (!cloudUser) {
        showToast('Sign in with Google to test remote MCP servers securely from the backend.');
        return;
      }
      try {
        const result = await testCloudMcpPlugin(id);
        setMcpPlugins((prev) => prev.map((p) => (p.id === id ? result.plugin : p)));
        showToast(
          `Connected to ${result.serverName} (${result.tools.length} tool${result.tools.length === 1 ? '' : 's'} discovered).`
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'MCP connection test failed.';
        setMcpPlugins((prev) =>
          prev.map((p) => (p.id === id ? { ...p, lastStatus: 'error', lastError: message } : p))
        );
        showToast(message);
      }
    },
    [cloudUser, showToast]
  );

  const handleSyncMcpPlugin = useCallback(
    async (id: string) => {
      if (!cloudUser) {
        showToast('Sign in with Google to sync remote MCP servers.');
        return;
      }
      try {
        const res = await syncCloudMcpPlugin(id);
        setMcpPlugins((prev) => prev.map((p) => (p.id === id ? res.plugin : p)));
        if (res.items.length > 0) {
          setMcpSyncItems((prev) => [...res.items, ...prev]);
        }
        if (res.tasks.length > 0) {
          setTasks((prev) => [...res.tasks, ...prev]);
        }
        showToast(
          res.items.length > 0
            ? `Pulled ${res.items.length} item${res.items.length === 1 ? '' : 's'} from ${res.plugin.name}.`
            : `${res.plugin.name} is already up to date.`
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'MCP sync failed.';
        setMcpPlugins((prev) =>
          prev.map((p) => (p.id === id ? { ...p, lastStatus: 'error', lastError: message } : p))
        );
        showToast(message);
      }
    },
    [cloudUser, showToast]
  );

  const handleSyncAllPlugins = useCallback(async () => {
    const enabled = mcpPlugins.filter((p) => p.enabled);
    if (enabled.length === 0) {
      if (cloudUser) {
        await handleSyncNow();
      } else {
        showToast('Add an MCP plugin in Settings or click Preview sample sync to pull items.');
      }
      return;
    }
    if (!cloudUser) {
      showToast('Sign in with Google to run server-side MCP plugin sync.');
      return;
    }
    setSyncingMcp(true);
    let totalPulled = 0;
    try {
      for (const plugin of enabled) {
        try {
          const res = await syncCloudMcpPlugin(plugin.id);
          totalPulled += res.items.length;
          setMcpPlugins((prev) => prev.map((p) => (p.id === plugin.id ? res.plugin : p)));
          if (res.items.length > 0) {
            setMcpSyncItems((prev) => [...res.items, ...prev]);
          }
          if (res.tasks.length > 0) {
            setTasks((prev) => [...res.tasks, ...prev]);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Sync failed.';
          setMcpPlugins((prev) =>
            prev.map((p) => (p.id === plugin.id ? { ...p, lastStatus: 'error', lastError: msg } : p))
          );
        }
      }
      showToast(
        totalPulled > 0
          ? `Synced ${totalPulled} new Claude/ChatGPT item${totalPulled === 1 ? '' : 's'}.`
          : 'All connected MCP plugins checked — queue is up to date.'
      );
    } finally {
      setSyncingMcp(false);
    }
  }, [mcpPlugins, cloudUser, handleSyncNow, showToast]);

  const handleToggleMcpPlugin = useCallback(
    async (id: string, enabled: boolean) => {
      setMcpPlugins((prev) => prev.map((p) => (p.id === id ? { ...p, enabled } : p)));
      if (cloudUser) {
        await updateCloudMcpPlugin(id, { enabled }).catch(() => {});
      }
    },
    [cloudUser]
  );

  const handleDeleteMcpPlugin = useCallback(
    async (id: string) => {
      setMcpPlugins((prev) => prev.filter((p) => p.id !== id));
      showToast('MCP plugin removed.');
      if (cloudUser) {
        await deleteCloudMcpPlugin(id).catch(() => {});
      }
    },
    [cloudUser, showToast]
  );

  const handleImportMcpPayload = useCallback(
    async (provider: McpProvider, rawPayload: string, autoQueue: boolean) => {
      if (cloudUser) {
        const res = await importCloudMcpPayload({
          provider,
          payload: rawPayload,
          autoQueueMoves: autoQueue,
        });
        if (res.items.length > 0) {
          setMcpSyncItems((prev) => [...res.items, ...prev]);
        }
        if (res.tasks.length > 0) {
          setTasks((prev) => [...res.tasks, ...prev]);
        }
        showToast(
          res.items.length > 0
            ? `Imported ${res.items.length} item${res.items.length === 1 ? '' : 's'} into your MCP feed.`
            : 'Those items were already in your MCP feed.'
        );
        return;
      }

      const parsed = extractMcpSyncItemsFromPayload(rawPayload, provider);
      if (parsed.length === 0) {
        throw new Error('Could not extract any chats, updates, or next moves from that input.');
      }

      const nowIso = new Date().toISOString();
      const newItems: McpSyncItem[] = [];
      const newTasks: JarvisTask[] = [];
      for (const entry of parsed) {
        const syncId = crypto.randomUUID();
        let queuedTaskId: string | null = null;
        if (autoQueue && entry.suggestedMove) {
          const src: TaskSource =
            entry.provider === 'claude' || entry.provider === 'chatgpt' ? entry.provider : 'manual';
          const task = createTask(entry.suggestedMove, 'next_move', undefined, src);
          task.mcpSyncItemId = syncId;
          queuedTaskId = task.id;
          newTasks.push(task);
        }
        newItems.push({
          id: syncId,
          pluginId: null,
          provider: entry.provider,
          itemType: entry.itemType,
          title: entry.title,
          summary: entry.summary,
          suggestedMove: entry.suggestedMove,
          externalId: entry.externalId,
          queuedTaskId,
          syncedAt: nowIso,
        });
      }

      setMcpSyncItems((prev) => [...newItems, ...prev]);
      if (newTasks.length > 0) {
        setTasks((prev) => [...newTasks, ...prev]);
      }
      showToast(`Imported ${newItems.length} item${newItems.length === 1 ? '' : 's'} into your MCP feed.`);
    },
    [cloudUser, showToast]
  );

  const handleLoadSampleMcpSync = useCallback(async () => {
    const samples = getSampleMcpSyncItems();
    if (cloudUser) {
      const res = await importCloudMcpPayload({
        provider: 'claude',
        payload: { items: samples },
        autoQueueMoves: false,
      });
      if (res.items.length > 0) {
        setMcpSyncItems((prev) => [...res.items, ...prev]);
        showToast(`Loaded ${res.items.length} Claude & ChatGPT sample items.`);
      } else {
        showToast('Sample Claude & ChatGPT feed is already loaded.');
      }
      return;
    }

    const existingExtIds = new Set(mcpSyncItems.map((i) => i.externalId));
    const toAdd = samples.filter((s) => !existingExtIds.has(s.externalId));
    if (toAdd.length === 0) {
      showToast('Sample Claude & ChatGPT feed is already loaded.');
      return;
    }
    const nowIso = new Date().toISOString();
    const mapped: McpSyncItem[] = toAdd.map((s) => ({
      id: crypto.randomUUID(),
      pluginId: null,
      provider: s.provider,
      itemType: s.itemType,
      title: s.title,
      summary: s.summary,
      suggestedMove: s.suggestedMove,
      externalId: s.externalId,
      queuedTaskId: null,
      syncedAt: nowIso,
    }));
    setMcpSyncItems((prev) => [...mapped, ...prev]);
    showToast(`Loaded ${mapped.length} Claude & ChatGPT items into your sync feed.`);
  }, [cloudUser, mcpSyncItems, showToast]);

  const handleQueueMcpItem = useCallback(
    async (itemId: string) => {
      if (cloudUser) {
        try {
          const res = await queueCloudMcpItem(itemId);
          setMcpSyncItems((prev) => prev.map((i) => (i.id === itemId ? res.item : i)));
          if (!res.alreadyQueued) {
            setTasks((prev) => [res.task, ...prev]);
          }
          showToast('Added next move to your synced AI Next Moves queue.');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Could not queue move right now.');
        }
        return;
      }

      const target = mcpSyncItems.find((i) => i.id === itemId);
      if (!target || target.queuedTaskId) return;
      const moveText = (target.suggestedMove || target.title).trim().slice(0, 140);
      const source: TaskSource =
        target.provider === 'claude' || target.provider === 'chatgpt' ? target.provider : 'manual';
      const task = createTask(moveText, 'next_move', undefined, source);
      task.mcpSyncItemId = target.id;
      setTasks((prev) => [task, ...prev]);
      setMcpSyncItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, queuedTaskId: task.id } : i))
      );
      showToast('Queued into AI Next Moves.');
    },
    [cloudUser, mcpSyncItems, showToast]
  );

  const handleDeleteMcpItem = useCallback(
    async (itemId: string) => {
      setMcpSyncItems((prev) => prev.filter((i) => i.id !== itemId));
      if (cloudUser) {
        await deleteCloudMcpItem(itemId).catch(() => {});
      }
    },
    [cloudUser]
  );

  const handleRotateMcpToken = useCallback(async (): Promise<string | null> => {
    if (!cloudUser) {
      showToast('Sign in with Google first to generate a personal MCP server token.');
      return null;
    }
    try {
      const res = await rotateCloudMcpToken();
      setCloudUser(res.user);
      showToast('Generated new personal MCP server token.');
      return res.token;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not generate MCP token.');
      return null;
    }
  }, [cloudUser, showToast]);

  const handleSelectView = useCallback((view: JarvisView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // --- "Hey Jarvis" Voice Command Router ---
  const executeVoiceIntent = useCallback(
    (intent: VoiceCommandIntent) => {
      switch (intent.type) {
        case 'stop_voice':
          handleStopRoutine();
          return;
        case 'run_briefing':
          setActiveView('briefing');
          void handleRunRoutine();
          return;
        case 'read_agenda':
          setActiveView('briefing');
          handleSpeakAgenda();
          return;
        case 'play_music':
          if (tracksRef.current.length === 0) {
            setActiveView('playlist');
            showToast('Your wake-up playlist is empty — drop MP3s in Playlist.');
            void speakText('Your wake-up playlist is empty right now, Boss.', getSpeakOptions());
          } else {
            if (!isPlaying) handleTogglePlay();
            showToast('Playing your wake-up playlist.');
          }
          return;
        case 'pause_music':
          if (isPlaying) {
            handleTogglePlay();
            showToast('Paused wake-up playlist.');
          }
          return;
        case 'next_track':
          handleNextTrack();
          showToast('Skipped to next track.');
          return;
        case 'prev_track':
          handlePrevTrack();
          showToast('Playing previous track.');
          return;
        case 'start_focus':
          setActiveView('briefing');
          handleStartFocusPreset(intent.durationMin);
          void speakText(
            `Starting a ${intent.durationMin}-minute focus session now, Boss.`,
            getSpeakOptions()
          );
          return;
        case 'pause_focus':
          if (focusRunning) handleToggleFocusRun();
          showToast('Focus timer paused.');
          return;
        case 'reset_focus':
          handleResetFocus();
          showToast('Focus timer reset.');
          return;
        case 'open_night_review':
          setNightReviewOpen(true);
          return;
        case 'navigate':
          handleSelectView(intent.view);
          showToast(`Opened ${intent.view}.`);
          return;
        case 'add_task':
          handleAddTask(intent.text, intent.category, undefined, 'manual');
          void speakText(
            `Added "${intent.text}" to your ${intent.category === 'next_move' ? 'next moves' : 'list'}, Boss.`,
            getSpeakOptions()
          );
          return;
        case 'ask_jarvis':
          setActiveView('briefing');
          void handleAskJarvis(intent.question);
          return;
      }
    },
    [
      handleStopRoutine,
      handleRunRoutine,
      handleSpeakAgenda,
      isPlaying,
      handleTogglePlay,
      handleNextTrack,
      handlePrevTrack,
      handleStartFocusPreset,
      focusRunning,
      handleToggleFocusRun,
      handleResetFocus,
      handleSelectView,
      handleAddTask,
      handleAskJarvis,
      getSpeakOptions,
      showToast,
    ]
  );

  const handleToggleWakeWord = useCallback(
    (enabled: boolean) => {
      handleUpdateVoice({ wakeWordEnabled: enabled });
      showToast(
        enabled
          ? 'Always listening for "Hey Jarvis" — speak anytime.'
          : '"Hey Jarvis" listening paused.'
      );
    },
    [handleUpdateVoice, showToast]
  );

  const wakeWord = useWakeWord({
    enabled: Boolean(settings.wakeWordEnabled),
    onCommand: (intent) => executeVoiceIntent(intent),
    onToggleEnabled: handleToggleWakeWord,
  });

  const handleManualVoiceCommand = useCallback(
    (transcript: string) => {
      const intent = parseVoiceCommand(transcript, { requireWakeWord: false });
      if (intent) {
        executeVoiceIntent(intent);
      }
    },
    [executeVoiceIntent]
  );

  // Derived date & identity values
  const formattedDate = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(liveNow);
  const formattedTopClock = formatLiveClock(liveNow, false);
  const dayNumber = String(liveNow.getDate()).padStart(2, '0');
  const todayDateKey = getLocalDateKey(liveNow);
  const nightReviewDoneToday = nightReview.lastCompletedDate === todayDateKey;
  const openTaskCount = getOpenTasks(tasks).length;
  const firstNextMove = getFirstOpenNextMove(tasks);
  const userFirstName =
    cloudUser?.displayName?.trim().split(/\s+/)[0] ||
    cloudUser?.email?.split('@')[0] ||
    'Anji';

  const handleScrollToWorkspace = useCallback(() => {
    const el = document.getElementById('command-center');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  return (
    <div className="relative min-h-screen bg-transparent text-[#0f172a]">
      {/* Single Persistent Fixed Full-Site Animated Video Backdrop */}
      <div
        aria-hidden="true"
        data-testid="global-video-backdrop"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[hsl(201,100%,13%)]"
      >
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          src="https://designerstephen.github.io/public-assets/videos/serene-art-hero.mp4"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-white/62 via-white/40 to-white/68" />
        <div className="absolute inset-0 bg-[#0f172a]/[0.05]" />
      </div>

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

      {/* Foreground App Shell Floating Above the Continuous Live Video */}
      <div className="relative z-10 flex min-h-screen flex-col">
        {/* Persistent 3-Column Sticky Frosted Navigation Bar */}
        <EditorialNav
          activeView={activeView}
          onSelectView={handleSelectView}
          routineRunning={routineRunning}
          onPrimaryAction={() => void handleRunRoutine()}
          onStopRoutine={handleStopRoutine}
        />

        {/* Smooth Fade-and-Rise View Transitions While Video Plays Uninterrupted */}
        <div key={activeView} className="animate-view-rise flex flex-1 flex-col">
          {activeView === 'briefing' && (
            <EditorialHero
              now={liveNow}
              weather={weather}
              routineRunning={routineRunning}
              onRunRoutine={() => void handleRunRoutine()}
              onStopRoutine={handleStopRoutine}
              autoplayBlockedPending={Boolean(pendingAutoGreetScript)}
              onPlayPendingAutoGreet={handlePlayPendingAutoGreet}
              onScrollToWorkspace={handleScrollToWorkspace}
            />
          )}

          {/* Editorial Frosted Glass Workspace Content */}
          <main className="mx-auto flex w-full max-w-[1280px] min-w-0 flex-1 flex-col px-6 pt-10 pb-24 sm:px-8 sm:pt-14">
            <div className="flex-1">
              {activeView === 'briefing' && (
                <TodayBriefingView
                  now={liveNow}
                  dayNumber={dayNumber}
                  weather={weather}
                  onRefreshWeather={() => {
                    void fetchWeather();
                    showToast('Refreshing your local forecast…');
                  }}
                  firstNextMove={firstNextMove}
                  openTaskCount={openTaskCount}
                  trackCount={tracks.length}
                  isPlayingMusic={isPlaying}
                  onNavigate={handleSelectView}
                  routineRunning={routineRunning}
                  routineSteps={routineSteps}
                  onRunRoutine={() => void handleRunRoutine()}
                  onStopRoutine={handleStopRoutine}
                  autoMorningGreet={settings.autoMorningGreet !== false}
                  onToggleAutoMorningGreet={handleToggleAutoMorningGreet}
                  lastAutoGreetDate={lastAutoGreetDate}
                  lastAutoGreetTime={lastAutoGreetTime}
                  autoplayBlockedPending={Boolean(pendingAutoGreetScript)}
                  onPlayPendingAutoGreet={handlePlayPendingAutoGreet}
                  logs={logs}
                  onReplayScript={handleReplayScript}
                  onAskJarvis={handleAskJarvis}
                  askAnswer={askAnswer}
                  askLoading={askLoading}
                  openRouterConnected={Boolean(settings.apiKey.trim()) || serverKeyConfigured}
                  activeModel={settings.model}
                  userName={userFirstName}
                  isSignedIn={Boolean(cloudUser)}
                  workspace={workspace}
                  authLoading={authLoading}
                  onConnectGoogle={() => void handleSignIn()}
                  onRefreshWorkspace={() => void refreshWorkspace()}
                  onSpeakAgenda={handleSpeakAgenda}
                  focusMode={focusMode}
                  focusDurationMin={focusDurationMin}
                  focusRemainingSec={focusRemainingSec}
                  focusRunning={focusRunning}
                  focusStats={focusStats}
                  nightReviewDoneToday={nightReviewDoneToday}
                  onSelectFocusPreset={handleSelectFocusPreset}
                  onToggleFocusRun={handleToggleFocusRun}
                  onResetFocus={handleResetFocus}
                  onOpenNightReview={() => setNightReviewOpen(true)}
                />
              )}

              {activeView === 'tasks' && (
                <TasksView
                  tasks={tasks}
                  isSignedIn={Boolean(cloudUser)}
                  mcpPlugins={mcpPlugins}
                  mcpSyncItems={mcpSyncItems}
                  syncingMcp={syncingMcp}
                  onAddTask={handleAddTask}
                  onToggleTask={handleToggleTask}
                  onDeleteTask={handleDeleteTask}
                  onSyncAllPlugins={handleSyncAllPlugins}
                  onImportMcpPayload={handleImportMcpPayload}
                  onLoadSampleMcpSync={handleLoadSampleMcpSync}
                  onQueueMcpItem={handleQueueMcpItem}
                  onDeleteMcpItem={handleDeleteMcpItem}
                  onOpenMcpSettings={() => handleSelectView('settings')}
                  onSignIn={() => void handleSignIn()}
                  onOpenNightReview={() => setNightReviewOpen(true)}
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
                  cloudUser={cloudUser}
                  authLoading={authLoading}
                  syncingCloud={syncingCloud}
                  mcpPlugins={mcpPlugins}
                  onSignIn={() => void handleSignIn()}
                  onSignOut={() => void handleSignOut()}
                  onSyncNow={handleSyncNow}
                  onSaveSettings={handleSaveSettings}
                  onUpdateVoice={handleUpdateVoice}
                  onTestVoice={handleTestVoice}
                  studioVoiceAvailable={studioVoiceAvailable}
                  wakeWordSupported={wakeWord.supported}
                  onAddMcpPlugin={handleAddMcpPlugin}
                  onTestMcpPlugin={handleTestMcpPlugin}
                  onSyncMcpPlugin={handleSyncMcpPlugin}
                  onToggleMcpPlugin={handleToggleMcpPlugin}
                  onDeleteMcpPlugin={handleDeleteMcpPlugin}
                  onRotateMcpToken={handleRotateMcpToken}
                  onNotify={showToast}
                />
              )}
            </div>

            {/* Quiet Translucent Editorial Footer */}
            <footer className="mt-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/75 bg-white/55 px-5 py-4 font-body text-[12.5px] text-[hsl(215,25%,32%)] backdrop-blur-md">
              <span>
                Jarvis® · {formattedDate} · {formattedTopClock}
                {!isOnline ? ' · Offline' : ''}
              </span>
              <div className="flex items-center gap-5">
                {cloudUser ? (
                  <button
                    type="button"
                    onClick={() => handleSelectView('settings')}
                    className="bg-transparent p-0 font-medium text-[#0f172a] underline-offset-4 hover:underline"
                  >
                    {syncingCloud ? 'Syncing account…' : `Synced as ${userFirstName}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void handleSignIn()}
                    className="bg-transparent p-0 font-medium text-[#0f172a] underline-offset-4 hover:underline disabled:opacity-50"
                  >
                    {authLoading ? 'Signing in…' : 'Sign in with Google to sync'}
                  </button>
                )}
              </div>
            </footer>
          </main>
        </div>
      </div>

      {/* Hands-Free "Hey Jarvis" Floating Controller */}
      <FloatingVoiceController
        enabled={Boolean(settings.wakeWordEnabled)}
        supported={wakeWord.supported}
        status={wakeWord.status}
        interimTranscript={wakeWord.interimTranscript}
        lastHeard={wakeWord.lastHeard}
        errorMessage={wakeWord.errorMessage}
        onToggleEnabled={handleToggleWakeWord}
        onManualVoiceCommand={handleManualVoiceCommand}
      />

      {/* 3-Step Night-Before Review Modal */}
      <NightReviewModal
        open={nightReviewOpen}
        tasks={tasks}
        trackCount={tracks.length}
        autoMorningGreet={settings.autoMorningGreet !== false}
        onClose={() => setNightReviewOpen(false)}
        onToggleTask={handleToggleTask}
        onSetTomorrowPriority={handleSetTomorrowPriority}
        onToggleAutoMorningGreet={handleToggleAutoMorningGreet}
        onCompleteReview={handleCompleteNightReview}
      />

      {/* Toast Notification */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-5 left-6 z-50 max-w-[calc(100vw-11rem)] rounded-full border border-[#0f172a]/10 bg-[#0f172a] px-5 py-2.5 font-body text-[13px] font-medium text-white shadow-lg transition-all duration-200 ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
      >
        {toast ?? ''}
      </div>
    </div>
  );
}
