import React, { useState } from 'react';
import {
  FolderOpen,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Zap,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type {
  CaptionStyle,
  FramingMode,
  SocialAccount,
  SourceVideo,
  WatchlistChannel,
} from '../types/cliforge';
import { formatDuration, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';

interface IngestWatchlistProps {
  sources: SourceVideo[];
  watchlist: WatchlistChannel[];
  accounts: SocialAccount[];
  onIngestUrl: (params: {
    url: string;
    autoMode?: boolean;
    framingMode?: FramingMode;
    captionStyle?: CaptionStyle;
  }) => Promise<void>;
  onPickLocalVideo: (autoMode: boolean) => Promise<void>;
  onReanalyzeSource: (id: string) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onCreateWatchlist: (input: Omit<WatchlistChannel, 'id' | 'createdAt' | 'lastCheckedAt' | 'lastVideoId'>) => Promise<void>;
  onToggleWatchlist: (id: string, enabled: boolean) => Promise<void>;
  onCheckWatchlistNow: (id: string) => Promise<void>;
  onDeleteWatchlist: (id: string) => Promise<void>;
}

export const IngestWatchlist: React.FC<IngestWatchlistProps> = ({
  sources,
  watchlist,
  accounts,
  onIngestUrl,
  onPickLocalVideo,
  onReanalyzeSource,
  onDeleteSource,
  onCreateWatchlist,
  onToggleWatchlist,
  onCheckWatchlistNow,
  onDeleteWatchlist,
}) => {
  const [url, setUrl] = useState('');
  const [autoMode, setAutoMode] = useState(false);
  const [framing, setFraming] = useState<FramingMode>('smart_vertical');
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>('forge_signature');
  const [submitting, setSubmitting] = useState(false);

  // Watchlist form state
  const [showAddWatch, setShowAddWatch] = useState(false);
  const [chName, setChName] = useState('');
  const [chPlatform, setChPlatform] = useState<'youtube' | 'twitch'>('youtube');
  const [chUrl, setChUrl] = useState('');
  const [chPollMin, setChPollMin] = useState(30);
  const [chMinScore, setChMinScore] = useState(76);
  const [chMaxClips, setChMaxClips] = useState(4);
  const [chAutoSched, setChAutoSched] = useState(true);
  const [chTargets, setChTargets] = useState<string[]>([]);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onIngestUrl({ url: url.trim(), autoMode, framingMode: framing, captionStyle });
      setUrl('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chName.trim() || !chUrl.trim()) return;
    await onCreateWatchlist({
      name: chName.trim(),
      platform: chPlatform,
      channelUrl: chUrl.trim(),
      enabled: true,
      pollIntervalMin: chPollMin,
      minViralScore: chMinScore,
      maxClipsPerVideo: chMaxClips,
      defaultFraming: framing,
      defaultCaptionStyle: captionStyle,
      autoSchedule: chAutoSched,
      targetAccountIds: chTargets,
    });
    setChName('');
    setChUrl('');
    setShowAddWatch(false);
  };

  const toggleTargetAccount = (id: string) => {
    setChTargets((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Ingest & Channel Watchlist</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Pull YouTube videos, Twitch streams, or local files with yt-dlp — or put creators on full autopilot.
          </p>
        </div>
        <button
          onClick={() => setShowAddWatch((v) => !v)}
          className="vixen-btn-primary px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Autopilot Channel
        </button>
      </div>

      {/* Direct URL / Local File Ingest Panel */}
      <form onSubmit={handleIngest} className="vixen-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=...  or  https://www.twitch.tv/videos/..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.09] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--vx-accent)]/70"
          />
          <button
            type="button"
            onClick={() => void onPickLocalVideo(autoMode)}
            className="px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.1] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-[var(--vx-accent)]" />
            Local .MP4
          </button>
          <button
            type="submit"
            disabled={submitting || !url.trim()}
            className="vixen-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {submitting ? 'Starting...' : 'Ingest & Detect Clips'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400 pt-1 border-t border-white/[0.06]">
          <label className="flex items-center gap-2">
            <span>Framing:</span>
            <select
              value={framing}
              onChange={(e) => setFraming(e.target.value as FramingMode)}
              className="bg-[#071D2B] border border-[#64DBE8]/20 rounded-lg px-2.5 py-1 text-zinc-200 focus:outline-none"
            >
              <option value="smart_vertical">Smart 9:16 Vertical</option>
              <option value="split_gaming">Split-Screen (Gaming / Cam)</option>
              <option value="blur_pad">Blurred Cinema Pad 9:16</option>
              <option value="original">Original 16:9 (Best for X)</option>
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span>Captions:</span>
            <select
              value={captionStyle}
              onChange={(e) => setCaptionStyle(e.target.value as CaptionStyle)}
              className="bg-[#071D2B] border border-[#64DBE8]/20 rounded-lg px-2.5 py-1 text-zinc-200 focus:outline-none"
            >
              <option value="forge_signature">Forge Signature (Turquoise + Orange)</option>
              <option value="vixen_pop">Ember Pop (White + Flush Orange)</option>
              <option value="hormozi_gold">Hormozi Gold Bold</option>
              <option value="neon_cyber">Neon Cyber Glow</option>
              <option value="clean_minimal">Clean Minimal Pill</option>
              <option value="none">No Burned Captions</option>
            </select>
          </label>

          <label className="flex items-center gap-2 cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={autoMode}
              onChange={(e) => setAutoMode(e.target.checked)}
              className="accent-[var(--vx-accent)] w-4 h-4"
            />
            <span className="text-zinc-200 font-medium flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-[var(--vx-accent)]" />
              Full Autopilot (Auto-Render & Schedule Queue)
            </span>
          </label>
        </div>
      </form>

      {/* Add Watchlist Channel Drawer */}
      {showAddWatch && (
        <form onSubmit={handleAddWatchlist} className="vixen-card rounded-2xl p-5 border border-[var(--vx-accent)]/40 space-y-4">
          <h2 className="font-display font-semibold text-base text-white flex items-center gap-2">
            <Radio className="w-4 h-4 text-[var(--vx-accent)]" />
            New Automated Channel Watchlist Rule
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              placeholder="Creator / Channel Name"
              className="px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.09] text-sm text-white"
              required
            />
            <select
              value={chPlatform}
              onChange={(e) => setChPlatform(e.target.value as 'youtube' | 'twitch')}
              className="px-3.5 py-2 rounded-xl bg-[#071D2B] border border-[#64DBE8]/20 text-sm text-white"
            >
              <option value="youtube">YouTube Channel</option>
              <option value="twitch">Twitch Streamer</option>
            </select>
            <input
              value={chUrl}
              onChange={(e) => setChUrl(e.target.value)}
              placeholder="https://www.youtube.com/@creator"
              className="px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.09] text-sm text-white"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-400">Check Interval (minutes)</span>
              <input
                type="number"
                min={5}
                max={720}
                value={chPollMin}
                onChange={(e) => setChPollMin(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.09] text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Min Viral Score Threshold (0-99)</span>
              <input
                type="number"
                min={50}
                max={95}
                value={chMinScore}
                onChange={(e) => setChMinScore(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.09] text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Max Clips Per Upload</span>
              <input
                type="number"
                min={1}
                max={12}
                value={chMaxClips}
                onChange={(e) => setChMaxClips(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.09] text-white"
              />
            </label>
          </div>

          {accounts.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs text-zinc-400">Auto-Schedule Clips To Accounts:</span>
              <div className="flex flex-wrap gap-2">
                {accounts.map((acc) => {
                  const selected = chTargets.includes(acc.id);
                  return (
                    <button
                      type="button"
                      key={acc.id}
                      onClick={() => toggleTargetAccount(acc.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs border flex items-center gap-1.5 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)] text-white'
                          : 'bg-white/[0.03] border-white/10 text-zinc-400'
                      }`}
                    >
                      <PlatformIcon platform={acc.platform} className="w-3.5 h-3.5" />
                      {acc.handle}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={chAutoSched}
                onChange={(e) => setChAutoSched(e.target.checked)}
                className="accent-[var(--vx-accent)]"
              />
              Auto-render & queue clips without manual approval
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddWatch(false)}
                className="px-4 py-2 rounded-xl text-xs bg-white/[0.05] text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" className="vixen-btn-primary px-4 py-2 rounded-xl text-xs cursor-pointer">
                Save Watchlist Channel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Active Watchlist Channels */}
      <div className="space-y-3">
        <h2 className="font-display font-semibold text-base text-white">
          Automated Channel Watchlist ({watchlist.length})
        </h2>
        {watchlist.length === 0 ? (
          <div className="vixen-card rounded-2xl p-6 text-center text-xs text-zinc-400">
            No watchlist channels yet. Add your favorite YouTube podcasts or Twitch streamers so Cliforge automatically clips every new upload.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {watchlist.map((ch) => (
              <div key={ch.id} className="vixen-card rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(ch.platform)}`}>
                    <PlatformIcon platform={ch.platform} className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-white truncate">{ch.name}</h3>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono-code ${ch.enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-700/40 text-zinc-400'}`}>
                        {ch.enabled ? `Every ${ch.pollIntervalMin}m` : 'Paused'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 truncate">{ch.channelUrl}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Score ≥ {ch.minViralScore} • Top {ch.maxClipsPerVideo} clips • {ch.autoSchedule ? 'Auto-Schedule' : 'Review Mode'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={async () => {
                      setCheckingId(ch.id);
                      try {
                        await onCheckWatchlistNow(ch.id);
                      } finally {
                        setCheckingId(null);
                      }
                    }}
                    disabled={checkingId === ch.id}
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-200 flex items-center gap-1 cursor-pointer"
                    title="Check channel for new uploads right now"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingId === ch.id ? 'animate-spin text-[var(--vx-accent)]' : ''}`} />
                    Check
                  </button>
                  <button
                    onClick={() => void onToggleWatchlist(ch.id, !ch.enabled)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-300 cursor-pointer"
                  >
                    {ch.enabled ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    onClick={() => void onDeleteWatchlist(ch.id)}
                    className="p-1.5 rounded-lg hover:bg-red-500/20 text-zinc-500 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ingested Source Media Library */}
      <div className="space-y-3">
        <h2 className="font-display font-semibold text-base text-white">
          Ingested Source Library ({sources.length})
        </h2>
        {sources.length === 0 ? (
          <div className="vixen-card rounded-2xl p-6 text-center text-xs text-zinc-400">
            Ingested YouTube videos, Twitch VODs, and imported local videos appear here with live download & analysis progress.
          </div>
        ) : (
          <div className="space-y-2.5">
            {sources.map((src) => (
              <div key={src.id} className="vixen-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {src.thumbnailUrl ? (
                    <img
                      src={src.thumbnailUrl}
                      alt={src.title}
                      className="w-20 h-12 rounded-lg object-cover bg-black/50 border border-white/10 shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-12 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0">
                      <PlatformIcon platform={src.platform} className="w-5 h-5 text-zinc-500" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] uppercase font-mono-code px-1.5 py-0.5 rounded border ${platformBadgeClass(src.platform)}`}>
                        {src.platform}
                      </span>
                      <h3 className="text-sm font-semibold text-white truncate">{src.title}</h3>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-zinc-400 mt-1">
                      <span>{src.channelName || 'Source'}</span>
                      {src.durationSec > 0 && <span className="font-mono-code">{formatDuration(src.durationSec)}</span>}
                      {src.autoMode && <span className="text-[var(--vx-accent)] font-medium">Autopilot</span>}
                    </div>
                    {(src.status === 'downloading' || src.status === 'analyzing') && (
                      <div className="mt-2 w-full max-w-md h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(6, src.progress)}%`,
                            background: 'linear-gradient(90deg, var(--vx-accent), var(--vx-accent-2))',
                          }}
                        />
                      </div>
                    )}
                    {src.errorMessage && (
                      <p className="text-[11px] text-red-400 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {src.errorMessage}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono-code flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] text-zinc-300">
                    {src.status === 'ready' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                    {(src.status === 'downloading' || src.status === 'analyzing') && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--vx-accent)]" />
                    )}
                    {src.status === 'error' && <AlertCircle className="w-3.5 h-3.5 text-red-400" />}
                    {src.status === 'downloading'
                      ? `Downloading ${src.progress}%`
                      : src.status === 'analyzing'
                        ? 'Detecting Viral Clips...'
                        : src.status}
                  </span>
                  {src.localVideoPath && (
                    <button
                      onClick={() => void onReanalyzeSource(src.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-200 cursor-pointer"
                      title="Re-detect viral clips using current engine settings"
                    >
                      Re-Detect
                    </button>
                  )}
                  <button
                    onClick={() => void onDeleteSource(src.id)}
                    className="p-1.5 rounded-lg hover:bg-red-500/20 text-zinc-500 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
