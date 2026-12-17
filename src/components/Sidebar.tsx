import React from 'react';
import {
  ArrowDownToLine,
  BarChart3,
  CalendarClock,
  Film,
  LayoutGrid,
  Link2,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Settings,
} from 'lucide-react';
import type { SidebarMode } from '../types/cliforge';
import logoIcon from '../assets/logo-icon.png';

export type NavTab =
  | 'dashboard'
  | 'ingest'
  | 'studio'
  | 'calendar'
  | 'accounts'
  | 'analytics'
  | 'updates'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  sidebarMode: SidebarMode;
  onToggleSidebarMode: () => void;
  counts: {
    activeJobs: number;
    clipsReady: number;
    scheduled: number;
    accounts: number;
  };
  updateAvailable: boolean;
  currentVersion: string;
}

interface NavDef {
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  badgeKey?: keyof SidebarProps['counts'];
}

const STUDIO_NAV: NavDef[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutGrid },
  { id: 'ingest', label: 'Ingest & Watchlist', icon: Radio, badgeKey: 'activeJobs' },
  { id: 'studio', label: 'Clip Studio', icon: Film, badgeKey: 'clipsReady' },
];

const PUBLISH_NAV: NavDef[] = [
  { id: 'calendar', label: 'Scheduler', icon: CalendarClock, badgeKey: 'scheduled' },
  { id: 'accounts', label: 'Social Accounts', icon: Link2, badgeKey: 'accounts' },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

const SYSTEM_NAV: NavDef[] = [
  { id: 'updates', label: 'Updates', icon: ArrowDownToLine },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelect,
  sidebarMode,
  onToggleSidebarMode,
  counts,
  updateAvailable,
  currentVersion,
}) => {
  const isRail = sidebarMode === 'rail';

  const renderNavButton = (item: NavDef) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const badgeVal = item.badgeKey ? counts[item.badgeKey] : 0;
    const showNew = item.id === 'updates' && updateAvailable;

    if (isRail) {
      return (
        <button
          key={item.id}
          onClick={() => onSelect(item.id)}
          title={item.label}
          className={`relative w-11 h-11 mx-auto rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            active
              ? 'bg-white text-black'
              : 'text-[#8e95a5] hover:text-white hover:bg-[#151821]'
          }`}
        >
          <Icon className="w-[19px] h-[19px]" />
          {showNew ? (
            <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#1d4ed8] border-2 border-black" />
          ) : badgeVal > 0 ? (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1d4ed8] text-white text-[10px] font-mono-code font-bold flex items-center justify-center">
              {badgeVal > 9 ? '9+' : badgeVal}
            </span>
          ) : null}
        </button>
      );
    }

    return (
      <button
        key={item.id}
        onClick={() => onSelect(item.id)}
        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
          active
            ? 'bg-[#1d4ed8] text-white font-semibold'
            : 'text-[#9ca3af] hover:text-white hover:bg-[#12151f]'
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#6b7280]'}`} />
          <span className="truncate">{item.label}</span>
        </span>
        {showNew ? (
          <span className="text-[10px] font-mono-code uppercase px-2 py-0.5 rounded-md bg-white text-black font-bold">
            New
          </span>
        ) : badgeVal > 0 ? (
          <span
            className={`text-[11px] font-mono-code px-2 py-0.5 rounded-md font-semibold ${
              active ? 'bg-[#172554] text-white' : 'bg-[#151822] text-[#cbd5e1]'
            }`}
          >
            {badgeVal}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <aside
      className={`shrink-0 h-full bg-black text-white flex flex-col justify-between transition-[width] duration-200 select-none ${
        isRail ? 'w-[68px] py-3 px-2' : 'w-[228px] py-4 px-3.5'
      }`}
    >
      {/* Top Brand + Primary Nav */}
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Header */}
        <div
          className={`flex items-center ${
            isRail ? 'justify-center pb-4' : 'justify-between px-1.5 pb-5'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={logoIcon}
              alt="Cliforge"
              className="w-9 h-9 rounded-xl shrink-0"
            />
            {!isRail && (
              <div className="min-w-0">
                <div className="font-display font-bold text-[15px] tracking-tight text-white leading-none">
                  CLIFORGE
                </div>
                <div className="text-[10px] font-mono-code text-[#6b7280] mt-1">
                  v{currentVersion} • Studio
                </div>
              </div>
            )}
          </div>
          {!isRail && (
            <button
              onClick={onToggleSidebarMode}
              title="Switch to compact icon rail"
              className="w-7 h-7 rounded-lg text-[#6b7280] hover:text-white hover:bg-[#151821] flex items-center justify-center cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto space-y-5">
          <div className="space-y-1">
            {!isRail && (
              <div className="px-3 pb-1 text-[10px] font-mono-code uppercase tracking-widest text-[#525a6e]">
                Studio
              </div>
            )}
            {STUDIO_NAV.map(renderNavButton)}
          </div>

          <div className="space-y-1">
            {!isRail ? (
              <div className="px-3 pb-1 text-[10px] font-mono-code uppercase tracking-widest text-[#525a6e]">
                Distribute
              </div>
            ) : (
              <div className="w-7 h-px bg-[#1f2433] mx-auto my-2" />
            )}
            {PUBLISH_NAV.map(renderNavButton)}
          </div>
        </nav>
      </div>

      {/* Bottom System Rail */}
      <div className="pt-3 border-t border-[#181b25] space-y-1">
        {SYSTEM_NAV.map(renderNavButton)}
        {isRail && (
          <button
            onClick={onToggleSidebarMode}
            title="Expand sidebar"
            className="w-11 h-10 mx-auto rounded-xl flex items-center justify-center text-[#6b7280] hover:text-white hover:bg-[#151821] cursor-pointer mt-1"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
      </div>
    </aside>
  );
};
