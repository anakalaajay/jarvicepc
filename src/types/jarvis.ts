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

export type WeatherCityKey = 'guntur' | 'hyderabad' | 'auto';

export interface JarvisSettings {
  apiKey: string;
  model: string;
  rate: number;
  pitch: number;
  city: WeatherCityKey;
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
