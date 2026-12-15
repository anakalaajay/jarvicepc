import type {
  AudioTrack,
  BriefingLog,
  JarvisSettings,
  JarvisTask,
  TaskCategory,
  TaskSource,
  TimedAlert,
  WeatherCityKey,
  WeatherIconKind,
  WeatherState,
} from '../types/jarvis';

export const STORAGE_KEYS = {
  tasks: 'jarvis.tasks.v1',
  logs: 'jarvis.logs.v1',
  settings: 'jarvis.settings.v1',
  alerts: 'jarvis.alerts.v1',
} as const;

export const DEFAULT_SETTINGS: JarvisSettings = {
  apiKey: '',
  model: 'google/gemma-4-31b-it:free',
  rate: 1,
  pitch: 1,
  city: 'guntur',
};

export interface OpenRouterModelOption {
  value: string;
  label: string;
}

export const OPENROUTER_MODELS: OpenRouterModelOption[] = [
  { value: 'google/gemma-4-31b-it:free', label: 'Google Gemma 4 31B · Free' },
  { value: 'google/gemma-4-26b-a4b-it:free', label: 'Google Gemma 4 26B A4B · Free' },
  { value: 'meta/muse-ember-1.1:free', label: 'Meta Muse Ember 1.1 · Free' },
  { value: 'openrouter/free', label: 'OpenRouter Free · automatic fallback' },
];

export const CITY_COORDS: Record<Exclude<WeatherCityKey, 'auto'>, { lat: number; lon: number; label: string }> = {
  guntur: { lat: 16.3067, lon: 80.4365, label: 'Guntur, India' },
  hyderabad: { lat: 17.385, lon: 78.4867, label: 'Hyderabad, India' },
};

const WEATHER_MAP: Record<number, { description: string; iconKind: WeatherIconKind }> = {
  0: { description: 'Clear skies', iconKind: 'sun' },
  1: { description: 'Mostly clear', iconKind: 'partly' },
  2: { description: 'Partly cloudy', iconKind: 'partly' },
  3: { description: 'Cloudy skies', iconKind: 'cloud' },
  45: { description: 'Misty', iconKind: 'cloud' },
  48: { description: 'Misty', iconKind: 'cloud' },
  51: { description: 'Light drizzle', iconKind: 'rain' },
  53: { description: 'Drizzle', iconKind: 'rain' },
  55: { description: 'Heavy drizzle', iconKind: 'rain' },
  61: { description: 'Light rain', iconKind: 'rain' },
  63: { description: 'Rain', iconKind: 'rain' },
  65: { description: 'Heavy rain', iconKind: 'rain' },
  71: { description: 'Light snow', iconKind: 'snow' },
  80: { description: 'Scattered showers', iconKind: 'rain' },
  81: { description: 'Rain showers', iconKind: 'rain' },
  95: { description: 'Thunderstorms', iconKind: 'storm' },
};

export function getWeatherInfo(code: number | null | undefined): {
  description: string;
  iconKind: WeatherIconKind;
} {
  if (typeof code === 'number' && WEATHER_MAP[code]) {
    return WEATHER_MAP[code];
  }
  return { description: 'A changing sky', iconKind: 'cloud' };
}

export function createTask(
  text: string,
  category: TaskCategory,
  dueTime?: string,
  source: TaskSource = 'manual'
): JarvisTask {
  const now = new Date().toISOString();
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  return {
    id,
    text: text.trim(),
    category,
    dueTime: dueTime?.trim() || undefined,
    done: false,
    createdAt: now,
    updatedAt: now,
    source,
  };
}

export function getOpenTasks(tasks: JarvisTask[]): JarvisTask[] {
  return tasks.filter((t) => !t.done);
}

export function getNightBeforeTasks(tasks: JarvisTask[]): JarvisTask[] {
  return tasks.filter((t) => t.category === 'todo' || t.category === 'morning_briefing');
}

export function getNextMoveTasks(tasks: JarvisTask[]): JarvisTask[] {
  return tasks.filter((t) => t.category === 'next_move');
}

export function getFirstOpenNextMove(tasks: JarvisTask[]): JarvisTask | undefined {
  return tasks.find((t) => t.category === 'next_move' && !t.done);
}

export function formatDueTime(dueTime?: string, createdAt?: string): string {
  if (dueTime && /^\d{2}:\d{2}$/.test(dueTime)) {
    const [hStr, mStr] = dueTime.split(':');
    const hours = Number(hStr);
    const minutes = Number(mStr);
    const period = hours >= 12 ? 'PM' : 'AM';
    const hour12 = hours % 12 === 0 ? 12 : hours % 12;
    return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`;
  }
  if (createdAt) {
    const date = new Date(createdAt);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(date);
    }
  }
  return 'Anytime';
}

export function buildPendingTasksScript(tasks: JarvisTask[]): string {
  const pending = getOpenTasks(tasks);
  if (pending.length === 0) {
    return 'Anji, pending to-dos or next moves emi levu. Chill ga start cheyyi and pick what matters most today.';
  }
  const itemsText = pending
    .map((task, index) => {
      const label =
        task.category === 'next_move'
          ? 'Next move'
          : task.category === 'morning_briefing'
            ? 'Morning briefing item'
            : 'To-do';
      return `${index + 1}. ${label}: ${task.text}.`;
    })
    .join(' ');
  return `Ippudu nee pending list lo ${pending.length} item${pending.length === 1 ? '' : 's'} unnayi. ${itemsText}`;
}

export function buildMorningScripts(
  weather: Pick<WeatherState, 'temp' | 'description' | 'place'>,
  tasks: JarvisTask[],
  tracks: Pick<AudioTrack, 'name'>[],
  currentTrackIndex: number
): [string, string, string] {
  const weatherLine =
    weather.temp === null
      ? 'Local weather ippudu fetch avvaledu, kani bayata smooth ga untundi.'
      : `${weather.place} lo ippudu ${weather.temp} degrees undi, ${weather.description.toLowerCase()}.`;

  const step1 = `Good morning, Anji! Ela unnav? ${weatherLine} Fresh ga start cheddam, ready na?`;
  const step2 = buildPendingTasksScript(tasks);

  const activeTrack =
    tracks.length > 0 ? tracks[currentTrackIndex >= 0 && currentTrackIndex < tracks.length ? currentTrackIndex : 0] : null;
  const step3 = activeTrack
    ? `Nee wake-up playlist start chestunna with ${activeTrack.name}. Have an awesome morning, Anji!`
    : 'Nee wake-up playlist ready ga undi. Playlist tab lo konni favorite MP3s add cheste next time play chesta, Anji.';

  return [step1, step2, step3];
}

export function buildAlertScript(
  now: Date,
  weather: Pick<WeatherState, 'temp' | 'description' | 'place'>,
  tasks: JarvisTask[]
): string {
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const weatherPart =
    weather.temp === null
      ? 'Local weather update ippudu available ledu.'
      : `${weather.place} lo ippudu ${weather.temp} degrees, ${weather.description.toLowerCase()}.`;
  return `${greeting}, Anji! Idi nee scheduled Jarvis update. ${weatherPart} ${buildPendingTasksScript(tasks)}`;
}

export function buildOfflineReply(
  question: string,
  weather: Pick<WeatherState, 'temp' | 'description' | 'place'>,
  tasks: JarvisTask[]
): string {
  const open = getOpenTasks(tasks);
  const weatherNote =
    weather.temp !== null ? `${weather.place} lo ${weather.temp} degrees (${weather.description.toLowerCase()}). ` : '';
  const taskNote =
    open.length > 0
      ? `Neeku ${open.length} open item${open.length === 1 ? '' : 's'} unnayi — mundu "${open[0].text}" tho start cheyyi. `
      : 'Open tasks emi levu, so oka clear priority pick chesuko. ';
  const qHint = question.trim() ? `Nee question "${question.trim()}" kosam: ` : '';
  return `Hey Anji! ${qHint}${weatherNote}${taskNote}Settings lo OpenRouter API key add cheste full AI answers kuda ista!`;
}

export function createBriefingLog(title: string, script: string, now: Date = new Date()): BriefingLog {
  const cleanScript = script.trim();
  const preview = cleanScript.length > 96 ? `${cleanScript.slice(0, 96)}…` : cleanScript;
  return {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    time: new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(now),
    preview,
    script: cleanScript,
    createdAt: now.toISOString(),
  };
}

export function reorderItems<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 'Audio track';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function addUniqueAlert(
  alerts: TimedAlert[],
  time: string,
  label?: string
): { alerts: TimedAlert[]; added: boolean } {
  const normalized = time.trim();
  if (!/^\d{2}:\d{2}$/.test(normalized)) {
    return { alerts, added: false };
  }
  if (alerts.some((a) => a.time === normalized)) {
    return { alerts, added: false };
  }
  const nextAlert: TimedAlert = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    time: normalized,
    label: label?.trim() || 'Weather + task briefing',
    enabled: true,
    lastRun: '',
  };
  const next = [...alerts, nextAlert].sort((a, b) => a.time.localeCompare(b.time));
  return { alerts: next, added: true };
}

export function findDueAlerts(alerts: TimedAlert[], now: Date): TimedAlert[] {
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const day = now.toDateString();
  return alerts.filter((a) => a.enabled && a.time === clock && a.lastRun !== day);
}

export function generateBatScript(appUrl: string): string {
  const safeUrl = (appUrl || 'http://localhost:3000').replace(/["\r\n]/g, '');
  return [
    '@echo off',
    'REM Jarvis PC Windows 11 Startup Helper',
    'REM Place this file inside: %APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup',
    `set "JARVIS_URL=${safeUrl}"`,
    'start "Jarvis PC" "%JARVIS_URL%"',
    '',
  ].join('\r\n');
}

export function generatePs1Script(appUrl: string): string {
  const safeUrl = (appUrl || 'http://localhost:3000').replace(/["`\r\n$]/g, '');
  return [
    '# Jarvis PC Windows 11 Startup Helper',
    '# Place a shortcut to this script in: "$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Startup"',
    `$JarvisUrl = "${safeUrl}"`,
    'Start-Process $JarvisUrl',
    '',
  ].join('\r\n');
}

export interface SimpleChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function buildOpenRouterFallbackChain(preferredModel: string): string[] {
  const candidates = [
    preferredModel.trim(),
    'google/gemma-4-26b-a4b-it:free',
    'meta/muse-ember-1.1:free',
    'openrouter/free',
  ];
  const unique: string[] = [];
  for (const id of candidates) {
    if (id && !unique.includes(id)) {
      unique.push(id);
    }
  }
  return unique;
}

export function mergeSystemIntoUserMessages(messages: SimpleChatMessage[]): SimpleChatMessage[] {
  const systemParts: string[] = [];
  const rest: SimpleChatMessage[] = [];
  for (const m of messages) {
    if (m.role === 'system') {
      systemParts.push(m.content.trim());
    } else {
      rest.push({ ...m });
    }
  }
  if (systemParts.length === 0) return rest;
  const prefix = `Instructions: ${systemParts.join(' ')}\n\n`;
  if (rest.length > 0 && rest[0].role === 'user') {
    rest[0] = { role: 'user', content: `${prefix}${rest[0].content}` };
    return rest;
  }
  return [{ role: 'user', content: prefix.trim() }, ...rest];
}

export function extractOpenRouterReply(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const message = (choices[0] as { message?: { content?: unknown } })?.message;
  if (!message) return '';

  let raw = '';
  if (typeof message.content === 'string') {
    raw = message.content;
  } else if (Array.isArray(message.content)) {
    raw = message.content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text;
        }
        return '';
      })
      .join(' ');
  }

  // Remove any inline <think>...</think> blocks emitted by reasoning models
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  return cleaned;
}

export function formatOpenRouterError(status: number, rawMessage?: string): string {
  const detail = (rawMessage || '').trim();
  if (status === 401) {
    return 'Invalid OpenRouter API key (401). Please double-check your key in Settings.';
  }
  if (status === 402) {
    return 'OpenRouter account has insufficient credits (402). Try a :free model or check billing.';
  }
  if (/data policy|privacy|publication/i.test(detail)) {
    return 'OpenRouter blocked free models due to privacy settings. Enable "Free model publication" at openrouter.ai/settings/privacy.';
  }
  if (status === 429) {
    return 'Free model is temporarily rate-limited (429). Please wait a few seconds and try again.';
  }
  if (detail) {
    return `OpenRouter error (${status}): ${detail}`;
  }
  return `OpenRouter returned HTTP ${status}.`;
}

