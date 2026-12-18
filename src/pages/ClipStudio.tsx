import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Film,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Loader2,
  Minus,
  Play,
  Plus,
  Scissors,
  Search,
  Send,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CaptionStyle,
  ClipItem,
  FramingMode,
  ScheduledPost,
  SocialAccount,
  SourceVideo,
} from '../types/cliforge';
import { formatDuration, PlatformIcon } from '../components/PlatformIcon';
import { AccountAvatar, getAccountConnectionSummary } from '../components/AccountAvatar';
import { EmptyPlaceholder } from '../components/FeedbackUI';
import { SelectDropdown, StatusBadge, type DropdownOption } from '../components/SelectDropdown';

interface ClipStudioProps {
  clips: ClipItem[];
  sources: SourceVideo[];
  accounts: SocialAccount[];
  onUpdateClip: (id: string, patch: Partial<ClipItem>) => Promise<void>;
  onRenderClip: (id: string) => Promise<void>;
  onDeleteClip: (id: string) => Promise<void>;
  onImportClips: () => Promise<void>;
  onScheduleClip: (input: {
    clipId: string;
    accountId: string;
    platform: ScheduledPost['platform'];
    title: string;
    description: string;
    hashtags: string;
    privacyLevel: ScheduledPost['privacyLevel'];
    scheduledFor?: string;
  }) => Promise<void>;
  onGoToIngest: () => void;
}

type LibraryTab = 'all' | 'ready' | 'drafts' | 'queued';
type StudioViewMode = 'split' | 'grid';

const CAPTION_PREVIEW_STYLE: Record<CaptionStyle, { label: string; css: string; sample: string }> = {
  royal_solid: {
    label: 'Royal Solid',
    css: 'text-white font-black uppercase bg-[#1d4ed8] px-2.5 py-1 rounded-md',
    sample: 'THIS HOOK GOES VIRAL',
  },
  monochrome_bold: {
    label: 'Monochrome Bold',
    css: 'text-white font-black uppercase bg-black px-2.5 py-1 rounded-md border border-white/25',
    sample: 'STOP SCROLLING NOW',
  },
  hormozi_gold: {
    label: 'Hormozi Gold',
    css: 'text-[#ffd60a] font-black uppercase bg-black/85 px-2.5 py-1 rounded-md',
    sample: 'AUTOMATED PIPELINE',
  },
  clean_minimal: {
    label: 'Clean Minimal',
    css: 'text-white font-semibold bg-black/80 px-3 py-1 rounded-lg',
    sample: 'Clean subtitle preview',
  },
  none: {
    label: 'Off',
    css: 'hidden',
    sample: '',
  },
};

const TIMING_OPTIONS: Array<DropdownOption<'auto_slot' | 'custom'>> = [
  { value: 'auto_slot', label: 'Next Peak Auto-Slot', description: 'Queues into your next open daily peak slot' },
  { value: 'custom', label: 'Custom Date & Time', description: 'Pick an exact publish date and time' },
];

const PRIVACY_OPTIONS: Array<DropdownOption<ScheduledPost['privacyLevel']>> = [
  { value: 'PUBLIC', label: 'Public', description: 'Visible to everyone immediately' },
  { value: 'UNLISTED', label: 'Unlisted / Friends', description: 'Shareable link or mutual followers' },
  { value: 'SELF_ONLY', label: 'Private / Draft Inbox', description: 'Review privately before publishing' },
];

export const ClipStudio: React.FC<ClipStudioProps> = ({
  clips,
  sources,
  accounts,
  onUpdateClip,
  onRenderClip,
  onDeleteClip,
  onImportClips,
  onScheduleClip,
  onGoToIngest,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(clips[0]?.id ?? null);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('all');
  const [viewMode, setViewMode] = useState<StudioViewMode>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSource, setFilterSource] = useState<string>('all');
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [batchRendering, setBatchRendering] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  const [targetAccIds, setTargetAccIds] = useState<string[]>([]);
  const [privacyLevel, setPrivacyLevel] = useState<ScheduledPost['privacyLevel']>('PUBLIC');
  const [scheduleMode, setScheduleMode] = useState<'auto_slot' | 'custom'>('auto_slot');
  const [customDateTime, setCustomDateTime] = useState('');
  const [scheduling, setScheduling] = useState(false);

  const [startDraft, setStartDraft] = useState('0');
  const [endDraft, setEndDraft] = useState('30');

  const tabCounts = useMemo(
    () => ({
      all: clips.length,
      ready: clips.filter((c) => c.status === 'rendered').length,
      drafts: clips.filter((c) => c.status === 'detected' || c.status === 'rendering' || c.status === 'error').length,
      queued: clips.filter((c) => c.status === 'scheduled' || c.status === 'published').length,
    }),
    [clips],
  );

  const sourceDropdownOptions: Array<DropdownOption<string>> = useMemo(
    () => [
      { value: 'all', label: `All Sources (${sources.length})` },
      ...sources.map((s) => ({
        value: s.id,
        label: s.title.length > 44 ? `${s.title.slice(0, 44)}...` : s.title,
      })),
    ],
    [sources],
  );

  const filteredClips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clips.filter((c) => {
      if (filterSource !== 'all' && c.sourceId !== filterSource) return false;
      if (libraryTab === 'ready' && c.status !== 'rendered') return false;
      if (libraryTab === 'drafts' && c.status !== 'detected' && c.status !== 'rendering' && c.status !== 'error')
        return false;
      if (libraryTab === 'queued' && c.status !== 'scheduled' && c.status !== 'published') return false;
      if (q && !c.title.toLowerCase().includes(q) && !c.hashtags.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [clips, filterSource, libraryTab, searchQuery]);

  const activeIndex = useMemo(() => {
    const idx = filteredClips.findIndex((c) => c.id === selectedId);
    return idx >= 0 ? idx : filteredClips.length > 0 ? 0 : -1;
  }, [filteredClips, selectedId]);

  const activeClip = activeIndex >= 0 ? filteredClips[activeIndex] : null;

  useEffect(() => {
    if (activeClip) {
      setSelectedId(activeClip.id);
      setStartDraft(String(activeClip.startSec));
      setEndDraft(String(activeClip.endSec));
    }
  }, [activeClip?.id, activeClip?.startSec, activeClip?.endSec]);

  // Quick Prev / Next clip switcher helper
  const stepClip = (dir: -1 | 1) => {
    if (filteredClips.length <= 1 || activeIndex < 0) return;
    const nextIdx = (activeIndex + dir + filteredClips.length) % filteredClips.length;
    setSelectedId(filteredClips[nextIdx].id);
  };

  const activeSource = useMemo(() => {
    if (!activeClip) return null;
    return sources.find((s) => s.id === activeClip.sourceId) ?? null;
  }, [activeClip, sources]);

  const videoPreviewUrl = useMemo(() => {
    if (!activeClip) return null;
    if (activeClip.outputPath) {
      return `cliforge-media://local?path=${encodeURIComponent(activeClip.outputPath)}`;
    }
    if (activeSource?.localVideoPath) {
      return `cliforge-media://local?path=${encodeURIComponent(activeSource.localVideoPath)}#t=${activeClip.startSec},${activeClip.endSec}`;
    }
    return null;
  }, [activeClip, activeSource]);

  const commitTrim = (nextStartRaw: string, nextEndRaw: string) => {
    if (!activeClip) return;
    const s = Math.max(0, Number(nextStartRaw) || 0);
    const e = Math.max(s + 2, Number(nextEndRaw) || s + 10);
    setStartDraft(String(Number(s.toFixed(1))));
    setEndDraft(String(Number(e.toFixed(1))));
    void onUpdateClip(activeClip.id, { startSec: Number(s.toFixed(1)), endSec: Number(e.toFixed(1)) });
  };

  const handleRender = async (clipId: string) => {
    setRenderingId(clipId);
    try {
      await onRenderClip(clipId);
    } finally {
      setRenderingId(null);
    }
  };

  const handleBatchRenderDrafts = async () => {
    const drafts = filteredClips.filter((c) => c.status === 'detected' || c.status === 'error');
    if (drafts.length === 0 || batchRendering) return;
    setBatchRendering(true);
    try {
      for (const c of drafts) {
        setSelectedId(c.id);
        await handleRender(c.id);
      }
    } finally {
      setBatchRendering(false);
    }
  };

  const handleImportClick = async () => {
    setImporting(true);
    try {
      await onImportClips();
    } finally {
      setImporting(false);
    }
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClip || targetAccIds.length === 0) return;
    setScheduling(true);
    try {
      for (const accId of targetAccIds) {
        const acc = accounts.find((a) => a.id === accId);
        if (!acc) continue;
        await onScheduleClip({
          clipId: activeClip.id,
          accountId: acc.id,
          platform: acc.platform,
          title: activeClip.title,
          description: activeClip.captionText,
          hashtags: activeClip.hashtags,
          privacyLevel,
          scheduledFor:
            scheduleMode === 'custom' && customDateTime
              ? new Date(customDateTime).toISOString()
              : undefined,
        });
      }
      setShowScheduleModal(false);
      setTargetAccIds([]);
    } finally {
      setScheduling(false);
    }
  };

  const activeCaptionStyle: CaptionStyle =
    activeClip && activeClip.captionStyle in CAPTION_PREVIEW_STYLE ? activeClip.captionStyle : 'royal_solid';

  return (
    <div className="animate-cf-page cf-page-wrap h-full flex flex-col gap-5 pb-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Clip Studio & Library</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-1">
            Load multiple clips, switch between rendered & draft clips seamlessly, fine-tune 9:16 framing, and schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => void handleImportClick()}
            disabled={importing}
            className="cf-btn-primary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <FolderPlus className="w-4 h-4 shrink-0" />}
            <span>Import Clips to Library</span>
          </button>

          {tabCounts.drafts > 1 && (
            <button
              onClick={() => void handleBatchRenderDrafts()}
              disabled={batchRendering}
              className="cf-btn-secondary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
            >
              {batchRendering ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : null}
              <span>{batchRendering ? 'Rendering Drafts...' : `Render All Drafts (${tabCounts.drafts})`}</span>
            </button>
          )}

          {/* Split Studio vs Library Grid View Toggle */}
          <div className="flex rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-1">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              title="Split Studio View (Library + Editor)"
              className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'split' ? 'bg-[#1d4ed8] text-white' : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Full Clip Library Grid"
              className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'grid' ? 'bg-[#1d4ed8] text-white' : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Library Grid</span>
            </button>
          </div>
        </div>
      </div>

      {/* Library Filter, Search & Source Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0 pb-4 border-b border-[var(--cf-border)]">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', 'All Clips', tabCounts.all],
              ['ready', 'Ready / Done', tabCounts.ready],
              ['drafts', 'Drafts', tabCounts.drafts],
              ['queued', 'Scheduled & Posted', tabCounts.queued],
            ] as Array<[LibraryTab, string, number]>
          ).map(([id, label, count]) => (
            <button
              key={id}
              onClick={() => setLibraryTab(id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                libraryTab === id ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white' : 'cf-btn-secondary'
              }`}
            >
              <span>{label}</span>
              <span
                className={`font-mono-code text-[10px] px-1.5 py-0.5 rounded-md ${
                  libraryTab === id ? 'bg-[#172554] text-white' : 'bg-[var(--cf-canvas)] text-[var(--cf-text-muted)]'
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search library clips..."
              className="cf-input w-full h-10 pl-9 pr-3 rounded-xl text-xs"
            />
          </div>
          <SelectDropdown
            value={filterSource}
            options={sourceDropdownOptions}
            onChange={setFilterSource}
            className="w-56"
          />
        </div>
      </div>

      {/* Empty Library State */}
      {filteredClips.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-full max-w-2xl">
            <EmptyPlaceholder
              icon={Film}
              title={clips.length === 0 ? 'Your Clip Library is empty' : 'No clips match this filter'}
              description={
                clips.length === 0
                  ? 'Import existing MP4 clips directly into your library, or ingest a YouTube/Twitch video so Cliforge automatically detects viral clips.'
                  : 'Try switching back to All Clips or clearing your search filter.'
              }
              steps={
                clips.length === 0
                  ? [
                      { title: 'Load Multiple Clips', detail: 'Click Import Clips to load finished videos right into your library.' },
                      { title: 'Switch Effortlessly', detail: 'Use Library Grid or Prev/Next arrows to move between clips.' },
                      { title: 'Render & Schedule', detail: 'Export 9:16 vertical cuts and queue to YouTube, TikTok & X.' },
                    ]
                  : undefined
              }
              primaryLabel={clips.length === 0 ? 'Import Clips to Library' : 'Show All Clips'}
              onPrimary={() => {
                if (clips.length === 0) void handleImportClick();
                else {
                  setLibraryTab('all');
                  setSearchQuery('');
                  setFilterSource('all');
                }
              }}
              secondaryLabel={clips.length === 0 ? 'Ingest YouTube / Twitch URL' : undefined}
              onSecondary={clips.length === 0 ? onGoToIngest : undefined}
            />
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        /* FULL LIBRARY GALLERY VIEW */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 cf-grid-gap overflow-y-auto pr-1 pb-4">
          {filteredClips.map((clip) => {
            const thumbSrc = clip.thumbnailPath
              ? `cliforge-media://local?path=${encodeURIComponent(clip.thumbnailPath)}`
              : null;
            const isSelected = activeClip?.id === clip.id;

            return (
              <div
                key={clip.id}
                onClick={() => {
                  setSelectedId(clip.id);
                  setViewMode('split');
                }}
                className={`rounded-2xl overflow-hidden border cursor-pointer transition-all flex flex-col ${
                  isSelected ? 'border-[#1d4ed8] bg-[#172554] text-white' : 'cf-card-interactive'
                }`}
              >
                <div className="relative aspect-video bg-black border-b border-[var(--cf-border)] overflow-hidden">
                  {thumbSrc ? (
                    <img src={thumbSrc} alt={clip.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#6b7280]">
                      <Play className="w-8 h-8" />
                    </div>
                  )}
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/85 text-white font-mono-code text-[11px] font-semibold">
                    {formatDuration(clip.durationSec)}
                  </span>
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#172554] text-white font-mono-code text-[11px] font-bold">
                    {clip.viralScore}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className={`text-sm font-bold line-clamp-2 ${isSelected ? 'text-white' : 'text-[var(--cf-text)]'}`}>
                      {clip.title}
                    </h3>
                    <p className={`text-[11px] mt-1 line-clamp-1 ${isSelected ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                      {clip.sourceTitle || clip.reason}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--cf-border)]">
                    <StatusBadge
                      label={clip.status}
                      tone={
                        clip.status === 'rendered' || clip.status === 'published'
                          ? 'success'
                          : clip.status === 'scheduled'
                            ? 'royal'
                            : 'neutral'
                      }
                    />
                    <span className="text-xs font-semibold text-[#3b82f6]">Open →</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* SPLIT STUDIO VIEW: Left Multi-Clip Library + Right Live Editor */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 flex-1 min-h-0">
          {/* Left: Multi-Clip Library List */}
          <div className="xl:col-span-4 space-y-2.5 overflow-y-auto pr-1">
            {filteredClips.map((clip, idx) => {
              const selected = activeClip?.id === clip.id;
              const thumbSrc = clip.thumbnailPath
                ? `cliforge-media://local?path=${encodeURIComponent(clip.thumbnailPath)}`
                : null;

              return (
                <div
                  key={clip.id}
                  onClick={() => setSelectedId(clip.id)}
                  className={`rounded-2xl p-3.5 cursor-pointer transition-colors border flex gap-3.5 ${
                    selected ? 'bg-[#172554] border-[#1d4ed8] text-white' : 'cf-card-interactive'
                  }`}
                >
                  {/* Thumbnail */}
                  <div className="w-16 h-20 rounded-xl bg-black border border-white/10 overflow-hidden shrink-0 relative flex items-center justify-center">
                    {thumbSrc ? (
                      <img src={thumbSrc} alt={clip.title} className="w-full h-full object-cover" />
                    ) : (
                      <Play className="w-4 h-4 text-[#6b7280]" />
                    )}
                    <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/85 text-white font-mono-code text-[9px] font-bold">
                      {Math.round(clip.durationSec)}s
                    </span>
                  </div>

                  {/* Metadata */}
                  <div className="min-w-0 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-mono-code ${selected ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                          #{idx + 1} • {formatDuration(clip.startSec)}–{formatDuration(clip.endSec)}
                        </span>
                        <span
                          className={`text-[10px] font-mono-code font-bold px-1.5 py-0.5 rounded ${
                            selected ? 'bg-white text-black' : 'bg-[#172554] text-white'
                          }`}
                        >
                          {clip.viralScore}
                        </span>
                      </div>
                      <h3 className={`text-xs font-bold leading-snug line-clamp-2 mt-1 ${selected ? 'text-white' : 'text-[var(--cf-text)]'}`}>
                        {clip.title}
                      </h3>
                    </div>

                    <div className="flex items-center justify-between mt-2">
                      <span className={`text-[10px] capitalize ${selected ? 'text-[#dbeafe]' : 'text-[var(--cf-text-muted)]'}`}>
                        {clip.framingMode.replace('_', ' ')}
                      </span>
                      <StatusBadge
                        label={clip.status === 'rendering' ? `${clip.renderProgress}%` : clip.status}
                        tone={
                          clip.status === 'rendered' || clip.status === 'published'
                            ? 'success'
                            : clip.status === 'rendering'
                              ? 'warn'
                              : clip.status === 'scheduled'
                                ? 'royal'
                                : 'neutral'
                        }
                        pulse={clip.status === 'rendering'}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Live Clip Switcher + Inspector */}
          {activeClip && (
            <div className="xl:col-span-8 cf-card rounded-2xl p-6 overflow-y-auto space-y-6">
              {/* Top Quick Switcher Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--cf-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono-code text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text)]">
                    Clip {activeIndex + 1} / {filteredClips.length}
                  </span>
                  <span className="text-xs text-[var(--cf-text-muted)] truncate">
                    {activeClip.sourceTitle || 'Library Clip'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={filteredClips.length <= 1}
                    onClick={() => stepClip(-1)}
                    className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredClips.length <= 1}
                    onClick={() => stepClip(1)}
                    className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                {/* Preview */}
                <div className="md:col-span-5 flex flex-col items-center">
                  <div
                    className={`relative rounded-2xl overflow-hidden bg-black border border-[var(--cf-border-strong)] w-full ${
                      activeClip.framingMode === 'original' ? 'aspect-video' : 'aspect-[9/16] max-w-[240px]'
                    }`}
                  >
                    {videoPreviewUrl ? (
                      <video key={videoPreviewUrl} src={videoPreviewUrl} controls className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#6b7280] p-4 text-center">
                        <Play className="w-8 h-8 mb-2" />
                        <span className="text-xs">Preview loads after ingest</span>
                      </div>
                    )}

                    {!activeClip.outputPath && activeCaptionStyle !== 'none' && (
                      <div className="pointer-events-none absolute inset-x-3 bottom-12 text-center">
                        <span className={`text-xs leading-tight inline-block ${CAPTION_PREVIEW_STYLE[activeCaptionStyle].css}`}>
                          {CAPTION_PREVIEW_STYLE[activeCaptionStyle].sample}
                        </span>
                      </div>
                    )}
                  </div>

                  {activeClip.outputPath && (
                    <button
                      onClick={() => void window.cliforge.shell.openPath(activeClip.outputPath!)}
                      className="mt-3 text-xs font-semibold text-[#2563eb] hover:underline flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Reveal MP4 in Folder</span>
                    </button>
                  )}
                </div>

                {/* Controls */}
                <div className="md:col-span-7 space-y-5">
                  <div>
                    <label className="text-xs font-medium text-[var(--cf-text-muted)]">Clip Title</label>
                    <input
                      value={activeClip.title}
                      onChange={(e) => void onUpdateClip(activeClip.id, { title: e.target.value })}
                      className="cf-input mt-1.5 w-full h-10 px-3.5 rounded-xl text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label className="text-xs font-medium text-[var(--cf-text-muted)] flex items-center gap-1.5">
                        <Scissors className="w-3.5 h-3.5 text-[#2563eb]" />
                        <span>Start (sec)</span>
                      </label>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => commitTrim(String(Math.max(0, Number(startDraft) - 1)), endDraft)}
                          className="cf-btn-secondary h-9 w-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          step="0.5"
                          value={startDraft}
                          onChange={(e) => setStartDraft(e.target.value)}
                          onBlur={() => commitTrim(startDraft, endDraft)}
                          className="cf-input w-full h-9 px-2 rounded-lg text-xs font-mono-code text-center"
                        />
                        <button
                          type="button"
                          onClick={() => commitTrim(String(Number(startDraft) + 1), endDraft)}
                          className="cf-btn-secondary h-9 w-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-[var(--cf-text-muted)]">End (sec)</label>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => commitTrim(startDraft, String(Math.max(Number(startDraft) + 2, Number(endDraft) - 1)))}
                          className="cf-btn-secondary h-9 w-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          step="0.5"
                          value={endDraft}
                          onChange={(e) => setEndDraft(e.target.value)}
                          onBlur={() => commitTrim(startDraft, endDraft)}
                          className="cf-input w-full h-9 px-2 rounded-lg text-xs font-mono-code text-center"
                        />
                        <button
                          type="button"
                          onClick={() => commitTrim(startDraft, String(Number(endDraft) + 1))}
                          className="cf-btn-secondary h-9 w-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-[var(--cf-text-muted)] flex items-center gap-1.5 mb-2">
                      <Sliders className="w-3.5 h-3.5 text-[#2563eb]" />
                      <span>9:16 Framing Layout</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['smart_vertical', 'Smart 9:16 Crop'],
                          ['split_gaming', 'Split-Screen Cam'],
                          ['blur_pad', 'Blurred 9:16 Pad'],
                          ['original', 'Original 16:9'],
                        ] as Array<[FramingMode, string]>
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          onClick={() => void onUpdateClip(activeClip.id, { framingMode: mode })}
                          className={`h-9 px-3 rounded-xl text-xs font-semibold border text-left cursor-pointer transition-colors ${
                            activeClip.framingMode === mode
                              ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                              : 'cf-btn-secondary'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(activeClip.framingMode === 'smart_vertical' || activeClip.framingMode === 'split_gaming') && (
                    <div>
                      <div className="flex justify-between text-xs text-[var(--cf-text-muted)] mb-1">
                        <span>Horizontal Crop Pan</span>
                        <span className="font-mono-code text-[var(--cf-text)] font-semibold">
                          {Math.round(activeClip.cropOffsetX * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={activeClip.cropOffsetX}
                        onChange={(e) => void onUpdateClip(activeClip.id, { cropOffsetX: Number(e.target.value) })}
                        className="w-full accent-[#1d4ed8]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-medium text-[var(--cf-text-muted)] block mb-2">
                      Burned-In Captions
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(CAPTION_PREVIEW_STYLE) as CaptionStyle[]).map((styleKey) => (
                        <button
                          key={styleKey}
                          onClick={() => void onUpdateClip(activeClip.id, { captionStyle: styleKey })}
                          className={`h-8 px-3 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                            activeCaptionStyle === styleKey
                              ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                              : 'cf-btn-secondary'
                          }`}
                        >
                          {CAPTION_PREVIEW_STYLE[styleKey].label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Copy & Hashtags */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5 border-t border-[var(--cf-border)]">
                <div>
                  <label className="text-xs font-medium text-[var(--cf-text-muted)]">Post Description</label>
                  <textarea
                    rows={3}
                    value={activeClip.captionText}
                    onChange={(e) => void onUpdateClip(activeClip.id, { captionText: e.target.value })}
                    className="cf-input mt-1.5 w-full px-3.5 py-2.5 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-[var(--cf-text-muted)]">Hashtags</label>
                    <input
                      value={activeClip.hashtags}
                      onChange={(e) => void onUpdateClip(activeClip.id, { hashtags: e.target.value })}
                      className="cf-input mt-1.5 w-full h-10 px-3.5 rounded-xl text-xs font-mono-code"
                    />
                  </div>
                  <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3 text-xs text-[var(--cf-text-muted)] max-h-20 overflow-y-auto leading-relaxed">
                    <strong className="text-[var(--cf-text-2)]">Notes / Transcript: </strong>
                    {activeClip.transcriptExcerpt}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--cf-border)]">
                <button
                  onClick={() => void onDeleteClip(activeClip.id)}
                  className="h-10 px-3.5 rounded-xl text-xs font-medium text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Delete Clip</span>
                </button>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => void handleRender(activeClip.id)}
                    disabled={renderingId === activeClip.id || activeClip.status === 'rendering'}
                    className="cf-btn-contrast h-10 px-5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                  >
                    {renderingId === activeClip.id || activeClip.status === 'rendering' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Rendering {activeClip.renderProgress}%</span>
                      </>
                    ) : activeClip.outputPath ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                        <span>Re-Render 9:16 MP4</span>
                      </>
                    ) : (
                      <span>Render 9:16 Clip</span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setTargetAccIds(accounts.map((a) => a.id));
                      setShowScheduleModal(true);
                    }}
                    disabled={!activeClip.outputPath}
                    title={!activeClip.outputPath ? 'Render the clip first before scheduling' : 'Schedule or publish'}
                    className="cf-btn-primary h-10 px-5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <CalendarPlus className="w-4 h-4 shrink-0" />
                    <span>Schedule / Publish</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Schedule Modal */}
      {showScheduleModal && activeClip && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleScheduleSubmit}
            className="animate-cf-modal cf-card rounded-2xl w-full max-w-lg p-6 border border-[var(--cf-border-strong)] space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#172554] text-white flex items-center justify-center shrink-0">
                  <Send className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--cf-text)]">Schedule Across Accounts</h2>
                  <p className="text-xs text-[var(--cf-text-muted)] truncate max-w-xs">{activeClip.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="p-1.5 rounded-lg text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {accounts.length === 0 ? (
              <div className="rounded-xl bg-[var(--cf-warn-bg)] border border-[#d97706] p-4 text-xs text-[var(--cf-text)]">
                Connect at least one account in <strong>Social Accounts</strong> before scheduling.
              </div>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {accounts.map((acc) => {
                  const checked = targetAccIds.includes(acc.id);
                  const summary = getAccountConnectionSummary(acc);
                  return (
                    <label
                      key={acc.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#172554] border-[#1d4ed8] text-white'
                          : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-text)]'
                      }`}
                    >
                      <span className="flex items-center gap-3 text-xs font-semibold min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTargetAccIds((prev) =>
                              prev.includes(acc.id) ? prev.filter((x) => x !== acc.id) : [...prev, acc.id],
                            )
                          }
                          className="accent-[#1d4ed8] shrink-0"
                        />
                        <AccountAvatar account={acc} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate">{acc.displayName}</span>
                          <span className="block text-[10px] font-mono-code opacity-75 truncate">{acc.handle}</span>
                        </span>
                      </span>
                      <span className="text-[10px] font-mono-code uppercase opacity-80 shrink-0">
                        {summary.badgeLabel}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SelectDropdown label="Timing" value={scheduleMode} options={TIMING_OPTIONS} onChange={setScheduleMode} />
              <SelectDropdown label="Visibility" value={privacyLevel} options={PRIVACY_OPTIONS} onChange={setPrivacyLevel} />
            </div>

            {scheduleMode === 'custom' && (
              <input
                type="datetime-local"
                value={customDateTime}
                onChange={(e) => setCustomDateTime(e.target.value)}
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                required
              />
            )}

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[var(--cf-border)]">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="cf-btn-secondary h-10 px-4 rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={scheduling || targetAccIds.length === 0}
                className="cf-btn-primary h-10 px-5 rounded-xl text-xs cursor-pointer"
              >
                {scheduling ? 'Queueing...' : `Queue to ${targetAccIds.length} Account(s)`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
