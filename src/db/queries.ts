import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  briefingLogs,
  mcpPlugins,
  mcpSyncItems,
  tasks,
  timedAlerts,
  users,
  userSettings,
} from './schema.ts';
import type {
  BriefingLog,
  CloudUserProfile,
  JarvisSettings,
  JarvisTask,
  McpPlugin,
  McpProvider,
  McpSyncItem,
  McpSyncItemType,
  TaskCategory,
  TaskSource,
  TimedAlert,
  WeatherCityKey,
} from '../types/jarvis.ts';

function dbError(label: string, error: unknown): never {
  console.error(`Database error (${label}):`, error);
  throw new Error('Database query failed. Please try again later.', { cause: error });
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function maskTokenHint(token: string): string {
  const trimmed = token.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

function safeParseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function serializeUserProfile(row: typeof users.$inferSelect): CloudUserProfile {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    photoUrl: row.photoUrl,
    mcpTokenPrefix: row.mcpTokenPrefix ?? null,
    hasMcpToken: Boolean(row.mcpTokenHash),
  };
}

export function serializeTask(row: typeof tasks.$inferSelect): JarvisTask {
  return {
    id: row.id,
    text: row.text,
    category: (row.category as TaskCategory) || 'todo',
    dueTime: row.dueTime ?? undefined,
    done: row.done,
    source: (row.source as TaskSource) || 'manual',
    mcpSyncItemId: row.mcpSyncItemId ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeLog(row: typeof briefingLogs.$inferSelect): BriefingLog {
  return {
    id: row.id,
    title: row.title,
    time: row.time,
    preview: row.preview,
    script: row.script,
    createdAt: row.createdAt.toISOString(),
  };
}

export function serializeAlert(row: typeof timedAlerts.$inferSelect): TimedAlert {
  return {
    id: row.id,
    time: row.time,
    label: row.label,
    enabled: row.enabled,
    lastRun: row.lastRun,
  };
}

export function serializePlugin(row: typeof mcpPlugins.$inferSelect): McpPlugin {
  return {
    id: row.id,
    name: row.name,
    provider: (row.provider as McpProvider) || 'claude',
    serverUrl: row.serverUrl,
    authHeaderName: row.authHeaderName,
    hasAuthToken: row.authToken.trim().length > 0,
    authTokenHint: maskTokenHint(row.authToken),
    toolName: row.toolName,
    autoQueueMoves: row.autoQueueMoves,
    enabled: row.enabled,
    discoveredTools: safeParseStringArray(row.discoveredTools),
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    lastStatus: (row.lastStatus as McpPlugin['lastStatus']) || 'idle',
    lastError: row.lastError,
    createdAt: row.createdAt.toISOString(),
  };
}

export function serializeSyncItem(row: typeof mcpSyncItems.$inferSelect): McpSyncItem {
  return {
    id: row.id,
    pluginId: row.pluginId ?? null,
    provider: (row.provider as McpProvider) || 'claude',
    itemType: (row.itemType as McpSyncItemType) || 'chat',
    title: row.title,
    summary: row.summary,
    suggestedMove: row.suggestedMove,
    externalId: row.externalId,
    queuedTaskId: row.queuedTaskId ?? null,
    syncedAt: row.syncedAt.toISOString(),
  };
}

export function serializeSettings(
  row?: typeof userSettings.$inferSelect
): Omit<JarvisSettings, 'apiKey'> | null {
  if (!row) return null;
  const customLocation =
    row.customLocationLabel &&
    typeof row.customLocationLat === 'number' &&
    typeof row.customLocationLon === 'number'
      ? {
          label: row.customLocationLabel,
          lat: row.customLocationLat,
          lon: row.customLocationLon,
        }
      : undefined;

  return {
    model: row.model,
    rate: row.rate,
    pitch: row.pitch,
    city: (row.city as WeatherCityKey) || 'guntur',
    customLocation,
  };
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoUrl?: string;
}) {
  try {
    const now = new Date();
    const result = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: params.displayName ?? '',
        photoUrl: params.photoUrl ?? '',
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          displayName: params.displayName ?? '',
          photoUrl: params.photoUrl ?? '',
          updatedAt: now,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    dbError('getOrCreateUser', error);
  }
}

export async function findUserByMcpToken(rawToken: string) {
  try {
    const trimmed = rawToken.trim();
    if (!trimmed.startsWith('jpc_') || trimmed.length < 24) return null;
    const incomingHash = hashToken(trimmed);
    const prefix = trimmed.slice(0, 12);
    const candidates = await db
      .select()
      .from(users)
      .where(eq(users.mcpTokenPrefix, prefix));

    const incomingBuf = Buffer.from(incomingHash, 'hex');
    for (const candidate of candidates) {
      if (!candidate.mcpTokenHash) continue;
      const storedBuf = Buffer.from(candidate.mcpTokenHash, 'hex');
      if (storedBuf.length === incomingBuf.length && crypto.timingSafeEqual(storedBuf, incomingBuf)) {
        return candidate;
      }
    }
    return null;
  } catch (error) {
    dbError('findUserByMcpToken', error);
  }
}

export async function rotateUserMcpToken(userId: number) {
  try {
    const rawToken = `jpc_${crypto.randomBytes(28).toString('hex')}`;
    const tokenHash = hashToken(rawToken);
    const tokenPrefix = rawToken.slice(0, 12);
    const updated = await db
      .update(users)
      .set({
        mcpTokenHash: tokenHash,
        mcpTokenPrefix: tokenPrefix,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return { token: rawToken, user: updated[0] };
  } catch (error) {
    dbError('rotateUserMcpToken', error);
  }
}

export async function getBootstrapData(userId: number) {
  try {
    const [settingsRows, taskRows, logRows, alertRows, pluginRows, itemRows] = await Promise.all([
      db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1),
      db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(desc(tasks.createdAt)).limit(200),
      db
        .select()
        .from(briefingLogs)
        .where(eq(briefingLogs.userId, userId))
        .orderBy(desc(briefingLogs.createdAt))
        .limit(20),
      db.select().from(timedAlerts).where(eq(timedAlerts.userId, userId)).orderBy(timedAlerts.time),
      db
        .select()
        .from(mcpPlugins)
        .where(eq(mcpPlugins.userId, userId))
        .orderBy(desc(mcpPlugins.createdAt)),
      db
        .select()
        .from(mcpSyncItems)
        .where(eq(mcpSyncItems.userId, userId))
        .orderBy(desc(mcpSyncItems.syncedAt))
        .limit(60),
    ]);

    return {
      settings: serializeSettings(settingsRows[0]),
      tasks: taskRows.map(serializeTask),
      logs: logRows.map(serializeLog),
      alerts: alertRows.map(serializeAlert),
      mcpPlugins: pluginRows.map(serializePlugin),
      mcpSyncItems: itemRows.map(serializeSyncItem),
    };
  } catch (error) {
    dbError('getBootstrapData', error);
  }
}

export async function upsertUserSettings(
  userId: number,
  input: {
    model: string;
    rate: number;
    pitch: number;
    city: string;
    customLocation?: { label: string; lat: number; lon: number };
  }
) {
  try {
    const now = new Date();
    const values = {
      userId,
      model: input.model,
      rate: input.rate,
      pitch: input.pitch,
      city: input.city,
      customLocationLabel: input.customLocation?.label ?? null,
      customLocationLat: input.customLocation?.lat ?? null,
      customLocationLon: input.customLocation?.lon ?? null,
      updatedAt: now,
    };
    const [row] = await db
      .insert(userSettings)
      .values(values)
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: {
          model: values.model,
          rate: values.rate,
          pitch: values.pitch,
          city: values.city,
          customLocationLabel: values.customLocationLabel,
          customLocationLat: values.customLocationLat,
          customLocationLon: values.customLocationLon,
          updatedAt: now,
        },
      })
      .returning();
    return serializeSettings(row);
  } catch (error) {
    dbError('upsertUserSettings', error);
  }
}

export async function insertTask(
  userId: number,
  input: {
    id?: string;
    text: string;
    category: TaskCategory;
    dueTime?: string;
    done?: boolean;
    source?: TaskSource;
    mcpSyncItemId?: string;
    createdAt?: string;
  }
) {
  try {
    const now = new Date();
    const createdAt = input.createdAt ? new Date(input.createdAt) : now;
    const validCreatedAt = Number.isNaN(createdAt.getTime()) ? now : createdAt;
    const id = input.id || crypto.randomUUID();
    const [row] = await db
      .insert(tasks)
      .values({
        id,
        userId,
        text: input.text,
        category: input.category,
        dueTime: input.dueTime ?? null,
        done: Boolean(input.done),
        source: input.source ?? 'manual',
        mcpSyncItemId: input.mcpSyncItemId ?? null,
        createdAt: validCreatedAt,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: tasks.id })
      .returning();

    if (row) return serializeTask(row);
    const [existing] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .limit(1);
    return existing ? serializeTask(existing) : null;
  } catch (error) {
    dbError('insertTask', error);
  }
}

export async function updateTaskForUser(
  userId: number,
  taskId: string,
  patch: { done?: boolean; text?: string; dueTime?: string | null }
) {
  try {
    const [row] = await db
      .update(tasks)
      .set({
        ...(typeof patch.done === 'boolean' ? { done: patch.done } : {}),
        ...(typeof patch.text === 'string' ? { text: patch.text } : {}),
        ...(patch.dueTime !== undefined ? { dueTime: patch.dueTime } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
      .returning();
    return row ? serializeTask(row) : null;
  } catch (error) {
    dbError('updateTaskForUser', error);
  }
}

export async function deleteTaskForUser(userId: number, taskId: string) {
  try {
    await db.delete(tasks).where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)));
  } catch (error) {
    dbError('deleteTaskForUser', error);
  }
}

export async function insertBriefingLog(
  userId: number,
  input: { id?: string; title: string; time: string; preview: string; script: string; createdAt?: string }
) {
  try {
    const now = new Date();
    const parsed = input.createdAt ? new Date(input.createdAt) : now;
    const validCreatedAt = Number.isNaN(parsed.getTime()) ? now : parsed;
    const id = input.id || crypto.randomUUID();
    const [row] = await db
      .insert(briefingLogs)
      .values({
        id,
        userId,
        title: input.title,
        time: input.time,
        preview: input.preview,
        script: input.script,
        createdAt: validCreatedAt,
      })
      .onConflictDoNothing({ target: briefingLogs.id })
      .returning();
    return row ? serializeLog(row) : null;
  } catch (error) {
    dbError('insertBriefingLog', error);
  }
}

export async function insertAlertForUser(
  userId: number,
  input: { id?: string; time: string; label?: string; enabled?: boolean; lastRun?: string }
) {
  try {
    const existing = await db
      .select()
      .from(timedAlerts)
      .where(and(eq(timedAlerts.userId, userId), eq(timedAlerts.time, input.time)))
      .limit(1);
    if (existing.length > 0) {
      return { alert: serializeAlert(existing[0]), created: false };
    }
    const id = input.id || crypto.randomUUID();
    const [row] = await db
      .insert(timedAlerts)
      .values({
        id,
        userId,
        time: input.time,
        label: input.label || 'Weather + task briefing',
        enabled: input.enabled ?? true,
        lastRun: input.lastRun ?? '',
      })
      .onConflictDoNothing({ target: timedAlerts.id })
      .returning();
    if (!row) return { alert: null, created: false };
    return { alert: serializeAlert(row), created: true };
  } catch (error) {
    dbError('insertAlertForUser', error);
  }
}

export async function updateAlertForUser(
  userId: number,
  alertId: string,
  patch: { enabled?: boolean; lastRun?: string }
) {
  try {
    const [row] = await db
      .update(timedAlerts)
      .set({
        ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
        ...(typeof patch.lastRun === 'string' ? { lastRun: patch.lastRun } : {}),
      })
      .where(and(eq(timedAlerts.id, alertId), eq(timedAlerts.userId, userId)))
      .returning();
    return row ? serializeAlert(row) : null;
  } catch (error) {
    dbError('updateAlertForUser', error);
  }
}

export async function deleteAlertForUser(userId: number, alertId: string) {
  try {
    await db.delete(timedAlerts).where(and(eq(timedAlerts.id, alertId), eq(timedAlerts.userId, userId)));
  } catch (error) {
    dbError('deleteAlertForUser', error);
  }
}

export async function createMcpPluginForUser(
  userId: number,
  input: {
    name: string;
    provider: McpProvider;
    serverUrl: string;
    authHeaderName?: string;
    authToken?: string;
    toolName?: string;
    autoQueueMoves?: boolean;
  }
) {
  try {
    const id = crypto.randomUUID();
    const [row] = await db
      .insert(mcpPlugins)
      .values({
        id,
        userId,
        name: input.name,
        provider: input.provider,
        serverUrl: input.serverUrl,
        authHeaderName: input.authHeaderName?.trim() || 'Authorization',
        authToken: input.authToken?.trim() || '',
        toolName: input.toolName?.trim() || '',
        autoQueueMoves: input.autoQueueMoves ?? true,
        enabled: true,
        discoveredTools: '[]',
        lastStatus: 'idle',
        lastError: '',
      })
      .returning();
    return serializePlugin(row);
  } catch (error) {
    dbError('createMcpPluginForUser', error);
  }
}

export async function getRawMcpPluginForUser(userId: number, pluginId: string) {
  try {
    const [row] = await db
      .select()
      .from(mcpPlugins)
      .where(and(eq(mcpPlugins.id, pluginId), eq(mcpPlugins.userId, userId)))
      .limit(1);
    return row ?? null;
  } catch (error) {
    dbError('getRawMcpPluginForUser', error);
  }
}

export async function updateMcpPluginForUser(
  userId: number,
  pluginId: string,
  patch: {
    enabled?: boolean;
    autoQueueMoves?: boolean;
    toolName?: string;
    discoveredTools?: string[];
    lastSyncedAt?: Date;
    lastStatus?: 'idle' | 'connected' | 'synced' | 'error';
    lastError?: string;
  }
) {
  try {
    const [row] = await db
      .update(mcpPlugins)
      .set({
        ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
        ...(typeof patch.autoQueueMoves === 'boolean' ? { autoQueueMoves: patch.autoQueueMoves } : {}),
        ...(typeof patch.toolName === 'string' ? { toolName: patch.toolName } : {}),
        ...(patch.discoveredTools ? { discoveredTools: JSON.stringify(patch.discoveredTools) } : {}),
        ...(patch.lastSyncedAt ? { lastSyncedAt: patch.lastSyncedAt } : {}),
        ...(patch.lastStatus ? { lastStatus: patch.lastStatus } : {}),
        ...(typeof patch.lastError === 'string' ? { lastError: patch.lastError } : {}),
      })
      .where(and(eq(mcpPlugins.id, pluginId), eq(mcpPlugins.userId, userId)))
      .returning();
    return row ? serializePlugin(row) : null;
  } catch (error) {
    dbError('updateMcpPluginForUser', error);
  }
}

export async function deleteMcpPluginForUser(userId: number, pluginId: string) {
  try {
    await db
      .delete(mcpPlugins)
      .where(and(eq(mcpPlugins.id, pluginId), eq(mcpPlugins.userId, userId)));
  } catch (error) {
    dbError('deleteMcpPluginForUser', error);
  }
}

export async function insertMcpSyncItemsForUser(
  userId: number,
  items: Array<{
    pluginId?: string | null;
    provider: McpProvider;
    itemType: McpSyncItemType;
    title: string;
    summary: string;
    suggestedMove: string;
    externalId: string;
  }>,
  autoQueueMoves: boolean
) {
  try {
    const existing = await db
      .select()
      .from(mcpSyncItems)
      .where(eq(mcpSyncItems.userId, userId))
      .orderBy(desc(mcpSyncItems.syncedAt))
      .limit(120);

    const existingKeys = new Set(
      existing.map((e) =>
        e.externalId
          ? `${e.provider}:ext:${e.externalId}`
          : `${e.provider}:title:${e.title.toLowerCase()}`
      )
    );

    const insertedItems: McpSyncItem[] = [];
    const createdTasks: JarvisTask[] = [];

    for (const item of items) {
      const dedupeKey = item.externalId
        ? `${item.provider}:ext:${item.externalId}`
        : `${item.provider}:title:${item.title.toLowerCase()}`;
      if (existingKeys.has(dedupeKey)) continue;
      existingKeys.add(dedupeKey);

      const syncItemId = crypto.randomUUID();
      let queuedTaskId: string | null = null;

      if (autoQueueMoves && item.suggestedMove.trim()) {
        const source: TaskSource =
          item.provider === 'claude' || item.provider === 'chatgpt' ? item.provider : 'manual';
        const task = await insertTask(userId, {
          text: item.suggestedMove.trim().slice(0, 140),
          category: 'next_move',
          source,
          mcpSyncItemId: syncItemId,
        });
        if (task) {
          queuedTaskId = task.id;
          createdTasks.push(task);
        }
      }

      const [row] = await db
        .insert(mcpSyncItems)
        .values({
          id: syncItemId,
          userId,
          pluginId: item.pluginId ?? null,
          provider: item.provider,
          itemType: item.itemType,
          title: item.title.slice(0, 140),
          summary: item.summary.slice(0, 400),
          suggestedMove: item.suggestedMove.slice(0, 180),
          externalId: item.externalId.slice(0, 120),
          queuedTaskId,
          syncedAt: new Date(),
        })
        .returning();

      if (row) {
        insertedItems.push(serializeSyncItem(row));
      }
    }

    return { items: insertedItems, tasks: createdTasks };
  } catch (error) {
    dbError('insertMcpSyncItemsForUser', error);
  }
}

export async function queueMcpSyncItemForUser(userId: number, itemId: string) {
  try {
    const [item] = await db
      .select()
      .from(mcpSyncItems)
      .where(and(eq(mcpSyncItems.id, itemId), eq(mcpSyncItems.userId, userId)))
      .limit(1);
    if (!item) return null;

    if (item.queuedTaskId) {
      const [existingTask] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, item.queuedTaskId), eq(tasks.userId, userId)))
        .limit(1);
      if (existingTask) {
        return { item: serializeSyncItem(item), task: serializeTask(existingTask), alreadyQueued: true };
      }
    }

    const moveText = (item.suggestedMove || item.title).trim().slice(0, 140);
    const source: TaskSource =
      item.provider === 'claude' || item.provider === 'chatgpt' ? item.provider : 'manual';
    const createdTask = await insertTask(userId, {
      text: moveText,
      category: 'next_move',
      source,
      mcpSyncItemId: item.id,
    });
    if (!createdTask) return null;

    const [updatedItem] = await db
      .update(mcpSyncItems)
      .set({ queuedTaskId: createdTask.id })
      .where(and(eq(mcpSyncItems.id, item.id), eq(mcpSyncItems.userId, userId)))
      .returning();

    return {
      item: serializeSyncItem(updatedItem),
      task: createdTask,
      alreadyQueued: false,
    };
  } catch (error) {
    dbError('queueMcpSyncItemForUser', error);
  }
}

export async function deleteMcpSyncItemForUser(userId: number, itemId: string) {
  try {
    await db
      .delete(mcpSyncItems)
      .where(and(eq(mcpSyncItems.id, itemId), eq(mcpSyncItems.userId, userId)));
  } catch (error) {
    dbError('deleteMcpSyncItemForUser', error);
  }
}
