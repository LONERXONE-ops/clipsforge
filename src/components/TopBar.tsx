import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutPanelLeft,
  Minus,
  Moon,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Square,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import type { AppSettings } from '../types/cliforge';
import { ToggleSwitch } from './SelectDropdown';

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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLayoutOpen(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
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
    <header className="h-16 shrink-0 border-b border-[var(--cf-border)] bg-[var(--cf-canvas)] flex items-center justify-between px-6 gap-6 drag-region">
      {/* Forge URL Input */}
      <form onSubmit={handleSubmit} className="flex-1 max-w-2xl flex items-center gap-2.5 no-drag">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--cf-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste a YouTube or Twitch link to forge viral clips..."
            className="cf-input w-full h-10 pl-10 pr-4 rounded-xl text-xs"
          />
        </div>

        <button
          type="button"
          onClick={() => setAutoMode((v) => !v)}
          title="Autopilot: auto-render and schedule detected clips"
          className={`h-10 px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
            autoMode
              ? 'bg-[#172554] border-[#1d4ed8] text-white'
              : 'cf-btn-secondary'
          }`}
        >
          <Zap className="w-3.5 h-3.5 shrink-0" />
          <span>Auto</span>
        </button>

        <button
          type="submit"
          disabled={busy || !url.trim()}
          className="cf-btn-primary h-10 px-5 rounded-xl text-xs whitespace-nowrap cursor-pointer shrink-0"
        >
          {busy ? 'Starting...' : 'Forge Clips'}
        </button>
      </form>

      {/* Right Utility Controls */}
      <div className="flex items-center gap-2.5 no-drag shrink-0">
        <button
          onClick={() => void onSyncAnalytics()}
          disabled={syncing}
          className="cf-btn-secondary h-9 px-3.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
          title="Sync latest account analytics"
        >
          <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin text-[#2563eb]' : ''}`} />
          <span>Sync</span>
        </button>

        {/* Layout Controls Popover */}
        <div className="relative" ref={popRef}>
          <button
            onClick={() => setLayoutOpen((v) => !v)}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
              layoutOpen
                ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                : 'cf-btn-secondary'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Layout</span>
          </button>

          {layoutOpen && settings && (
            <div className="animate-cf-dropdown absolute right-0 mt-2 w-80 rounded-2xl border border-[var(--cf-border-strong)] bg-[var(--cf-surface)] p-5 shadow-2xl z-50 space-y-5">
              <div className="text-[11px] font-mono-code uppercase tracking-wider text-[var(--cf-text-muted)]">
                Workspace Layout
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--cf-text)]">Surface Theme</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => void onUpdateLayout({ themeMode: 'solid_dark' })}
                    className={`h-9 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 cursor-pointer ${
                      !isLight ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white' : 'cf-btn-secondary'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5 shrink-0" /> Solid Black
                  </button>
                  <button
                    onClick={() => void onUpdateLayout({ themeMode: 'solid_light' })}
                    className={`h-9 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 cursor-pointer ${
                      isLight ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white' : 'cf-btn-secondary'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5 shrink-0" /> Crisp White
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--cf-text)]">Navigation Rail</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => void onUpdateLayout({ sidebarMode: 'expanded' })}
                    className={`h-9 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 cursor-pointer ${
                      settings.sidebarMode === 'expanded'
                        ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                        : 'cf-btn-secondary'
                    }`}
                  >
                    <LayoutPanelLeft className="w-3.5 h-3.5 shrink-0" /> Expanded
                  </button>
                  <button
                    onClick={() => void onUpdateLayout({ sidebarMode: 'rail' })}
                    className={`h-9 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 cursor-pointer ${
                      settings.sidebarMode === 'rail'
                        ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                        : 'cf-btn-secondary'
                    }`}
                  >
                    Slim Rail
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--cf-text)]">Spacing Density</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['comfortable', 'compact'] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => void onUpdateLayout({ layoutDensity: d })}
                      className={`h-9 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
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

              <div className="pt-4 border-t border-[var(--cf-border)] space-y-3.5">
                <ToggleSwitch
                  checked={settings.showBottomDock}
                  onChange={(val) => void onUpdateLayout({ showBottomDock: val })}
                  label="Bottom Status Dock"
                />
                <ToggleSwitch
                  checked={settings.reducedMotion}
                  onChange={(val) => void onUpdateLayout({ reducedMotion: val })}
                  label="Reduced Motion"
                />
              </div>
            </div>
          )}
        </div>

        <div className="w-px h-5 bg-[var(--cf-border)] mx-1" />

        <div className="flex items-center gap-1">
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
      </div>
    </header>
  );
};
