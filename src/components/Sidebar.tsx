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
    const isLiveJobs = item.id === 'ingest' && badgeVal > 0;

    if (isRail) {
      return (
        <button
          key={item.id}
          onClick={() => onSelect(item.id)}
          title={item.label}
          className={`relative w-11 h-11 mx-auto rounded-xl flex items-center justify-center transition-all duration-150 cursor-pointer ${
            active
              ? 'bg-white text-black'
              : 'text-[#8e95a5] hover:text-white hover:bg-[#141722]'
          }`}
        >
          <Icon className="w-[18px] h-[18px] shrink-0" />
          {showNew ? (
            <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5">
              <span className="cf-live-ping absolute inline-flex h-full w-full rounded-full bg-[#3b82f6]" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#1d4ed8] border border-black" />
            </span>
          ) : badgeVal > 0 ? (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1d4ed8] text-white text-[10px] font-mono-code font-bold flex items-center justify-center border-2 border-black">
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
        className={`relative w-full h-10 flex items-center justify-between px-3.5 rounded-xl text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
          active
            ? 'bg-[#172554] text-white font-semibold'
            : 'text-[#9ca3af] hover:text-white hover:bg-[#12151f]'
        }`}
      >
        {active && (
          <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#3b82f6]" />
        )}
        <span className="flex items-center gap-3 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#6b7280]'}`} />
          <span className="truncate">{item.label}</span>
        </span>

        {showNew ? (
          <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-code uppercase px-2 py-0.5 rounded-md bg-white text-black font-bold shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1d4ed8]" />
            New
          </span>
        ) : badgeVal > 0 ? (
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-mono-code px-2 py-0.5 rounded-md font-semibold shrink-0 ${
              active ? 'bg-[#1d4ed8] text-white' : 'bg-[#151822] text-[#cbd5e1]'
            }`}
          >
            {isLiveJobs && <span className="w-1.5 h-1.5 rounded-full bg-[#60a5fa] cf-live-ping" />}
            {badgeVal}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <aside
      className={`shrink-0 h-full bg-black text-white flex flex-col justify-between transition-[width] duration-200 select-none ${
        isRail ? 'w-[72px] py-4 px-2.5' : 'w-[242px] py-5 px-4'
      }`}
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Header */}
        <div
          className={`flex items-center ${
            isRail ? 'justify-center pb-5' : 'justify-between px-1 pb-6'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <img src={logoIcon} alt="Cliforge" className="w-9 h-9 rounded-xl shrink-0" />
            {!isRail && (
              <div className="min-w-0">
                <div className="font-display font-bold text-[15px] tracking-tight text-white leading-none">
                  CLIFORGE
                </div>
                <div className="text-[11px] font-mono-code text-[#6b7280] mt-1">
                  v{currentVersion}
                </div>
              </div>
            )}
          </div>
          {!isRail && (
            <button
              onClick={onToggleSidebarMode}
              title="Collapse to icon rail"
              className="w-8 h-8 rounded-lg text-[#6b7280] hover:text-white hover:bg-[#151821] flex items-center justify-center cursor-pointer transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto space-y-6">
          <div className="space-y-1.5">
            {!isRail && (
              <div className="px-3.5 pb-1 text-[10px] font-mono-code uppercase tracking-widest text-[#525a6e]">
                Studio
              </div>
            )}
            {STUDIO_NAV.map(renderNavButton)}
          </div>

          <div className="space-y-1.5">
            {!isRail ? (
              <div className="px-3.5 pb-1 text-[10px] font-mono-code uppercase tracking-widest text-[#525a6e]">
                Distribution
              </div>
            ) : (
              <div className="w-8 h-px bg-[#1f2433] mx-auto my-2" />
            )}
            {PUBLISH_NAV.map(renderNavButton)}
          </div>
        </nav>
      </div>

      {/* System Controls */}
      <div className="pt-4 border-t border-[#181b25] space-y-1.5">
        {SYSTEM_NAV.map(renderNavButton)}
        {isRail && (
          <button
            onClick={onToggleSidebarMode}
            title="Expand sidebar"
            className="w-11 h-10 mx-auto rounded-xl flex items-center justify-center text-[#6b7280] hover:text-white hover:bg-[#151821] cursor-pointer mt-1.5 transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
      </div>
    </aside>
  );
};
