import { authFetch } from '../lib/firebase';
import type {
  BriefingLog,
  CloudUserProfile,
  JarvisSettings,
  JarvisTask,
  McpPlugin,
  McpProvider,
  McpSyncItem,
  TaskCategory,
  TaskSource,
  TimedAlert,
} from '../types/jarvis';

export interface CloudBootstrapPayload {
  user: CloudUserProfile;
  settings: Omit<JarvisSettings, 'apiKey'> | null;
  tasks: JarvisTask[];
  logs: BriefingLog[];
  alerts: TimedAlert[];
  mcpPlugins: McpPlugin[];
  mcpSyncItems: McpSyncItem[];
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export async function fetchCloudBootstrap(): Promise<CloudBootstrapPayload> {
  const res = await authFetch('/api/sync/bootstrap');
  return parseJsonOrThrow<CloudBootstrapPayload>(res);
}

export async function mergeLocalToCloud(payload: {
  tasks: JarvisTask[];
  logs: BriefingLog[];
  alerts: TimedAlert[];
  settings?: Omit<JarvisSettings, 'apiKey'>;
}): Promise<CloudBootstrapPayload> {
  const res = await authFetch('/api/sync/merge', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<CloudBootstrapPayload>(res);
}

export async function saveCloudSettings(
  settings: Omit<JarvisSettings, 'apiKey'>
): Promise<{ settings: Omit<JarvisSettings, 'apiKey'> | null }> {
  const res = await authFetch('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  return parseJsonOrThrow(res);
}

export async function createCloudTask(task: {
  id: string;
  text: string;
  category: TaskCategory;
  dueTime?: string;
  source: TaskSource;
  createdAt?: string;
}): Promise<{ task: JarvisTask }> {
  const res = await authFetch('/api/tasks', {
    method: 'POST',
    body: JSON.stringify(task),
  });
  return parseJsonOrThrow(res);
}

export async function updateCloudTask(
  id: string,
  patch: { done?: boolean; text?: string }
): Promise<{ task: JarvisTask }> {
  const res = await authFetch(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function deleteCloudTask(id: string): Promise<void> {
  const res = await authFetch(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow(res);
}

export async function createCloudLog(log: BriefingLog): Promise<{ log: BriefingLog | null }> {
  const res = await authFetch('/api/logs', {
    method: 'POST',
    body: JSON.stringify(log),
  });
  return parseJsonOrThrow(res);
}

export async function createCloudAlert(alert: TimedAlert): Promise<{ alert: TimedAlert | null }> {
  const res = await authFetch('/api/alerts', {
    method: 'POST',
    body: JSON.stringify(alert),
  });
  return parseJsonOrThrow(res);
}

export async function updateCloudAlert(
  id: string,
  patch: { enabled?: boolean; lastRun?: string }
): Promise<{ alert: TimedAlert }> {
  const res = await authFetch(`/api/alerts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function deleteCloudAlert(id: string): Promise<void> {
  const res = await authFetch(`/api/alerts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow(res);
}

export async function createCloudMcpPlugin(input: {
  name: string;
  provider: McpProvider;
  serverUrl: string;
  authHeaderName?: string;
  authToken?: string;
  toolName?: string;
  autoQueueMoves?: boolean;
}): Promise<{ plugin: McpPlugin }> {
  const res = await authFetch('/api/mcp/plugins', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function updateCloudMcpPlugin(
  id: string,
  patch: { enabled?: boolean; autoQueueMoves?: boolean; toolName?: string }
): Promise<{ plugin: McpPlugin }> {
  const res = await authFetch(`/api/mcp/plugins/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function deleteCloudMcpPlugin(id: string): Promise<void> {
  const res = await authFetch(`/api/mcp/plugins/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow(res);
}

export async function testCloudMcpPlugin(
  id: string
): Promise<{ plugin: McpPlugin; serverName: string; tools: string[] }> {
  const res = await authFetch(`/api/mcp/plugins/${encodeURIComponent(id)}/test`, {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}

export async function syncCloudMcpPlugin(
  id: string
): Promise<{ plugin: McpPlugin; items: McpSyncItem[]; tasks: JarvisTask[]; usedTool: string | null }> {
  const res = await authFetch(`/api/mcp/plugins/${encodeURIComponent(id)}/sync`, {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}

export async function importCloudMcpPayload(input: {
  provider: McpProvider;
  payload: unknown;
  autoQueueMoves?: boolean;
}): Promise<{ items: McpSyncItem[]; tasks: JarvisTask[] }> {
  const res = await authFetch('/api/mcp/import', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function queueCloudMcpItem(
  itemId: string
): Promise<{ item: McpSyncItem; task: JarvisTask; alreadyQueued: boolean }> {
  const res = await authFetch(`/api/mcp/items/${encodeURIComponent(itemId)}/queue`, {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}

export async function deleteCloudMcpItem(itemId: string): Promise<void> {
  const res = await authFetch(`/api/mcp/items/${encodeURIComponent(itemId)}`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow(res);
}

export async function rotateCloudMcpToken(): Promise<{ token: string; user: CloudUserProfile }> {
  const res = await authFetch('/api/mcp/token/rotate', {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}
