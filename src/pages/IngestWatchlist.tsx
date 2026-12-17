import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FolderOpen,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  CaptionStyle,
  FramingMode,
  SocialAccount,
  SourceVideo,
  WatchlistChannel,
} from '../types/cliforge';
import { formatDuration, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { EmptyPlaceholder } from '../components/FeedbackUI';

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
  onCreateWatchlist: (
    input: Omit<WatchlistChannel, 'id' | 'createdAt' | 'lastCheckedAt' | 'lastVideoId'>,
  ) => Promise<void>;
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
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>('royal_solid');
  const [submitting, setSubmitting] = useState(false);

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

  return (
    <div className="animate-cf-page flex flex-col cf-section-gap pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Ingest & Channel Watchlist</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
            Pull any YouTube video, Twitch VOD, or local MP4 — or automate clipping for entire channels.
          </p>
        </div>
        <button
          onClick={() => setShowAddWatch((v) => !v)}
          className="cf-btn-primary px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Autopilot Channel
        </button>
      </div>

      {/* Direct URL / Local Ingest Panel */}
      <form onSubmit={handleIngest} className="cf-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-2.5">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=...  or  https://www.twitch.tv/videos/..."
            className="cf-input flex-1 px-4 py-2.5 rounded-xl text-sm"
          />
          <button
            type="button"
            onClick={() => void onPickLocalVideo(autoMode)}
            className="cf-btn-secondary px-4 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            Import MP4
          </button>
          <button
            type="submit"
            disabled={submitting || !url.trim()}
            className="cf-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? 'Starting...' : 'Ingest & Detect Clips'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--cf-text-muted)] pt-3 border-t border-[var(--cf-border)]">
          <label className="flex items-center gap-2">
            <span>Framing:</span>
            <select
              value={framing}
              onChange={(e) => setFraming(e.target.value as FramingMode)}
              className="cf-input rounded-lg px-2.5 py-1.5 text-xs"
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
              className="cf-input rounded-lg px-2.5 py-1.5 text-xs"
            >
              <option value="royal_solid">Royal Solid (White + Royal Blue)</option>
              <option value="monochrome_bold">Monochrome Bold (Black Pill)</option>
              <option value="hormozi_gold">Hormozi Gold Bold</option>
              <option value="clean_minimal">Clean Minimal</option>
              <option value="none">No Captions</option>
            </select>
          </label>

          <label className="flex items-center gap-2 cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={autoMode}
              onChange={(e) => setAutoMode(e.target.checked)}
              className="accent-[#1d4ed8] w-4 h-4"
            />
            <span className="text-[var(--cf-text)] font-medium flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-[#2563eb]" />
              Full Autopilot (Auto-Render & Schedule)
            </span>
          </label>
        </div>
      </form>

      {/* Add Watchlist Channel Drawer */}
      {showAddWatch && (
        <form onSubmit={handleAddWatchlist} className="animate-cf-modal cf-card rounded-2xl p-5 border-[#1d4ed8] space-y-4">
          <h2 className="font-display font-bold text-base text-[var(--cf-text)] flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#2563eb]" />
            New Automated Channel Rule
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              placeholder="Creator / Channel Name"
              className="cf-input px-3.5 py-2 rounded-xl text-sm"
              required
            />
            <select
              value={chPlatform}
              onChange={(e) => setChPlatform(e.target.value as 'youtube' | 'twitch')}
              className="cf-input px-3.5 py-2 rounded-xl text-sm"
            >
              <option value="youtube">YouTube Channel</option>
              <option value="twitch">Twitch Streamer</option>
            </select>
            <input
              value={chUrl}
              onChange={(e) => setChUrl(e.target.value)}
              placeholder="https://www.youtube.com/@creator"
              className="cf-input px-3.5 py-2 rounded-xl text-sm"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--cf-text-muted)]">Poll Interval (minutes)</span>
              <input
                type="number"
                min={5}
                max={720}
                value={chPollMin}
                onChange={(e) => setChPollMin(Number(e.target.value))}
                className="cf-input w-full px-3 py-2 rounded-xl"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--cf-text-muted)]">Min Viral Score (50-95)</span>
              <input
                type="number"
                min={50}
                max={95}
                value={chMinScore}
                onChange={(e) => setChMinScore(Number(e.target.value))}
                className="cf-input w-full px-3 py-2 rounded-xl"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--cf-text-muted)]">Max Clips Per Upload</span>
              <input
                type="number"
                min={1}
                max={12}
                value={chMaxClips}
                onChange={(e) => setChMaxClips(Number(e.target.value))}
                className="cf-input w-full px-3 py-2 rounded-xl"
              />
            </label>
          </div>

          {accounts.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs text-[var(--cf-text-muted)]">Auto-Schedule Target Accounts:</span>
              <div className="flex flex-wrap gap-2">
                {accounts.map((acc) => {
                  const selected = chTargets.includes(acc.id);
                  return (
                    <button
                      type="button"
                      key={acc.id}
                      onClick={() =>
                        setChTargets((prev) =>
                          prev.includes(acc.id) ? prev.filter((x) => x !== acc.id) : [...prev, acc.id],
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                        selected ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white' : 'cf-btn-secondary'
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
            <label className="flex items-center gap-2 text-xs text-[var(--cf-text-2)] cursor-pointer">
              <input
                type="checkbox"
                checked={chAutoSched}
                onChange={(e) => setChAutoSched(e.target.checked)}
                className="accent-[#1d4ed8]"
              />
              Auto-render and schedule without manual approval
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddWatch(false)}
                className="cf-btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" className="cf-btn-primary px-4 py-2 rounded-xl text-xs cursor-pointer">
                Save Channel Rule
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Watchlist Channels */}
      <div className="space-y-3">
        <h2 className="font-display font-bold text-base text-[var(--cf-text)]">
          Channel Watchlist ({watchlist.length})
        </h2>
        {watchlist.length === 0 ? (
          <EmptyPlaceholder
            icon={Radio}
            title="No channels on autopilot yet"
            description="Add a YouTube creator or Twitch streamer to automatically scan new uploads and generate vertical clips."
            primaryLabel="Add First Channel"
            onPrimary={() => setShowAddWatch(true)}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {watchlist.map((ch) => (
              <div key={ch.id} className="cf-card rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(ch.platform)}`}>
                    <PlatformIcon platform={ch.platform} className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{ch.name}</h3>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono-code font-bold ${
                          ch.enabled ? 'bg-[#16a34a] text-white' : 'bg-[var(--cf-surface-2)] text-[var(--cf-text-muted)]'
                        }`}
                      >
                        {ch.enabled ? `Every ${ch.pollIntervalMin}m` : 'Paused'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--cf-text-muted)] truncate">{ch.channelUrl}</p>
                    <p className="text-[11px] text-[var(--cf-text-2)] mt-0.5">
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
                    className="cf-btn-secondary px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingId === ch.id ? 'animate-spin text-[#1d4ed8]' : ''}`} />
                    Check
                  </button>
                  <button
                    onClick={() => void onToggleWatchlist(ch.id, !ch.enabled)}
                    className="cf-btn-secondary px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                  >
                    {ch.enabled ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    onClick={() => void onDeleteWatchlist(ch.id)}
                    className="p-1.5 rounded-lg text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Source Media Library */}
      <div className="space-y-3">
        <h2 className="font-display font-bold text-base text-[var(--cf-text)]">
          Source Media Library ({sources.length})
        </h2>
        {sources.length === 0 ? (
          <div className="cf-card rounded-2xl p-6 text-center text-xs text-[var(--cf-text-muted)]">
            Downloaded YouTube videos, Twitch VODs, and imported local MP4 files appear here with live progress.
          </div>
        ) : (
          <div className="space-y-2.5">
            {sources.map((src) => (
              <div key={src.id} className="cf-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {src.thumbnailUrl ? (
                    <img
                      src={src.thumbnailUrl}
                      alt={src.title}
                      className="w-20 h-12 rounded-lg object-cover bg-black border border-[var(--cf-border)] shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-12 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center shrink-0">
                      <PlatformIcon platform={src.platform} className="w-5 h-5 text-[var(--cf-text-muted)]" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] uppercase font-mono-code font-bold px-1.5 py-0.5 rounded border ${platformBadgeClass(src.platform)}`}>
                        {src.platform}
                      </span>
                      <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{src.title}</h3>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[var(--cf-text-muted)] mt-1">
                      <span>{src.channelName || 'Source'}</span>
                      {src.durationSec > 0 && <span className="font-mono-code">{formatDuration(src.durationSec)}</span>}
                      {src.autoMode && <span className="text-[#2563eb] font-semibold">Autopilot</span>}
                    </div>
                    {(src.status === 'downloading' || src.status === 'analyzing') && (
                      <div className="mt-2 w-full max-w-md h-1.5 bg-[var(--cf-surface-2)] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1d4ed8] transition-all duration-300"
                          style={{ width: `${Math.max(6, src.progress)}%` }}
                        />
                      </div>
                    )}
                    {src.errorMessage && (
                      <p className="text-[11px] text-[#ef4444] mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {src.errorMessage}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono-code flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]">
                    {src.status === 'ready' && <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" />}
                    {(src.status === 'downloading' || src.status === 'analyzing') && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563eb]" />
                    )}
                    {src.status === 'error' && <AlertCircle className="w-3.5 h-3.5 text-[#ef4444]" />}
                    {src.status === 'downloading'
                      ? `${src.progress}%`
                      : src.status === 'analyzing'
                        ? 'Analyzing'
                        : src.status}
                  </span>
                  {src.localVideoPath && (
                    <button
                      onClick={() => void onReanalyzeSource(src.id)}
                      className="cf-btn-secondary px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                    >
                      Re-Detect
                    </button>
                  )}
                  <button
                    onClick={() => void onDeleteSource(src.id)}
                    className="p-1.5 rounded-lg text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer"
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
