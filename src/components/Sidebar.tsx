import React, { useState } from 'react';
import {
  ArrowDownToLine,
  BarChart3,
  CalendarClock,
  ChevronLeft,
  Film,
  LayoutGrid,
  Link2,
  Loader2,
  Radio,
  Search,
  Settings,
} from 'lucide-react';
import type { BinaryStatus, SidebarMode } from '../types/cliforge';
import { BrandMark } from './BrandMark';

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
  onOpenBinaries: () => void;
  sidebarMode: SidebarMode;
  onToggleSidebarMode: () => void;
  onOpenCommandPalette: () => void;
  counts: {
    activeJobs: number;
    clipsReady: number;
    scheduled: number;
    accounts: number;
  };
  binaries: BinaryStatus | null;
  binaryDownloadPct: number | null;
  updateAvailable: boolean;
  currentVersion: string;
}

interface NavDef {
  id: NavTab;
  label: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
  badgeKey?: keyof SidebarProps['counts'];
}

const STUDIO_NAV: NavDef[] = [
  { id: 'dashboard', label: 'Overview', shortcut: 'Ctrl+1', icon: LayoutGrid },
  { id: 'ingest', label: 'Ingest & Watchlist', shortcut: 'Ctrl+2', icon: Radio, badgeKey: 'activeJobs' },
  { id: 'studio', label: 'Clip Studio', shortcut: 'Ctrl+3', icon: Film, badgeKey: 'clipsReady' },
];

const PUBLISH_NAV: NavDef[] = [
  { id: 'calendar', label: 'Scheduler', shortcut: 'Ctrl+4', icon: CalendarClock, badgeKey: 'scheduled' },
  { id: 'accounts', label: 'Social Accounts', shortcut: 'Ctrl+5', icon: Link2, badgeKey: 'accounts' },
  { id: 'analytics', label: 'Analytics', shortcut: 'Ctrl+6', icon: BarChart3 },
];

const SYSTEM_NAV: NavDef[] = [
  { id: 'updates', label: 'Updates', shortcut: 'Ctrl+7', icon: ArrowDownToLine },
  { id: 'settings', label: 'Settings', shortcut: 'Ctrl+8', icon: Settings },
];

interface HoverTooltip {
  label: string;
  shortcut?: string;
  badge?: string | number;
  top: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelect,
  onOpenBinaries,
  sidebarMode,
  onToggleSidebarMode,
  onOpenCommandPalette,
  counts,
  binaries,
  binaryDownloadPct,
  updateAvailable,
  currentVersion,
}) => {
  const isRail = sidebarMode === 'rail';
  const [tooltip, setTooltip] = useState<HoverTooltip | null>(null);

  const showTooltip = (e: React.MouseEvent<HTMLElement>, data: Omit<HoverTooltip, 'top'>) => {
    if (!isRail) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({ ...data, top: rect.top + rect.height / 2 });
  };

  const hideTooltip = () => setTooltip(null);

  const engineReady = Boolean(binaries && binaries.ffmpegInstalled && binaries.ytDlpInstalled);
  const engineStateLabel =
    binaryDownloadPct !== null
      ? `Installing ${binaryDownloadPct}%`
      : counts.activeJobs > 0
        ? `${counts.activeJobs} active ${counts.activeJobs === 1 ? 'job' : 'jobs'}`
        : !binaries
          ? 'Checking engine...'
          : !binaries.ytDlpInstalled
            ? 'yt-dlp missing'
            : !binaries.ffmpegInstalled
              ? 'FFmpeg missing'
              : !binaries.jsRuntimeInstalled
                ? 'JS runtime needed'
                : 'Engine ready';

  const renderSectionHeader = (title: string) => (
    <div className="relative h-6 flex items-center select-none">
      {/* Expanded group title */}
      <span
        className={`pl-3 text-[10px] font-mono-code uppercase tracking-widest text-[#525a6e] whitespace-nowrap transition-[opacity,transform] duration-200 cf-dock-spring ${
          isRail ? 'opacity-0 -translate-x-2 pointer-events-none' : 'opacity-100 translate-x-0 delay-75'
        }`}
      >
        {title}
      </span>
      {/* Rail centered divider (same constant h-6 height so items never shift vertically) */}
      <span
        className={`absolute left-3 w-11 flex items-center justify-center transition-[opacity,transform] duration-200 cf-dock-spring pointer-events-none ${
          isRail ? 'opacity-100 scale-x-100 delay-75' : 'opacity-0 scale-x-50'
        }`}
      >
        <span className="w-6 h-px bg-[#1f2433]" />
      </span>
    </div>
  );

  const renderNavButton = (item: NavDef) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const badgeVal = item.badgeKey ? counts[item.badgeKey] : 0;
    const showNew = item.id === 'updates' && updateAvailable;
    const isLiveJobs = item.id === 'ingest' && badgeVal > 0;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          hideTooltip();
          onSelect(item.id);
        }}
        onMouseEnter={(e) =>
          showTooltip(e, {
            label: item.label,
            shortcut: item.shortcut,
            badge: showNew ? 'NEW' : badgeVal > 0 ? badgeVal : undefined,
          })
        }
        onMouseLeave={hideTooltip}
        aria-current={active ? 'page' : undefined}
        className={`group relative w-full h-10 rounded-xl border flex items-center overflow-hidden transition-[background-color,border-color,color] duration-150 cursor-pointer ${
          active
            ? 'bg-[#172554] border-[#1d4ed8] text-white'
            : 'bg-transparent border-transparent text-[#8e95a5] hover:text-white hover:bg-[#10131c]'
        }`}
      >
        {/* Smooth active left accent bar */}
        <span
          className={`absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#3b82f6] transition-all duration-200 cf-dock-spring ${
            active ? 'opacity-100 scale-y-100' : 'opacity-0 scale-y-0'
          }`}
        />

        {/* Fixed w-11 icon axis — NEVER shifts horizontally between 68px rail and 236px expanded */}
        <span className="relative w-11 h-10 shrink-0 flex items-center justify-center">
          <Icon
            className={`w-[17px] h-[17px] shrink-0 transition-transform duration-150 ${
              active ? 'text-white' : 'text-[#6f7789] group-hover:text-white group-hover:scale-105'
            }`}
          />
          {/* Compact corner indicator (visible smoothly only in rail mode) */}
          {showNew ? (
            <span
              className={`absolute top-2 right-2 flex h-2.5 w-2.5 transition-all duration-150 ${
                isRail ? 'opacity-100 scale-100 delay-100' : 'opacity-0 scale-50 pointer-events-none'
              }`}
            >
              <span className="cf-live-ping absolute inline-flex h-full w-full rounded-full bg-[#3b82f6]" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#1d4ed8] border border-black" />
            </span>
          ) : badgeVal > 0 ? (
            <span
              className={`absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#1d4ed8] text-white text-[9px] font-mono-code font-bold flex items-center justify-center border border-black transition-all duration-150 ${
                isRail ? 'opacity-100 scale-100 delay-100' : 'opacity-0 scale-50 pointer-events-none'
              }`}
            >
              {badgeVal > 9 ? '9+' : badgeVal}
            </span>
          ) : null}
        </span>

        {/* Staged label + expanded badge */}
        <span
          className={`flex-1 min-w-0 pr-2.5 flex items-center justify-between gap-2 whitespace-nowrap overflow-hidden transition-[opacity,transform] cf-dock-spring ${
            isRail
              ? 'opacity-0 -translate-x-2 duration-100 pointer-events-none'
              : 'opacity-100 translate-x-0 duration-200 delay-75'
          }`}
        >
          <span className={`truncate text-[13px] ${active ? 'font-semibold text-white' : 'font-medium'}`}>
            {item.label}
          </span>

          {showNew ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono-code uppercase px-2 py-0.5 rounded-full bg-white text-black font-bold shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1d4ed8]" />
              New
            </span>
          ) : badgeVal > 0 ? (
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-mono-code px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                active ? 'bg-[#1d4ed8] text-white' : 'bg-[#151822] text-[#cbd5e1]'
              }`}
            >
              {isLiveJobs && <span className="w-1.5 h-1.5 rounded-full bg-[#60a5fa] cf-live-ping" />}
              {badgeVal}
            </span>
          ) : null}
        </span>
      </button>
    );
  };

  return (
    <aside
      className={`relative shrink-0 h-full bg-black text-white flex flex-col justify-between py-4 px-3 select-none transition-[width] duration-[280ms] cf-dock-spring z-20 ${
        isRail ? 'w-[68px]' : 'w-[236px]'
      }`}
    >
      {/* Anchored Edge Seam Toggle Handle (never teleports between top & bottom!) */}
      <button
        type="button"
        onClick={() => {
          hideTooltip();
          onToggleSidebarMode();
        }}
        title={isRail ? 'Expand side dock (Ctrl+B)' : 'Collapse side dock (Ctrl+B)'}
        aria-label={isRail ? 'Expand side dock' : 'Collapse side dock'}
        className="absolute top-[52px] -right-3 z-30 w-6 h-6 rounded-full bg-[#090b10] border border-[#2b354d] text-[#9ca3af] hover:bg-[#1d4ed8] hover:border-[#1d4ed8] hover:text-white flex items-center justify-center transition-colors duration-150 cursor-pointer"
      >
        <ChevronLeft
          className={`w-3.5 h-3.5 transition-transform duration-[280ms] cf-dock-spring ${
            isRail ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      {/* Top Section: Brand + Quick Jump + Navigation Groups */}
      <div className="flex flex-col min-h-0 flex-1">
        {/* Unified Brand Header on the exact w-11 icon axis */}
        <div className="h-11 flex items-center overflow-hidden mb-3">
          <div className="w-11 h-11 shrink-0 flex items-center justify-center">
            <BrandMark size="sm" />
          </div>
          <div
            className={`min-w-0 pl-1.5 whitespace-nowrap overflow-hidden transition-[opacity,transform] cf-dock-spring ${
              isRail
                ? 'opacity-0 -translate-x-2 duration-100 pointer-events-none'
                : 'opacity-100 translate-x-0 duration-200 delay-75'
            }`}
          >
            <div className="font-display font-bold text-[15px] tracking-tight text-white leading-none">
              CLIFORGE
            </div>
            <div className="text-[10px] font-mono-code text-[#6b7280] mt-1">
              v{currentVersion}
            </div>
          </div>
        </div>

        {/* Quick Command Palette Trigger (Ctrl+K) */}
        <button
          type="button"
          onClick={() => {
            hideTooltip();
            onOpenCommandPalette();
          }}
          onMouseEnter={(e) => showTooltip(e, { label: 'Command Palette', shortcut: 'Ctrl+K' })}
          onMouseLeave={hideTooltip}
          className="w-full h-9 mb-4 rounded-xl bg-[#0a0c12] border border-[#1a2030] hover:border-[#2b354d] hover:bg-[#10131d] text-[#8e95a5] hover:text-white flex items-center overflow-hidden transition-colors cursor-pointer"
        >
          <span className="w-11 h-9 shrink-0 flex items-center justify-center">
            <Search className="w-3.5 h-3.5 shrink-0" />
          </span>
          <span
            className={`flex-1 min-w-0 pr-2.5 flex items-center justify-between gap-2 whitespace-nowrap overflow-hidden transition-[opacity,transform] cf-dock-spring ${
              isRail
                ? 'opacity-0 -translate-x-2 duration-100 pointer-events-none'
                : 'opacity-100 translate-x-0 duration-200 delay-75'
            }`}
          >
            <span className="text-[12px] text-[#7f8aa3]">Quick Jump...</span>
            <kbd className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-[#141824] border border-[#232b40] text-[#9ca3af]">
              Ctrl K
            </kbd>
          </span>
        </button>

        {/* Scrollable Navigation Groups */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden space-y-4">
          <div className="space-y-1">
            {renderSectionHeader('Studio')}
            {STUDIO_NAV.map(renderNavButton)}
          </div>

          <div className="space-y-1">
            {renderSectionHeader('Distribution')}
            {PUBLISH_NAV.map(renderNavButton)}
          </div>
        </nav>
      </div>

      {/* Footer: Live Engine Status + System Nav */}
      <div className="pt-3 border-t border-[#141824] space-y-1">
        <button
          type="button"
          onClick={() => {
            hideTooltip();
            if (counts.activeJobs > 0) onSelect('ingest');
            else onOpenBinaries();
          }}
          onMouseEnter={(e) =>
            showTooltip(e, {
              label: engineStateLabel,
              badge: counts.activeJobs > 0 ? `${counts.activeJobs}` : undefined,
            })
          }
          onMouseLeave={hideTooltip}
          className="w-full h-9 rounded-lg bg-[#090b10] border border-[#161b29] hover:border-[#2b354d] flex items-center overflow-hidden transition-colors cursor-pointer mb-1.5"
        >
          <span className="w-11 h-9 shrink-0 flex items-center justify-center">
            {counts.activeJobs > 0 || binaryDownloadPct !== null || !binaries ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3b82f6]" />
            ) : (
              <span className="relative flex h-2 w-2">
                {engineReady && (
                  <span className="cf-live-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-75" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    engineReady ? 'bg-[#16a34a]' : 'bg-[#d97706]'
                  }`}
                />
              </span>
            )}
          </span>
          <span
            className={`flex-1 min-w-0 pr-2.5 flex items-center justify-between whitespace-nowrap overflow-hidden transition-[opacity,transform] cf-dock-spring ${
              isRail
                ? 'opacity-0 -translate-x-2 duration-100 pointer-events-none'
                : 'opacity-100 translate-x-0 duration-200 delay-75'
            }`}
          >
            <span className="text-[11px] font-medium text-[#cbd5e1] truncate">{engineStateLabel}</span>
            <span className="text-[9px] font-mono-code uppercase text-[#64748b]">
              {binaries?.hasNvidiaGpu ? 'GPU' : 'CPU'}
            </span>
          </span>
        </button>

        {SYSTEM_NAV.map(renderNavButton)}
      </div>

      {/* Fixed Non-Clipping Rail Tooltip */}
      {isRail && tooltip && (
        <div
          style={{ top: tooltip.top }}
          className="fixed left-[76px] z-50 pointer-events-none animate-cf-tooltip flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-black border border-[#2b354d] text-white text-xs font-semibold whitespace-nowrap"
        >
          <span>{tooltip.label}</span>
          {tooltip.badge !== undefined && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#1d4ed8] text-white text-[10px] font-mono-code font-bold">
              {tooltip.badge}
            </span>
          )}
          {tooltip.shortcut && (
            <span className="text-[10px] font-mono-code text-[#7f8aa3] bg-[#0f1219] border border-[#1a2030] px-1.5 py-0.5 rounded">
              {tooltip.shortcut}
            </span>
          )}
        </div>
      )}
    </aside>
  );
};
