import React from 'react';
import type { JarvisView } from '../types/jarvis';

interface EditorialNavProps {
  activeView: JarvisView;
  onSelectView: (view: JarvisView) => void;
  routineRunning: boolean;
  onPrimaryAction: () => void;
  onStopRoutine: () => void;
}

const NAV_LINKS: Array<{ id: JarvisView; label: string }> = [
  { id: 'briefing', label: 'Briefing' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'playlist', label: 'Playlist' },
  { id: 'settings', label: 'Settings' },
];

export const EditorialNav: React.FC<EditorialNavProps> = ({
  activeView,
  onSelectView,
  routineRunning,
  onPrimaryAction,
  onStopRoutine,
}) => {
  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#0f172a]/[0.07] bg-white/45 backdrop-blur-md">
      <div className="mx-auto grid w-full max-w-[1280px] grid-cols-2 items-center gap-8 px-6 py-5 sm:px-8 md:grid-cols-3">
        {/* Left Col: Instrument Serif 30px Wordmark + ® */}
        <div className="flex items-center justify-start">
          <button
            type="button"
            onClick={() => onSelectView('briefing')}
            aria-label="Jarvis PC home"
            className="font-display shrink-0 whitespace-nowrap bg-transparent p-0 text-[30px] leading-none font-normal tracking-[-0.02em] text-[#0f172a] transition-opacity hover:opacity-75"
          >
            Jarvis<sup className="ml-0.5 align-super font-body text-[12px] font-medium">®</sup>
          </button>
        </div>

        {/* Center Col: 4 Single-Line Inter 14px Medium Links (40px spacing), Hidden on Mobile */}
        <nav
          aria-label="Main navigation"
          className="hidden items-center justify-center gap-[40px] md:flex"
        >
          {NAV_LINKS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectView(item.id)}
                className={`shrink-0 whitespace-nowrap bg-transparent p-0 font-body text-[14px] font-medium transition-colors ${
                  active
                    ? 'text-[#0f172a] underline decoration-[#0f172a]/55 decoration-[1.5px] underline-offset-8'
                    : 'text-[hsl(215,25%,32%)] hover:text-[#0f172a]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Col: Solid Black Pill Action Button */}
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={routineRunning ? onStopRoutine : onPrimaryAction}
            className="pill-cta-sm shrink-0 whitespace-nowrap"
          >
            {routineRunning ? 'Stop voice' : 'Greet me now'}
          </button>
        </div>
      </div>

      {/* Compact Mobile Navigation Row (<md only) */}
      <nav
        aria-label="Mobile navigation"
        className="mx-auto flex w-full max-w-[1280px] items-center justify-center gap-6 px-6 pb-4 md:hidden"
      >
        {NAV_LINKS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectView(item.id)}
              className={`shrink-0 whitespace-nowrap bg-transparent py-1 font-body text-[13px] font-medium transition-colors ${
                active
                  ? 'text-[#0f172a] underline decoration-[#0f172a]/60 decoration-[1.5px] underline-offset-4'
                  : 'text-[hsl(215,25%,32%)] hover:text-[#0f172a]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
