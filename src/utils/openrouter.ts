import type { JarvisSettings, JarvisTask, WeatherState } from '../types/jarvis';
import {
  buildOpenRouterFallbackChain,
  extractOpenRouterReply,
  formatOpenRouterError,
  getOpenTasks,
  mergeSystemIntoUserMessages,
  type SimpleChatMessage,
} from './jarvisLogic';

export interface OpenRouterResult {
  reply: string;
  model: string;
  usedFallbackModel: boolean;
}

export interface OpenRouterStatus {
  serverKeyConfigured: boolean;
}

export async function fetchOpenRouterStatus(): Promise<OpenRouterStatus> {
  try {
    const response = await fetch('/api/openrouter/status');
    if (!response.ok) return { serverKeyConfigured: false };
    const data = (await response.json()) as { serverKeyConfigured?: boolean };
    return { serverKeyConfigured: Boolean(data.serverKeyConfigured) };
  } catch {
    return { serverKeyConfigured: false };
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as {
      error?: string | { message?: string; metadata?: { raw?: string } };
    };
    if (typeof data.error === 'string') return data.error;
    const msg = data.error?.message || '';
    const raw = data.error?.metadata?.raw || '';
    if (raw && !msg.includes(raw)) return `${msg} (${raw})`.trim();
    return msg;
  } catch {
    return '';
  }
}

async function callDirectOpenRouter(
  apiKey: string,
  preferredModel: string,
  messages: SimpleChatMessage[],
  maxTokens: number
): Promise<OpenRouterResult> {
  const send = (targetModel: string, msgs: SimpleChatMessage[], disableReasoning: boolean) => {
    const body: Record<string, unknown> = {
      model: targetModel,
      messages: msgs,
      max_tokens: maxTokens,
      temperature: 0.7,
    };
    if (disableReasoning) {
      body.reasoning = { enabled: false };
    }
    return fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': window.location.origin,
        'X-Title': 'Jarvis PC',
      },
      body: JSON.stringify(body),
    });
  };

  const chain = buildOpenRouterFallbackChain(preferredModel);
  let lastStatus = 502;
  let lastDetail = '';

  for (let i = 0; i < chain.length; i++) {
    const candidate = chain[i];
    let response = await send(candidate, messages, true);

    if (response.status === 400) {
      response = await send(candidate, mergeSystemIntoUserMessages(messages), false);
    }

    if (!response.ok) {
      lastStatus = response.status;
      lastDetail = await readErrorMessage(response);
      if (response.status === 401 || response.status === 402) {
        throw new Error(formatOpenRouterError(lastStatus, lastDetail));
      }
      continue;
    }

    const data = (await response.json()) as { model?: string; choices?: unknown };
    const reply = extractOpenRouterReply(data);
    if (!reply) {
      lastStatus = 502;
      lastDetail = `Model ${candidate} returned an empty response.`;
      continue;
    }

    return {
      reply,
      model: data.model || candidate,
      usedFallbackModel: i > 0,
    };
  }

  throw new Error(formatOpenRouterError(lastStatus, lastDetail));
}

async function callProxyOpenRouter(
  apiKey: string,
  model: string,
  messages: SimpleChatMessage[],
  maxTokens: number
): Promise<OpenRouterResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['x-openrouter-key'] = apiKey;
  }

  const proxyRes = await fetch('/api/openrouter/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      temperature: 0.7,
    }),
  });

  const contentType = proxyRes.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Backend proxy unavailable.');
  }

  const data = (await proxyRes.json()) as {
    reply?: string;
    model?: string;
    usedFallbackModel?: boolean;
    status?: number;
    error?: string;
  };

  if (!proxyRes.ok) {
    const status = data.status || proxyRes.status;
    throw new Error(formatOpenRouterError(status, data.error));
  }

  if (!data.reply) {
    throw new Error('No answer returned by OpenRouter.');
  }

  return {
    reply: data.reply,
    model: data.model || model,
    usedFallbackModel: Boolean(data.usedFallbackModel),
  };
}

async function requestOpenRouterChat(
  messages: SimpleChatMessage[],
  settings: JarvisSettings,
  maxTokens = 800
): Promise<OpenRouterResult> {
  const trimmedKey = settings.apiKey.trim();

  // When the user saved their own OpenRouter key in Settings, call OpenRouter directly from their browser first
  // (avoids shared server-IP rate limits on :free models and works offline/PWA-standalone).
  // Fall back to /api/openrouter/chat if direct browser fetch fails due to network/CORS.
  if (trimmedKey) {
    try {
      return await callDirectOpenRouter(trimmedKey, settings.model, messages, maxTokens);
    } catch (directErr) {
      const msg = directErr instanceof Error ? directErr.message : '';
      // If OpenRouter explicitly returned an HTTP/auth/policy error, surface it cleanly
      if (/\(401\)|\(402\)|privacy settings|rate-limited|OpenRouter error/i.test(msg)) {
        throw directErr;
      }
      // Network/CORS error from browser -> try our backend proxy as fallback
      return callProxyOpenRouter(trimmedKey, settings.model, messages, maxTokens);
    }
  }

  // No browser key -> use backend proxy backed by OPENROUTER_API_KEY secret
  return callProxyOpenRouter('', settings.model, messages, maxTokens);
}

export async function queryOpenRouter(
  question: string,
  settings: JarvisSettings,
  weather: WeatherState,
  tasks: JarvisTask[]
): Promise<OpenRouterResult> {
  const openTasks = getOpenTasks(tasks);
  const context = openTasks.map((t) => `[${t.category}] ${t.text}`).join('; ') || 'No pending tasks';
  const weatherSummary =
    weather.temp === null ? 'unknown' : `${weather.temp}°C, ${weather.description} in ${weather.place}`;

  const systemPrompt =
    "You are Jarvis, a calm, friendly personal desktop voice assistant who calls the user Boss. Answer concisely in clear, natural conversational English. Keep replies under 65 words, practical, warm, and never claim to have performed actions you cannot do. Current local weather: " +
    weatherSummary +
    '. Pending tasks: ' +
    context +
    '.';

  return requestOpenRouterChat(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: question },
    ],
    settings,
    800
  );
}

export async function generateOpenRouterMorningGreeting(
  settings: JarvisSettings,
  weather: WeatherState,
  tasks: JarvisTask[],
  liveTimeLabel?: string
): Promise<OpenRouterResult> {
  const openTasks = getOpenTasks(tasks);
  const taskList = openTasks.map((t) => `${t.category}: ${t.text}`).join('; ') || 'No pending items';
  const weatherSummary =
    weather.temp === null
      ? `weather unavailable in ${weather.place}`
      : `${weather.temp}°C, ${weather.description} in ${weather.place}`;

  return requestOpenRouterChat(
    [
      {
        role: 'system',
        content:
          'You are Jarvis, a realistic, warm personal desktop voice assistant. Write a natural 2-sentence English morning greeting to be spoken aloud when the user turns on their PC. Start like "Hi Boss, good morning!", mention the current time and local weather naturally, and end with a genuine wish like "Have a nice day ahead!". Keep it under 42 words, plain spoken English, no markdown or emojis.',
      },
      {
        role: 'user',
        content: `Current time: ${liveTimeLabel || 'morning'}. Weather: ${weatherSummary}. Open tasks count: ${openTasks.length}. Tasks preview: ${taskList}.`,
      },
    ],
    settings,
    600
  );
}

export async function testOpenRouterConnection(
  apiKey: string,
  model: string
): Promise<OpenRouterResult> {
  const testSettings: JarvisSettings = {
    apiKey,
    model,
    rate: 1,
    pitch: 1,
    city: 'guntur',
  };
  return requestOpenRouterChat(
    [
      {
        role: 'system',
        content:
          'You are Jarvis, a personal desktop voice assistant. Reply in one short, warm natural English sentence (under 18 words) calling the user Boss and confirming you are connected and ready. No markdown.',
      },
      {
        role: 'user',
        content: 'Confirm OpenRouter connection for Boss.',
      },
    ],
    testSettings,
    500
  );
}
