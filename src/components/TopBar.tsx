import React, { useState } from 'react';
import { Minus, Square, X, Zap, RefreshCw, Sparkles } from 'lucide-react';

interface TopBarProps {
  onQuickIngest: (url: string, autoMode: boolean) => Promise<void>;
  onSyncAnalytics: () => Promise<void>;
  syncing: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({ onQuickIngest, onSyncAnalytics, syncing }) => {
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
    <header className="h-14 shrink-0 border-b border-[#64DBE8]/15 bg-[#04141E]/95 backdrop-blur-xl flex items-center justify-between px-4 gap-4 drag-region">
      {/* Quick URL Forge Bar */}
      <form onSubmit={handleSubmit} className="flex-1 max-w-2xl flex items-center gap-2 no-drag">
        <div className="relative flex-1">
          <Sparkles className="w-4 h-4 text-[var(--vx-accent)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste any YouTube or Twitch URL to forge viral clips..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#071D2B] border border-[#64DBE8]/20 text-sm text-white placeholder:text-[#6f9aa6] focus:outline-none focus:border-[#64DBE8] transition-colors"
          />
        </div>
        <button
          type="button"
          onClick={() => setAutoMode((v) => !v)}
          title="Full Autopilot: auto-render and schedule top clips to connected accounts"
          className={`px-3 py-2 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all cursor-pointer ${
            autoMode
              ? 'border-[var(--vx-accent)]/60 bg-[var(--vx-accent-soft)] text-white'
              : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          Auto
        </button>
        <button
          type="submit"
          disabled={busy || !url.trim()}
          className="vixen-btn-primary px-4 py-2 rounded-xl text-xs whitespace-nowrap cursor-pointer"
        >
          {busy ? 'Forging...' : 'Forge Clips'}
        </button>
      </form>

      {/* Right controls */}
      <div className="flex items-center gap-2 no-drag">
        <button
          onClick={() => void onSyncAnalytics()}
          disabled={syncing}
          className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-zinc-300 flex items-center gap-1.5 transition-colors cursor-pointer"
          title="Sync live analytics across all connected accounts"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-[var(--vx-accent)]' : ''}`} />
          Sync Stats
        </button>

        <div className="w-px h-5 bg-white/10 mx-1" />

        <button
          onClick={() => window.cliforge.window.minimize()}
          className="w-8 h-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
          aria-label="Minimize"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          onClick={() => window.cliforge.window.maximize()}
          className="w-8 h-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
          aria-label="Maximize"
        >
          <Square className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => window.cliforge.window.close()}
          className="w-8 h-8 rounded-lg hover:bg-red-500/80 flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
