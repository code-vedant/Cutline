import {
  Activity,
  BarChart3,
  CheckSquare,
  Settings,
} from 'lucide-react';
import { ActiveTab } from '../types';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenSettings: () => void;
  userEmail: string | null;
}

const NAV_ITEMS: { id: ActiveTab; label: string; shortLabel: string; icon: typeof Activity }[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Today', icon: Activity },
  { id: 'diet', label: 'Diet Log', shortLabel: 'Diet', icon: CheckSquare },
  { id: 'progress', label: 'Progress', shortLabel: 'Progress', icon: BarChart3 },
];

const MOBILE_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Cutline',
  diet: 'Diet Log',
  progress: 'Progress',
};

export function Navbar({
  activeTab,
  onTabChange,
  onOpenSettings,
  userEmail,
}: NavbarProps) {
  return (
    <>
      {/* Top App Bar (native compact header on mobile, 3-zone header on desktop) */}
      <header className="sticky top-0 z-30 w-full bg-[#0a0a0a]/88 backdrop-blur-xl border-b border-white/[0.06] md:border-b-0 pt-safe">
        <div className="mx-auto flex h-12 md:h-[72px] max-w-6xl items-center justify-between gap-4 md:gap-8 px-4 sm:px-6 lg:px-8">
          {/* Mobile: Dynamic screen title / Desktop: Wordmark */}
          <button
            type="button"
            onClick={() => onTabChange('dashboard')}
            className="text-[17px] md:text-lg font-bold tracking-tight text-[#f5f5f5] whitespace-nowrap shrink-0 cursor-pointer active:opacity-75 transition-opacity"
          >
            <span className="md:hidden">{MOBILE_TITLES[activeTab]}</span>
            <span className="hidden md:inline">Cutline</span>
          </button>

          {/* Desktop Frosted-glass floating pill navigation bar */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 p-1 rounded-full frosted-pill"
          >
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-[#a3e635] text-[#0a0a0a] shadow-sm'
                      : 'text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={isActive ? 2.25 : 1.75} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Settings / Account trigger (icon button on mobile, labeled pill on desktop) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center justify-center md:gap-2 h-9 w-9 md:w-auto md:px-3.5 rounded-full bg-[#141414] border border-[#262626] text-xs font-medium text-[#e5e5e5] hover:border-[#404040] hover:bg-[#1a1a1a] active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Account, targets, and Supabase SQL"
            >
              <Settings className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#a3e635]" strokeWidth={2} />
              <span className="hidden md:inline">{userEmail ? 'Account' : 'Goals & SQL'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Native Docked Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 app-tab-bar pb-safe"
      >
        <div className="grid grid-cols-3 h-14 px-2">
          {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform cursor-pointer ${
                  isActive ? 'text-[#a3e635]' : 'text-[#737373]'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 h-[2px] w-10 rounded-full bg-[#a3e635]" />
                )}
                <Icon
                  className="w-[21px] h-[21px]"
                  strokeWidth={isActive ? 2.3 : 1.75}
                />
                <span
                  className={`text-[10px] leading-tight whitespace-nowrap ${
                    isActive ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
