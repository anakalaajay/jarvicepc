import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Cloud,
  FileUp,
  MessageSquare,
  Plug,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { McpPlugin, McpProvider, McpSyncItem, McpSyncItemType } from '../types/jarvis';

interface McpSyncQueueSectionProps {
  syncItems: McpSyncItem[];
  plugins: McpPlugin[];
  isSignedIn: boolean;
  syncingAll: boolean;
  onSyncAllPlugins: () => Promise<void>;
  onImportPayload: (provider: McpProvider, payload: string, autoQueue: boolean) => Promise<void>;
  onLoadSampleSync: () => Promise<void>;
  onQueueItem: (itemId: string) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onOpenMcpSettings: () => void;
  onSignIn: () => void;
}

type FeedFilter = 'all' | 'claude' | 'chatgpt' | 'chat' | 'update' | 'next_move';

const FILTER_TABS: Array<{ id: FeedFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'claude', label: 'Claude' },
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'chat', label: 'Recent chats' },
  { id: 'update', label: 'Updates' },
  { id: 'next_move', label: 'Next moves' },
];

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Just now';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function getTypeLabel(type: McpSyncItemType): string {
  if (type === 'next_move') return 'NEXT MOVE';
  if (type === 'update') return 'UPDATE';
  return 'RECENT CHAT';
}

export const McpSyncQueueSection: React.FC<McpSyncQueueSectionProps> = ({
  syncItems,
  plugins,
  isSignedIn,
  syncingAll,
  onSyncAllPlugins,
  onImportPayload,
  onLoadSampleSync,
  onQueueItem,
  onDeleteItem,
  onOpenMcpSettings,
  onSignIn,
}) => {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [importOpen, setImportOpen] = useState(false);
  const [importProvider, setImportProvider] = useState<McpProvider>('claude');
  const [importText, setImportText] = useState('');
  const [autoQueueImport, setAutoQueueImport] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const enabledPluginCount = plugins.filter((p) => p.enabled).length;

  const filteredItems = useMemo(() => {
    return syncItems.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'claude' || filter === 'chatgpt') return item.provider === filter;
      return item.itemType === filter;
    });
  }, [syncItems, filter]);

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = importText.trim();
    if (!trimmed) {
      setImportError('Paste a Claude or ChatGPT chat summary, JSON export, or MCP payload first.');
      return;
    }
    setImporting(true);
    setImportError('');
    try {
      await onImportPayload(importProvider, trimmed, autoQueueImport);
      setImportText('');
      setImportOpen(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not parse that payload.');
    } finally {
      setImporting(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setImportText(text.slice(0, 120000));
      setImportError('');
    } catch {
      setImportError('Could not read that file.');
    }
  };

  const handleQueueClick = async (itemId: string) => {
    setBusyItemId(itemId);
    try {
      await onQueueItem(itemId);
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <section
      aria-label="Claude and ChatGPT MCP sync queue"
      data-testid="mcp-sync-section"
      className="glass-panel mt-6 p-6 sm:p-7"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
            <Plug className="h-4 w-4" />
          </span>
          <div>
            <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
              MCP plugin feed · Claude &amp; ChatGPT
            </span>
            <h2 className="font-display mt-0.5 mb-0 text-[28px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
              Recent chats, updates &amp; synced next moves
            </h2>
            <p className="mt-1 mb-0 font-body text-[13px] text-[hsl(215,25%,32%)]">
              Pull conversations and follow-ups from connected MCP plugins or import a thread to queue directly into your list.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void onSyncAllPlugins()}
            disabled={syncingAll}
            className="primary-cta inline-flex min-h-[38px] items-center gap-1.5 px-4 font-body text-[12.5px] font-medium disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
            <span>
              {syncingAll
                ? 'Syncing…'
                : enabledPluginCount > 0
                  ? `Sync plugins (${enabledPluginCount})`
                  : 'Sync plugins'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportOpen((prev) => !prev);
              setImportError('');
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 font-body text-[12.5px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.02] hover:bg-white"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>Import chat / JSON</span>
          </button>

          <button
            type="button"
            onClick={() => void onLoadSampleSync()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/75 px-4 font-body text-[12.5px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.02] hover:bg-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Preview sample sync</span>
          </button>

          <button
            type="button"
            onClick={onOpenMcpSettings}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 font-body text-[12.5px] font-medium text-[#0f172a] underline-offset-4 hover:underline"
          >
            <span>Manage plugins</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Import Drawer */}
      {importOpen && (
        <form
          onSubmit={handleImportSubmit}
          className="mt-5 rounded-2xl border border-white/85 bg-white/78 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="font-display text-[22px] font-normal text-[#0f172a]">
              Import Claude / ChatGPT conversation or MCP JSON
            </strong>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              aria-label="Close import panel"
              className="rounded-full p-1.5 text-[hsl(215,25%,32%)] hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label htmlFor="mcp-import-provider" className="font-body text-[12px] font-medium text-[#0f172a]">
              Source assistant
            </label>
            <select
              id="mcp-import-provider"
              value={importProvider}
              onChange={(e) => setImportProvider(e.target.value as McpProvider)}
              className="rounded-full border border-[#0f172a]/15 bg-white px-3 py-1.5 font-body text-[12px] font-medium text-[#0f172a]"
            >
              <option value="claude">Claude</option>
              <option value="chatgpt">ChatGPT</option>
              <option value="custom">Other MCP source</option>
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.txt,.md"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white px-3 py-1.5 font-body text-[12px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Load JSON / export file</span>
            </button>

            <label className="ml-auto inline-flex cursor-pointer items-center gap-2 font-body text-[12px] text-[hsl(215,25%,32%)]">
              <input
                type="checkbox"
                checked={autoQueueImport}
                onChange={(e) => setAutoQueueImport(e.target.checked)}
                className="accent-black"
              />
              <span>Auto-add next moves to queue</span>
            </label>
          </div>

          <label htmlFor="mcp-import-textarea" className="sr-only">
            Paste Claude or ChatGPT JSON or chat notes
          </label>
          <textarea
            id="mcp-import-textarea"
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={'Paste Claude/ChatGPT conversations.json, MCP tool JSON, or plain notes like:\nDeploy review — Finished API routes. Next move: Test morning voice routine before 8 AM'}
            className="mt-3 w-full rounded-xl border border-[#0f172a]/15 bg-white/90 p-3 font-body text-[13px] text-[#0f172a] placeholder-[#64748b] focus:border-[#0f172a] focus:outline-none"
          />

          {importError && <p className="mt-2 mb-0 font-body text-[12px] text-[#b4505b]">{importError}</p>}

          <div className="mt-3.5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-full px-4 py-2 font-body text-[12.5px] font-medium text-[hsl(215,25%,32%)] hover:bg-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={importing}
              className="primary-cta inline-flex items-center gap-1.5 px-4 py-2 font-body text-[12.5px] font-medium disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{importing ? 'Importing…' : 'Pull into feed'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#0f172a]/10 pb-3.5">
        <div role="tablist" aria-label="Filter synced MCP items" className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 font-body text-[12px] font-medium transition-colors ${
                  active
                    ? 'bg-black text-white'
                    : 'bg-white/65 text-[hsl(215,25%,32%)] hover:bg-white hover:text-[#0f172a]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 font-body text-[12px] text-[hsl(215,25%,32%)]">
          {isSignedIn ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0f172a]">
              <Cloud className="h-3.5 w-3.5" />
              <span>Synced to your account</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/75 px-3.5 py-1.5 font-medium text-[#0f172a] transition-colors hover:bg-white"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>Sign in to sync across devices</span>
            </button>
          )}
        </div>
      </div>

      {/* Feed Items */}
      <div data-testid="mcp-sync-feed" className="mt-4">
        {filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-[hsl(215,25%,32%)]">
            <span className="grid h-10 w-10 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
              <MessageSquare className="h-4.5 w-4.5" />
            </span>
            <strong className="font-body text-[14px] font-medium text-[#0f172a]">
              {syncItems.length === 0
                ? 'No Claude or ChatGPT updates pulled yet.'
                : 'No items match this filter.'}
            </strong>
            <p className="m-0 max-w-[460px] font-body text-[13px] leading-relaxed text-[hsl(215,25%,32%)]">
              Connect an HTTPS MCP plugin in Settings, push directly from Claude Desktop or ChatGPT via your Jarvis MCP endpoint, or click{' '}
              <strong className="font-medium text-[#0f172a]">Preview sample sync</strong> above to try the flow right now.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredItems.map((item) => {
              const isQueued = Boolean(item.queuedTaskId);
              return (
                <article
                  key={item.id}
                  data-testid="mcp-sync-card"
                  className="flex flex-col justify-between rounded-2xl border border-white/85 bg-white/75 p-4 transition-colors hover:bg-white/88"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#0f172a] px-2.5 py-0.5 font-body text-[10px] font-medium tracking-[0.05em] text-white uppercase">
                        {item.provider}
                      </span>
                      <span className="rounded-full border border-[#0f172a]/12 bg-white/80 px-2.5 py-0.5 font-body text-[10px] font-medium tracking-[0.04em] text-[hsl(215,25%,32%)]">
                        {getTypeLabel(item.itemType)}
                      </span>
                      <span className="tabular-nums ml-auto font-body text-[11px] text-[hsl(215,25%,32%)]">
                        {formatRelativeTime(item.syncedAt)}
                      </span>
                    </div>

                    <h3 className="font-display mt-2.5 mb-1 text-[22px] leading-snug font-normal text-[#0f172a]">
                      {item.title}
                    </h3>
                    <p className="m-0 font-body text-[13px] leading-relaxed text-[hsl(215,25%,32%)]">
                      {item.summary}
                    </p>

                    {item.suggestedMove && (
                      <div className="mt-3 rounded-xl border border-[#0f172a]/10 bg-white/80 px-3 py-2.5 font-body text-[12.5px] text-[#0f172a]">
                        <span className="font-medium tracking-[0.03em] text-[hsl(215,25%,32%)] uppercase">Next move: </span>
                        <span>{item.suggestedMove}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#0f172a]/10 pt-3">
                    <button
                      type="button"
                      disabled={isQueued || busyItemId === item.id}
                      onClick={() => void handleQueueClick(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-body text-[12px] font-medium transition-transform duration-200 ${
                        isQueued
                          ? 'border border-[#0f172a]/15 bg-white/80 text-[#0f172a]'
                          : 'bg-black text-white hover:scale-[1.03]'
                      } disabled:cursor-default`}
                    >
                      {isQueued ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Queued</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3" />
                          <span>{busyItemId === item.id ? 'Queuing…' : 'Queue move'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteItem(item.id)}
                      aria-label={`Dismiss "${item.title}"`}
                      className="rounded-full p-1.5 text-[hsl(215,25%,32%)] transition-colors hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
