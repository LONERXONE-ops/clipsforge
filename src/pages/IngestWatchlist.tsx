import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Film,
  FolderOpen,
  HardDrive,
  Loader2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  CaptionStyle,
  ClipItem,
  FramingMode,
  SocialAccount,
  SourceVideo,
  WatchlistChannel,
} from '../types/cliforge';
import { formatDuration, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { AccountAvatar, formatRelativeSyncTime } from '../components/AccountAvatar';
import { EmptyPlaceholder, StructuredErrorBox } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { SelectDropdown, StatusBadge, ToggleSwitch, type DropdownOption } from '../components/SelectDropdown';

interface IngestWatchlistProps {
  sources: SourceVideo[];
  clips: ClipItem[];
  watchlist: WatchlistChannel[];
  accounts: SocialAccount[];
  autopilotEnabled: boolean;
  autopilotMinViralScore: number;
  onToggleAutopilot: () => Promise<void>;
  onIngestUrl: (params: {
    url: string;
    autoMode?: boolean;
    framingMode?: FramingMode;
    captionStyle?: CaptionStyle;
  }) => Promise<void>;
  onPickLocalVideo: (autoMode: boolean) => Promise<void>;
  onReanalyzeSource: (id: string) => Promise<void>;
  onRetrySource: (id: string) => Promise<void>;
  onCancelSource: (id: string) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onCreateManualCutForSource: (sourceId: string) => void;
  onOpenClipInStudio: (clipId: string) => void;
  onCreateWatchlist: (
    input: Omit<WatchlistChannel, 'id' | 'createdAt' | 'lastCheckedAt' | 'lastVideoId'>,
  ) => Promise<void>;
  onUpdateWatchlist: (id: string, patch: Partial<WatchlistChannel>) => Promise<void>;
  onToggleWatchlist: (id: string, enabled: boolean) => Promise<void>;
  onCheckWatchlistNow: (id: string) => Promise<void>;
  onCheckAllWatchlist: () => Promise<void>;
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

function formatBytesMB(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

function formatSpeed(bytesPerSec?: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '';
  const mb = bytesPerSec / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB/s`;
  return `${Math.round(bytesPerSec / 1024)} KB/s`;
}

function formatEta(etaSec?: number | null): string {
  if (!etaSec || etaSec <= 0) return '';
  if (etaSec < 60) return `${etaSec}s left`;
  const m = Math.floor(etaSec / 60);
  const s = etaSec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s left`;
}

function getSourcePhaseBadge(src: SourceVideo): { label: string; tone: 'royal' | 'success' | 'danger' | 'warn' | 'neutral' } {
  if (src.status === 'ready') return { label: 'Ready', tone: 'success' };
  if (src.status === 'error') return { label: src.phaseLabel === 'Cancelled' ? 'Cancelled' : 'Needs Attention', tone: 'danger' };
  if (src.phaseLabel) return { label: src.phaseLabel, tone: 'royal' };
  if (src.phase === 'finding_video') return { label: 'Finding Video', tone: 'royal' };
  if (src.phase === 'downloading_video') return { label: 'Downloading Video', tone: 'royal' };
  if (src.phase === 'downloading_audio') return { label: 'Downloading Audio', tone: 'royal' };
  if (src.phase === 'merging') return { label: 'Merging Video & Audio', tone: 'royal' };
  if (src.phase === 'fetching_captions') return { label: 'Fetching Captions', tone: 'royal' };
  if (src.phase === 'auto_rendering') return { label: 'Auto-Rendering Clips', tone: 'royal' };
  if (src.status === 'analyzing') return { label: 'Detecting Viral Moments', tone: 'royal' };
  return { label: `Downloading ${src.progress}%`, tone: 'royal' };
}

type LibraryFilter = 'all' | 'ready' | 'active' | 'error';

export const IngestWatchlist: React.FC<IngestWatchlistProps> = ({
  sources,
  clips,
  watchlist,
  accounts,
  autopilotEnabled,
  autopilotMinViralScore,
  onToggleAutopilot,
  onIngestUrl,
  onPickLocalVideo,
  onReanalyzeSource,
  onRetrySource,
  onCancelSource,
  onDeleteSource,
  onCreateManualCutForSource,
  onOpenClipInStudio,
  onCreateWatchlist,
  onUpdateWatchlist,
  onToggleWatchlist,
  onCheckWatchlistNow,
  onCheckAllWatchlist,
  onDeleteWatchlist,
}) => {
  const [url, setUrl] = useState('');
  const [autoMode, setAutoMode] = useState(false);
  const [framing, setFraming] = useState<FramingMode>('smart_vertical');
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>('royal_solid');
  const [submitting, setSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Library search & filter
  const [libFilter, setLibFilter] = useState<LibraryFilter>('all');
  const [libSearch, setLibSearch] = useState('');

  // Watchlist add / edit form state
  const [showWatchForm, setShowWatchForm] = useState(false);
  const [editingWatchId, setEditingWatchId] = useState<string | null>(null);
  const [chName, setChName] = useState('');
  const [chPlatform, setChPlatform] = useState<'youtube' | 'twitch'>('youtube');
  const [chUrl, setChUrl] = useState('');
  const [chPollMin, setChPollMin] = useState(30);
  const [chMinScore, setChMinScore] = useState(autopilotMinViralScore || 65);
  const [chMaxClips, setChMaxClips] = useState(4);
  const [chAutoSched, setChAutoSched] = useState(true);
  const [chTargets, setChTargets] = useState<string[]>([]);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkingAll, setCheckingAll] = useState(false);

  const activeSources = useMemo(
    () => sources.filter((s) => s.status === 'downloading' || s.status === 'analyzing' || s.status === 'queued'),
    [sources],
  );

  const clipsBySource = useMemo(() => {
    const map = new Map<string, ClipItem[]>();
    for (const c of clips) {
      const list = map.get(c.sourceId) ?? [];
      list.push(c);
      map.set(c.sourceId, list);
    }
    return map;
  }, [clips]);

  const filteredSources = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return sources.filter((src) => {
      const isAct = src.status === 'downloading' || src.status === 'analyzing' || src.status === 'queued';
      if (libFilter === 'ready' && src.status !== 'ready') return false;
      if (libFilter === 'active' && !isAct) return false;
      if (libFilter === 'error' && src.status !== 'error') return false;
      if (q && !src.title.toLowerCase().includes(q) && !src.channelName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sources, libFilter, libSearch]);

  const totalLibraryBytes = useMemo(
    () => sources.reduce((sum, s) => sum + (s.fileSizeBytes ?? 0), 0),
    [sources],
  );

  const autoPostAccountsCount = useMemo(
    () => accounts.filter((a) => a.connectionType === 'oauth_direct' || a.connectionType === 'postiz_bridge').length,
    [accounts],
  );

  const activeWatchlistCount = useMemo(() => watchlist.filter((w) => w.enabled).length, [watchlist]);

  const openNewWatchForm = () => {
    setEditingWatchId(null);
    setChName('');
    setChPlatform('youtube');
    setChUrl('');
    setChPollMin(30);
    setChMinScore(autopilotMinViralScore || 65);
    setChMaxClips(4);
    setChAutoSched(true);
    setChTargets(
      accounts
        .filter((a) => a.connectionType === 'oauth_direct' || a.connectionType === 'postiz_bridge')
        .map((a) => a.id),
    );
    setShowWatchForm(true);
  };

  const openEditWatchForm = (ch: WatchlistChannel) => {
    setEditingWatchId(ch.id);
    setChName(ch.name);
    setChPlatform(ch.platform);
    setChUrl(ch.channelUrl);
    setChPollMin(ch.pollIntervalMin);
    setChMinScore(ch.minViralScore);
    setChMaxClips(ch.maxClipsPerVideo);
    setChAutoSched(ch.autoSchedule);
    setChTargets(ch.targetAccountIds);
    setShowWatchForm(true);
  };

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

  const handleSaveWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chName.trim() || !chUrl.trim()) return;
    const payload = {
      name: chName.trim(),
      platform: chPlatform,
      channelUrl: chUrl.trim(),
      pollIntervalMin: Math.max(5, Math.min(720, Math.round(Number(chPollMin) || 30))),
      minViralScore: Math.max(40, Math.min(95, Math.round(Number(chMinScore) || 65))),
      maxClipsPerVideo: Math.max(1, Math.min(12, Math.round(Number(chMaxClips) || 4))),
      defaultFraming: framing,
      defaultCaptionStyle: captionStyle,
      autoSchedule: chAutoSched,
      targetAccountIds: chTargets,
    };

    if (editingWatchId) {
      await onUpdateWatchlist(editingWatchId, payload);
    } else {
      await onCreateWatchlist({ ...payload, enabled: true });
    }
    setEditingWatchId(null);
    setShowWatchForm(false);
  };

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Source Pipeline & Autopilot"
        icon={Radio}
        title="Ingest & Channel Watchlist"
        subtitle="Download YouTube videos, Twitch VODs, or local MP4s with live phase & MB tracking — or put creator channels on full Autopilot."
        badge={
          activeSources.length > 0 ? (
            <StatusBadge label={`${activeSources.length} Active`} tone="royal" pulse />
          ) : (
            <StatusBadge label={`${sources.length} Source${sources.length === 1 ? '' : 's'}`} tone="neutral" />
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {watchlist.length > 0 && (
              <button
                type="button"
                disabled={checkingAll}
                onClick={async () => {
                  setCheckingAll(true);
                  try {
                    await onCheckAllWatchlist();
                  } finally {
                    setCheckingAll(false);
                  }
                }}
                className="cf-btn-secondary h-9 px-3.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingAll ? 'animate-spin text-[#2563eb]' : ''}`} />
                <span>{checkingAll ? 'Checking Channels...' : 'Check All Watchlist'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (showWatchForm ? setShowWatchForm(false) : openNewWatchForm())}
              className="cf-btn-primary h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{showWatchForm ? 'Close Channel Form' : 'Add Autopilot Channel'}</span>
            </button>
          </div>
        }
      />

      {/* 1. DIRECT VIDEO INGEST CARD */}
      <form onSubmit={handleIngest} className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={Download}
          title="Direct Video Ingest"
          subtitle="Paste any YouTube or Twitch URL, or import a local MP4 to detect viral moments automatically"
          badge={autoMode ? <StatusBadge label="Full Autopilot ON" tone="royal" pulse /> : undefined}
        />
        <div className="p-6 space-y-5">
          <div className="flex flex-col md:flex-row gap-2.5">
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
              className="cf-btn-primary h-11 px-5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4 shrink-0" />}
              <span>{submitting ? 'Starting...' : autoMode ? 'Ingest & Autopilot' : 'Ingest & Detect Clips'}</span>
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
            <div className="md:col-span-4 pb-1">
              <ToggleSwitch
                checked={autoMode}
                onChange={setAutoMode}
                label="Full Autopilot on This Video"
                description={`Auto-renders clips ≥ ${autopilotMinViralScore} & queues onto connected accounts`}
              />
            </div>
          </div>

          {autoMode && (
            <div className="rounded-xl bg-[#172554]/50 border border-[#1d4ed8]/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#dbeafe]">
              <span className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
                <span>
                  <strong className="text-white">Hands-Free Pipeline:</strong> Finds & downloads video → detects viral moments → renders top clips (score ≥ {autopilotMinViralScore}) → schedules into your peak slots.
                </span>
              </span>
              <span className="font-mono-code text-[10px] text-[#93c5fd] shrink-0">
                {autoPostAccountsCount > 0
                  ? `${autoPostAccountsCount} Auto-Post Account${autoPostAccountsCount === 1 ? '' : 's'} Ready`
                  : accounts.length > 0
                    ? `${accounts.length} Studio Account${accounts.length === 1 ? '' : 's'} (Guided Queue)`
                    : 'Render Only (No Accounts Linked)'}
              </span>
            </div>
          )}
        </div>
      </form>

      {/* 2. ACTIVE DOWNLOADS & LIVE PIPELINE QUEUE (Dedicated Live Phase + MB Counter Card) */}
      {activeSources.length > 0 && (
        <div className="cf-card rounded-2xl border-[#1d4ed8]/70 overflow-hidden">
          <PanelHeader
            icon={Activity}
            title={`Active Downloads & Processing (${activeSources.length})`}
            subtitle="Live phase progression, exact MB counter, transfer speed, and ETA"
            badge={<StatusBadge label="Running" tone="royal" pulse />}
          />

          <div className="divide-y divide-[var(--cf-border)]">
            {activeSources.map((src) => {
              const phaseBadge = getSourcePhaseBadge(src);
              const hasBytes = Boolean((src.downloadedBytes && src.downloadedBytes > 0) || (src.totalBytes && src.totalBytes > 0));
              const speedStr = formatSpeed(src.speedBytesPerSec);
              const etaStr = formatEta(src.etaSec);

              const phaseSteps = [
                { key: 'find', label: 'Finding', done: src.phase !== 'finding_video' && src.phase !== 'queued', active: src.phase === 'finding_video' || src.phase === 'queued' },
                { key: 'dl', label: 'Downloading', done: src.phase === 'merging' || src.phase === 'fetching_captions' || src.phase === 'analyzing' || src.phase === 'auto_rendering', active: src.phase === 'downloading_video' || src.phase === 'downloading_audio' },
                { key: 'merge', label: 'Merging', done: src.phase === 'fetching_captions' || src.phase === 'analyzing' || src.phase === 'auto_rendering', active: src.phase === 'merging' || src.phase === 'fetching_captions' },
                { key: 'detect', label: src.autoMode ? 'Detect & Render' : 'Detecting Clips', done: false, active: src.phase === 'analyzing' || src.phase === 'auto_rendering' },
              ];

              return (
                <div key={src.id} className="p-5 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      {src.thumbnailUrl ? (
                        <img
                          src={src.thumbnailUrl}
                          alt={src.title}
                          referrerPolicy="no-referrer"
                          className="w-24 h-14 rounded-xl object-cover bg-black border border-[var(--cf-border)] shrink-0"
                        />
                      ) : (
                        <div className="w-24 h-14 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center shrink-0">
                          <Loader2 className="w-5 h-5 text-[#2563eb] animate-spin" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge label={phaseBadge.label} tone={phaseBadge.tone} pulse />
                          <span className={`text-[10px] uppercase font-mono-code font-bold px-2 py-0.5 rounded-md border shrink-0 ${platformBadgeClass(src.platform)}`}>
                            {src.platform}
                          </span>
                          {src.autoMode && (
                            <span className="text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-[#172554] text-[#93c5fd]">
                              Autopilot
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-[var(--cf-text)] truncate mt-1.5">{src.title}</h3>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--cf-text-muted)] mt-0.5">
                          <span>{src.channelName || 'Resolving channel...'}</span>
                          {src.durationSec > 0 && <span className="font-mono-code">{formatDuration(src.durationSec)}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right font-mono-code">
                        <div className="text-sm font-bold text-[var(--cf-text)] tabular-nums">
                          {Math.round(src.progress)}%
                        </div>
                        {hasBytes && (
                          <div className="text-[11px] text-[#3b82f6] font-semibold tabular-nums">
                            {formatBytesMB(src.downloadedBytes)}
                            {src.totalBytes && src.totalBytes > 0 ? ` / ${formatBytesMB(src.totalBytes)}` : ''}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={cancellingId === src.id}
                        onClick={async () => {
                          setCancellingId(src.id);
                          try {
                            await onCancelSource(src.id);
                          } finally {
                            setCancellingId(null);
                          }
                        }}
                        className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 hover:border-[#dc2626] hover:text-[#ef4444] cursor-pointer"
                        title="Cancel this download"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>

                  {/* Smooth Progress Track + Live Speed/ETA Row */}
                  <div className="space-y-2">
                    <div className="w-full h-2 bg-[var(--cf-surface-2)] rounded-full overflow-hidden border border-[var(--cf-border)]">
                      <div
                        className="h-full cf-progress-active transition-all duration-300"
                        style={{ width: `${Math.max(4, Math.min(100, src.progress))}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      {/* Mini 4-Stage Phase Breadcrumb */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {phaseSteps.map((st, idx) => (
                          <React.Fragment key={st.key}>
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                st.active
                                  ? 'text-[#3b82f6] font-semibold'
                                  : st.done
                                    ? 'text-[#22c55e]'
                                    : 'text-[var(--cf-text-muted)]'
                              }`}
                            >
                              {st.done ? <CheckCircle2 className="w-3 h-3" /> : null}
                              <span>{st.label}</span>
                            </span>
                            {idx < phaseSteps.length - 1 && (
                              <span className="text-[var(--cf-border-strong)]">→</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>

                      {/* Speed & ETA Telemetry */}
                      <div className="flex items-center gap-3 font-mono-code text-[var(--cf-text-muted)] tabular-nums">
                        {speedStr && <span className="text-[var(--cf-text-2)] font-semibold">{speedStr}</span>}
                        {etaStr && <span>{etaStr}</span>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. AUTOPILOT & CHANNEL WATCHLIST CARD (Unified Single Card) */}
      <div className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={Radio}
          title={`Autopilot & Channel Watchlist (${watchlist.length})`}
          subtitle={
            autopilotEnabled
              ? `Background poller active • ${activeWatchlistCount} enabled channel${activeWatchlistCount === 1 ? '' : 's'} • ${autoPostAccountsCount} direct auto-post account${autoPostAccountsCount === 1 ? '' : 's'}`
              : 'Background Autopilot poller is paused — toggle ON to watch channels automatically'
          }
          actions={
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={autopilotEnabled}
                onClick={() => void onToggleAutopilot()}
                className={`h-8 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                  autopilotEnabled
                    ? 'bg-[#172554] border-[#1d4ed8] text-white'
                    : 'cf-btn-secondary'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${autopilotEnabled ? 'bg-[#22c55e]' : 'bg-[#64748b]'}`} />
                <span>{autopilotEnabled ? 'Autopilot Active' : 'Autopilot Paused'}</span>
              </button>
            </div>
          }
        />

        {/* Inline Add / Edit Channel Form */}
        {showWatchForm && (
          <form onSubmit={handleSaveWatchlist} className="animate-cf-modal p-6 bg-[var(--cf-surface-2)] border-b border-[var(--cf-border)] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-sm text-[var(--cf-text)]">
                  {editingWatchId ? 'Edit Autopilot Channel Rule' : 'New Autopilot Channel Rule'}
                </h3>
                <p className="text-xs text-[var(--cf-text-muted)]">
                  Cliforge automatically polls this creator, skips livestreams/duplicates, clips top moments, and queues them.
                </p>
              </div>
              <StatusBadge label={editingWatchId ? 'Editing' : 'New Rule'} tone="royal" />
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
                <span className="text-[var(--cf-text-muted)] font-medium">Min Viral Score (40–95)</span>
                <input
                  type="number"
                  min={40}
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
                <span className="text-xs font-medium text-[var(--cf-text-muted)]">
                  Auto-Schedule Target Accounts (Leave empty to auto-select connected OAuth/Postiz accounts)
                </span>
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
                        className={`h-9 px-3 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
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
                  label="Hands-Free Auto-Render & Schedule"
                  description="Automatically render qualifying clips and queue into daily slots"
                />
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingWatchId(null);
                    setShowWatchForm(false);
                  }}
                  className="cf-btn-secondary h-9 px-4 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="cf-btn-primary h-9 px-4 rounded-xl text-xs cursor-pointer">
                  {editingWatchId ? 'Update Rule' : 'Save Channel Rule'}
                </button>
              </div>
            </div>
          </form>
        )}

        {watchlist.length === 0 ? (
          <div className="p-6">
            <EmptyPlaceholder
              compact
              icon={Radio}
              title="No channels on autopilot yet"
              description="Add a YouTube creator or Twitch streamer so Cliforge automatically monitors new uploads, detects viral moments, renders 9:16 shorts, and queues posts."
              primaryLabel="Add Autopilot Channel"
              onPrimary={openNewWatchForm}
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--cf-border)]">
            {watchlist.map((ch) => (
              <div key={ch.id} className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(ch.platform)}`}>
                    <PlatformIcon platform={ch.platform} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{ch.name}</h3>
                      <StatusBadge
                        label={ch.enabled ? (autopilotEnabled ? `Every ${ch.pollIntervalMin}m` : 'Global Paused') : 'Paused'}
                        tone={ch.enabled && autopilotEnabled ? 'success' : 'neutral'}
                        pulse={ch.enabled && autopilotEnabled}
                      />
                      {ch.autoSchedule && (
                        <span className="text-[10px] font-mono-code font-semibold px-2 py-0.5 rounded-full bg-[#172554] text-[#93c5fd]">
                          Auto-Schedule
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--cf-text-muted)] mt-0.5">
                      <span className="truncate max-w-xs">{ch.channelUrl}</span>
                      <span>•</span>
                      <span className="font-mono-code">Score ≥ {ch.minViralScore}</span>
                      <span>•</span>
                      <span className="font-mono-code">Top {ch.maxClipsPerVideo}</span>
                      <span>•</span>
                      <span>Checked {formatRelativeSyncTime(ch.lastCheckedAt)}</span>
                    </div>
                    {ch.lastVideoTitle && !ch.lastError && (
                      <div className="text-[11px] text-[var(--cf-text-2)] mt-1 truncate">
                        Latest seen: <strong>{ch.lastVideoTitle}</strong>
                      </div>
                    )}
                    {ch.lastError && (
                      <div className="flex items-center gap-1.5 text-[11px] text-[#f59e0b] mt-1 truncate">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{ch.lastError}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      setCheckingId(ch.id);
                      try {
                        await onCheckWatchlistNow(ch.id);
                      } finally {
                        setCheckingId(null);
                      }
                    }}
                    disabled={checkingId === ch.id}
                    className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    title="Check for new uploads right now"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${checkingId === ch.id ? 'animate-spin text-[#2563eb]' : ''}`} />
                    <span>Check</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditWatchForm(ch)}
                    className="cf-btn-secondary h-8 w-8 rounded-xl flex items-center justify-center cursor-pointer"
                    title="Edit channel rule"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onToggleWatchlist(ch.id, !ch.enabled)}
                    className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    title={ch.enabled ? 'Pause this channel' : 'Resume this channel'}
                  >
                    {ch.enabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{ch.enabled ? 'Pause' : 'Resume'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteWatchlist(ch.id)}
                    className="h-8 w-8 rounded-xl flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                    title="Remove channel from Watchlist"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. SOURCE MEDIA LIBRARY CARD (Unified Categorized Library + Search/Filters + Disk Sizes + Jump to Clips) */}
      <div className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={HardDrive}
          title={`Source Media Library (${sources.length})`}
          subtitle={
            totalLibraryBytes > 0
              ? `${formatBytesMB(totalLibraryBytes)} stored locally • Deleting a source here also removes its folder from disk`
              : 'Downloaded videos and imported local MP4s appear here with clip counts and disk sizes'
          }
          actions={
            sources.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={libSearch}
                    onChange={(e) => setLibSearch(e.target.value)}
                    placeholder="Filter sources..."
                    className="cf-input h-8 w-40 pl-8 pr-3 rounded-xl text-xs"
                  />
                </div>
                <div className="cf-seg-track">
                  {(
                    [
                      ['all', 'All'],
                      ['ready', 'Ready'],
                      ['active', 'Active'],
                      ['error', 'Errors'],
                    ] as Array<[LibraryFilter, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLibFilter(id)}
                      className={libFilter === id ? 'cf-seg-item-active h-6 px-2.5 text-[11px]' : 'cf-seg-item h-6 px-2.5 text-[11px]'}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : undefined
          }
        />

        {sources.length === 0 ? (
          <div className="p-6">
            <EmptyPlaceholder
              compact
              icon={FolderOpen}
              title="Your source library is empty"
              description="Downloaded YouTube videos, Twitch VODs, and imported local MP4 files will show up here with live MB progress and clip links."
              primaryLabel="Import Local MP4"
              onPrimary={() => void onPickLocalVideo(autoMode)}
            />
          </div>
        ) : filteredSources.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--cf-text-muted)]">
            No source videos match your current filter.
          </div>
        ) : (
          <div className="divide-y divide-[var(--cf-border)]">
            {filteredSources.map((src) => {
              const active = src.status === 'downloading' || src.status === 'analyzing' || src.status === 'queued';
              const phaseBadge = getSourcePhaseBadge(src);
              const srcClips = clipsBySource.get(src.id) ?? [];
              const hasLiveBytes = active && Boolean((src.downloadedBytes && src.downloadedBytes > 0) || (src.totalBytes && src.totalBytes > 0));

              return (
                <div key={src.id} className="p-4 sm:px-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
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
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] uppercase font-mono-code font-bold px-2 py-0.5 rounded-md border shrink-0 ${platformBadgeClass(src.platform)}`}>
                            {src.platform}
                          </span>
                          <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{src.title}</h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--cf-text-muted)] mt-1">
                          <span>{src.channelName || 'Source'}</span>
                          {src.durationSec > 0 && <span className="font-mono-code">{formatDuration(src.durationSec)}</span>}
                          {src.fileSizeBytes && src.fileSizeBytes > 0 && !active && (
                            <span className="font-mono-code text-[var(--cf-text-2)]">{formatBytesMB(src.fileSizeBytes)}</span>
                          )}
                          {hasLiveBytes && (
                            <span className="font-mono-code text-[#3b82f6] font-semibold">
                              {formatBytesMB(src.downloadedBytes)}
                              {src.totalBytes && src.totalBytes > 0 ? ` / ${formatBytesMB(src.totalBytes)}` : ''}
                            </span>
                          )}
                          {src.autoMode && <span className="text-[#3b82f6] font-semibold">Autopilot</span>}
                        </div>
                        {active && (
                          <div className="mt-2 w-full max-w-md h-1.5 bg-[var(--cf-surface-2)] rounded-full overflow-hidden">
                            <div
                              className="h-full cf-progress-active transition-all duration-300"
                              style={{ width: `${Math.max(5, src.progress)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <StatusBadge label={phaseBadge.label} tone={phaseBadge.tone} pulse={active} />

                      {srcClips.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenClipInStudio(srcClips[0].id)}
                          className="h-8 px-3 rounded-xl bg-[#172554] hover:bg-[#1d4ed8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                          title="Open clips from this source in Clip Studio"
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>{srcClips.length} {srcClips.length === 1 ? 'Clip' : 'Clips'}</span>
                        </button>
                      )}

                      {src.localVideoPath && !active && (
                        <>
                          <button
                            type="button"
                            onClick={() => onCreateManualCutForSource(src.id)}
                            className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                            title="Create a custom manual clip from this video"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                            <span>Manual Cut</span>
                          </button>
                          <button
                            type="button"
                            disabled={active}
                            onClick={() => void onReanalyzeSource(src.id)}
                            className="cf-btn-secondary h-8 px-3 rounded-xl text-xs cursor-pointer"
                          >
                            Re-Detect
                          </button>
                          <button
                            type="button"
                            onClick={() => void window.cliforge.shell.openPath(src.localVideoPath!)}
                            className="cf-btn-secondary h-8 w-8 rounded-xl flex items-center justify-center cursor-pointer"
                            title="Reveal downloaded video on disk"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {active && (
                        <button
                          type="button"
                          disabled={cancellingId === src.id}
                          onClick={async () => {
                            setCancellingId(src.id);
                            try {
                              await onCancelSource(src.id);
                            } finally {
                              setCancellingId(null);
                            }
                          }}
                          className="cf-btn-secondary h-8 px-2.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                          title="Cancel active download"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>Cancel</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void onDeleteSource(src.id)}
                        className="h-8 w-8 rounded-xl flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                        title="Delete source & remove its managed folder from disk"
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
