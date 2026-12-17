import React from 'react';
import {
  Activity,
  ArrowDownToLine,
  BarChart3,
  CalendarClock,
  Film,
  Flame,
  Link2,
  Radio,
  Settings,
} from 'lucide-react';
import type { BinaryStatus } from '../types/cliforge';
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
  counts: {
    activeJobs: number;
    clipsReady: number;
    scheduled: number;
    accounts: number;
  };
  binaries: BinaryStatus | null;
  autopilotEnabled: boolean;
  updateAvailable: boolean;
  currentVersion: string;
}

const navItems: Array<{
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  badgeKey?: keyof SidebarProps['counts'];
}> = [
  { id: 'dashboard', label: 'Command Center', icon: Flame },
  { id: 'ingest', label: 'Ingest & Watchlist', icon: Radio, badgeKey: 'activeJobs' },
  { id: 'studio', label: 'Clip Studio', icon: Film, badgeKey: 'clipsReady' },
  { id: 'calendar', label: 'Scheduler & Queue', icon: CalendarClock, badgeKey: 'scheduled' },
  { id: 'accounts', label: 'Social Connectors', icon: Link2, badgeKey: 'accounts' },
  { id: 'analytics', label: 'Analytics Monitor', icon: BarChart3 },
  { id: 'updates', label: 'Updates', icon: ArrowDownToLine },
  { id: 'settings', label: 'Engine & Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelect,
  counts,
  binaries,
  autopilotEnabled,
  updateAvailable,
  currentVersion,
}) => {
  return (
    <aside className="w-60 shrink-0 h-full flex flex-col border-r border-[#64DBE8]/15 bg-[#04141E]/95 backdrop-blur-xl">
      {/* Uploaded Brand Logo Lockup */}
      <div className="px-5 py-4 flex items-center gap-3 border-b border-[#64DBE8]/12">
        <img
          src={logoIcon}
          alt="Cliforge Logo"
          className="w-10 h-10 rounded-xl shrink-0 border border-[#64DBE8]/30 shadow-[0_0_20px_-4px_rgba(100,219,232,0.4)]"
        />
        <div className="min-w-0">
          <div className="font-display font-bold text-lg tracking-tight text-white leading-none flex items-center gap-1.5">
            CLIFORGE
            <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-[#64DBE8]/15 text-[#64DBE8] font-semibold">
              v{currentVersion}
            </span>
          </div>
          <p className="text-[11px] text-[#7ea7b3] mt-1 truncate">Automated Clipping Studio</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const badgeVal = item.badgeKey ? counts[item.badgeKey] : 0;
          const isUpdatesPill = item.id === 'updates' && updateAvailable;

          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                active
                  ? 'text-white shadow-lg'
                  : 'text-[#8bb5c1] hover:text-white hover:bg-[#64DBE8]/[0.07]'
              }`}
              style={
                active
                  ? {
                      background:
                        'linear-gradient(90deg, rgba(255, 109, 4, 0.18) 0%, rgba(100, 219, 232, 0.08) 100%)',
                      border: '1px solid rgba(255, 109, 4, 0.5)',
                    }
                  : { border: '1px solid transparent' }
              }
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`w-4 h-4 ${
                    active
                      ? 'text-[#FF6D04]'
                      : isUpdatesPill
                        ? 'text-[#64DBE8]'
                        : 'text-[#5b8794]'
                  }`}
                />
                <span>{item.label}</span>
              </span>

              {isUpdatesPill ? (
                <span className="text-[10px] font-mono-code uppercase px-2 py-0.5 rounded-full bg-[#FF6D04] text-[#04141E] font-bold">
                  New
                </span>
              ) : badgeVal > 0 ? (
                <span
                  className={`text-[11px] font-mono-code px-2 py-0.5 rounded-full ${
                    active
                      ? 'bg-[#FF6D04] text-[#04141E] font-bold'
                      : 'bg-[#64DBE8]/12 text-[#64DBE8]'
                  }`}
                >
                  {badgeVal}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Engine Status Footer */}
      <div className="p-3.5 border-t border-[#64DBE8]/12 space-y-2.5">
        <div className="rounded-xl bg-[#071D2B]/90 border border-[#64DBE8]/15 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9ac7d2] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#FF6D04]" />
              Autopilot
            </span>
            <span
              className={`text-[10px] font-mono-code uppercase px-1.5 py-0.5 rounded ${
                autopilotEnabled
                  ? 'bg-[#64DBE8]/15 text-[#64DBE8]'
                  : 'bg-white/10 text-zinc-400'
              }`}
            >
              {autopilotEnabled ? 'Active' : 'Paused'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 text-[#8bb5c1]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  binaries?.ytDlpInstalled ? 'bg-[#64DBE8]' : 'bg-[#FF6D04]'
                }`}
              />
              yt-dlp
            </div>
            <div className="flex items-center gap-1.5 text-[#8bb5c1]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  binaries?.ffmpegInstalled ? 'bg-[#64DBE8]' : 'bg-red-400'
                }`}
              />
              FFmpeg
            </div>
            <div className="flex items-center gap-1.5 text-[#8bb5c1] col-span-2">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  binaries?.clipsAiInstalled ? 'bg-emerald-400' : 'bg-[#FF6D04]'
                }`}
              />
              {binaries?.clipsAiInstalled ? 'ClipsAI + Local' : 'Local Fast Engine'}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
