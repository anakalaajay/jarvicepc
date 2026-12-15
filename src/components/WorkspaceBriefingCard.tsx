import React from 'react';
import { Calendar, ExternalLink, Mail, RefreshCw, Volume2 } from 'lucide-react';
import type { WorkspaceBriefingState } from '../types/jarvis';
import { formatCalendarEventTime } from '../utils/workspaceApi';

interface WorkspaceBriefingCardProps {
  workspace: WorkspaceBriefingState;
  authLoading: boolean;
  onConnectGoogle: () => void;
  onRefreshWorkspace: () => void;
  onSpeakAgenda: () => void;
}

function GoogleGIcon() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="block h-[18px] w-[18px] shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

export const WorkspaceBriefingCard: React.FC<WorkspaceBriefingCardProps> = ({
  workspace,
  authLoading,
  onConnectGoogle,
  onRefreshWorkspace,
  onSpeakAgenda,
}) => {
  const isSignedOutOrExpired =
    workspace.status === 'signed_out' || workspace.status === 'auth_expired';
  const isLoading = workspace.status === 'loading';
  const isReady = workspace.status === 'ready';

  return (
    <section
      aria-label="Google Calendar and Gmail morning briefing"
      data-testid="workspace-briefing-card"
      className="glass-panel mt-6 p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#0f172a]/10 pb-5">
        <div>
          <span className="block font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
            Google Calendar &amp; Gmail · Read-only
          </span>
          <h3 className="font-display mt-1 mb-0 text-[30px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
            Today&apos;s agenda &amp; inbox
          </h3>
        </div>

        {isReady && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onSpeakAgenda}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0f172a]/15 bg-white/80 px-4 py-2 font-body text-[12px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.03] hover:bg-white"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Read aloud</span>
            </button>
            <button
              type="button"
              onClick={onRefreshWorkspace}
              aria-label="Refresh Calendar and Gmail"
              className="inline-flex items-center gap-1.5 font-body text-[12.5px] font-medium text-[#0f172a] transition-opacity hover:opacity-70"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        )}
      </div>

      {isSignedOutOrExpired && (
        <div
          data-testid="workspace-connect-prompt"
          className="mt-6 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center"
        >
          <div className="max-w-[600px]">
            <p className="m-0 font-body text-[14.5px] font-medium text-[#0f172a]">
              {workspace.status === 'auth_expired'
                ? 'Reconnect your Google account to refresh live Calendar & Gmail highlights.'
                : 'Connect Google Calendar and Gmail to include live meetings and unread inbox highlights in your 5:00–9:00 AM briefing.'}
            </p>
            <p className="mt-1.5 mb-0 font-body text-[13px] leading-relaxed text-[hsl(215,25%,32%)]">
              Jarvis only requests read-only access to today&apos;s primary calendar events and unread inbox headers—nothing is modified or stored on disk.
            </p>
          </div>

          <button
            type="button"
            disabled={authLoading}
            onClick={onConnectGoogle}
            data-testid="workspace-google-signin"
            className="inline-flex h-[44px] shrink-0 items-center gap-3 rounded-full border border-[#747775]/40 bg-white px-5 font-body text-[14px] font-medium text-[#1f1f1f] shadow-sm transition-transform duration-200 hover:scale-[1.03] hover:bg-[#f8fafc] disabled:opacity-60"
          >
            <GoogleGIcon />
            <span>
              {authLoading
                ? 'Connecting…'
                : workspace.status === 'auth_expired'
                  ? 'Reconnect with Google'
                  : 'Sign in with Google'}
            </span>
          </button>
        </div>
      )}

      {isLoading && (
        <div
          aria-busy="true"
          className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2"
        >
          <div className="space-y-3">
            <div className="h-4 w-32 animate-pulse rounded bg-[#0f172a]/10" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-white/60" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-white/60" />
          </div>
          <div className="space-y-3">
            <div className="h-4 w-32 animate-pulse rounded bg-[#0f172a]/10" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-white/60" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-white/60" />
          </div>
        </div>
      )}

      {workspace.status === 'error' && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#b4505b]/20 bg-[#fdf1f2]/85 px-5 py-4">
          <p className="m-0 font-body text-[13.5px] text-[#9f3d48]">
            {workspace.error || 'Could not reach Google Calendar and Gmail right now.'}
          </p>
          <button
            type="button"
            onClick={onRefreshWorkspace}
            className="rounded-full border border-[#0f172a]/15 bg-white px-4 py-1.5 font-body text-[12px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            Try again
          </button>
        </div>
      )}

      {isReady && (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Calendar Column */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-body text-[12.5px] font-medium text-[#0f172a]">
                <Calendar className="h-4 w-4" />
                <span>Today&apos;s calendar</span>
              </span>
              <span className="tabular-nums font-body text-[12px] text-[hsl(215,25%,32%)]">
                {workspace.events.length} event{workspace.events.length === 1 ? '' : 's'}
              </span>
            </div>

            {workspace.events.length === 0 ? (
              <div className="rounded-2xl border border-[#0f172a]/10 bg-white/55 px-4 py-5 font-body text-[13px] text-[hsl(215,25%,32%)]">
                Your calendar is completely clear for the rest of today.
              </div>
            ) : (
              <div className="divide-y divide-[#0f172a]/10 rounded-2xl border border-[#0f172a]/10 bg-white/60 px-4">
                {workspace.events.map((event) => (
                  <div key={event.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <b className="block truncate font-body text-[13.5px] font-medium text-[#0f172a]">
                        {event.summary}
                      </b>
                      <small className="mt-0.5 block truncate font-body text-[12px] text-[hsl(215,25%,32%)]">
                        <span className="tabular-nums font-medium text-[#0f172a]">
                          {formatCalendarEventTime(event)}
                        </span>
                        {event.location ? ` · ${event.location}` : ''}
                      </small>
                    </div>
                    {event.htmlLink && (
                      <a
                        href={event.htmlLink}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${event.summary} in Google Calendar`}
                        className="mt-0.5 shrink-0 text-[hsl(215,25%,32%)] hover:text-[#0f172a]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Gmail Column */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-body text-[12.5px] font-medium text-[#0f172a]">
                <Mail className="h-4 w-4" />
                <span>Unread Gmail inbox</span>
              </span>
              <span className="tabular-nums font-body text-[12px] text-[hsl(215,25%,32%)]">
                {workspace.messages.length} unread
              </span>
            </div>

            {workspace.messages.length === 0 ? (
              <div className="rounded-2xl border border-[#0f172a]/10 bg-white/55 px-4 py-5 font-body text-[13px] text-[hsl(215,25%,32%)]">
                Inbox zero — no unread emails waiting right now.
              </div>
            ) : (
              <div className="divide-y divide-[#0f172a]/10 rounded-2xl border border-[#0f172a]/10 bg-white/60 px-4">
                {workspace.messages.map((msg) => (
                  <div key={msg.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <b className="truncate font-body text-[13px] font-medium text-[#0f172a]">
                        {msg.from}
                      </b>
                    </div>
                    <p className="mt-0.5 mb-0 truncate font-body text-[13px] text-[#0f172a]">
                      {msg.subject}
                    </p>
                    {msg.snippet && (
                      <small className="mt-0.5 block truncate font-body text-[11.5px] text-[hsl(215,25%,32%)]">
                        {msg.snippet}
                      </small>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
