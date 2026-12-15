import React from 'react';
import { Clock, Cloud, ListTodo, LogIn, LogOut, Music, Settings } from 'lucide-react';
import type { CloudUserProfile, JarvisView } from '../types/jarvis';

interface SidebarProps {
  activeView: JarvisView;
  onSelectView: (view: JarvisView) => void;
  openTaskCount: number;
  isOnline: boolean;
  cloudUser: CloudUserProfile | null;
  authLoading: boolean;
  syncingCloud: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{
  id: JarvisView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'briefing', label: 'Today briefing', shortLabel: 'Briefing', icon: Clock },
  { id: 'tasks', label: 'Night-before & moves', shortLabel: 'Tasks', icon: ListTodo },
  { id: 'playlist', label: 'Playlist & alerts', shortLabel: 'Playlist', icon: Music },
  { id: 'settings', label: 'Settings & setup', shortLabel: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  openTaskCount,
  isOnline,
  cloudUser,
  authLoading,
  syncingCloud,
  onSignIn,
  onSignOut,
}) => {
  const displayName = cloudUser?.displayName?.trim() || cloudUser?.email?.split('@')[0] || 'Anji';
  const avatarLetter = displayName.charAt(0).toUpperCase() || 'A';

  return (
    <aside
      aria-label="Workspace sidebar"
      className="glass-panel fixed bottom-2.5 left-2.5 right-2.5 z-20 flex h-[66px] flex-col rounded-[19px] bg-white/85 px-2 py-1.5 shadow-[0_9px_30px_rgba(48,79,108,0.17)] md:sticky md:top-[22px] md:bottom-auto md:left-auto md:right-auto md:h-[calc(100vh-44px)] md:min-h-[650px] md:rounded-[22px] md:bg-white/55 md:px-[17px] md:pt-[26px] md:pb-[17px] md:shadow-[0_12px_40px_rgba(61,91,123,0.075)]"
    >
      {/* Brand Lockup (desktop) */}
      <button
        type="button"
        onClick={() => onSelectView('briefing')}
        aria-label="Jarvis PC home"
        className="hidden items-center gap-[11px] rounded-xl px-[7px] pt-0.5 text-left text-[#203146] transition-opacity hover:opacity-90 md:flex"
      >
        <span className="brand-mark-bg grid h-[39px] w-[39px] shrink-0 place-items-center rounded-[14px] text-white">
          <svg viewBox="0 0 32 32" fill="none" className="h-[26px] w-[26px]" aria-hidden="true">
            <path
              d="M16 4v4m0 16v4M4 16h4m16 0h4M7.5 7.5l2.8 2.8m11.4 11.4 2.8 2.8m0-17-2.8 2.8m-11.4 11.4-2.8 2.8"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="16" cy="16" r="6" stroke="currentColor" strokeWidth="2" />
            <circle cx="16" cy="16" r="2" fill="currentColor" />
          </svg>
        </span>
        <span>
          <strong className="font-heading block text-[20px] leading-tight font-extrabold tracking-[-1px]">
            jarvis<span className="text-[#50b9b4]">pc</span>
          </strong>
          <small className="mt-0.5 block text-[8.5px] font-bold tracking-[1.6px] text-[#91a0b0]">
            PERSONAL ASSISTANT
          </small>
        </span>
      </button>

      <div className="mt-[46px] mb-[13px] ml-[11px] hidden text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1] md:block">
        WORKSPACE
      </div>

      {/* Navigation */}
      <nav
        aria-label="Main navigation"
        className="grid h-full grid-cols-4 gap-1 md:block md:h-auto md:space-y-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative flex h-[54px] w-full flex-col items-center justify-center gap-1 rounded-[13px] px-1 text-[10px] font-semibold transition-all duration-200 md:h-[47px] md:flex-row md:justify-start md:gap-3 md:px-[11px] md:text-[12.5px] ${
                isActive
                  ? 'nav-item-active'
                  : 'text-[#6f7e91] hover:bg-white/65 hover:text-[#2e4357]'
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                  isActive ? 'text-[#40aaa4]' : 'text-[#95a5b5] group-hover:text-[#5b7186]'
                }`}
              />
              <span className="truncate whitespace-nowrap md:hidden">{item.shortLabel}</span>
              <span className="hidden truncate whitespace-nowrap md:inline">{item.label}</span>

              {item.id === 'tasks' ? (
                <span
                  data-testid="nav-task-count"
                  className="tabular-nums ml-auto hidden text-[11px] font-semibold text-[#8b99aa] md:inline"
                >
                  {openTaskCount}
                </span>
              ) : isActive ? (
                <span
                  aria-hidden="true"
                  className="ml-auto hidden h-[6px] w-[6px] rounded-full bg-[#46b8ad] md:block"
                />
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Bottom (desktop) */}
      <div className="mt-auto hidden md:block">
        <div className="rounded-[15px] border border-white/90 bg-[#f0f9f8]/85 px-[13px] py-[14px]">
          <div className="flex items-center gap-2 text-[11.5px] font-bold text-[#25384c]">
            <span
              aria-hidden="true"
              className={`h-[7px] w-[7px] shrink-0 rounded-full ${
                isOnline ? 'connection-pulse' : 'bg-amber-400'
              }`}
            />
            <span>
              {!isOnline
                ? 'Working offline'
                : syncingCloud
                  ? 'Syncing workspace…'
                  : cloudUser
                    ? 'Cloud synced'
                    : 'Jarvis is ready'}
            </span>
          </div>
          <p className="mt-1.5 ml-[15px] text-[10.5px] text-[#8b9aaa]">
            {cloudUser ? 'Synced across your devices.' : 'Your assistant, your own pace.'}
          </p>
        </div>

        {cloudUser ? (
          <div className="mt-2 flex items-center gap-2 rounded-xl px-[5px] pt-3 pb-1">
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              aria-label={`Open ${displayName} account settings`}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85"
            >
              {cloudUser.photoUrl ? (
                <img
                  src={cloudUser.photoUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="h-[34px] w-[34px] shrink-0 rounded-[12px] object-cover"
                />
              ) : (
                <div className="avatar-bg grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-[13px] font-bold text-[#647ca3]">
                  {avatarLetter}
                </div>
              )}
              <div className="min-w-0">
                <strong className="block truncate text-[12px] font-bold text-[#25384c]">
                  {displayName}
                </strong>
                <small className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-[#5e968a]">
                  <Cloud className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{cloudUser.email}</span>
                </small>
              </div>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="rounded-lg p-1.5 text-[#8d9ca8] transition-colors hover:bg-white/75 hover:text-[#445c70]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={authLoading}
            onClick={onSignIn}
            data-testid="sidebar-sign-in"
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-[13px] border border-[#5baba8]/30 bg-white/75 px-3 py-2.5 text-[11.5px] font-bold text-[#358f88] transition-colors hover:bg-white disabled:opacity-60"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>{authLoading ? 'Signing in…' : 'Sign in to sync'}</span>
          </button>
        )}
      </div>
    </aside>
  );
};
