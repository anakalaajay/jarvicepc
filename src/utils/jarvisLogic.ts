import type {
  AudioTrack,
  BriefingLog,
  CalendarEventItem,
  GmailMessageItem,
  JarvisSettings,
  JarvisTask,
  StudioVoiceName,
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
  mcpPlugins: 'jarvis.mcp.plugins.v1',
  mcpSyncItems: 'jarvis.mcp.items.v1',
  lastAutoGreetDate: 'jarvis.lastAutoGreetDate.v1',
  lastAutoGreetTime: 'jarvis.lastAutoGreetTime.v1',
  focusStats: 'jarvis.focusStats.v1',
  nightReview: 'jarvis.nightReview.v1',
} as const;

export const MORNING_AUTO_START_HOUR = 5;
export const MORNING_AUTO_END_HOUR = 9;

export interface StudioVoiceOption {
  value: StudioVoiceName;
  label: string;
  tone: string;
}

export const STUDIO_VOICE_OPTIONS: StudioVoiceOption[] = [
  { value: 'Charon', label: 'Charon', tone: 'Calm & grounded' },
  { value: 'Fenrir', label: 'Fenrir', tone: 'Warm & confident' },
  { value: 'Kore', label: 'Kore', tone: 'Clear & articulate' },
  { value: 'Zephyr', label: 'Zephyr', tone: 'Light & conversational' },
  { value: 'Puck', label: 'Puck', tone: 'Upbeat & energetic' },
];

export const DEFAULT_SETTINGS: JarvisSettings = {
  apiKey: '',
  model: 'google/gemma-4-31b-it:free',
  rate: 1,
  pitch: 1,
  city: 'guntur',
  autoMorningGreet: true,
  voiceEngine: 'studio',
  studioVoice: 'Charon',
  wakeWordEnabled: false,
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

export const CITY_COORDS: Record<'guntur' | 'hyderabad', { lat: number; lon: number; label: string }> = {
  guntur: { lat: 16.3067, lon: 80.4365, label: 'Guntur, India' },
  hyderabad: { lat: 17.385, lon: 78.4867, label: 'Hyderabad, India' },
};

export function formatGeoPlaceName(parts: {
  name?: string;
  admin1?: string;
  country?: string;
}): string {
  const unique = [parts.name, parts.admin1, parts.country]
    .map((p) => (p || '').trim())
    .filter((p, idx, arr) => p.length > 0 && arr.indexOf(p) === idx);
  return unique.join(', ') || 'Selected location';
}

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

export function getLocalDateKey(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isInMorningAutoWindow(
  now: Date,
  startHour: number = MORNING_AUTO_START_HOUR,
  endHour: number = MORNING_AUTO_END_HOUR
): boolean {
  const hour = now.getHours();
  return hour >= startHour && hour < endHour;
}

export function shouldTriggerAutoMorningGreet(
  now: Date,
  lastDateKey: string,
  enabled: boolean
): boolean {
  if (!enabled) return false;
  if (!isInMorningAutoWindow(now)) return false;
  return lastDateKey !== getLocalDateKey(now);
}

export function getTimeOfDayGreeting(now: Date): 'Good morning' | 'Good afternoon' | 'Good evening' {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatLiveClock(now: Date, includeSeconds = false): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
  }).format(now);
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function buildWorkspaceBriefingSummary(
  events: Pick<CalendarEventItem, 'summary' | 'startIso' | 'isAllDay'>[],
  messages: Pick<GmailMessageItem, 'from' | 'subject'>[]
): string {
  const parts: string[] = [];

  if (events.length > 0) {
    const first = events[0];
    const timeLabel = first.isAllDay
      ? 'all day'
      : (() => {
          const d = new Date(first.startIso);
          return Number.isNaN(d.getTime()) ? '' : `at ${formatLiveClock(d, false)}`;
        })();
    parts.push(
      `On your calendar today, you have ${events.length} event${events.length === 1 ? '' : 's'}, starting with ${first.summary}${timeLabel ? ` ${timeLabel}` : ''}.`
    );
  }

  if (messages.length > 0) {
    const firstMail = messages[0];
    parts.push(
      `In Gmail, you have ${messages.length} unread inbox message${messages.length === 1 ? '' : 's'}, including "${firstMail.subject}" from ${firstMail.from}.`
    );
  }

  return parts.join(' ');
}

export function buildBossMorningGreeting(
  now: Date,
  weather: Pick<WeatherState, 'temp' | 'description' | 'place'>,
  tasks: JarvisTask[],
  workspace?: {
    events: Pick<CalendarEventItem, 'summary' | 'startIso' | 'isAllDay'>[];
    messages: Pick<GmailMessageItem, 'from' | 'subject'>[];
  }
): string {
  const timeText = formatLiveClock(now, false);
  const greeting = getTimeOfDayGreeting(now);
  const open = getOpenTasks(tasks);

  const weatherSentence =
    weather.temp === null
      ? ''
      : ` Outside in ${weather.place}, it's ${weather.temp} degrees with ${weather.description.toLowerCase()}.`;

  const workspaceSentence = workspace
    ? buildWorkspaceBriefingSummary(workspace.events, workspace.messages)
    : '';
  const workspaceChunk = workspaceSentence ? ` ${workspaceSentence}` : '';

  const taskSentence =
    open.length > 0
      ? ` You have ${open.length} priorit${open.length === 1 ? 'y' : 'ies'} lined up, starting with ${open[0].text}.`
      : ' Your schedule is clear and ready for a fresh start.';

  return `Hi Boss, ${greeting.toLowerCase()}! It's ${timeText}.${weatherSentence}${workspaceChunk}${taskSentence} Have a nice day ahead!`;
}

export function buildPendingTasksScript(tasks: JarvisTask[]): string {
  const pending = getOpenTasks(tasks);
  if (pending.length === 0) {
    return 'You have no pending to-dos or next moves right now, Boss. Enjoy a clean slate today.';
  }
  const itemsText = pending
    .map((task, index) => {
      const label =
        task.category === 'next_move'
          ? 'Next move'
          : task.category === 'morning_briefing'
            ? 'Morning note'
            : 'To-do';
      return `${index + 1}. ${label}: ${task.text}.`;
    })
    .join(' ');
  return `You have ${pending.length} pending item${pending.length === 1 ? '' : 's'} on your list today, Boss. ${itemsText}`;
}

export function buildMorningScripts(
  weather: Pick<WeatherState, 'temp' | 'description' | 'place'>,
  tasks: JarvisTask[],
  tracks: Pick<AudioTrack, 'name'>[],
  currentTrackIndex: number,
  now: Date = new Date(),
  workspace?: {
    events: Pick<CalendarEventItem, 'summary' | 'startIso' | 'isAllDay'>[];
    messages: Pick<GmailMessageItem, 'from' | 'subject'>[];
  }
): [string, string, string] {
  const timeText = formatLiveClock(now, false);
  const greeting = getTimeOfDayGreeting(now);
  const weatherLine =
    weather.temp === null
      ? 'Local weather is currently unavailable, so step out prepared.'
      : `It is currently ${weather.temp} degrees with ${weather.description.toLowerCase()} in ${weather.place}.`;

  const workspaceLine = workspace
    ? buildWorkspaceBriefingSummary(workspace.events, workspace.messages)
    : '';

  const step1 = `Hi Boss, ${greeting.toLowerCase()}! It's ${timeText}. ${weatherLine}${workspaceLine ? ` ${workspaceLine}` : ''} Hope you have a nice day ahead!`;
  const step2 = buildPendingTasksScript(tasks);

  const activeTrack =
    tracks.length > 0 ? tracks[currentTrackIndex >= 0 && currentTrackIndex < tracks.length ? currentTrackIndex : 0] : null;
  const step3 = activeTrack
    ? `Starting your wake-up playlist with ${activeTrack.name}. Have an awesome day, Boss!`
    : 'Your wake-up playlist is empty right now. Add a few favorite audio tracks in Playlist whenever you like, Boss.';

  return [step1, step2, step3];
}

export function buildAlertScript(
  now: Date,
  weather: Pick<WeatherState, 'temp' | 'description' | 'place'>,
  tasks: JarvisTask[]
): string {
  const greeting = getTimeOfDayGreeting(now);
  const timeText = formatLiveClock(now, false);
  const weatherPart =
    weather.temp === null
      ? 'Local weather is currently unavailable.'
      : `It's ${weather.temp} degrees with ${weather.description.toLowerCase()} in ${weather.place}.`;
  return `Hi Boss, ${greeting.toLowerCase()}! It's ${timeText} — here is your scheduled Jarvis update. ${weatherPart} ${buildPendingTasksScript(tasks)}`;
}

export function buildOfflineReply(
  question: string,
  weather: Pick<WeatherState, 'temp' | 'description' | 'place'>,
  tasks: JarvisTask[]
): string {
  const open = getOpenTasks(tasks);
  const weatherNote =
    weather.temp !== null ? `It's ${weather.temp} degrees (${weather.description.toLowerCase()}) in ${weather.place}. ` : '';
  const taskNote =
    open.length > 0
      ? `You have ${open.length} open item${open.length === 1 ? '' : 's'} — I'd start with "${open[0].text}". `
      : 'Your task list is completely clear right now. ';
  const qHint = question.trim() ? `Regarding "${question.trim()}": ` : '';
  return `Hi Boss! ${qHint}${weatherNote}${taskNote}Add your OpenRouter API key in Settings for full AI answers anytime.`;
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
    'REM Jarvis PC Windows 11 Morning Auto-Start Helper',
    'REM Place this file inside: %APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup',
    'REM Launches with hands-free audio so Jarvis greets you automatically between 5:00 AM and 9:00 AM.',
    `set "JARVIS_URL=${safeUrl}"`,
    'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --autoplay-policy=no-user-gesture-required "%JARVIS_URL%"',
    '  exit /b',
    ')',
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --autoplay-policy=no-user-gesture-required "%JARVIS_URL%"',
    '  exit /b',
    ')',
    'start "Jarvis PC" "%JARVIS_URL%"',
    '',
  ].join('\r\n');
}

export function generatePs1Script(appUrl: string): string {
  const safeUrl = (appUrl || 'http://localhost:3000').replace(/["`\r\n$]/g, '');
  return [
    '# Jarvis PC Windows 11 Morning Auto-Start Helper',
    '# Place a shortcut to this script in: "$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Startup"',
    '# Launches with hands-free audio so Jarvis greets you automatically between 5:00 AM and 9:00 AM.',
    `$JarvisUrl = "${safeUrl}"`,
    '$EdgePath = "${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe"',
    '$ChromePath = "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe"',
    'if (Test-Path $EdgePath) {',
    '  Start-Process $EdgePath -ArgumentList "--autoplay-policy=no-user-gesture-required", $JarvisUrl',
    '} elseif (Test-Path $ChromePath) {',
    '  Start-Process $ChromePath -ArgumentList "--autoplay-policy=no-user-gesture-required", $JarvisUrl',
    '} else {',
    '  Start-Process $JarvisUrl',
    '}',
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

