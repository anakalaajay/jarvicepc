import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatGptMcpConfig,
  buildClaudeDesktopConfig,
  extractMcpSyncItemsFromPayload,
  isPrivateOrLoopbackIp,
  parseMcpResponseBody,
  selectPreferredMcpTool,
  validateExternalMcpUrl,
} from './mcpProtocol';

test('validateExternalMcpUrl allows public HTTPS MCP URLs and blocks private/loopback/HTTP targets', () => {
  assert.equal(validateExternalMcpUrl('https://mcp.example.com/v1/mcp').ok, true);
  assert.equal(validateExternalMcpUrl('http://mcp.example.com/v1/mcp').ok, false);
  assert.equal(validateExternalMcpUrl('https://localhost:3000/api/mcp').ok, false);
  assert.equal(validateExternalMcpUrl('https://127.0.0.1/mcp').ok, false);
  assert.equal(validateExternalMcpUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateExternalMcpUrl('https://192.168.1.10/mcp').ok, false);
  assert.equal(validateExternalMcpUrl('https://user:pass@mcp.example.com/mcp').ok, false);
  assert.equal(isPrivateOrLoopbackIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrLoopbackIp('10.0.0.5'), true);
  assert.equal(isPrivateOrLoopbackIp('8.8.8.8'), false);
});

test('parseMcpResponseBody handles both JSON and SSE Streamable HTTP responses', () => {
  const jsonRes = parseMcpResponseBody('{"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"list_chats"}]}}', 'application/json');
  assert.ok(jsonRes?.result);

  const sseBody = [
    'event: message',
    'data: {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"hello"}]}}',
    '',
  ].join('\n');
  const sseRes = parseMcpResponseBody(sseBody, 'text/event-stream');
  assert.deepEqual(sseRes?.id, 2);
  assert.ok(sseRes?.result);
});

test('extractMcpSyncItemsFromPayload parses MCP tool output, Claude exports, and ChatGPT exports', () => {
  const mcpToolPayload = {
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          chats: [
            {
              id: 'c1',
              title: 'Architecture Review',
              summary: 'Finalized API contracts.',
              next_move: 'Deploy staging build before 5 PM',
            },
          ],
          next_moves: [
            {
              id: 'm1',
              title: 'Send release notes',
              summary: 'Share changelog with team.',
            },
          ],
        }),
      },
    ],
  };

  const items = extractMcpSyncItemsFromPayload(mcpToolPayload, 'claude');
  assert.equal(items.length, 2);
  assert.equal(items[0].provider, 'claude');
  assert.equal(items[0].itemType, 'chat');
  assert.equal(items[0].suggestedMove, 'Deploy staging build before 5 PM');
  assert.equal(items[1].itemType, 'next_move');
  assert.equal(items[1].suggestedMove, 'Send release notes');

  // ChatGPT export shape
  const chatGptExport = [
    {
      id: 'gpt-1',
      title: 'Sprint Plan',
      mapping: {
        n1: {
          message: {
            content: { parts: ['Update roadmap. Next move: Confirm Q3 milestones with Anji'] },
          },
        },
      },
    },
  ];
  const gptItems = extractMcpSyncItemsFromPayload(chatGptExport, 'chatgpt');
  assert.equal(gptItems.length, 1);
  assert.equal(gptItems[0].provider, 'chatgpt');
  assert.equal(gptItems[0].suggestedMove, 'Confirm Q3 milestones with Anji');
});

test('selectPreferredMcpTool picks matching sync tool and config builders include /api/mcp', () => {
  const tool = selectPreferredMcpTool([
    { name: 'ping', description: 'health check' },
    { name: 'list_recent_chats', description: 'Return recent Claude conversations' },
  ]);
  assert.equal(tool, 'list_recent_chats');

  const claudeCfg = buildClaudeDesktopConfig('https://jarvis.example.com/', 'jpc_test');
  assert.match(claudeCfg, /https:\/\/jarvis\.example\.com\/api\/mcp/);
  assert.match(claudeCfg, /Bearer jpc_test/);

  const gptCfg = buildChatGptMcpConfig('https://jarvis.example.com', 'jpc_test');
  assert.match(gptCfg, /streamable-http/);
  assert.match(gptCfg, /jarvis_push_chat_update/);
});
