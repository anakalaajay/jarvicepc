import type { McpProvider, McpSyncItemType } from '../types/jarvis';

export interface ParsedMcpSyncItem {
  provider: McpProvider;
  itemType: McpSyncItemType;
  title: string;
  summary: string;
  suggestedMove: string;
  externalId: string;
}

export interface McpUrlValidationResult {
  ok: boolean;
  normalizedUrl?: string;
  hostname?: string;
  error?: string;
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^metadata\.google\.internal$/i,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
];

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!cleaned) return true;

  if (cleaned === '::1' || cleaned === '::' || cleaned.startsWith('fc') || cleaned.startsWith('fd') || cleaned.startsWith('fe80:')) {
    return true;
  }

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const ipv4Candidate = cleaned.startsWith('::ffff:') ? cleaned.slice(7) : cleaned;
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ipv4Candidate);
  if (ipv4Match) {
    const [a, b, c, d] = ipv4Match.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n < 0 || n > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
    return false;
  }

  return false;
}

export function validateExternalMcpUrl(rawUrl: string): McpUrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter an HTTPS MCP server URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Please enter a valid URL starting with https://.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'External MCP servers must use https://.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Place credentials in the Auth Token field instead of the URL.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || PRIVATE_HOST_PATTERNS.some((re) => re.test(host)) || isPrivateOrLoopbackIp(host)) {
    return { ok: false, error: 'Localhost and private network URLs are blocked for security.' };
  }

  return {
    ok: true,
    normalizedUrl: parsed.toString(),
    hostname: host,
  };
}

export function buildJsonRpcRequest(
  id: number | string,
  method: string,
  params?: Record<string, unknown>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    jsonrpc: '2.0',
    id,
    method,
  };
  if (params !== undefined) {
    payload.params = params;
  }
  return payload;
}

export interface JsonRpcParsedResponse {
  id?: number | string | null;
  result?: unknown;
  error?: { code?: number; message?: string };
}

/**
 * Parses an MCP Streamable HTTP response, supporting both `application/json`
 * and `text/event-stream` (SSE `data: {...}` frames).
 */
export function parseMcpResponseBody(rawBody: string, contentType = ''): JsonRpcParsedResponse | null {
  const trimmed = rawBody.trim();
  if (!trimmed) return null;

  if (!contentType.includes('text/event-stream') && (trimmed.startsWith('{') || trimmed.startsWith('['))) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        const match = parsed.find((item) => item && typeof item === 'object' && ('result' in item || 'error' in item));
        return (match as JsonRpcParsedResponse) ?? null;
      }
      if (parsed && typeof parsed === 'object') {
        return parsed as JsonRpcParsedResponse;
      }
    } catch {
      // Fall through to SSE parser if JSON parse failed
    }
  }

  const lines = trimmed.split(/\r?\n/);
  let lastValid: JsonRpcParsedResponse | null = null;
  for (const line of lines) {
    const clean = line.trim();
    if (!clean.startsWith('data:')) continue;
    const jsonPart = clean.slice(5).trim();
    if (!jsonPart || jsonPart === '[DONE]') continue;
    try {
      const parsed = JSON.parse(jsonPart) as JsonRpcParsedResponse;
      if (parsed && typeof parsed === 'object' && ('result' in parsed || 'error' in parsed)) {
        lastValid = parsed;
      }
    } catch {
      // Ignore non-JSON SSE keepalive frames
    }
  }
  return lastValid;
}

function cleanSnippet(text: string, maxLen = 220): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trim()}…`;
}

function inferItemType(rawType: unknown, text: string, hasMove: boolean): McpSyncItemType {
  if (typeof rawType === 'string') {
    const lower = rawType.toLowerCase();
    if (lower === 'next_move' || lower === 'move' || lower === 'action' || lower === 'task') {
      return 'next_move';
    }
    if (lower === 'update' || lower === 'status' || lower === 'summary') {
      return 'update';
    }
    if (lower === 'chat' || lower === 'conversation' || lower === 'thread') {
      return 'chat';
    }
  }
  if (hasMove && /next move|next step|todo|follow up|action item/i.test(text)) {
    return 'next_move';
  }
  if (/update|deployed|shipped|completed|fixed|status/i.test(text)) {
    return 'update';
  }
  return 'chat';
}

function extractMoveFromText(text: string): string {
  const explicit = /(?:next\s*(?:move|step)|action\s*item|todo|follow[\s-]*up)\s*[:\-–]\s*([^\n.;!?]{6,140})/i.exec(
    text
  );
  if (explicit?.[1]) {
    return cleanSnippet(explicit[1], 140);
  }
  return '';
}

function normalizeProvider(raw: unknown, fallback: McpProvider): McpProvider {
  if (typeof raw === 'string') {
    const lower = raw.toLowerCase();
    if (lower.includes('claude') || lower.includes('anthropic')) return 'claude';
    if (lower.includes('chatgpt') || lower.includes('openai') || lower.includes('gpt')) return 'chatgpt';
  }
  return fallback;
}

function extractChatGptMappingPreview(mapping: unknown): string {
  if (!mapping || typeof mapping !== 'object') return '';
  const texts: string[] = [];
  for (const node of Object.values(mapping as Record<string, unknown>)) {
    if (!node || typeof node !== 'object') continue;
    const message = (node as { message?: { content?: { parts?: unknown[] }; author?: { role?: string } } }).message;
    const parts = message?.content?.parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (typeof part === 'string' && part.trim().length > 8) {
        texts.push(part.trim());
      }
    }
  }
  return texts.length > 0 ? texts[texts.length - 1] : '';
}

function extractClaudeMessagesPreview(messages: unknown): string {
  if (!Array.isArray(messages) || messages.length === 0) return '';
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg && typeof msg === 'object' && typeof (msg as { text?: unknown }).text === 'string') {
      const t = (msg as { text: string }).text.trim();
      if (t.length > 6) return t;
    }
  }
  return '';
}

function parseEntryObject(
  entry: Record<string, unknown>,
  defaultProvider: McpProvider,
  forcedType?: McpSyncItemType
): ParsedMcpSyncItem | null {
  const provider = normalizeProvider(entry.provider ?? entry.source ?? entry.assistant, defaultProvider);

  const rawTitle =
    (typeof entry.title === 'string' && entry.title) ||
    (typeof entry.name === 'string' && entry.name) ||
    (typeof entry.subject === 'string' && entry.subject) ||
    (typeof entry.topic === 'string' && entry.topic) ||
    '';

  let rawSummary =
    (typeof entry.summary === 'string' && entry.summary) ||
    (typeof entry.update === 'string' && entry.update) ||
    (typeof entry.snippet === 'string' && entry.snippet) ||
    (typeof entry.content === 'string' && entry.content) ||
    (typeof entry.text === 'string' && entry.text) ||
    '';

  if (!rawSummary && 'chat_messages' in entry) {
    rawSummary = extractClaudeMessagesPreview(entry.chat_messages);
  }
  if (!rawSummary && 'mapping' in entry) {
    rawSummary = extractChatGptMappingPreview(entry.mapping);
  }

  const rawMove =
    (typeof entry.suggestedMove === 'string' && entry.suggestedMove) ||
    (typeof entry.suggested_move === 'string' && entry.suggested_move) ||
    (typeof entry.nextMove === 'string' && entry.nextMove) ||
    (typeof entry.next_move === 'string' && entry.next_move) ||
    (typeof entry.action === 'string' && entry.action) ||
    extractMoveFromText(`${rawTitle}\n${rawSummary}`);

  const title = cleanSnippet(rawTitle || rawMove || rawSummary, 96);
  const summary = cleanSnippet(rawSummary || rawMove || rawTitle, 240);
  if (!title && !summary) return null;

  const suggestedMove = cleanSnippet(
    rawMove || (forcedType === 'next_move' ? title : ''),
    140
  );
  const itemType = forcedType ?? inferItemType(entry.itemType ?? entry.type ?? entry.kind, `${title} ${summary}`, Boolean(suggestedMove));

  const externalId =
    (typeof entry.id === 'string' && entry.id) ||
    (typeof entry.uuid === 'string' && entry.uuid) ||
    (typeof entry.conversation_id === 'string' && entry.conversation_id) ||
    '';

  return {
    provider,
    itemType,
    title: title || 'Synced conversation',
    summary: summary || title,
    suggestedMove,
    externalId: externalId.slice(0, 120),
  };
}

/**
 * Extracts structured recent chats, updates, and next moves from:
 * - MCP `tools/call` responses (`{ content: [{ type: 'text', text }] }`)
 * - MCP `resources/read` responses (`{ contents: [{ text }] }`)
 * - Claude / ChatGPT conversation export JSON
 * - Structured `{ chats, updates, next_moves }` JSON or plain-text notes
 */
export function extractMcpSyncItemsFromPayload(
  payload: unknown,
  defaultProvider: McpProvider = 'claude'
): ParsedMcpSyncItem[] {
  const results: ParsedMcpSyncItem[] = [];

  const pushIfValid = (item: ParsedMcpSyncItem | null) => {
    if (!item) return;
    const dedupeKey = `${item.provider}:${item.title.toLowerCase()}:${item.suggestedMove.toLowerCase()}`;
    if (!results.some((r) => `${r.provider}:${r.title.toLowerCase()}:${r.suggestedMove.toLowerCase()}` === dedupeKey)) {
      results.push(item);
    }
  };

  const inspect = (node: unknown, forcedType?: McpSyncItemType) => {
    if (results.length >= 25 || node === null || node === undefined) return;

    if (typeof node === 'string') {
      const trimmed = node.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          inspect(JSON.parse(trimmed), forcedType);
          return;
        } catch {
          // Parse as plain text below
        }
      }

      const blocks = trimmed
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter((b) => b.length >= 6);
      for (const block of blocks.slice(0, 12)) {
        const lines = block.split('\n').map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean);
        const firstLine = lines[0] || block;
        const move = extractMoveFromText(block) || (forcedType === 'next_move' ? cleanSnippet(firstLine, 140) : '');
        pushIfValid({
          provider: defaultProvider,
          itemType: forcedType ?? inferItemType(undefined, block, Boolean(move)),
          title: cleanSnippet(firstLine, 96),
          summary: cleanSnippet(lines.slice(1).join(' ') || firstLine, 240),
          suggestedMove: move,
          externalId: '',
        });
      }
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node.slice(0, 25)) {
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          // MCP tool content block: { type: 'text', text: '...' }
          if (obj.type === 'text' && typeof obj.text === 'string') {
            inspect(obj.text, forcedType);
          } else if (typeof obj.text === 'string' && typeof obj.uri === 'string') {
            // MCP resource content block
            inspect(obj.text, forcedType);
          } else {
            pushIfValid(parseEntryObject(obj, defaultProvider, forcedType));
          }
        } else if (typeof item === 'string') {
          inspect(item, forcedType);
        }
      }
      return;
    }

    if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;

      // Standard MCP tools/call result
      if (Array.isArray(obj.content)) {
        inspect(obj.content, forcedType);
        if (results.length > 0) return;
      }
      // Standard MCP resources/read result
      if (Array.isArray(obj.contents)) {
        inspect(obj.contents, forcedType);
        if (results.length > 0) return;
      }

      // Structured collections
      const collectionKeys: Array<{ key: string; type?: McpSyncItemType }> = [
        { key: 'items' },
        { key: 'chats', type: 'chat' },
        { key: 'conversations', type: 'chat' },
        { key: 'recent_chats', type: 'chat' },
        { key: 'updates', type: 'update' },
        { key: 'next_moves', type: 'next_move' },
        { key: 'nextMoves', type: 'next_move' },
        { key: 'actions', type: 'next_move' },
      ];

      let matchedCollection = false;
      for (const { key, type } of collectionKeys) {
        if (Array.isArray(obj[key])) {
          matchedCollection = true;
          inspect(obj[key], type ?? forcedType);
        }
      }
      if (matchedCollection) return;

      pushIfValid(parseEntryObject(obj, defaultProvider, forcedType));
    }
  };

  inspect(payload);
  return results.slice(0, 25);
}

export function selectPreferredMcpTool(
  tools: Array<{ name: string; description?: string }>,
  preferredName?: string
): string | null {
  if (preferredName?.trim()) {
    const exact = tools.find((t) => t.name === preferredName.trim());
    if (exact) return exact.name;
  }
  const priorityRe = /(recent|chat|conversation|update|next[_-]?move|sync|summary|history|memory|list)/i;
  const matched = tools.find((t) => priorityRe.test(t.name) || priorityRe.test(t.description || ''));
  return matched?.name ?? tools[0]?.name ?? null;
}

export function buildClaudeDesktopConfig(appOrigin: string, tokenPlaceholder = '<YOUR_JARVIS_MCP_TOKEN>'): string {
  const endpoint = `${appOrigin.replace(/\/+$/, '')}/api/mcp`;
  return JSON.stringify(
    {
      mcpServers: {
        'jarvis-pc': {
          url: endpoint,
          headers: {
            Authorization: `Bearer ${tokenPlaceholder}`,
          },
        },
      },
    },
    null,
    2
  );
}

export function buildChatGptMcpConfig(appOrigin: string, tokenPlaceholder = '<YOUR_JARVIS_MCP_TOKEN>'): string {
  const endpoint = `${appOrigin.replace(/\/+$/, '')}/api/mcp`;
  return JSON.stringify(
    {
      name: 'Jarvis PC Sync',
      transport: 'streamable-http',
      mcp_server_url: endpoint,
      authentication: {
        type: 'bearer',
        token: tokenPlaceholder,
      },
      tools: ['jarvis_push_chat_update', 'jarvis_add_next_move', 'jarvis_list_next_moves'],
    },
    null,
    2
  );
}

export function getSampleMcpSyncItems(): ParsedMcpSyncItem[] {
  return [
    {
      provider: 'claude',
      itemType: 'chat',
      title: 'Jarvis PC Cloud Architecture & Drizzle Sync',
      summary: 'Reviewed multi-user PostgreSQL schema isolation, Google sign-in token checks, and offline-first merge behavior.',
      suggestedMove: 'Test multi-device sign-in and verify morning routine reads cloud tasks',
      externalId: 'sample-claude-chat-1',
    },
    {
      provider: 'claude',
      itemType: 'next_move',
      title: 'Refine Tenglish Voice Prompt Cadence',
      summary: 'Claude suggested shortening morning briefing pauses so weather and top 3 priorities finish under 45 seconds.',
      suggestedMove: 'Trim morning greeting template and test voice speed at 1.05x',
      externalId: 'sample-claude-move-2',
    },
    {
      provider: 'chatgpt',
      itemType: 'update',
      title: 'Windows 11 Auto-Start & PWA Packaging Notes',
      summary: 'Confirmed Edge standalone app install flags and Startup folder PowerShell helper for silent boot launch.',
      suggestedMove: 'Place jarvis-pc-startup.ps1 into Windows Startup folder after PWA install',
      externalId: 'sample-chatgpt-update-1',
    },
    {
      provider: 'chatgpt',
      itemType: 'chat',
      title: 'Weekly Deep Work Sprint & Follow-Ups',
      summary: 'Drafted Monday–Wednesday focus blocks with 90-minute coding windows before midday standup.',
      suggestedMove: 'Block 9:00 AM–10:30 AM deep work slot and review open Claude threads',
      externalId: 'sample-chatgpt-chat-2',
    },
  ];
}
