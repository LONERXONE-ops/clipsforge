import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutPanelLeft,
  Minus,
  Moon,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Sun,
  X,
  Zap,
  Search,
} from 'lucide-react';
import type { AppSettings } from '../types/cliforge';

interface TopBarProps {
  settings: AppSettings | null;
  onUpdateLayout: (patch: Partial<AppSettings>) => Promise<void>;
  onQuickIngest: (url: string, autoMode: boolean) => Promise<void>;
  onSyncAnalytics: () => Promise<void>;
  syncing: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  settings,
  onUpdateLayout,
  onQuickIngest,
  onSyncAnalytics,
  syncing,
}) => {
  const [url, setUrl] = useState('');
  const [autoMode, setAutoMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setLayoutOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || busy) return;
    setBusy(true);
    try {
      await onQuickIngest(url.trim(), autoMode);
      setUrl('');
    } finally {
      setBusy(false);
    }
  };

  const isLight = settings?.themeMode === 'solid_light';

  return (
    <header className="h-14 shrink-0 border-b border-[var(--cf-border)] bg-[var(--cf-canvas)] flex items-center justify-between px-5 gap-4 drag-region">
      {/* Clean Solid Forge Bar */}
      <form onSubmit={handleSubmit} className="flex-1 max-w-xl flex items-center gap-2 no-drag">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--cf-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste YouTube or Twitch URL to forge clips..."
            className="cf-input w-full pl-10 pr-3.5 py-2 rounded-xl text-xs"
          />
        </div>

        <button
          type="button"
          onClick={() => setAutoMode((v) => !v)}
          title="Autopilot: auto-render and schedule clips after download"
          className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
            autoMode
              ? 'bg-[#172554] border-[#1d4ed8] text-white'
              : 'cf-btn-secondary'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          Auto
        </button>

        <button
          type="submit"
          disabled={busy || !url.trim()}
          className="cf-btn-primary px-4 py-2 rounded-xl text-xs whitespace-nowrap cursor-pointer"
        >
          {busy ? 'Starting...' : 'Forge Clips'}
        </button>
      </form>

      {/* Right Utility & Layout Controls */}
      <div className="flex items-center gap-2 no-drag">
        <button
          onClick={() => void onSyncAnalytics()}
          disabled={syncing}
          className="cf-btn-secondary px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          title="Sync latest analytics across connected accounts"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-[#1d4ed8]' : ''}`} />
          Sync
        </button>

        {/* Layout Controls Popover */}
        <div className="relative" ref={popRef}>
          <button
            onClick={() => setLayoutOpen((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition-colors ${
              layoutOpen
                ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                : 'cf-btn-secondary'
            }`}
            title="Layout & Theme Controls"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Layout
          </button>

          {layoutOpen && settings && (
            <div className="animate-cf-modal absolute right-0 mt-2 w-72 rounded-2xl border border-[var(--cf-border-strong)] bg-[var(--cf-surface)] p-4 shadow-2xl z-50 space-y-4">
              <div className="text-[11px] font-mono-code uppercase tracking-wider text-[var(--cf-text-muted)]">
                Workspace Layout Controls
              </div>

              {/* Surface Theme: Solid Dark vs Solid Light */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--cf-text)]">Surface Theme</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => void onUpdateLayout({ themeMode: 'solid_dark' })}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      !isLight
                        ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                        : 'cf-btn-secondary'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" /> Solid Black
                  </button>
                  <button
                    onClick={() => void onUpdateLayout({ themeMode: 'solid_light' })}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      isLight
                        ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                        : 'cf-btn-secondary'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" /> Crisp White
                  </button>
                </div>
              </div>

              {/* Sidebar Mode */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--cf-text)]">Navigation Rail</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => void onUpdateLayout({ sidebarMode: 'expanded' })}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      settings.sidebarMode === 'expanded'
                        ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                        : 'cf-btn-secondary'
                    }`}
                  >
                    <LayoutPanelLeft className="w-3.5 h-3.5" /> Expanded
                  </button>
                  <button
                    onClick={() => void onUpdateLayout({ sidebarMode: 'rail' })}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      settings.sidebarMode === 'rail'
                        ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                        : 'cf-btn-secondary'
                    }`}
                  >
                    Slim Rail
                  </button>
                </div>
              </div>

              {/* Density */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--cf-text)]">Spacing Density</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['comfortable', 'compact'] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => void onUpdateLayout({ layoutDensity: d })}
                      className={`py-1.5 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                        settings.layoutDensity === d
                          ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                          : 'cf-btn-secondary'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="pt-2 border-t border-[var(--cf-border)] space-y-2 text-xs">
                <label className="flex items-center justify-between cursor-pointer text-[var(--cf-text-2)]">
                  <span>Show Bottom Dock</span>
                  <input
                    type="checkbox"
                    checked={settings.showBottomDock}
                    onChange={(e) => void onUpdateLayout({ showBottomDock: e.target.checked })}
                    className="accent-[#1d4ed8] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer text-[var(--cf-text-2)]">
                  <span>Reduced Motion</span>
                  <input
                    type="checkbox"
                    checked={settings.reducedMotion}
                    onChange={(e) => void onUpdateLayout({ reducedMotion: e.target.checked })}
                    className="accent-[#1d4ed8] w-4 h-4"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="w-px h-5 bg-[var(--cf-border)] mx-0.5" />

        {/* Native Window Controls */}
        <button
          onClick={() => window.cliforge.window.minimize()}
          className="w-8 h-8 rounded-lg hover:bg-[var(--cf-surface-hover)] flex items-center justify-center text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] transition-colors cursor-pointer"
          aria-label="Minimize"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          onClick={() => window.cliforge.window.maximize()}
          className="w-8 h-8 rounded-lg hover:bg-[var(--cf-surface-hover)] flex items-center justify-center text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] transition-colors cursor-pointer"
          aria-label="Maximize"
        >
          <Square className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => window.cliforge.window.close()}
          className="w-8 h-8 rounded-lg hover:bg-[#dc2626] flex items-center justify-center text-[var(--cf-text-muted)] hover:text-white transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
