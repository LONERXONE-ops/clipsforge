import React, { useState } from 'react';
import {
  FolderOpen,
  Plus,
  Radio,
  RefreshCw,
  Scissors,
  Trash2,
} from 'lucide-react';
import type {
  CaptionStyle,
  FramingMode,
  SocialAccount,
  SourceVideo,
  WatchlistChannel,
} from '../types/cliforge';
import { formatDuration, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { AccountAvatar } from '../components/AccountAvatar';
import { EmptyPlaceholder, StructuredErrorBox } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { SelectDropdown, StatusBadge, ToggleSwitch, type DropdownOption } from '../components/SelectDropdown';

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
  onRetrySource: (id: string) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onCreateManualCutForSource: (sourceId: string) => void;
  onCreateWatchlist: (
    input: Omit<WatchlistChannel, 'id' | 'createdAt' | 'lastCheckedAt' | 'lastVideoId'>,
  ) => Promise<void>;
  onToggleWatchlist: (id: string, enabled: boolean) => Promise<void>;
  onCheckWatchlistNow: (id: string) => Promise<void>;
  onDeleteWatchlist: (id: string) => Promise<void>;
}

const FRAMING_OPTIONS: Array<DropdownOption<FramingMode>> = [
  { value: 'smart_vertical', label: 'Smart 9:16 Vertical', description: 'Clean vertical crop with speaker pan' },
  { value: 'split_gaming', label: 'Split-Screen Cam', description: 'Webcam top + wide gameplay bottom' },
  { value: 'blur_pad', label: 'Blurred Cinema Pad', description: 'Full 16:9 frame over soft blurred 9:16' },
  { value: 'original', label: 'Original 16:9', description: 'Keep native widescreen (great for X)' },
];

const CAPTION_OPTIONS: Array<DropdownOption<CaptionStyle>> = [
  { value: 'royal_solid', label: 'Royal Solid', description: 'Bold white text with Royal Blue punch' },
  { value: 'monochrome_bold', label: 'Monochrome Bold', description: 'High-contrast solid black pill captions' },
  { value: 'hormozi_gold', label: 'Hormozi Gold', description: 'Uppercase bold gold viral typography' },
  { value: 'clean_minimal', label: 'Clean Minimal', description: 'Subtle dark caption pill' },
  { value: 'none', label: 'No Captions', description: 'Export clean video without burned subtitles' },
];

const WATCHLIST_PLATFORM_OPTIONS: Array<DropdownOption<'youtube' | 'twitch'>> = [
  { value: 'youtube', label: 'YouTube Channel' },
  { value: 'twitch', label: 'Twitch Streamer' },
];

export const IngestWatchlist: React.FC<IngestWatchlistProps> = ({
  sources,
  watchlist,
  accounts,
  onIngestUrl,
  onPickLocalVideo,
  onReanalyzeSource,
  onRetrySource,
  onDeleteSource,
  onCreateManualCutForSource,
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
  const [retryingId, setRetryingId] = useState<string | null>(null);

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
      pollIntervalMin: Math.max(5, Math.min(720, Math.round(Number(chPollMin) || 30))),
      minViralScore: Math.max(50, Math.min(95, Math.round(Number(chMinScore) || 76))),
      maxClipsPerVideo: Math.max(1, Math.min(12, Math.round(Number(chMaxClips) || 4))),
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
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Source Pipeline"
        icon={Radio}
        title="Ingest & Channel Watchlist"
        subtitle="Download YouTube videos, Twitch VODs, or local MP4 files — or put entire creator channels on autopilot."
        actions={
          <button
            onClick={() => setShowAddWatch((v) => !v)}
            className="cf-btn-primary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{showAddWatch ? 'Close Channel Form' : 'Add Autopilot Channel'}</span>
          </button>
        }
      />

      {/* Direct Ingest Form */}
      <form onSubmit={handleIngest} className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={FolderOpen}
          title="Direct Video Ingest"
          subtitle="Paste a YouTube/Twitch link or import an MP4 to automatically extract high-retention clips"
        />
        <div className="p-6 space-y-5">
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=...  or  https://www.twitch.tv/videos/..."
            className="cf-input flex-1 h-11 px-4 rounded-xl text-xs"
          />
          <button
            type="button"
            onClick={() => void onPickLocalVideo(autoMode)}
            className="cf-btn-secondary h-11 px-4 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <FolderOpen className="w-4 h-4 shrink-0" />
            <span>Import MP4</span>
          </button>
          <button
            type="submit"
            disabled={submitting || !url.trim()}
            className="cf-btn-primary h-11 px-6 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <span>{submitting ? 'Starting...' : 'Ingest & Detect Clips'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-[var(--cf-border)] items-end">
          <SelectDropdown
            label="Default Framing"
            value={framing}
            options={FRAMING_OPTIONS}
            onChange={setFraming}
            className="md:col-span-4"
          />
          <SelectDropdown
            label="Default Captions"
            value={captionStyle}
            options={CAPTION_OPTIONS}
            onChange={setCaptionStyle}
            className="md:col-span-4"
          />
          <div className="md:col-span-4 pb-1.5">
            <ToggleSwitch
              checked={autoMode}
              onChange={setAutoMode}
              label="Full Autopilot"
              description="Auto-render & queue qualifying clips"
            />
          </div>
        </div>
        </div>
      </form>

      {/* Add Watchlist Channel Panel */}
      {showAddWatch && (
        <form onSubmit={handleAddWatchlist} className="animate-cf-modal cf-card rounded-2xl p-6 border-[#1d4ed8] space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#172554] text-white flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display font-bold text-base text-[var(--cf-text)]">New Autopilot Channel Rule</h2>
              <p className="text-xs text-[var(--cf-text-muted)]">Cliforge polls this channel automatically and clips new uploads.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Channel Name</div>
              <input
                value={chName}
                onChange={(e) => setChName(e.target.value)}
                placeholder="e.g. Daily Podcast"
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                required
              />
            </div>
            <SelectDropdown
              label="Source Platform"
              value={chPlatform}
              options={WATCHLIST_PLATFORM_OPTIONS}
              onChange={setChPlatform}
            />
            <div>
              <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Channel URL</div>
              <input
                value={chUrl}
                onChange={(e) => setChUrl(e.target.value)}
                placeholder="https://www.youtube.com/@creator"
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="text-[var(--cf-text-muted)] font-medium">Poll Interval (minutes)</span>
              <input
                type="number"
                min={5}
                max={720}
                value={chPollMin}
                onChange={(e) => setChPollMin(Number(e.target.value))}
                className="cf-input w-full h-10 px-3.5 rounded-xl"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-[var(--cf-text-muted)] font-medium">Min Viral Score (50–95)</span>
              <input
                type="number"
                min={50}
                max={95}
                value={chMinScore}
                onChange={(e) => setChMinScore(Number(e.target.value))}
                className="cf-input w-full h-10 px-3.5 rounded-xl"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-[var(--cf-text-muted)] font-medium">Max Clips Per Upload</span>
              <input
                type="number"
                min={1}
                max={12}
                value={chMaxClips}
                onChange={(e) => setChMaxClips(Number(e.target.value))}
                className="cf-input w-full h-10 px-3.5 rounded-xl"
              />
            </label>
          </div>

          {accounts.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--cf-text-muted)]">Auto-Schedule Target Accounts</span>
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
                      className={`h-9 px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                        selected ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white' : 'cf-btn-secondary'
                      }`}
                    >
                      <AccountAvatar account={acc} size="xs" />
                      <span>{acc.displayName}</span>
                      <span className="opacity-70 font-mono-code text-[10px]">{acc.handle}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[var(--cf-border)]">
            <div className="max-w-sm">
              <ToggleSwitch
                checked={chAutoSched}
                onChange={setChAutoSched}
                label="Hands-Free Auto-Schedule"
                description="Render and queue without manual approval"
              />
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowAddWatch(false)}
                className="cf-btn-secondary h-10 px-4 rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" className="cf-btn-primary h-10 px-5 rounded-xl text-xs cursor-pointer">
                Save Channel Rule
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Channel Watchlist */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[var(--cf-text)]">
            Channel Watchlist ({watchlist.length})
          </h2>
        </div>

        {watchlist.length === 0 ? (
          <EmptyPlaceholder
            compact
            icon={Radio}
            title="No channels on autopilot yet"
            description="Add a YouTube creator or Twitch streamer so Cliforge automatically monitors new uploads and forges vertical clips."
            primaryLabel="Add Autopilot Channel"
            onPrimary={() => setShowAddWatch(true)}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 cf-grid-gap">
            {watchlist.map((ch) => (
              <div key={ch.id} className="cf-card rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(ch.platform)}`}>
                      <PlatformIcon platform={ch.platform} className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{ch.name}</h3>
                      <p className="text-xs text-[var(--cf-text-muted)] truncate mt-0.5">{ch.channelUrl}</p>
                    </div>
                  </div>
                  <StatusBadge
                    label={ch.enabled ? `Every ${ch.pollIntervalMin}m` : 'Paused'}
                    tone={ch.enabled ? 'success' : 'neutral'}
                    pulse={ch.enabled}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--cf-border)]">
                  <span className="text-xs text-[var(--cf-text-muted)]">
                    Score ≥ <strong className="text-[var(--cf-text)]">{ch.minViralScore}</strong> • Top{' '}
                    <strong className="text-[var(--cf-text)]">{ch.maxClipsPerVideo}</strong> clips
                  </span>

                  <div className="flex items-center gap-2">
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
                      className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${checkingId === ch.id ? 'animate-spin text-[#2563eb]' : ''}`} />
                      <span>Check</span>
                    </button>
                    <button
                      onClick={() => void onToggleWatchlist(ch.id, !ch.enabled)}
                      className="cf-btn-secondary h-8 px-3 rounded-lg text-xs cursor-pointer"
                    >
                      {ch.enabled ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      onClick={() => void onDeleteWatchlist(ch.id)}
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Source Media Library */}
      <div className="space-y-4">
        <h2 className="font-display font-bold text-base text-[var(--cf-text)]">
          Source Media Library ({sources.length})
        </h2>

        {sources.length === 0 ? (
          <EmptyPlaceholder
            compact
            icon={FolderOpen}
            title="Your source library is empty"
            description="Downloaded YouTube videos, Twitch VODs, and imported local MP4 files will show up here with live progress."
            primaryLabel="Import Local MP4"
            onPrimary={() => void onPickLocalVideo(autoMode)}
          />
        ) : (
          <div className="space-y-3">
            {sources.map((src) => {
              const active = src.status === 'downloading' || src.status === 'analyzing';
              return (
                <div key={src.id} className="cf-card rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      {src.thumbnailUrl ? (
                        <img
                          src={src.thumbnailUrl}
                          alt={src.title}
                          referrerPolicy="no-referrer"
                          className="w-24 h-14 rounded-xl object-cover bg-black border border-[var(--cf-border)] shrink-0"
                        />
                      ) : (
                        <div className="w-24 h-14 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center shrink-0">
                          <PlatformIcon platform={src.platform} className="w-5 h-5 text-[var(--cf-text-muted)]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2.5">
                          <span className={`text-[10px] uppercase font-mono-code font-bold px-2 py-0.5 rounded-md border shrink-0 ${platformBadgeClass(src.platform)}`}>
                            {src.platform}
                          </span>
                          <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{src.title}</h3>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-[var(--cf-text-muted)] mt-1">
                          <span>{src.channelName || 'Source'}</span>
                          {src.durationSec > 0 && <span className="font-mono-code">{formatDuration(src.durationSec)}</span>}
                          {src.autoMode && <span className="text-[#2563eb] font-semibold">Autopilot</span>}
                        </div>
                        {active && (
                          <div className="mt-2.5 w-full max-w-md h-2 bg-[var(--cf-surface-2)] rounded-full overflow-hidden">
                            <div
                              className="h-full cf-progress-active transition-all duration-300"
                              style={{ width: `${Math.max(6, src.progress)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <StatusBadge
                        label={
                          src.status === 'downloading'
                            ? `Downloading ${src.progress}%`
                            : src.status === 'analyzing'
                              ? 'Detecting Clips'
                              : src.status === 'error'
                                ? 'Needs Attention'
                                : src.status
                        }
                        tone={
                          src.status === 'ready'
                            ? 'success'
                            : src.status === 'error'
                              ? 'danger'
                              : 'royal'
                        }
                        pulse={active}
                      />
                      {src.localVideoPath && !active && (
                        <>
                          <button
                            type="button"
                            onClick={() => onCreateManualCutForSource(src.id)}
                            className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                            title="Create a custom manual clip from this video"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                            <span>Manual Cut</span>
                          </button>
                          <button
                            type="button"
                            disabled={active}
                            onClick={() => void onReanalyzeSource(src.id)}
                            className="cf-btn-secondary h-8 px-3 rounded-lg text-xs cursor-pointer"
                          >
                            Re-Detect
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => void onDeleteSource(src.id)}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                        title="Remove source"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {src.errorMessage && (
                    <StructuredErrorBox
                      rawError={src.errorMessage}
                      retryLabel="Retry Download"
                      retrying={retryingId === src.id}
                      onRetry={async () => {
                        setRetryingId(src.id);
                        try {
                          await onRetrySource(src.id);
                        } finally {
                          setRetryingId(null);
                        }
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
