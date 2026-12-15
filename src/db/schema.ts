import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  mcpTokenHash: text('mcp_token_hash'),
  mcpTokenPrefix: text('mcp_token_prefix'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userSettings = pgTable('user_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  model: text('model').notNull().default('google/gemma-4-31b-it:free'),
  rate: real('rate').notNull().default(1),
  pitch: real('pitch').notNull().default(1),
  city: text('city').notNull().default('guntur'),
  customLocationLabel: text('custom_location_label'),
  customLocationLat: doublePrecision('custom_location_lat'),
  customLocationLon: doublePrecision('custom_location_lon'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tasks = pgTable('tasks', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  text: text('text').notNull(),
  category: text('category').notNull().default('todo'),
  dueTime: text('due_time'),
  done: boolean('done').notNull().default(false),
  source: text('source').notNull().default('manual'),
  mcpSyncItemId: text('mcp_sync_item_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const briefingLogs = pgTable('briefing_logs', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  time: text('time').notNull(),
  preview: text('preview').notNull(),
  script: text('script').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const timedAlerts = pgTable('timed_alerts', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  time: text('time').notNull(),
  label: text('label').notNull().default('Weather + task briefing'),
  enabled: boolean('enabled').notNull().default(true),
  lastRun: text('last_run').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mcpPlugins = pgTable('mcp_plugins', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  provider: text('provider').notNull().default('claude'),
  serverUrl: text('server_url').notNull(),
  authHeaderName: text('auth_header_name').notNull().default('Authorization'),
  authToken: text('auth_token').notNull().default(''),
  toolName: text('tool_name').notNull().default(''),
  autoQueueMoves: boolean('auto_queue_moves').notNull().default(true),
  enabled: boolean('enabled').notNull().default(true),
  discoveredTools: text('discovered_tools').notNull().default('[]'),
  lastSyncedAt: timestamp('last_synced_at'),
  lastStatus: text('last_status').notNull().default('idle'),
  lastError: text('last_error').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mcpSyncItems = pgTable('mcp_sync_items', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  pluginId: text('plugin_id'),
  provider: text('provider').notNull().default('claude'),
  itemType: text('item_type').notNull().default('chat'),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  suggestedMove: text('suggested_move').notNull().default(''),
  externalId: text('external_id').notNull().default(''),
  queuedTaskId: text('queued_task_id'),
  syncedAt: timestamp('synced_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  settings: one(userSettings, {
    fields: [users.id],
    references: [userSettings.userId],
  }),
  tasks: many(tasks),
  briefingLogs: many(briefingLogs),
  timedAlerts: many(timedAlerts),
  mcpPlugins: many(mcpPlugins),
  mcpSyncItems: many(mcpSyncItems),
}));

export const userSettingsRelations = relations(userSettings, ({ one }) => ({
  user: one(users, {
    fields: [userSettings.userId],
    references: [users.id],
  }),
}));

export const tasksRelations = relations(tasks, ({ one }) => ({
  user: one(users, {
    fields: [tasks.userId],
    references: [users.id],
  }),
}));

export const briefingLogsRelations = relations(briefingLogs, ({ one }) => ({
  user: one(users, {
    fields: [briefingLogs.userId],
    references: [users.id],
  }),
}));

export const timedAlertsRelations = relations(timedAlerts, ({ one }) => ({
  user: one(users, {
    fields: [timedAlerts.userId],
    references: [users.id],
  }),
}));

export const mcpPluginsRelations = relations(mcpPlugins, ({ one }) => ({
  user: one(users, {
    fields: [mcpPlugins.userId],
    references: [users.id],
  }),
}));

export const mcpSyncItemsRelations = relations(mcpSyncItems, ({ one }) => ({
  user: one(users, {
    fields: [mcpSyncItems.userId],
    references: [users.id],
  }),
}));
