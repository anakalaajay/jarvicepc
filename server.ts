import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createMcpPluginForUser,
  deleteAlertForUser,
  deleteMcpPluginForUser,
  deleteMcpSyncItemForUser,
  deleteTaskForUser,
  getBootstrapData,
  getOrCreateUser,
  getRawMcpPluginForUser,
  insertAlertForUser,
  insertBriefingLog,
  insertMcpSyncItemsForUser,
  insertTask,
  queueMcpSyncItemForUser,
  rotateUserMcpToken,
  serializeUserProfile,
  updateAlertForUser,
  updateMcpPluginForUser,
  updateTaskForUser,
  upsertUserSettings,
} from './src/db/queries.ts';
import { connectAndDiscoverMcp, pullFromMcpServer } from './src/lib/mcpClient.ts';
import { handleInboundMcpRequest } from './src/lib/mcpServer.ts';
import {
  ALLOWED_STUDIO_VOICES,
  isStudioTtsConfigured,
  synthesizeStudioSpeech,
} from './src/lib/geminiTts.ts';
import { extractMcpSyncItemsFromPayload, validateExternalMcpUrl } from './src/utils/mcpProtocol.ts';
import type { McpProvider, TaskCategory, TaskSource } from './src/types/jarvis.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'google/gemma-4-31b-it:free';
const FALLBACK_MODELS = [
  'google/gemma-4-26b-a4b-it:free',
  'meta/muse-ember-1.1:free',
  'openrouter/free',
];
const SAFE_MODEL_RE = /^[a-zA-Z0-9._:/-]{2,120}$/;

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function validateMessages(raw: unknown): ChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 10) {
    return null;
  }
  const allowedRoles = new Set(['system', 'user', 'assistant']);
  const sanitized: ChatMessage[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') return null;
    const role = (entry as { role?: unknown }).role;
    const content = (entry as { content?: unknown }).content;
    if (typeof role !== 'string' || !allowedRoles.has(role)) return null;
    if (typeof content !== 'string' || content.trim().length === 0 || content.length > 4000) {
      return null;
    }
    sanitized.push({
      role: role as ChatMessage['role'],
      content: content.trim(),
    });
  }
  return sanitized;
}

function mergeSystemIntoUser(messages: ChatMessage[]): ChatMessage[] {
  const sys = messages.filter((m) => m.role === 'system').map((m) => m.content);
  const rest = messages.filter((m) => m.role !== 'system').map((m) => ({ ...m }));
  if (sys.length === 0) return rest;
  const prefix = `Instructions: ${sys.join(' ')}\n\n`;
  if (rest.length > 0 && rest[0].role === 'user') {
    rest[0] = { role: 'user', content: `${prefix}${rest[0].content}` };
    return rest;
  }
  return [{ role: 'user', content: prefix.trim() }, ...rest];
}

function extractReply(payload: unknown): string {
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
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

async function readUpstreamError(res: globalThis.Response): Promise<string> {
  try {
    const data = (await res.json()) as {
      error?: { message?: string; metadata?: { raw?: string } };
    };
    const msg = data?.error?.message || '';
    const raw = data?.error?.metadata?.raw || '';
    if (raw && !msg.includes(raw)) {
      return `${msg} (${raw})`.trim();
    }
    return msg;
  } catch {
    return '';
  }
}

async function callOpenRouterUpstream(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  maxTokens: number,
  temperature: number,
  referer: string,
  disableReasoning: boolean
) {
  const payload: Record<string, unknown> = {
    model,
    messages,
    max_tokens: maxTokens,
    temperature,
  };
  if (disableReasoning) {
    payload.reasoning = { enabled: false };
  }
  return fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': referer,
      'X-Title': 'Jarvis PC',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25000),
  });
}

async function resolveDbUser(req: AuthRequest) {
  const decoded = req.user!;
  return getOrCreateUser({
    uid: decoded.uid,
    email: decoded.email ?? '',
    displayName: typeof decoded.name === 'string' ? decoded.name : '',
    photoUrl: typeof decoded.picture === 'string' ? decoded.picture : '',
  });
}

function sendRouteError(res: Response, error: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, error);
  const message = error instanceof Error ? error.message : fallbackMessage;
  res.status(500).json({ error: message });
}

function isValidTaskCategory(val: unknown): val is TaskCategory {
  return val === 'todo' || val === 'morning_briefing' || val === 'next_move';
}

function isValidTaskSource(val: unknown): val is TaskSource {
  return val === 'manual' || val === 'claude' || val === 'chatgpt';
}

function isValidMcpProvider(val: unknown): val is McpProvider {
  return val === 'claude' || val === 'chatgpt' || val === 'custom';
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '512kb' }));

  // --- Studio AI Voice (Server-Side Gemini TTS) ---
  app.get('/api/voice/status', (_req: Request, res: Response) => {
    res.json({
      studioVoiceAvailable: isStudioTtsConfigured(),
      voices: ALLOWED_STUDIO_VOICES,
      defaultVoice: 'Charon',
    });
  });

  app.post('/api/voice/tts', async (req: Request, res: Response) => {
    if (!isStudioTtsConfigured()) {
      res.status(503).json({
        error: 'Studio AI voice is unavailable right now. Using browser voice fallback.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      text?: unknown;
      voice?: unknown;
      style?: unknown;
    };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    try {
      const wavBuffer = await synthesizeStudioSpeech({
        text: text.slice(0, 1200),
        voice: body.voice,
        style: typeof body.style === 'string' ? body.style : undefined,
      });
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(wavBuffer);
    } catch (error) {
      console.error('Studio TTS synthesis error:', error);
      res.status(502).json({
        error: 'Studio AI voice could not synthesize right now.',
      });
    }
  });

  // --- OpenRouter Status & Proxy ---
  app.get('/api/openrouter/status', (_req: Request, res: Response) => {
    const serverKey = (process.env.OPENROUTER_API_KEY || '').trim();
    res.json({
      serverKeyConfigured: serverKey.length > 0,
      defaultModel: DEFAULT_MODEL,
      fallbackModel: 'openrouter/free',
    });
  });

  app.post('/api/openrouter/chat', async (req: Request, res: Response) => {
    const clientKeyHeader = req.header('x-openrouter-key');
    const clientKey = typeof clientKeyHeader === 'string' ? clientKeyHeader.trim() : '';
    const serverKey = (process.env.OPENROUTER_API_KEY || '').trim();
    const apiKey = clientKey || serverKey;

    if (!apiKey) {
      res.status(400).json({
        error: 'No OpenRouter API key configured. Add OPENROUTER_API_KEY in Secrets or paste your key in Settings.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      messages?: unknown;
      model?: unknown;
      max_tokens?: unknown;
      temperature?: unknown;
    };

    const messages = validateMessages(body.messages);
    if (!messages) {
      res.status(400).json({ error: 'Invalid chat messages payload.' });
      return;
    }

    const requestedModel =
      typeof body.model === 'string' && SAFE_MODEL_RE.test(body.model.trim())
        ? body.model.trim()
        : DEFAULT_MODEL;

    const maxTokensRaw = Number(body.max_tokens);
    const maxTokens = Number.isFinite(maxTokensRaw)
      ? Math.min(1200, Math.max(128, Math.round(maxTokensRaw)))
      : 800;

    const tempRaw = Number(body.temperature);
    const temperature = Number.isFinite(tempRaw)
      ? Math.min(1.5, Math.max(0, tempRaw))
      : 0.7;

    const referer =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL
        : 'http://localhost:3000';

    const modelChain = [
      requestedModel,
      ...FALLBACK_MODELS.filter((m) => m !== requestedModel),
    ];

    let lastStatus = 502;
    let lastError = 'Could not connect to OpenRouter upstream.';

    for (let i = 0; i < modelChain.length; i++) {
      const candidate = modelChain[i];
      try {
        let upstream = await callOpenRouterUpstream(
          apiKey,
          candidate,
          messages,
          maxTokens,
          temperature,
          referer,
          true
        );

        if (upstream.status === 400) {
          upstream = await callOpenRouterUpstream(
            apiKey,
            candidate,
            mergeSystemIntoUser(messages),
            maxTokens,
            temperature,
            referer,
            false
          );
        }

        if (!upstream.ok) {
          lastStatus = upstream.status;
          const detail = await readUpstreamError(upstream);
          lastError = detail || `OpenRouter returned HTTP ${upstream.status}.`;
          if (upstream.status === 401 || upstream.status === 402) {
            break;
          }
          continue;
        }

        const data = (await upstream.json()) as {
          model?: string;
          choices?: Array<{ message?: { content?: unknown } }>;
        };
        const reply = extractReply(data);
        if (!reply) {
          lastStatus = 502;
          lastError = `Model ${candidate} returned an empty response.`;
          continue;
        }

        res.json({
          reply,
          model: data.model || candidate,
          usedFallbackModel: i > 0,
          keySource: clientKey ? 'settings' : 'server',
        });
        return;
      } catch {
        lastStatus = 502;
        lastError = 'Network timeout connecting to OpenRouter.';
      }
    }

    res.status(lastStatus >= 400 && lastStatus < 600 ? lastStatus : 502).json({
      status: lastStatus,
      error: lastError,
    });
  });

  // --- Built-in Jarvis PC MCP Server (Bearer header or personal connector URL /api/mcp/u/:token) ---
  app.all('/api/mcp', (req: Request, res: Response) => {
    void handleInboundMcpRequest(req, res);
  });
  app.all('/api/mcp/u/:token', (req: Request, res: Response) => {
    void handleInboundMcpRequest(req, res);
  });

  // --- Cloud Sync Bootstrap & Merge (Protected via Firebase ID Token) ---
  app.get('/api/sync/bootstrap', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const data = await getBootstrapData(dbUser.id);
      res.json({
        user: serializeUserProfile(dbUser),
        ...data,
      });
    } catch (error) {
      sendRouteError(res, error, 'Failed to load synced workspace.');
    }
  });

  app.post('/api/sync/merge', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const body = (req.body ?? {}) as {
        tasks?: unknown[];
        logs?: unknown[];
        alerts?: unknown[];
        settings?: {
          model?: unknown;
          rate?: unknown;
          pitch?: unknown;
          city?: unknown;
          customLocation?: { label?: unknown; lat?: unknown; lon?: unknown };
        };
      };

      if (Array.isArray(body.tasks)) {
        for (const item of body.tasks.slice(0, 80)) {
          if (!item || typeof item !== 'object') continue;
          const t = item as Record<string, unknown>;
          if (typeof t.text !== 'string' || !t.text.trim()) continue;
          await insertTask(dbUser.id, {
            id: typeof t.id === 'string' && t.id.length <= 80 ? t.id : undefined,
            text: t.text.trim().slice(0, 140),
            category: isValidTaskCategory(t.category) ? t.category : 'todo',
            dueTime:
              typeof t.dueTime === 'string' && /^\d{2}:\d{2}$/.test(t.dueTime)
                ? t.dueTime
                : undefined,
            done: Boolean(t.done),
            source: isValidTaskSource(t.source) ? t.source : 'manual',
            createdAt: typeof t.createdAt === 'string' ? t.createdAt : undefined,
          });
        }
      }

      if (Array.isArray(body.logs)) {
        for (const item of body.logs.slice(0, 15)) {
          if (!item || typeof item !== 'object') continue;
          const l = item as Record<string, unknown>;
          if (typeof l.title !== 'string' || typeof l.script !== 'string') continue;
          await insertBriefingLog(dbUser.id, {
            id: typeof l.id === 'string' && l.id.length <= 80 ? l.id : undefined,
            title: l.title.trim().slice(0, 120),
            time: typeof l.time === 'string' ? l.time.slice(0, 32) : '',
            preview: typeof l.preview === 'string' ? l.preview.slice(0, 140) : l.script.slice(0, 96),
            script: l.script.slice(0, 2000),
            createdAt: typeof l.createdAt === 'string' ? l.createdAt : undefined,
          });
        }
      }

      if (Array.isArray(body.alerts)) {
        for (const item of body.alerts.slice(0, 20)) {
          if (!item || typeof item !== 'object') continue;
          const a = item as Record<string, unknown>;
          if (typeof a.time !== 'string' || !/^\d{2}:\d{2}$/.test(a.time)) continue;
          await insertAlertForUser(dbUser.id, {
            id: typeof a.id === 'string' && a.id.length <= 80 ? a.id : undefined,
            time: a.time,
            label: typeof a.label === 'string' ? a.label.slice(0, 100) : undefined,
            enabled: typeof a.enabled === 'boolean' ? a.enabled : true,
            lastRun: typeof a.lastRun === 'string' ? a.lastRun.slice(0, 60) : '',
          });
        }
      }

      const existing = await getBootstrapData(dbUser.id);
      if (!existing.settings && body.settings) {
        const s = body.settings;
        const model =
          typeof s.model === 'string' && SAFE_MODEL_RE.test(s.model)
            ? s.model
            : DEFAULT_MODEL;
        const rate = Number.isFinite(Number(s.rate)) ? Math.min(1.5, Math.max(0.5, Number(s.rate))) : 1;
        const pitch = Number.isFinite(Number(s.pitch)) ? Math.min(1.5, Math.max(0.5, Number(s.pitch))) : 1;
        const city =
          s.city === 'guntur' || s.city === 'hyderabad' || s.city === 'custom' || s.city === 'auto'
            ? s.city
            : 'guntur';
        const customLocation =
          s.customLocation &&
          typeof s.customLocation.label === 'string' &&
          Number.isFinite(Number(s.customLocation.lat)) &&
          Number.isFinite(Number(s.customLocation.lon))
            ? {
                label: s.customLocation.label.slice(0, 120),
                lat: Number(s.customLocation.lat),
                lon: Number(s.customLocation.lon),
              }
            : undefined;
        await upsertUserSettings(dbUser.id, { model, rate, pitch, city, customLocation });
      }

      const fresh = await getBootstrapData(dbUser.id);
      res.json({
        user: serializeUserProfile(dbUser),
        ...fresh,
      });
    } catch (error) {
      sendRouteError(res, error, 'Failed to sync local data to your account.');
    }
  });

  // --- Settings ---
  app.put('/api/settings', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const body = (req.body ?? {}) as {
        model?: unknown;
        rate?: unknown;
        pitch?: unknown;
        city?: unknown;
        customLocation?: { label?: unknown; lat?: unknown; lon?: unknown };
      };
      const model =
        typeof body.model === 'string' && SAFE_MODEL_RE.test(body.model.trim())
          ? body.model.trim()
          : DEFAULT_MODEL;
      const rate = Number.isFinite(Number(body.rate)) ? Math.min(1.5, Math.max(0.5, Number(body.rate))) : 1;
      const pitch = Number.isFinite(Number(body.pitch)) ? Math.min(1.5, Math.max(0.5, Number(body.pitch))) : 1;
      const city =
        body.city === 'guntur' || body.city === 'hyderabad' || body.city === 'custom' || body.city === 'auto'
          ? body.city
          : 'guntur';
      const customLocation =
        body.customLocation &&
        typeof body.customLocation.label === 'string' &&
        Number.isFinite(Number(body.customLocation.lat)) &&
        Number.isFinite(Number(body.customLocation.lon))
          ? {
              label: body.customLocation.label.trim().slice(0, 120),
              lat: Number(body.customLocation.lat),
              lon: Number(body.customLocation.lon),
            }
          : undefined;

      const saved = await upsertUserSettings(dbUser.id, {
        model,
        rate,
        pitch,
        city,
        customLocation,
      });
      res.json({ settings: saved });
    } catch (error) {
      sendRouteError(res, error, 'Failed to save settings.');
    }
  });

  // --- Tasks ---
  app.post('/api/tasks', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'Task text is required.' });
        return;
      }
      const task = await insertTask(dbUser.id, {
        id: typeof body.id === 'string' && body.id.length <= 80 ? body.id : undefined,
        text: text.slice(0, 140),
        category: isValidTaskCategory(body.category) ? body.category : 'todo',
        dueTime:
          typeof body.dueTime === 'string' && /^\d{2}:\d{2}$/.test(body.dueTime)
            ? body.dueTime
            : undefined,
        done: Boolean(body.done),
        source: isValidTaskSource(body.source) ? body.source : 'manual',
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
      });
      res.status(201).json({ task });
    } catch (error) {
      sendRouteError(res, error, 'Failed to create task.');
    }
  });

  app.patch('/api/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const taskId = String(req.params.id || '').trim();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = await updateTaskForUser(dbUser.id, taskId, {
        done: typeof body.done === 'boolean' ? body.done : undefined,
        text: typeof body.text === 'string' && body.text.trim() ? body.text.trim().slice(0, 140) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      res.json({ task: updated });
    } catch (error) {
      sendRouteError(res, error, 'Failed to update task.');
    }
  });

  app.delete('/api/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const taskId = String(req.params.id || '').trim();
      await deleteTaskForUser(dbUser.id, taskId);
      res.json({ ok: true });
    } catch (error) {
      sendRouteError(res, error, 'Failed to delete task.');
    }
  });

  // --- Briefing Logs ---
  app.post('/api/logs', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const script = typeof body.script === 'string' ? body.script.trim() : '';
      if (!title || !script) {
        res.status(400).json({ error: 'Log title and script are required.' });
        return;
      }
      const log = await insertBriefingLog(dbUser.id, {
        id: typeof body.id === 'string' && body.id.length <= 80 ? body.id : undefined,
        title: title.slice(0, 120),
        time: typeof body.time === 'string' ? body.time.slice(0, 32) : '',
        preview: typeof body.preview === 'string' ? body.preview.slice(0, 140) : script.slice(0, 96),
        script: script.slice(0, 2000),
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
      });
      res.status(201).json({ log });
    } catch (error) {
      sendRouteError(res, error, 'Failed to save briefing log.');
    }
  });

  // --- Timed Alerts ---
  app.post('/api/alerts', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const time = typeof body.time === 'string' ? body.time.trim() : '';
      if (!/^\d{2}:\d{2}$/.test(time)) {
        res.status(400).json({ error: 'Valid HH:mm alert time is required.' });
        return;
      }
      const result = await insertAlertForUser(dbUser.id, {
        id: typeof body.id === 'string' && body.id.length <= 80 ? body.id : undefined,
        time,
        label: typeof body.label === 'string' ? body.label.slice(0, 100) : undefined,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
        lastRun: typeof body.lastRun === 'string' ? body.lastRun.slice(0, 60) : '',
      });
      res.status(result.created ? 201 : 200).json({ alert: result.alert });
    } catch (error) {
      sendRouteError(res, error, 'Failed to save alert.');
    }
  });

  app.patch('/api/alerts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const alertId = String(req.params.id || '').trim();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = await updateAlertForUser(dbUser.id, alertId, {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        lastRun: typeof body.lastRun === 'string' ? body.lastRun.slice(0, 60) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Alert not found.' });
        return;
      }
      res.json({ alert: updated });
    } catch (error) {
      sendRouteError(res, error, 'Failed to update alert.');
    }
  });

  app.delete('/api/alerts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const alertId = String(req.params.id || '').trim();
      await deleteAlertForUser(dbUser.id, alertId);
      res.json({ ok: true });
    } catch (error) {
      sendRouteError(res, error, 'Failed to delete alert.');
    }
  });

  // --- MCP Plugins Management & Sync ---
  app.post('/api/mcp/token/rotate', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const result = await rotateUserMcpToken(dbUser.id);
      res.json({
        token: result.token,
        user: serializeUserProfile(result.user),
      });
    } catch (error) {
      sendRouteError(res, error, 'Failed to generate MCP access token.');
    }
  });

  app.post('/api/mcp/plugins', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const serverUrl = typeof body.serverUrl === 'string' ? body.serverUrl.trim() : '';
      if (!name) {
        res.status(400).json({ error: 'Plugin name is required.' });
        return;
      }
      const urlCheck = validateExternalMcpUrl(serverUrl);
      if (!urlCheck.ok || !urlCheck.normalizedUrl) {
        res.status(400).json({ error: urlCheck.error || 'Invalid MCP server URL.' });
        return;
      }
      const plugin = await createMcpPluginForUser(dbUser.id, {
        name: name.slice(0, 80),
        provider: isValidMcpProvider(body.provider) ? body.provider : 'claude',
        serverUrl: urlCheck.normalizedUrl,
        authHeaderName:
          typeof body.authHeaderName === 'string' && /^[a-zA-Z0-9-]{2,64}$/.test(body.authHeaderName.trim())
            ? body.authHeaderName.trim()
            : 'Authorization',
        authToken: typeof body.authToken === 'string' ? body.authToken.trim().slice(0, 512) : '',
        toolName: typeof body.toolName === 'string' ? body.toolName.trim().slice(0, 80) : '',
        autoQueueMoves: body.autoQueueMoves !== false,
      });
      res.status(201).json({ plugin });
    } catch (error) {
      sendRouteError(res, error, 'Failed to save MCP plugin.');
    }
  });

  app.patch('/api/mcp/plugins/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const pluginId = String(req.params.id || '').trim();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = await updateMcpPluginForUser(dbUser.id, pluginId, {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        autoQueueMoves: typeof body.autoQueueMoves === 'boolean' ? body.autoQueueMoves : undefined,
        toolName: typeof body.toolName === 'string' ? body.toolName.trim().slice(0, 80) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'MCP plugin not found.' });
        return;
      }
      res.json({ plugin: updated });
    } catch (error) {
      sendRouteError(res, error, 'Failed to update MCP plugin.');
    }
  });

  app.delete('/api/mcp/plugins/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const pluginId = String(req.params.id || '').trim();
      await deleteMcpPluginForUser(dbUser.id, pluginId);
      res.json({ ok: true });
    } catch (error) {
      sendRouteError(res, error, 'Failed to delete MCP plugin.');
    }
  });

  app.post('/api/mcp/plugins/:id/test', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const pluginId = String(req.params.id || '').trim();
      const raw = await getRawMcpPluginForUser(dbUser.id, pluginId);
      if (!raw) {
        res.status(404).json({ error: 'MCP plugin not found.' });
        return;
      }

      try {
        const discovery = await connectAndDiscoverMcp({
          serverUrl: raw.serverUrl,
          provider: isValidMcpProvider(raw.provider) ? raw.provider : 'claude',
          authHeaderName: raw.authHeaderName,
          authToken: raw.authToken,
          toolName: raw.toolName,
        });
        const toolNames = discovery.tools.map((t) => t.name);
        const updated = await updateMcpPluginForUser(dbUser.id, pluginId, {
          discoveredTools: toolNames,
          lastStatus: 'connected',
          lastError: '',
        });
        res.json({
          plugin: updated,
          serverName: discovery.serverName,
          tools: toolNames,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not reach MCP server.';
        await updateMcpPluginForUser(dbUser.id, pluginId, {
          lastStatus: 'error',
          lastError: msg.slice(0, 220),
        });
        res.status(502).json({ error: msg });
      }
    } catch (error) {
      sendRouteError(res, error, 'Failed to test MCP plugin.');
    }
  });

  app.post('/api/mcp/plugins/:id/sync', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const pluginId = String(req.params.id || '').trim();
      const raw = await getRawMcpPluginForUser(dbUser.id, pluginId);
      if (!raw) {
        res.status(404).json({ error: 'MCP plugin not found.' });
        return;
      }

      try {
        const provider: McpProvider = isValidMcpProvider(raw.provider) ? raw.provider : 'claude';
        const syncResult = await pullFromMcpServer({
          serverUrl: raw.serverUrl,
          provider,
          authHeaderName: raw.authHeaderName,
          authToken: raw.authToken,
          toolName: raw.toolName,
        });

        const persisted = await insertMcpSyncItemsForUser(
          dbUser.id,
          syncResult.items.map((item) => ({
            ...item,
            pluginId: raw.id,
          })),
          raw.autoQueueMoves
        );

        const updated = await updateMcpPluginForUser(dbUser.id, pluginId, {
          discoveredTools: syncResult.tools,
          lastSyncedAt: new Date(),
          lastStatus: 'synced',
          lastError: '',
        });

        res.json({
          plugin: updated,
          usedTool: syncResult.usedTool,
          items: persisted.items,
          tasks: persisted.tasks,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'MCP sync failed.';
        await updateMcpPluginForUser(dbUser.id, pluginId, {
          lastStatus: 'error',
          lastError: msg.slice(0, 220),
        });
        res.status(502).json({ error: msg });
      }
    } catch (error) {
      sendRouteError(res, error, 'Failed to sync MCP plugin.');
    }
  });

  app.post('/api/mcp/import', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const body = (req.body ?? {}) as {
        provider?: unknown;
        payload?: unknown;
        autoQueueMoves?: unknown;
      };
      const provider: McpProvider = isValidMcpProvider(body.provider) ? body.provider : 'claude';
      const parsedItems = extractMcpSyncItemsFromPayload(body.payload, provider);
      if (parsedItems.length === 0) {
        res.status(400).json({ error: 'Could not extract any chats, updates, or next moves from that payload.' });
        return;
      }

      const persisted = await insertMcpSyncItemsForUser(
        dbUser.id,
        parsedItems.map((item) => ({ ...item, pluginId: null })),
        body.autoQueueMoves === true
      );

      res.status(201).json(persisted);
    } catch (error) {
      sendRouteError(res, error, 'Failed to import MCP items.');
    }
  });

  app.post('/api/mcp/items/:id/queue', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const itemId = String(req.params.id || '').trim();
      const result = await queueMcpSyncItemForUser(dbUser.id, itemId);
      if (!result) {
        res.status(404).json({ error: 'Synced MCP item not found.' });
        return;
      }
      res.json(result);
    } catch (error) {
      sendRouteError(res, error, 'Failed to queue next move.');
    }
  });

  app.delete('/api/mcp/items/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const dbUser = await resolveDbUser(req);
      const itemId = String(req.params.id || '').trim();
      await deleteMcpSyncItemForUser(dbUser.id, itemId);
      res.json({ ok: true });
    } catch (error) {
      sendRouteError(res, error, 'Failed to delete synced item.');
    }
  });

  // --- Frontend Serving ---
  if (!isProd) {
    // HMR is intentionally disabled in middleware mode; serve a lightweight
    // /@vite/client module that keeps CSS injection & HMR API exports intact
    // without opening a WebSocket to an unexposed port.
    const noWsViteClient = [
      'const sheetsMap = new Map();',
      'const linkSheetsMap = new Map();',
      'if ("document" in globalThis) {',
      '  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {',
      '    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);',
      '  });',
      '  document.querySelectorAll(\'link[rel="stylesheet"][data-vite-dev-id]\').forEach((el) => {',
      '    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);',
      '  });',
      '}',
      'let lastInsertedStyle;',
      'export function updateStyle(id, content) {',
      '  if (linkSheetsMap.has(id)) return;',
      '  let style = sheetsMap.get(id);',
      '  if (!style) {',
      '    style = document.createElement("style");',
      '    style.setAttribute("type", "text/css");',
      '    style.setAttribute("data-vite-dev-id", id);',
      '    style.textContent = content;',
      '    if (!lastInsertedStyle) {',
      '      document.head.appendChild(style);',
      '      setTimeout(() => { lastInsertedStyle = undefined; }, 0);',
      '    } else {',
      '      lastInsertedStyle.insertAdjacentElement("afterend", style);',
      '    }',
      '    lastInsertedStyle = style;',
      '  } else if (style.textContent !== content) {',
      '    style.textContent = content;',
      '  }',
      '  sheetsMap.set(id, style);',
      '}',
      'export function removeStyle(id) {',
      '  if (linkSheetsMap.has(id)) {',
      '    document.querySelectorAll(`link[rel="stylesheet"][data-vite-dev-id="${CSS.escape(id)}"]`).forEach((el) => el.remove());',
      '    linkSheetsMap.delete(id);',
      '  }',
      '  const style = sheetsMap.get(id);',
      '  if (style) {',
      '    document.head.removeChild(style);',
      '    sheetsMap.delete(id);',
      '  }',
      '}',
      'export function createHotContext() {',
      '  return {',
      '    data: {},',
      '    accept() {},',
      '    acceptExports() {},',
      '    dispose() {},',
      '    prune() {},',
      '    decline() {},',
      '    invalidate() {},',
      '    on() {},',
      '    off() {},',
      '    send() {},',
      '  };',
      '}',
      'export function injectQuery(url, queryToInject) {',
      '  if (url[0] !== "." && url[0] !== "/") return url;',
      '  const pathname = url.replace(/[?#].*$/, "");',
      '  const { search, hash } = new URL(url, "http://vite.dev");',
      '  return `${pathname}?${queryToInject}${search ? "&" + search.slice(1) : ""}${hash || ""}`;',
      '}',
      'export class ErrorOverlay extends HTMLElement {}',
    ].join('\n');

    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript; charset=utf-8').send(noWsViteClient);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Jarvis PC server listening on http://localhost:${port}`);
  });
}

void startServer();
