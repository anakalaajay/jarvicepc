export type JarvisView = 'briefing' | 'tasks' | 'playlist' | 'settings';

export type TaskCategory = 'todo' | 'morning_briefing' | 'next_move';

export type TaskSource = 'manual' | 'claude' | 'chatgpt';

export interface JarvisTask {
  id: string;
  text: string;
  category: TaskCategory;
  dueTime?: string;
  done: boolean;
  createdAt: string;
  updatedAt: string;
  source: TaskSource;
  mcpSyncItemId?: string;
}

export interface BriefingLog {
  id: string;
  title: string;
  time: string;
  preview: string;
  script: string;
  createdAt: string;
}

export interface TimedAlert {
  id: string;
  time: string; // HH:mm
  label?: string;
  enabled: boolean;
  lastRun: string;
}

export interface AudioTrack {
  id: string;
  name: string;
  url: string;
  duration: number;
}

export type WeatherCityKey = 'guntur' | 'hyderabad' | 'custom' | 'auto';

export interface CustomLocation {
  label: string;
  lat: number;
  lon: number;
}

export type VoiceEngine = 'studio' | 'browser';

export type StudioVoiceName = 'Charon' | 'Fenrir' | 'Kore' | 'Puck' | 'Zephyr';

export interface JarvisSettings {
  apiKey: string;
  model: string;
  rate: number;
  pitch: number;
  city: WeatherCityKey;
  customLocation?: CustomLocation;
  autoMorningGreet?: boolean;
  voiceEngine?: VoiceEngine;
  studioVoice?: StudioVoiceName;
  wakeWordEnabled?: boolean;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  startIso: string;
  endIso: string;
  isAllDay: boolean;
  location?: string;
  htmlLink?: string;
}

export interface GmailMessageItem {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  date: string;
}

export type WorkspaceStatus = 'signed_out' | 'loading' | 'ready' | 'auth_expired' | 'error';

export interface WorkspaceBriefingState {
  status: WorkspaceStatus;
  events: CalendarEventItem[];
  messages: GmailMessageItem[];
  lastSyncedAt: string | null;
  error: string | null;
}

export type FocusMode = 'focus' | 'break';

export interface FocusStats {
  dateKey: string;
  completedSessions: number;
  totalMinutes: number;
}

export interface NightReviewRecord {
  lastCompletedDate: string;
  tomorrowPriorityId: string | null;
  completedAt: string | null;
}

export type WeatherIconKind = 'sun' | 'partly' | 'cloud' | 'rain' | 'storm' | 'snow';

export interface WeatherState {
  temp: number | null;
  feels: number | null;
  description: string;
  place: string;
  code: number | null;
  iconKind: WeatherIconKind;
  loading: boolean;
  error: string | null;
}

export type RoutineStepStatus = 'ready' | 'in_progress' | 'complete';

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  mcpTokenPrefix: string | null;
  hasMcpToken: boolean;
}

export type McpProvider = 'claude' | 'chatgpt' | 'custom';

export type McpSyncItemType = 'chat' | 'update' | 'next_move';

export interface McpPlugin {
  id: string;
  name: string;
  provider: McpProvider;
  serverUrl: string;
  authHeaderName: string;
  hasAuthToken: boolean;
  authTokenHint: string;
  toolName: string;
  autoQueueMoves: boolean;
  enabled: boolean;
  discoveredTools: string[];
  lastSyncedAt: string | null;
  lastStatus: 'idle' | 'connected' | 'synced' | 'error';
  lastError: string;
  createdAt: string;
}

export interface McpSyncItem {
  id: string;
  pluginId: string | null;
  provider: McpProvider;
  itemType: McpSyncItemType;
  title: string;
  summary: string;
  suggestedMove: string;
  externalId: string;
  queuedTaskId: string | null;
  syncedAt: string;
}
