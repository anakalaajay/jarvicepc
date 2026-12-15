import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
  findUserByMcpToken,
  getBootstrapData,
  insertMcpSyncItemsForUser,
  insertTask,
} from '../db/queries.ts';
import type { McpProvider, McpSyncItemType, TaskSource } from '../types/jarvis.ts';

const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  '2024-11-05',
  '2025-03-26',
  '2025-06-18',
]);

const ALLOWED_MCP_ORIGINS = new Set([
  'https://claude.ai',
  'https://chatgpt.com',
  'https://chat.openai.com',
]);

const MCP_TOOLS = [
  {
    name: 'jarvis_push_chat_update',
    description:
      'Push a recent chat summary, status update, and suggested next move from Claude or ChatGPT directly into the user Jarvis PC sync queue.',
    inputSchema: {
      type: 'object',
      properties: {
        provider: { type: 'string', enum: ['claude', 'chatgpt', 'custom'] },
        item_type: { type: 'string', enum: ['chat', 'update', 'next_move'] },
        title: { type: 'string', description: 'Short conversation or update title' },
        summary: { type: 'string', description: 'Concise 1-2 sentence summary of the chat or update' },
        suggested_move: { type: 'string', description: 'Optional concrete next move to queue in Jarvis PC' },
        auto_queue: { type: 'boolean', description: 'When true, automatically adds suggested_move to AI Next Moves' },
      },
      required: ['title', 'summary'],
    },
  },
  {
    name: 'jarvis_add_next_move',
    description: 'Add a concrete next move directly to the user Jarvis PC Night-Before & Next Moves list.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Actionable task or next move text' },
        source: { type: 'string', enum: ['claude', 'chatgpt', 'manual'] },
        due_time: { type: 'string', description: 'Optional HH:mm due time' },
      },
      required: ['text'],
    },
  },
  {
    name: 'jarvis_list_next_moves',
    description: 'List the user current pending tasks, AI next moves, and recent synced MCP items.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

function jsonRpcError(id: unknown, code: number, message: string) {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message },
  };
}

function jsonRpcResult(id: unknown, result: unknown) {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    result,
  };
}

function applyMcpHeaders(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Vary', 'Origin');

  const origin = req.headers.origin;
  const appUrl = (process.env.APP_URL || '').replace(/\/+$/, '');
  if (typeof origin === 'string' && (ALLOWED_MCP_ORIGINS.has(origin) || (appUrl && origin === appUrl))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version'
    );
    res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, MCP-Protocol-Version');
  }
}

function extractMcpToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  const paramToken = typeof req.params?.token === 'string' ? req.params.token.trim() : '';
  return paramToken;
}

/**
 * Built-in Jarvis PC MCP Server endpoint (`POST /api/mcp` & `POST /api/mcp/u/:token`).
 * Implements MCP Streamable HTTP (2025-03-26 / 2024-11-05) so Claude Desktop,
 * Claude Web Custom Connectors, and ChatGPT MCP clients can sync directly with PostgreSQL.
 */
export async function handleInboundMcpRequest(req: Request, res: Response): Promise<void> {
  applyMcpHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method === 'DELETE') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    // Per MCP Streamable HTTP spec, return 405 if standalone GET SSE stream is not offered
    res.setHeader('Allow', 'POST, DELETE, OPTIONS');
    res.status(405).json(jsonRpcError(null, -32000, 'Method Not Allowed: Send JSON-RPC 2.0 requests via POST.'));
    return;
  }

  const rawToken = extractMcpToken(req);
  if (!rawToken) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="Jarvis PC MCP"');
    res.status(401).json(jsonRpcError(null, -32001, 'Unauthorized: Missing Jarvis MCP token.'));
    return;
  }

  let user;
  try {
    user = await findUserByMcpToken(rawToken);
  } catch {
    res.status(500).json(jsonRpcError(null, -32603, 'Internal authentication check failed.'));
    return;
  }

  if (!user) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="Jarvis PC MCP", error="invalid_token"');
    res.status(401).json(jsonRpcError(null, -32001, 'Unauthorized: Invalid or revoked Jarvis MCP token.'));
    return;
  }

  const body = (req.body ?? {}) as {
    jsonrpc?: string;
    id?: unknown;
    method?: string;
    params?: Record<string, unknown>;
  };

  const method = typeof body.method === 'string' ? body.method : '';
  const id = body.id;

  if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
    res.status(202).end();
    return;
  }

  if (method === 'ping') {
    res.json(jsonRpcResult(id, {}));
    return;
  }

  if (method === 'initialize') {
    const requestedVersion =
      typeof body.params?.protocolVersion === 'string' ? body.params.protocolVersion : '';
    const negotiatedVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)
      ? requestedVersion
      : '2025-03-26';

    const sessionId =
      typeof req.headers['mcp-session-id'] === 'string' && req.headers['mcp-session-id'].trim()
        ? req.headers['mcp-session-id'].trim()
        : crypto.randomUUID();

    res.setHeader('Mcp-Session-Id', sessionId);
    res.setHeader('MCP-Protocol-Version', negotiatedVersion);
    res.json(
      jsonRpcResult(id, {
        protocolVersion: negotiatedVersion,
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false },
        },
        serverInfo: {
          name: 'jarvis-pc-mcp-server',
          version: '1.0.0',
        },
      })
    );
    return;
  }

  if (method === 'tools/list') {
    res.json(jsonRpcResult(id, { tools: MCP_TOOLS }));
    return;
  }

  if (method === 'resources/list') {
    res.json(
      jsonRpcResult(id, {
        resources: [
          {
            uri: 'jarvis://sync-queue',
            name: 'Jarvis PC Sync Queue & Next Moves',
            mimeType: 'application/json',
          },
        ],
      })
    );
    return;
  }

  if (method === 'resources/read') {
    const uri = typeof body.params?.uri === 'string' ? body.params.uri : '';
    if (uri !== 'jarvis://sync-queue') {
      res.json(jsonRpcError(id, -32602, `Unknown resource URI: ${uri}`));
      return;
    }
    try {
      const data = await getBootstrapData(user.id);
      res.json(
        jsonRpcResult(id, {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify({
                openTasks: data.tasks.filter((t) => !t.done),
                recentSyncItems: data.mcpSyncItems.slice(0, 15),
              }),
            },
          ],
        })
      );
    } catch {
      res.status(500).json(jsonRpcError(id, -32603, 'Could not read Jarvis sync queue.'));
    }
    return;
  }

  if (method === 'tools/call') {
    const toolName = typeof body.params?.name === 'string' ? body.params.name : '';
    const args = (body.params?.arguments ?? {}) as Record<string, unknown>;

    try {
      if (toolName === 'jarvis_push_chat_update') {
        const title = typeof args.title === 'string' ? args.title.trim() : '';
        const summary = typeof args.summary === 'string' ? args.summary.trim() : '';
        if (!title || !summary) {
          res.json(jsonRpcError(id, -32602, 'Both "title" and "summary" are required.'));
          return;
        }
        const rawProv = typeof args.provider === 'string' ? args.provider.toLowerCase() : 'claude';
        const provider: McpProvider =
          rawProv === 'chatgpt' || rawProv === 'custom' ? rawProv : 'claude';
        const rawType = typeof args.item_type === 'string' ? args.item_type.toLowerCase() : 'chat';
        const itemType: McpSyncItemType =
          rawType === 'update' || rawType === 'next_move' ? rawType : 'chat';
        const suggestedMove =
          typeof args.suggested_move === 'string' ? args.suggested_move.trim() : '';
        const autoQueue = args.auto_queue !== false;

        const inserted = await insertMcpSyncItemsForUser(
          user.id,
          [
            {
              pluginId: null,
              provider,
              itemType,
              title,
              summary,
              suggestedMove,
              externalId: `push-${Date.now()}`,
            },
          ],
          autoQueue
        );

        res.json(
          jsonRpcResult(id, {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  synced: inserted.items.length,
                  queuedTasks: inserted.tasks.length,
                  item: inserted.items[0] ?? null,
                }),
              },
            ],
          })
        );
        return;
      }

      if (toolName === 'jarvis_add_next_move') {
        const text = typeof args.text === 'string' ? args.text.trim() : '';
        if (!text) {
          res.json(jsonRpcError(id, -32602, '"text" is required.'));
          return;
        }
        const rawSource = typeof args.source === 'string' ? args.source.toLowerCase() : 'claude';
        const source: TaskSource =
          rawSource === 'chatgpt' || rawSource === 'manual' ? rawSource : 'claude';
        const dueTime =
          typeof args.due_time === 'string' && /^\d{2}:\d{2}$/.test(args.due_time)
            ? args.due_time
            : undefined;
        const task = await insertTask(user.id, {
          text: text.slice(0, 140),
          category: 'next_move',
          dueTime,
          source,
        });
        res.json(
          jsonRpcResult(id, {
            content: [{ type: 'text', text: JSON.stringify({ task }) }],
          })
        );
        return;
      }

      if (toolName === 'jarvis_list_next_moves') {
        const data = await getBootstrapData(user.id);
        res.json(
          jsonRpcResult(id, {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  openTasks: data.tasks.filter((t) => !t.done),
                  mcpSyncItems: data.mcpSyncItems.slice(0, 15),
                }),
              },
            ],
          })
        );
        return;
      }

      res.json(jsonRpcError(id, -32601, `Unknown tool: ${toolName}`));
      return;
    } catch {
      res.status(500).json(jsonRpcError(id, -32603, 'Tool execution failed.'));
      return;
    }
  }

  res.json(jsonRpcError(id, -32601, `Method not found: ${method}`));
}
