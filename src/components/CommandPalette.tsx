import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  BarChart3,
  CalendarClock,
  Film,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Link2,
  Moon,
  PanelLeft,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { ClipItem, SocialAccount, SourceVideo, ThemeMode } from '../types/cliforge';
import type { NavTab } from './Sidebar';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  clips: ClipItem[];
  sources: SourceVideo[];
  accounts: SocialAccount[];
  themeMode: ThemeMode;
  onNavigate: (tab: NavTab) => void;
  onOpenClip: (clipId: string) => void;
  onPickLocalVideo: () => Promise<void>;
  onImportClips: () => Promise<void>;
  onSyncAnalytics: () => Promise<void>;
  onToggleSidebar: () => void;
  onToggleTheme: () => void;
  onCheckUpdates: () => Promise<void>;
}

interface CommandItem {
  id: string;
  group: 'Actions' | 'Navigation' | 'Clips' | 'Sources' | 'Accounts';
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.FC<{ className?: string }>;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  clips,
  sources,
  accounts,
  themeMode,
  onNavigate,
  onOpenClip,
  onPickLocalVideo,
  onImportClips,
  onSyncAnalytics,
  onToggleSidebar,
  onToggleTheme,
  onCheckUpdates,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      // Quick Actions
      {
        id: 'act-import-clips',
        group: 'Actions',
        title: 'Import Clips into Clip Library',
        subtitle: 'Load multiple MP4s straight into Clip Studio',
        icon: FolderPlus,
        run: () => void onImportClips(),
      },
      {
        id: 'act-import-video',
        group: 'Actions',
        title: 'Ingest Local Video (MP4 / MKV)',
        subtitle: 'Import a full-length recording to detect viral moments',
        icon: FolderOpen,
        run: () => void onPickLocalVideo(),
      },
      {
        id: 'act-sync',
        group: 'Actions',
        title: 'Sync Live Account Analytics',
        subtitle: 'Refresh subscribers, views, thumbnails, and recent uploads',
        icon: RefreshCw,
        run: () => void onSyncAnalytics(),
      },
      {
        id: 'act-sidebar',
        group: 'Actions',
        title: 'Toggle Side Dock (Expand / Rail)',
        subtitle: 'Switch between compact icon rail and full labels',
        shortcut: 'Ctrl+B',
        icon: PanelLeft,
        run: () => onToggleSidebar(),
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: themeMode === 'solid_dark' ? 'Switch to Crisp White Theme' : 'Switch to Solid Black Theme',
        subtitle: 'Flat high-contrast architectural surface palette',
        icon: themeMode === 'solid_dark' ? Sun : Moon,
        run: () => onToggleTheme(),
      },
      {
        id: 'act-updates',
        group: 'Actions',
        title: 'Check GitHub Releases for Updates',
        subtitle: 'LONERXONE-ops/clipsforge',
        icon: ArrowDownToLine,
        run: () => {
          onNavigate('updates');
          void onCheckUpdates();
        },
      },

      // Navigation
      { id: 'nav-dashboard', group: 'Navigation', title: 'Overview', subtitle: 'Command Center', shortcut: 'Ctrl+1', icon: LayoutGrid, run: () => onNavigate('dashboard') },
      { id: 'nav-ingest', group: 'Navigation', title: 'Ingest & Watchlist', subtitle: 'Downloads & autopilot channels', shortcut: 'Ctrl+2', icon: Radio, run: () => onNavigate('ingest') },
      { id: 'nav-studio', group: 'Navigation', title: 'Clip Studio & Library', subtitle: `${clips.length} clips`, shortcut: 'Ctrl+3', icon: Film, run: () => onNavigate('studio') },
      { id: 'nav-calendar', group: 'Navigation', title: 'Scheduler & Queue', subtitle: 'Publishing slots & handoffs', shortcut: 'Ctrl+4', icon: CalendarClock, run: () => onNavigate('calendar') },
      { id: 'nav-accounts', group: 'Navigation', title: 'Social Accounts', subtitle: `${accounts.length} connected`, shortcut: 'Ctrl+5', icon: Link2, run: () => onNavigate('accounts') },
      { id: 'nav-analytics', group: 'Navigation', title: 'Analytics Monitor', subtitle: 'Views, outliers & CSV export', shortcut: 'Ctrl+6', icon: BarChart3, run: () => onNavigate('analytics') },
      { id: 'nav-updates', group: 'Navigation', title: 'Updates & Releases', subtitle: 'App versions & installers', shortcut: 'Ctrl+7', icon: ArrowDownToLine, run: () => onNavigate('updates') },
      { id: 'nav-settings', group: 'Navigation', title: 'Settings & Customization', subtitle: 'Theme, engine, binaries & automation', shortcut: 'Ctrl+8', icon: Settings, run: () => onNavigate('settings') },
    ];

    // Clips
    for (const c of clips.slice(0, 40)) {
      items.push({
        id: `clip-${c.id}`,
        group: 'Clips',
        title: c.title,
        subtitle: `Score ${c.viralScore} • ${Math.round(c.durationSec)}s • ${c.status}`,
        icon: Film,
        run: () => onOpenClip(c.id),
      });
    }

    // Sources
    for (const s of sources.slice(0, 20)) {
      items.push({
        id: `src-${s.id}`,
        group: 'Sources',
        title: s.title,
        subtitle: `${s.platform.toUpperCase()} • ${s.status}`,
        icon: Radio,
        run: () => onNavigate('ingest'),
      });
    }

    // Accounts
    for (const a of accounts) {
      items.push({
        id: `acc-${a.id}`,
        group: 'Accounts',
        title: `${a.displayName} (${a.handle})`,
        subtitle: `${a.platform.toUpperCase()} • ${a.followers.toLocaleString()} followers`,
        icon: Link2,
        run: () => onNavigate('accounts'),
      });
    }

    return items;
  }, [
    clips,
    sources,
    accounts,
    themeMode,
    onNavigate,
    onOpenClip,
    onPickLocalVideo,
    onImportClips,
    onSyncAnalytics,
    onToggleSidebar,
    onToggleTheme,
    onCheckUpdates,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.filter((it) => it.group === 'Actions' || it.group === 'Navigation' || it.group === 'Clips').slice(0, 14);
    }
    return allItems
      .filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          (it.subtitle || '').toLowerCase().includes(q) ||
          it.group.toLowerCase().includes(q),
      )
      .slice(0, 18);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((idx) => (filtered.length > 0 ? (idx + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((idx) => (filtered.length > 0 ? (idx - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = filtered[activeIdx];
        if (chosen) {
          onClose();
          chosen.run();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIdx, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 cf-modal-backdrop flex items-start justify-center pt-[12vh] px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-cf-modal w-full max-w-xl rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] overflow-hidden flex flex-col">
        {/* Search Header */}
        <div className="px-4 py-3.5 bg-black border-b border-[var(--cf-border)] flex items-center gap-3">
          <Search className="w-4 h-4 text-[#3b82f6] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to pages, clips, sources, accounts, or actions..."
            className="flex-1 bg-transparent text-sm text-white placeholder-[#7f8aa3] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-[#121622] border border-[#232b40] text-[#9ca3af] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[400px] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--cf-text-muted)]">
              No commands, pages, or clips match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onClose();
                    item.run();
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#172554] text-white'
                      : 'text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? 'bg-[#1d4ed8] border-[#3b82f6] text-white'
                          : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-text-muted)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.title}</div>
                      {item.subtitle && (
                        <div className={`text-[11px] truncate ${isSelected ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[9px] font-mono-code uppercase px-2 py-0.5 rounded-full ${
                        isSelected
                          ? 'bg-black/35 text-[#dbeafe]'
                          : 'bg-[var(--cf-surface-2)] text-[var(--cf-text-muted)]'
                      }`}
                    >
                      {item.group}
                    </span>
                    {item.shortcut && (
                      <kbd
                        className={`text-[10px] font-mono-code px-1.5 py-0.5 rounded border ${
                          isSelected
                            ? 'bg-black/40 border-[#3b82f6]/50 text-white'
                            : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-text-muted)]'
                        }`}
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Keyboard Hints Footer */}
        <div className="px-4 py-2.5 bg-black border-t border-[var(--cf-border)] flex items-center justify-between text-[10px] font-mono-code text-[#7f8aa3]">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
          </div>
          <span>Ctrl+L URL • Ctrl+B Dock</span>
        </div>
      </div>
    </div>
  );
};
