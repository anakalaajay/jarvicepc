import dns from 'node:dns/promises';
import type { McpProvider } from '../types/jarvis.ts';
import {
  buildJsonRpcRequest,
  extractMcpSyncItemsFromPayload,
  isPrivateOrLoopbackIp,
  parseMcpResponseBody,
  selectPreferredMcpTool,
  validateExternalMcpUrl,
  type ParsedMcpSyncItem,
} from '../utils/mcpProtocol.ts';

export interface McpRemoteConfig {
  serverUrl: string;
  provider: McpProvider;
  authHeaderName: string;
  authToken: string;
  toolName?: string;
}

export interface McpDiscoveryResult {
  serverName: string;
  tools: Array<{ name: string; description?: string }>;
  resources: Array<{ uri: string; name?: string }>;
  sessionId?: string;
}

export interface McpSyncResult {
  tools: string[];
  usedTool: string | null;
  items: ParsedMcpSyncItem[];
}

async function assertSafeResolvedHost(hostname: string): Promise<void> {
  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error(`Could not resolve host "${hostname}". Check the MCP server URL.`);
  }
  if (!records.length) {
    throw new Error(`No DNS records found for "${hostname}".`);
  }
  for (const record of records) {
    if (isPrivateOrLoopbackIp(record.address)) {
      throw new Error('Blocked MCP server URL resolving to a private or loopback IP address.');
    }
  }
}

function buildAuthHeaders(config: McpRemoteConfig, sessionId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (sessionId) {
    headers['Mcp-Session-Id'] = sessionId;
  }
  const token = config.authToken.trim();
  if (token) {
    const headerName = (config.authHeaderName || 'Authorization').trim();
    if (/^[a-zA-Z0-9-]{2,64}$/.test(headerName)) {
      if (headerName.toLowerCase() === 'authorization' && !/^(Bearer|Basic|Token)\s+/i.test(token)) {
        headers[headerName] = `Bearer ${token}`;
      } else {
        headers[headerName] = token;
      }
    }
  }
  return headers;
}

async function sendMcpRpc(
  normalizedUrl: string,
  config: McpRemoteConfig,
  payload: Record<string, unknown>,
  sessionId?: string
): Promise<{ parsed: ReturnType<typeof parseMcpResponseBody>; sessionId?: string }> {
  const response = await fetch(normalizedUrl, {
    method: 'POST',
    headers: buildAuthHeaders(config, sessionId),
    body: JSON.stringify(payload),
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });

  const nextSessionId = response.headers.get('mcp-session-id') || sessionId;
  const contentType = response.headers.get('content-type') || '';
  const bodyText = await response.text();

  if (!response.ok) {
    const parsedErr = parseMcpResponseBody(bodyText, contentType);
    const detail = parsedErr?.error?.message || `HTTP ${response.status}`;
    throw new Error(`MCP server returned an error: ${detail}`);
  }

  const parsed = parseMcpResponseBody(bodyText, contentType);
  if (parsed?.error) {
    throw new Error(parsed.error.message || 'MCP server rejected the JSON-RPC call.');
  }

  return { parsed, sessionId: nextSessionId };
}

export async function connectAndDiscoverMcp(config: McpRemoteConfig): Promise<McpDiscoveryResult> {
  const validated = validateExternalMcpUrl(config.serverUrl);
  if (!validated.ok || !validated.normalizedUrl || !validated.hostname) {
    throw new Error(validated.error || 'Invalid MCP server URL.');
  }
  await assertSafeResolvedHost(validated.hostname);

  const initRes = await sendMcpRpc(
    validated.normalizedUrl,
    config,
    buildJsonRpcRequest(1, 'initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'jarvis-pc', version: '1.0.0' },
    })
  );

  const sessionId = initRes.sessionId;
  const serverInfo = (initRes.parsed?.result as { serverInfo?: { name?: string } } | undefined)?.serverInfo;

  // Send notifications/initialized (best-effort per MCP Streamable HTTP spec)
  try {
    await fetch(validated.normalizedUrl, {
      method: 'POST',
      headers: buildAuthHeaders(config, sessionId),
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Some stateless MCP servers ignore notifications
  }

  let tools: Array<{ name: string; description?: string }> = [];
  try {
    const toolsRes = await sendMcpRpc(
      validated.normalizedUrl,
      config,
      buildJsonRpcRequest(2, 'tools/list', {}),
      sessionId
    );
    const rawTools = (toolsRes.parsed?.result as { tools?: unknown[] } | undefined)?.tools;
    if (Array.isArray(rawTools)) {
      tools = rawTools
        .filter((t): t is { name: string; description?: string } => Boolean(t && typeof t === 'object' && typeof (t as { name?: unknown }).name === 'string'))
        .map((t) => ({ name: t.name, description: typeof t.description === 'string' ? t.description : undefined }));
    }
  } catch {
    // Server may expose resources instead of tools
  }

  let resources: Array<{ uri: string; name?: string }> = [];
  try {
    const resList = await sendMcpRpc(
      validated.normalizedUrl,
      config,
      buildJsonRpcRequest(3, 'resources/list', {}),
      sessionId
    );
    const rawResources = (resList.parsed?.result as { resources?: unknown[] } | undefined)?.resources;
    if (Array.isArray(rawResources)) {
      resources = rawResources
        .filter((r): r is { uri: string; name?: string } => Boolean(r && typeof r === 'object' && typeof (r as { uri?: unknown }).uri === 'string'))
        .map((r) => ({ uri: r.uri, name: typeof r.name === 'string' ? r.name : undefined }));
    }
  } catch {
    // Optional capability
  }

  return {
    serverName: serverInfo?.name || 'Remote MCP Server',
    tools,
    resources,
    sessionId,
  };
}

export async function pullFromMcpServer(config: McpRemoteConfig): Promise<McpSyncResult> {
  const validated = validateExternalMcpUrl(config.serverUrl);
  if (!validated.ok || !validated.normalizedUrl) {
    throw new Error(validated.error || 'Invalid MCP server URL.');
  }

  const discovery = await connectAndDiscoverMcp(config);
  const chosenTool = selectPreferredMcpTool(discovery.tools, config.toolName);
  const collected: ParsedMcpSyncItem[] = [];

  if (chosenTool) {
    const callRes = await sendMcpRpc(
      validated.normalizedUrl,
      config,
      buildJsonRpcRequest(4, 'tools/call', {
        name: chosenTool,
        arguments: { limit: 10 },
      }),
      discovery.sessionId
    );
    collected.push(...extractMcpSyncItemsFromPayload(callRes.parsed?.result, config.provider));
  }

  if (collected.length === 0 && discovery.resources.length > 0) {
    const firstResource = discovery.resources[0];
    const readRes = await sendMcpRpc(
      validated.normalizedUrl,
      config,
      buildJsonRpcRequest(5, 'resources/read', { uri: firstResource.uri }),
      discovery.sessionId
    );
    collected.push(...extractMcpSyncItemsFromPayload(readRes.parsed?.result, config.provider));
  }

  return {
    tools: discovery.tools.map((t) => t.name),
    usedTool: chosenTool,
    items: collected,
  };
}
