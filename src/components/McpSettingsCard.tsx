import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import type { CloudUserProfile, McpPlugin, McpProvider } from '../types/jarvis';
import {
  buildChatGptMcpConfig,
  buildClaudeDesktopConfig,
  validateExternalMcpUrl,
} from '../utils/mcpProtocol';

interface McpSettingsCardProps {
  plugins: McpPlugin[];
  cloudUser: CloudUserProfile | null;
  onAddPlugin: (input: {
    name: string;
    provider: McpProvider;
    serverUrl: string;
    authHeaderName: string;
    authToken: string;
    toolName: string;
    autoQueueMoves: boolean;
  }) => Promise<void>;
  onTestPlugin: (id: string) => Promise<void>;
  onSyncPlugin: (id: string) => Promise<void>;
  onTogglePlugin: (id: string, enabled: boolean) => Promise<void>;
  onDeletePlugin: (id: string) => Promise<void>;
  onRotateMcpToken: () => Promise<string | null>;
  onSignIn: () => void;
  onNotify: (msg: string) => void;
}

export const McpSettingsCard: React.FC<McpSettingsCardProps> = ({
  plugins,
  cloudUser,
  onAddPlugin,
  onTestPlugin,
  onSyncPlugin,
  onTogglePlugin,
  onDeletePlugin,
  onRotateMcpToken,
  onSignIn,
  onNotify,
}) => {
  const [tab, setTab] = useState<'pull' | 'push'>('pull');
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<McpProvider>('claude');
  const [serverUrl, setServerUrl] = useState('');
  const [authToken, setAuthToken] = useState('');
  const [toolName, setToolName] = useState('');
  const [autoQueueMoves, setAutoQueueMoves] = useState(true);
  const [formError, setFormError] = useState('');
  const [savingPlugin, setSavingPlugin] = useState(false);

  const [busyPluginId, setBusyPluginId] = useState<string | null>(null);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [rotatingToken, setRotatingToken] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const appOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-jarvis-app';
  const mcpEndpoint = `${appOrigin}/api/mcp`;
  const tokenForSnippet = freshToken || '<YOUR_JARVIS_MCP_TOKEN>';

  const handleCopy = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify(`${label} copied to clipboard.`);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      onNotify('Could not copy automatically — select and copy manually.');
    }
  };

  const handleCreatePlugin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Give this MCP plugin a short name (e.g. Claude History MCP).');
      return;
    }
    const urlCheck = validateExternalMcpUrl(serverUrl);
    if (!urlCheck.ok) {
      setFormError(urlCheck.error || 'Enter a valid HTTPS MCP URL.');
      return;
    }

    setSavingPlugin(true);
    try {
      await onAddPlugin({
        name: name.trim(),
        provider,
        serverUrl: urlCheck.normalizedUrl!,
        authHeaderName: 'Authorization',
        authToken: authToken.trim(),
        toolName: toolName.trim(),
        autoQueueMoves,
      });
      setName('');
      setServerUrl('');
      setAuthToken('');
      setToolName('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save MCP plugin.');
    } finally {
      setSavingPlugin(false);
    }
  };

  const handleRotate = async () => {
    setRotatingToken(true);
    try {
      const token = await onRotateMcpToken();
      if (token) setFreshToken(token);
    } finally {
      setRotatingToken(false);
    }
  };

  return (
    <article
      aria-label="MCP Plugins for Claude and ChatGPT"
      data-testid="mcp-settings-card"
      className="glass-panel mt-6 p-6 sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
            <Plug className="h-5 w-5" />
          </div>
          <div>
            <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
              Model Context Protocol (MCP)
            </span>
            <h2 className="font-display mt-0.5 mb-0 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
              Claude &amp; ChatGPT MCP plugins
            </h2>
            <p className="mt-1 mb-0 max-w-[660px] font-body text-[13px] leading-relaxed text-[hsl(215,25%,32%)]">
              Pull recent chats, updates, and next moves from remote HTTPS MCP servers—or connect Claude Desktop and ChatGPT directly to your personal Jarvis MCP endpoint.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="MCP setup mode"
          className="flex rounded-full border border-[#0f172a]/12 bg-white/70 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pull'}
            onClick={() => setTab('pull')}
            className={`rounded-full px-3.5 py-1.5 font-body text-[12px] font-medium transition-colors ${
              tab === 'pull' ? 'bg-black text-white' : 'text-[hsl(215,25%,32%)] hover:text-[#0f172a]'
            }`}
          >
            Pull MCP plugins ({plugins.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'push'}
            onClick={() => setTab('push')}
            className={`rounded-full px-3.5 py-1.5 font-body text-[12px] font-medium transition-colors ${
              tab === 'push' ? 'bg-black text-white' : 'text-[hsl(215,25%,32%)] hover:text-[#0f172a]'
            }`}
          >
            Connect Claude &amp; ChatGPT
          </button>
        </div>
      </div>

      {tab === 'pull' ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          {/* Add MCP Plugin Form */}
          <form
            onSubmit={handleCreatePlugin}
            className="rounded-2xl border border-white/85 bg-white/70 p-5"
          >
            <h3 className="font-display mt-0 mb-4 text-[22px] font-normal text-[#0f172a]">
              Add remote MCP server plugin
            </h3>

            <div className="grid gap-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.2fr_0.8fr]">
                <div>
                  <label htmlFor="mcp-plugin-name" className="mb-1.5 block font-body text-[12px] font-medium text-[#0f172a]">
                    Plugin name
                  </label>
                  <input
                    id="mcp-plugin-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Claude Workspace MCP"
                    maxLength={80}
                    className="h-[40px] w-full rounded-full border border-[#0f172a]/15 bg-white/88 px-3.5 font-body text-[13px] text-[#0f172a] placeholder-[#64748b]"
                  />
                </div>
                <div>
                  <label htmlFor="mcp-plugin-provider" className="mb-1.5 block font-body text-[12px] font-medium text-[#0f172a]">
                    Assistant
                  </label>
                  <select
                    id="mcp-plugin-provider"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as McpProvider)}
                    className="h-[40px] w-full rounded-full border border-[#0f172a]/15 bg-white/88 px-3.5 font-body text-[13px] text-[#0f172a]"
                  >
                    <option value="claude">Claude</option>
                    <option value="chatgpt">ChatGPT</option>
                    <option value="custom">Custom MCP</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="mcp-plugin-url" className="mb-1.5 block font-body text-[12px] font-medium text-[#0f172a]">
                  Streamable HTTP MCP server URL (HTTPS)
                </label>
                <input
                  id="mcp-plugin-url"
                  type="url"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="https://mcp.your-gateway.com/v1/mcp"
                  className="h-[40px] w-full rounded-full border border-[#0f172a]/15 bg-white/88 px-3.5 font-body text-[13px] text-[#0f172a] placeholder-[#64748b]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="mcp-plugin-token" className="mb-1.5 block font-body text-[12px] font-medium text-[#0f172a]">
                    Bearer token (optional)
                  </label>
                  <input
                    id="mcp-plugin-token"
                    type="password"
                    value={authToken}
                    onChange={(e) => setAuthToken(e.target.value)}
                    placeholder="Optional auth token"
                    autoComplete="off"
                    className="h-[40px] w-full rounded-full border border-[#0f172a]/15 bg-white/88 px-3.5 font-body text-[13px] text-[#0f172a] placeholder-[#64748b]"
                  />
                </div>
                <div>
                  <label htmlFor="mcp-plugin-tool" className="mb-1.5 block font-body text-[12px] font-medium text-[#0f172a]">
                    Preferred MCP tool (optional)
                  </label>
                  <input
                    id="mcp-plugin-tool"
                    type="text"
                    value={toolName}
                    onChange={(e) => setToolName(e.target.value)}
                    placeholder="Auto-detects recent/chat tool"
                    maxLength={80}
                    className="h-[40px] w-full rounded-full border border-[#0f172a]/15 bg-white/88 px-3.5 font-body text-[13px] text-[#0f172a] placeholder-[#64748b]"
                  />
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                <input
                  type="checkbox"
                  checked={autoQueueMoves}
                  onChange={(e) => setAutoQueueMoves(e.target.checked)}
                  className="accent-black"
                />
                <span>Automatically queue extracted next moves into AI Next Moves</span>
              </label>

              {formError && (
                <p data-testid="mcp-plugin-error" className="m-0 rounded-xl bg-[#fdf1f2]/90 px-3 py-2 font-body text-[12px] text-[#9f3d48]">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingPlugin}
                className="primary-cta inline-flex min-h-[40px] w-fit items-center gap-1.5 px-5 font-body text-[12.5px] font-medium disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{savingPlugin ? 'Saving plugin…' : 'Add MCP plugin'}</span>
              </button>
            </div>
          </form>

          {/* Connected Plugins List */}
          <div className="flex flex-col gap-3">
            {plugins.length === 0 ? (
              <div className="flex h-full min-h-[210px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#0f172a]/20 bg-white/50 p-6 text-center text-[hsl(215,25%,32%)]">
                <Plug className="mb-2.5 h-6 w-6 text-[#0f172a]" />
                <strong className="font-body text-[14px] font-medium text-[#0f172a]">
                  No remote MCP plugins configured yet
                </strong>
                <p className="mt-1.5 mb-0 max-w-[360px] font-body text-[12.5px] leading-relaxed">
                  Add any Streamable HTTP MCP server for Claude or ChatGPT on the left, or switch to{' '}
                  <strong className="font-medium text-[#0f172a]">Connect Claude &amp; ChatGPT</strong> to push chats directly into Jarvis PC.
                </p>
              </div>
            ) : (
              plugins.map((plugin) => {
                const isBusy = busyPluginId === plugin.id;
                return (
                  <div
                    key={plugin.id}
                    data-testid="mcp-plugin-row"
                    className="rounded-2xl border border-white/85 bg-white/75 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#0f172a] px-2.5 py-0.5 font-body text-[10px] font-medium tracking-[0.05em] text-white uppercase">
                        {plugin.provider}
                      </span>
                      <strong className="font-body text-[13.5px] font-medium text-[#0f172a]">
                        {plugin.name}
                      </strong>
                      <span className="ml-auto font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
                        {plugin.lastStatus === 'synced'
                          ? 'Synced'
                          : plugin.lastStatus === 'connected'
                            ? 'Connected'
                            : plugin.lastStatus === 'error'
                              ? 'Error'
                              : 'Ready'}
                      </span>
                    </div>

                    <p className="mt-1.5 mb-0 truncate font-body text-[12px] text-[hsl(215,25%,32%)]">
                      {plugin.serverUrl}
                      {plugin.hasAuthToken ? ` · Auth ${plugin.authTokenHint}` : ''}
                    </p>

                    {plugin.discoveredTools.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {plugin.discoveredTools.slice(0, 5).map((tool) => (
                          <span
                            key={tool}
                            className="rounded-full border border-[#0f172a]/12 bg-white/80 px-2 py-0.5 font-mono text-[10.5px] text-[#0f172a]"
                          >
                            {tool}
                          </span>
                        ))}
                      </div>
                    )}

                    {plugin.lastError && (
                      <p className="mt-2 mb-0 font-body text-[12px] text-[#9f3d48]">{plugin.lastError}</p>
                    )}

                    <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#0f172a]/10 pt-3">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyPluginId(plugin.id);
                          try {
                            await onTestPlugin(plugin.id);
                          } finally {
                            setBusyPluginId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#0f172a]/15 bg-white px-3 py-1 font-body text-[12px] font-medium text-[#0f172a] hover:bg-[#f8fafc] disabled:opacity-60"
                      >
                        <Zap className="h-3 w-3" />
                        <span>Test</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyPluginId(plugin.id);
                          try {
                            await onSyncPlugin(plugin.id);
                          } finally {
                            setBusyPluginId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-black px-3 py-1 font-body text-[12px] font-medium text-white hover:scale-[1.03] disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3 w-3 ${isBusy ? 'animate-spin' : ''}`} />
                        <span>Sync now</span>
                      </button>

                      <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 font-body text-[12px] text-[hsl(215,25%,32%)]">
                        <input
                          type="checkbox"
                          checked={plugin.enabled}
                          onChange={(e) => void onTogglePlugin(plugin.id, e.target.checked)}
                          className="accent-black"
                        />
                        <span>Enabled</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => void onDeletePlugin(plugin.id)}
                        aria-label={`Remove ${plugin.name}`}
                        className="rounded-full p-1.5 text-[hsl(215,25%,32%)] hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* Push MCP Server Tab */
        <div className="mt-6 space-y-4">
          {(/ais-dev-|localhost|127\.0\.0\.1/i.test(appOrigin)) && (
            <div
              data-testid="mcp-preview-url-notice"
              className="rounded-2xl border border-[#0f172a]/15 bg-white/82 px-4 py-3 font-body text-[12.5px] leading-relaxed text-[#0f172a]"
            >
              <strong className="font-medium">Heads up for Claude Web &amp; ChatGPT connectors:</strong> This preview URL (<code className="rounded bg-[#0f172a]/6 px-1.5 py-0.5 text-[11.5px]">ais-dev-*</code> / <code className="rounded bg-[#0f172a]/6 px-1.5 py-0.5 text-[11.5px]">localhost</code>) is private to your browser, so external servers like Claude cannot reach it. <strong className="font-medium">Publish</strong> your app first, then open the published URL and copy your connector link from there.
            </div>
          )}

          <div className="rounded-2xl border border-white/85 bg-white/75 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-body text-[13.5px] font-medium text-[#0f172a]">
                  <KeyRound className="h-4 w-4 text-[#0f172a]" />
                  <span>Your personal Jarvis PC MCP server</span>
                </div>
                <p className="mt-1.5 mb-0 font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                  Bearer endpoint:{' '}
                  <code className="rounded-md bg-[#0f172a]/6 px-2 py-0.5 text-[12px] text-[#0f172a]">
                    {mcpEndpoint}
                  </code>
                </p>
              </div>

              {cloudUser ? (
                <button
                  type="button"
                  onClick={() => void handleRotate()}
                  disabled={rotatingToken}
                  className="primary-cta inline-flex min-h-[38px] items-center gap-1.5 px-4 font-body text-[12.5px] font-medium disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {rotatingToken
                      ? 'Generating…'
                      : cloudUser.hasMcpToken
                        ? 'Rotate MCP token'
                        : 'Generate MCP token'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="primary-cta inline-flex min-h-[38px] items-center gap-1.5 px-4 font-body text-[12.5px] font-medium"
                >
                  <span>Sign in with Google to generate token</span>
                </button>
              )}
            </div>

            {freshToken && (
              <div className="mt-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#0f172a]/15 bg-white/90 px-3.5 py-2.5">
                  <span className="font-body text-[12px] font-medium text-[#0f172a]">
                    Claude Web / ChatGPT Server URL (shown once):
                  </span>
                  <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-[#0f172a]">
                    {`${appOrigin}/api/mcp/u/${freshToken}`}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        'connector-url',
                        `${appOrigin}/api/mcp/u/${freshToken}`,
                        'Personal MCP connector URL'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-black px-3 py-1 font-body text-[11.5px] font-medium text-white"
                  >
                    {copiedId === 'connector-url' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedId === 'connector-url' ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#0f172a]/12 bg-white/85 px-3.5 py-2.5">
                  <span className="font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
                    Raw Bearer token:
                  </span>
                  <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-[#0f172a]">
                    {freshToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopy('token', freshToken, 'MCP token')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0f172a]/15 bg-white px-3 py-1 font-body text-[11.5px] font-medium text-[#0f172a]"
                  >
                    {copiedId === 'token' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedId === 'token' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            )}

            {cloudUser?.hasMcpToken && !freshToken && (
              <p className="mt-2.5 mb-0 font-body text-[12px] text-[hsl(215,25%,32%)]">
                Active token prefix: <code className="text-[#0f172a]">{cloudUser.mcpTokenPrefix}…</code> — click{' '}
                <strong className="font-medium text-[#0f172a]">Rotate MCP token</strong> to copy a fresh personal Claude Web connector URL.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Claude Desktop Config */}
            <div className="rounded-2xl border border-white/85 bg-white/75 p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-[#0f172a]" />
                  <strong className="font-body text-[13.5px] font-medium text-[#0f172a]">
                    Claude Desktop / Connectors config
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'claude-cfg',
                      buildClaudeDesktopConfig(appOrigin, tokenForSnippet),
                      'Claude MCP config'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-[#0f172a]/15 bg-white px-3 py-1 font-body text-[11.5px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
                >
                  {copiedId === 'claude-cfg' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedId === 'claude-cfg' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="m-0 overflow-x-auto rounded-xl border border-[#0f172a]/10 bg-white/85 p-3.5 font-mono text-[11px] leading-relaxed text-[#0f172a]">
                {buildClaudeDesktopConfig(appOrigin, tokenForSnippet)}
              </pre>
            </div>

            {/* ChatGPT MCP Config */}
            <div className="rounded-2xl border border-white/85 bg-white/75 p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-[#0f172a]" />
                  <strong className="font-body text-[13.5px] font-medium text-[#0f172a]">
                    ChatGPT MCP Connector config
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'chatgpt-cfg',
                      buildChatGptMcpConfig(appOrigin, tokenForSnippet),
                      'ChatGPT MCP config'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-[#0f172a]/15 bg-white px-3 py-1 font-body text-[11.5px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
                >
                  {copiedId === 'chatgpt-cfg' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedId === 'chatgpt-cfg' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="m-0 overflow-x-auto rounded-xl border border-[#0f172a]/10 bg-white/85 p-3.5 font-mono text-[11px] leading-relaxed text-[#0f172a]">
                {buildChatGptMcpConfig(appOrigin, tokenForSnippet)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
