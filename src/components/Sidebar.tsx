import React from 'react';
import { Clock, ListTodo, Music, Settings } from 'lucide-react';
import type { JarvisView } from '../types/jarvis';

interface SidebarProps {
  activeView: JarvisView;
  onSelectView: (view: JarvisView) => void;
  openTaskCount: number;
  isOnline: boolean;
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
}) => {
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
            <span>{isOnline ? 'Jarvis is ready' : 'Working offline'}</span>
          </div>
          <p className="mt-1.5 ml-[15px] text-[10.5px] text-[#8b9aaa]">
            Your assistant, your own pace.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelectView('settings')}
          aria-label="Open Anji workspace settings"
          className="mt-2 flex w-full items-center gap-2.5 rounded-xl px-[5px] pt-3 pb-1 text-left transition-colors hover:bg-white/50"
        >
          <div className="avatar-bg grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-[13px] font-bold text-[#647ca3]">
            A
          </div>
          <div className="min-w-0">
            <strong className="block text-[12px] font-bold text-[#25384c]">Anji</strong>
            <small className="mt-0.5 block text-[10px] text-[#8a99a9]">Personal workspace</small>
          </div>
          <span aria-hidden="true" className="ml-auto text-[11px] tracking-[2px] text-[#98a4b0]">
            •••
          </span>
        </button>
      </div>
    </aside>
  );
};
