import React, { useState } from 'react';
import {
  Minus,
  RefreshCw,
  Search,
  Square,
  X,
  Zap,
} from 'lucide-react';

interface TopBarProps {
  onQuickIngest: (url: string, autoMode: boolean) => Promise<void>;
  onSyncAnalytics: () => Promise<void>;
  onOpenCommandPalette: () => void;
  urlInputRef?: React.RefObject<HTMLInputElement | null>;
  syncing: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  onQuickIngest,
  onSyncAnalytics,
  onOpenCommandPalette,
  urlInputRef,
  syncing,
}) => {
  const [url, setUrl] = useState('');
  const [autoMode, setAutoMode] = useState(false);
  const [busy, setBusy] = useState(false);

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

  return (
    <header className="h-14 shrink-0 border-b border-[var(--cf-border)] bg-[var(--cf-canvas)] flex items-center justify-between px-5 gap-5 drag-region">
      {/* Forge URL Input */}
      <form onSubmit={handleSubmit} className="flex-1 max-w-2xl flex items-center gap-2 no-drag">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={urlInputRef}
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste a YouTube or Twitch link to forge viral clips... (Ctrl+L)"
            className="cf-input w-full h-9 pl-9 pr-3 rounded-md text-xs"
          />
        </div>

        <button
          type="button"
          onClick={() => setAutoMode((v) => !v)}
          title="Autopilot: auto-render and schedule detected clips"
          className={`h-9 px-3 rounded-md text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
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
          className="cf-btn-primary h-9 px-4 rounded-md text-xs whitespace-nowrap cursor-pointer shrink-0"
        >
          {busy ? 'Starting...' : 'Forge Clips'}
        </button>
      </form>

      {/* Right Utility & Window Controls */}
      <div className="flex items-center gap-2 no-drag shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="cf-btn-secondary h-8 px-2.5 rounded-md text-xs hidden sm:flex items-center gap-2 cursor-pointer"
          title="Open Command Palette (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] shrink-0" />
          <kbd className="text-[10px] font-mono-code text-[var(--cf-text-muted)]">Ctrl K</kbd>
        </button>

        <button
          onClick={() => void onSyncAnalytics()}
          disabled={syncing}
          className="cf-btn-secondary h-8 px-3 rounded-md text-xs flex items-center gap-1.5 cursor-pointer"
          title="Sync latest account analytics"
        >
          <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin text-[#2563eb]' : ''}`} />
          <span>Sync</span>
        </button>

        <div className="w-px h-5 bg-[var(--cf-border)] mx-0.5" />

        <div className="flex items-center gap-0.5">
          <button
            onClick={() => window.cliforge.window.minimize()}
            className="w-8 h-8 rounded hover:bg-[var(--cf-surface-hover)] flex items-center justify-center text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] transition-colors cursor-pointer"
            aria-label="Minimize"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={() => window.cliforge.window.maximize()}
            className="w-8 h-8 rounded hover:bg-[var(--cf-surface-hover)] flex items-center justify-center text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] transition-colors cursor-pointer"
            aria-label="Maximize"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.cliforge.window.close()}
            className="w-8 h-8 rounded hover:bg-[#dc2626] flex items-center justify-center text-[var(--cf-text-muted)] hover:text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
