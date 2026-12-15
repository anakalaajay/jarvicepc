import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '64kb' }));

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
        // Attempt 1: disable reasoning + standard messages (fast & clean for Gemma 4)
        let upstream = await callOpenRouterUpstream(
          apiKey,
          candidate,
          messages,
          maxTokens,
          temperature,
          referer,
          true
        );

        // If 400 (e.g., provider rejects `reasoning` or `system` role), retry with merged user message & no reasoning flag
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
          // Auth / credit errors will fail on every model — stop immediately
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

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
