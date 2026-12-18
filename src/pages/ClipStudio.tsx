import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  FileText,
  Film,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Link2,
  Loader2,
  Minus,
  Play,
  Plus,
  Scissors,
  Search,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  CaptionStyle,
  ClipItem,
  FramingMode,
  PublishOutcome,
  ScheduledPost,
  SocialAccount,
  SourceVideo,
} from '../types/cliforge';
import { formatDuration } from '../components/PlatformIcon';
import { AccountAvatar } from '../components/AccountAvatar';
import { EmptyPlaceholder } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { SelectDropdown, StatusBadge, type DropdownOption } from '../components/SelectDropdown';

interface ClipStudioProps {
  clips: ClipItem[];
  sources: SourceVideo[];
  accounts: SocialAccount[];
  autoSlots: string[];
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
  onPublishClipNow: (input: {
    clipId: string;
    accountId: string;
    platform: ScheduledPost['platform'];
    title: string;
    description: string;
    hashtags: string;
    privacyLevel: ScheduledPost['privacyLevel'];
  }) => Promise<PublishOutcome>;
  onGoToIngest: () => void;
  onGoToAccounts: () => void;
}

type LibraryTab = 'all' | 'ready' | 'drafts' | 'queued';
type StudioViewMode = 'split' | 'grid';
type PublishTimingMode = 'publish_now' | 'schedule_later';
type ScheduleSlotMode = 'auto_slot' | 'custom';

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

const FRAMING_CARDS: Array<{ mode: FramingMode; label: string; desc: string }> = [
  { mode: 'smart_vertical', label: 'Smart 9:16 Crop', desc: 'Vertical center crop with horizontal pan' },
  { mode: 'split_gaming', label: 'Split-Screen Cam', desc: 'Top facecam frame + wide action below' },
  { mode: 'blur_pad', label: 'Blurred 9:16 Pad', desc: 'Full 16:9 frame over blurred backdrop' },
  { mode: 'original', label: 'Original 16:9', desc: 'Native widescreen export (great for X)' },
];

export const ClipStudio: React.FC<ClipStudioProps> = ({
  clips,
  sources,
  accounts,
  autoSlots,
  onUpdateClip,
  onRenderClip,
  onDeleteClip,
  onImportClips,
  onScheduleClip,
  onPublishClipNow,
  onGoToIngest,
  onGoToAccounts,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(clips[0]?.id ?? null);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('all');
  const [viewMode, setViewMode] = useState<StudioViewMode>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSource, setFilterSource] = useState<string>('all');
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [batchRendering, setBatchRendering] = useState(false);
  const [importing, setImporting] = useState(false);

  // Publish & Schedule Modal state
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [targetAccIds, setTargetAccIds] = useState<string[]>([]);
  const [publishMode, setPublishMode] = useState<PublishTimingMode>('publish_now');
  const [scheduleSlotMode, setScheduleSlotMode] = useState<ScheduleSlotMode>('auto_slot');
  const [customDateTime, setCustomDateTime] = useState('');
  const [privacyLevel, setPrivacyLevel] = useState<ScheduledPost['privacyLevel']>('PUBLIC');
  const [submittingPublish, setSubmittingPublish] = useState(false);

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
        label: s.title.length > 36 ? `${s.title.slice(0, 36)}...` : s.title,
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
    const maxSourceDur = activeSource?.durationSec && activeSource.durationSec > 5 ? activeSource.durationSec : 99999;
    const s = Math.min(maxSourceDur - 2, Math.max(0, Number(nextStartRaw) || 0));
    const e = Math.min(maxSourceDur, Math.max(s + 2, Number(nextEndRaw) || s + 10));
    const startVal = Number(s.toFixed(1));
    const endVal = Number(e.toFixed(1));
    setStartDraft(String(startVal));
    setEndDraft(String(endVal));
    void onUpdateClip(activeClip.id, { startSec: startVal, endSec: endVal });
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

  const openPublishModal = (preferredMode: PublishTimingMode = 'publish_now') => {
    setTargetAccIds(accounts.map((a) => a.id));
    setPublishMode(preferredMode);
    setScheduleSlotMode('auto_slot');
    setShowPublishModal(true);
  };

  const handlePublishOrScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClip || !activeClip.outputPath || targetAccIds.length === 0) return;
    setSubmittingPublish(true);
    try {
      for (const accId of targetAccIds) {
        const acc = accounts.find((a) => a.id === accId);
        if (!acc) continue;

        if (publishMode === 'publish_now') {
          await onPublishClipNow({
            clipId: activeClip.id,
            accountId: acc.id,
            platform: acc.platform,
            title: activeClip.title,
            description: activeClip.captionText,
            hashtags: activeClip.hashtags,
            privacyLevel,
          });
        } else {
          await onScheduleClip({
            clipId: activeClip.id,
            accountId: acc.id,
            platform: acc.platform,
            title: activeClip.title,
            description: activeClip.captionText,
            hashtags: activeClip.hashtags,
            privacyLevel,
            scheduledFor:
              scheduleSlotMode === 'custom' && customDateTime
                ? new Date(customDateTime).toISOString()
                : undefined,
          });
        }
      }
      setShowPublishModal(false);
    } finally {
      setSubmittingPublish(false);
    }
  };

  const activeCaptionStyle: CaptionStyle =
    activeClip && activeClip.captionStyle in CAPTION_PREVIEW_STYLE ? activeClip.captionStyle : 'royal_solid';

  // Source timeline range percentages
  const timelineRange = useMemo(() => {
    if (!activeClip) return { leftPct: 0, widthPct: 100 };
    const total = Math.max(activeSource?.durationSec || 0, activeClip.endSec, 1);
    const leftPct = Math.min(95, Math.max(0, (activeClip.startSec / total) * 100));
    const widthPct = Math.max(4, Math.min(100 - leftPct, ((activeClip.endSec - activeClip.startSec) / total) * 100));
    return { leftPct, widthPct };
  }, [activeClip, activeSource]);

  const selectedAccounts = accounts.filter((a) => targetAccIds.includes(a.id));
  const hasSelectedStudioAccount = selectedAccounts.some(
    (a) => a.connectionType === 'studio_session' || a.connectionType === 'public_channel',
  );

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Creative Workspace"
        icon={Film}
        title="Clip Studio & Library"
        subtitle="Review detected viral moments, fine-tune 9:16 framing and captions, render MP4s, and publish or schedule."
        badge={<StatusBadge label={`${clips.length} Total`} tone={clips.length > 0 ? 'royal' : 'neutral'} />}
        actions={
          <>
            <button
              onClick={() => void handleImportClick()}
              disabled={importing}
              className="cf-btn-primary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
            >
              {importing ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <FolderPlus className="w-4 h-4 shrink-0" />}
              <span>Import Clips</span>
            </button>

            {tabCounts.drafts > 1 && (
              <button
                onClick={() => void handleBatchRenderDrafts()}
                disabled={batchRendering}
                className="cf-btn-secondary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                {batchRendering && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>{batchRendering ? 'Rendering...' : `Render All Drafts (${tabCounts.drafts})`}</span>
              </button>
            )}

            <div className="flex rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-1">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'split' ? 'bg-[#1d4ed8] text-white' : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Editor</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'grid' ? 'bg-[#1d4ed8] text-white' : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Library Grid</span>
              </button>
            </div>
          </>
        }
      />

      {/* Empty Library State */}
      {clips.length === 0 ? (
        <EmptyPlaceholder
          icon={Film}
          title="Your Clip Library is empty"
          description="Import finished MP4 clips directly into your library, or ingest a YouTube/Twitch link so Cliforge automatically detects viral clips."
          steps={[
            { title: 'Load Multiple Clips', detail: 'Click Import Clips or paste a video link in the top bar.' },
            { title: 'Review & Refine', detail: 'Inspect viral scores, adjust trim points, framing, and captions.' },
            { title: 'Publish or Schedule', detail: 'Export 9:16 MP4s and publish now or queue for peak slots.' },
          ]}
          primaryLabel="Import Clips to Library"
          onPrimary={() => void handleImportClick()}
          secondaryLabel="Ingest YouTube / Twitch URL"
          onSecondary={onGoToIngest}
        />
      ) : viewMode === 'grid' ? (
        /* FULL LIBRARY GALLERY VIEW */
        <div className="cf-card rounded-2xl overflow-hidden">
          <PanelHeader
            icon={LayoutGrid}
            title="Clip Library Gallery"
            subtitle="Click any clip card to open it inside the Studio Review & Editor"
            badge={<StatusBadge label={`${filteredClips.length} shown`} tone="neutral" />}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-52">
                  <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search clips..."
                    className="cf-input w-full h-9 pl-9 pr-3 rounded-xl text-xs"
                  />
                </div>
                <SelectDropdown
                  value={filterSource}
                  options={sourceDropdownOptions}
                  onChange={setFilterSource}
                  className="w-52"
                />
              </div>
            }
          />

          <div className="p-5 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', 'All Clips', tabCounts.all],
                  ['ready', 'Ready MP4', tabCounts.ready],
                  ['drafts', 'Drafts', tabCounts.drafts],
                  ['queued', 'Queued & Posted', tabCounts.queued],
                ] as Array<[LibraryTab, string, number]>
              ).map(([id, label, count]) => (
                <button
                  key={id}
                  onClick={() => setLibraryTab(id)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                    libraryTab === id ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white' : 'cf-btn-secondary'
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-mono-code text-[10px] opacity-80">{count}</span>
                </button>
              ))}
            </div>

            {filteredClips.length === 0 ? (
              <EmptyPlaceholder
                compact
                icon={Search}
                title="No clips match your filter"
                description="Clear the search query or switch back to All Clips."
                primaryLabel="Show All Clips"
                onPrimary={() => {
                  setLibraryTab('all');
                  setSearchQuery('');
                  setFilterSource('all');
                }}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 cf-grid-gap">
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
                      className={`rounded-2xl overflow-hidden border cursor-pointer transition-colors flex flex-col ${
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
                          Score {clip.viralScore}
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
                            label={clip.status === 'detected' ? 'Draft' : clip.status}
                            tone={
                              clip.status === 'rendered' || clip.status === 'published'
                                ? 'success'
                                : clip.status === 'scheduled'
                                  ? 'royal'
                                  : 'neutral'
                            }
                          />
                          <span className="text-xs font-semibold text-[#3b82f6]">Review & Edit →</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* REDESIGNED PRO STUDIO WORKSPACE: Natural flow (zero bottom cutoffs!) */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: Framed Clip Library */}
          <div className="xl:col-span-4 cf-card rounded-2xl overflow-hidden flex flex-col">
            <PanelHeader
              icon={Film}
              title="Clip Library"
              subtitle="Select a clip to review, trim, or publish"
              badge={<StatusBadge label={`${filteredClips.length}`} tone="royal" />}
            />

            <div className="p-4 space-y-3 border-b border-[var(--cf-border)]">
              {/* Compact Filter Tabs */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[11px]">
                {(
                  [
                    ['all', 'All', tabCounts.all],
                    ['ready', 'Ready', tabCounts.ready],
                    ['drafts', 'Drafts', tabCounts.drafts],
                    ['queued', 'Queued', tabCounts.queued],
                  ] as Array<[LibraryTab, string, number]>
                ).map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLibraryTab(id)}
                    className={`h-7 rounded-lg font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      libraryTab === id
                        ? 'bg-[#1d4ed8] text-white'
                        : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="font-mono-code text-[10px] opacity-75">{count}</span>
                  </button>
                ))}
              </div>

              {/* Search & Source */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search clip titles or tags..."
                    className="cf-input w-full h-9 pl-9 pr-3 rounded-xl text-xs"
                  />
                </div>
                {sources.length > 1 && (
                  <SelectDropdown
                    value={filterSource}
                    options={sourceDropdownOptions}
                    onChange={setFilterSource}
                  />
                )}
              </div>
            </div>

            {/* Scrollable Clip List */}
            <div className="p-3 space-y-2.5 max-h-[680px] overflow-y-auto">
              {filteredClips.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-3">
                  <p className="text-xs text-[var(--cf-text-muted)]">No clips match this filter.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setLibraryTab('all');
                      setSearchQuery('');
                      setFilterSource('all');
                    }}
                    className="cf-btn-secondary h-8 px-3 rounded-lg text-xs cursor-pointer"
                  >
                    Reset Filter
                  </button>
                </div>
              ) : (
                filteredClips.map((clip, idx) => {
                  const selected = activeClip?.id === clip.id;
                  const thumbSrc = clip.thumbnailPath
                    ? `cliforge-media://local?path=${encodeURIComponent(clip.thumbnailPath)}`
                    : null;

                  return (
                    <div
                      key={clip.id}
                      onClick={() => setSelectedId(clip.id)}
                      className={`rounded-xl p-3 cursor-pointer transition-colors border flex gap-3 ${
                        selected ? 'bg-[#172554] border-[#1d4ed8] text-white' : 'cf-card-interactive'
                      }`}
                    >
                      <div className="w-14 h-[74px] rounded-lg bg-black border border-white/10 overflow-hidden shrink-0 relative flex items-center justify-center">
                        {thumbSrc ? (
                          <img src={thumbSrc} alt={clip.title} className="w-full h-full object-cover" />
                        ) : (
                          <Play className="w-4 h-4 text-[#6b7280]" />
                        )}
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/85 text-white font-mono-code text-[9px] font-bold">
                          {Math.round(clip.durationSec)}s
                        </span>
                      </div>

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
                            label={
                              clip.status === 'rendering'
                                ? `${clip.renderProgress}%`
                                : clip.status === 'detected'
                                  ? 'Draft'
                                  : clip.status === 'rendered'
                                    ? 'Ready'
                                    : clip.status
                            }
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
                })
              )}
            </div>
          </div>

          {/* RIGHT WORKSPACE: 3 Distinct, Spacious Pro Studio Panels */}
          {activeClip && (
            <div className="xl:col-span-8 flex flex-col gap-5 min-w-0">
              {/* PANEL 1: Clip Review & Preview */}
              <div className="cf-card rounded-2xl overflow-hidden">
                <PanelHeader
                  icon={Play}
                  title="Clip Review & Preview"
                  subtitle={activeClip.sourceTitle || 'Imported Library Clip'}
                  badge={
                    <span className="font-mono-code text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text)]">
                      Clip {activeIndex + 1} / {filteredClips.length}
                    </span>
                  }
                  actions={
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={filteredClips.length <= 1}
                        onClick={() => stepClip(-1)}
                        className="cf-btn-secondary h-8 px-2.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        disabled={filteredClips.length <= 1}
                        onClick={() => stepClip(1)}
                        className="cf-btn-secondary h-8 px-2.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  }
                />

                <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* Video Theater Stage */}
                  <div className="md:col-span-5 flex flex-col items-center">
                    <div
                      className={`relative rounded-2xl overflow-hidden bg-black border border-[var(--cf-border-strong)] w-full ${
                        activeClip.framingMode === 'original' ? 'aspect-video' : 'aspect-[9/16] max-w-[230px]'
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

                    {/* Timecode Readout & File Link */}
                    <div className="mt-3 w-full max-w-[250px] flex items-center justify-between text-[11px] font-mono-code px-3 py-2 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                      <span>IN {formatDuration(activeClip.startSec)}</span>
                      <span className="text-[var(--cf-text)] font-bold">{Math.round(activeClip.durationSec)}s</span>
                      <span>OUT {formatDuration(activeClip.endSec)}</span>
                    </div>

                    {activeClip.outputPath && (
                      <button
                        type="button"
                        onClick={() => void window.cliforge.shell.openPath(activeClip.outputPath!)}
                        className="mt-2.5 text-xs font-semibold text-[#2563eb] hover:underline flex items-center gap-1.5 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>Reveal Rendered MP4</span>
                      </button>
                    )}
                  </div>

                  {/* Viral Score Breakdown + Timeline Trim */}
                  <div className="md:col-span-7 space-y-5">
                    {/* Viral Score Review Card */}
                    <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#2563eb]" />
                          <span className="text-xs font-bold text-[var(--cf-text)]">Viral Moment Review</span>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-[#172554] text-white font-mono-code text-xs font-bold">
                          Score {activeClip.viralScore} / 100
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                        {(
                          [
                            ['Hook Strength', activeClip.scoreBreakdown.hook],
                            ['Audio Energy', activeClip.scoreBreakdown.energy],
                            ['Pacing', activeClip.scoreBreakdown.pacing],
                            ['Quotability', activeClip.scoreBreakdown.quotability],
                          ] as Array<[string, number]>
                        ).map(([label, val]) => (
                          <div key={label} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-[var(--cf-text-muted)]">{label}</span>
                              <span className="font-mono-code font-bold text-[var(--cf-text)]">{val}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[var(--cf-surface)] overflow-hidden">
                              <div
                                className="h-full bg-[#1d4ed8] rounded-full"
                                style={{ width: `${Math.min(100, Math.max(8, val))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <p className="text-[11px] text-[var(--cf-text-muted)] pt-2 border-t border-[var(--cf-border)] leading-relaxed">
                        {activeClip.reason}
                      </p>
                    </div>

                    {/* Visual Source Timeline & Precision Trim */}
                    <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--cf-text)] flex items-center gap-1.5">
                          <Scissors className="w-3.5 h-3.5 text-[#2563eb]" />
                          <span>Timeline Trim Range</span>
                        </span>
                        <span className="text-[11px] font-mono-code text-[var(--cf-text-muted)]">
                          Length: <strong className="text-[var(--cf-text)]">{Math.round(activeClip.durationSec)}s</strong>
                          {activeSource?.durationSec ? ` of ${formatDuration(activeSource.durationSec)}` : ''}
                        </span>
                      </div>

                      {/* Visual Bar */}
                      <div className="relative h-2.5 rounded-full bg-[var(--cf-surface)] border border-[var(--cf-border)] overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 bg-[#1d4ed8] rounded-full transition-all duration-150"
                          style={{ left: `${timelineRange.leftPct}%`, width: `${timelineRange.widthPct}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3.5">
                        <div>
                          <label className="text-[11px] font-semibold text-[var(--cf-text-muted)] block mb-1.5">
                            Start Point (sec)
                          </label>
                          <div className="flex items-center gap-1.5">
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
                          <label className="text-[11px] font-semibold text-[var(--cf-text-muted)] block mb-1.5">
                            End Point (sec)
                          </label>
                          <div className="flex items-center gap-1.5">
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
                    </div>
                  </div>
                </div>
              </div>

              {/* PANEL 2: Framing & Caption Style */}
              <div className="cf-card rounded-2xl overflow-hidden">
                <PanelHeader
                  icon={Sliders}
                  title="9:16 Framing & Burned-In Captions"
                  subtitle="Choose how FFmpeg crops this clip and styles on-screen subtitles"
                />

                <div className="p-6 space-y-5">
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-[var(--cf-text)]">Video Layout Mode</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {FRAMING_CARDS.map((f) => {
                        const active = activeClip.framingMode === f.mode;
                        return (
                          <button
                            key={f.mode}
                            type="button"
                            onClick={() => void onUpdateClip(activeClip.id, { framingMode: f.mode })}
                            className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                              active ? 'bg-[#172554] border-[#1d4ed8] text-white' : 'cf-card-interactive'
                            }`}
                          >
                            <div className="text-xs font-bold">{f.label}</div>
                            <div className={`text-[11px] mt-0.5 ${active ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                              {f.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {(activeClip.framingMode === 'smart_vertical' || activeClip.framingMode === 'split_gaming') && (
                    <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-[var(--cf-text)]">Horizontal Crop Pan</span>
                        <span className="font-mono-code font-bold text-[#3b82f6]">
                          {activeClip.cropOffsetX === 0
                            ? 'Center (0%)'
                            : `${activeClip.cropOffsetX > 0 ? '+' : ''}${Math.round(activeClip.cropOffsetX * 100)}%`}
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
                      <div className="flex justify-between text-[10px] font-mono-code text-[var(--cf-text-muted)]">
                        <span>Left</span>
                        <span>Center</span>
                        <span>Right</span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5 pt-2 border-t border-[var(--cf-border)]">
                    <div className="text-xs font-bold text-[var(--cf-text)]">Caption Burn-In Style</div>
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(CAPTION_PREVIEW_STYLE) as CaptionStyle[]).map((styleKey) => (
                        <button
                          key={styleKey}
                          type="button"
                          onClick={() => void onUpdateClip(activeClip.id, { captionStyle: styleKey })}
                          className={`h-9 px-3.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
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

              {/* PANEL 3: Post Metadata, Script & Publish Actions */}
              <div className="cf-card rounded-2xl overflow-hidden">
                <PanelHeader
                  icon={FileText}
                  title="Post Details & Transcript"
                  subtitle="Customize the title, caption, and hashtags sent to YouTube Shorts, TikTok, or X"
                />

                <div className="p-6 space-y-5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-[var(--cf-text)]">Clip Title</label>
                      <span
                        className={`text-[11px] font-mono-code ${
                          activeClip.title.length > 95 ? 'text-[#f59e0b]' : 'text-[var(--cf-text-muted)]'
                        }`}
                      >
                        {activeClip.title.length} / 100
                      </span>
                    </div>
                    <input
                      value={activeClip.title}
                      onChange={(e) => void onUpdateClip(activeClip.id, { title: e.target.value })}
                      className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-[var(--cf-text)] block mb-1.5">Post Caption / Description</label>
                      <textarea
                        rows={3}
                        value={activeClip.captionText}
                        onChange={(e) => void onUpdateClip(activeClip.id, { captionText: e.target.value })}
                        className="cf-input w-full px-3.5 py-2.5 rounded-xl text-xs"
                      />
                    </div>
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-bold text-[var(--cf-text)] block mb-1.5">Hashtags</label>
                        <input
                          value={activeClip.hashtags}
                          onChange={(e) => void onUpdateClip(activeClip.id, { hashtags: e.target.value })}
                          className="cf-input w-full h-10 px-3.5 rounded-xl text-xs font-mono-code"
                        />
                      </div>
                      <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3 text-xs text-[var(--cf-text-muted)] max-h-20 overflow-y-auto leading-relaxed">
                        <strong className="text-[var(--cf-text-2)]">Transcript Note: </strong>
                        {activeClip.transcriptExcerpt}
                      </div>
                    </div>
                  </div>

                  {/* Render & Publish Action Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--cf-border)]">
                    <button
                      type="button"
                      onClick={() => void onDeleteClip(activeClip.id)}
                      className="h-10 px-3.5 rounded-xl text-xs font-medium text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Delete Clip</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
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
                          <span>Render 9:16 MP4</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openPublishModal('schedule_later')}
                        className="cf-btn-secondary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                      >
                        <CalendarClock className="w-4 h-4 shrink-0" />
                        <span>Schedule</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openPublishModal('publish_now')}
                        className="cf-btn-primary h-10 px-5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                      >
                        <Zap className="w-4 h-4 shrink-0" />
                        <span>Publish Now</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* REDESIGNED PUBLISH NOW & WHERE TO SCHEDULE MODAL */}
      {showPublishModal && activeClip && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handlePublishOrScheduleSubmit}
            className="animate-cf-modal cf-card rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col border border-[var(--cf-border-strong)] overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--cf-border)] bg-[var(--cf-surface-2)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#172554] border border-[#1d4ed8] text-white flex items-center justify-center shrink-0">
                  {publishMode === 'publish_now' ? <Zap className="w-5 h-5" /> : <CalendarClock className="w-5 h-5" />}
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-code font-bold uppercase tracking-wider text-[#3b82f6]">
                    Distribution & Publishing
                  </div>
                  <h2 className="font-display text-base font-bold text-[var(--cf-text)] truncate">
                    {activeClip.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface-hover)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {/* Render Readiness Gate */}
              {!activeClip.outputPath && (
                <div className="rounded-xl border border-[#d97706] bg-[var(--cf-warn-bg)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <AlertCircle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
                    <div className="text-xs text-[var(--cf-text)] leading-relaxed">
                      <strong>Clip needs rendering first.</strong> Export the 9:16 MP4 video before publishing or scheduling.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={renderingId === activeClip.id}
                    onClick={() => void handleRender(activeClip.id)}
                    className="cf-btn-primary h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {renderingId === activeClip.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{renderingId === activeClip.id ? `Rendering ${activeClip.renderProgress}%` : 'Render 9:16 MP4 Now'}</span>
                  </button>
                </div>
              )}

              {/* STEP 1: Where to Publish / Schedule */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--cf-text)]">1. Where to Publish (Target Accounts)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPublishModal(false);
                      onGoToAccounts();
                    }}
                    className="text-[11px] font-semibold text-[#3b82f6] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Manage Accounts</span>
                  </button>
                </div>

                {accounts.length === 0 ? (
                  <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 text-xs text-[var(--cf-text-muted)] flex items-center justify-between gap-3">
                    <span>Connect YouTube, TikTok, or X in Social Accounts first.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPublishModal(false);
                        onGoToAccounts();
                      }}
                      className="cf-btn-primary h-8 px-3 rounded-lg text-xs shrink-0 cursor-pointer"
                    >
                      Connect Account
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {accounts.map((acc) => {
                      const checked = targetAccIds.includes(acc.id);
                      const isDirectApi = acc.connectionType === 'oauth_direct' || acc.connectionType === 'postiz_bridge';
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
                          <StatusBadge
                            label={isDirectApi ? 'Auto-Upload' : 'Studio Upload'}
                            tone={isDirectApi ? 'success' : 'royal'}
                          />
                        </label>
                      );
                    })}
                  </div>
                )}

                {hasSelectedStudioAccount && (
                  <p className="text-[11px] text-[var(--cf-text-muted)] leading-relaxed bg-[var(--cf-surface-2)] border border-[var(--cf-border)] rounded-xl px-3.5 py-2.5">
                    <strong className="text-[var(--cf-text)]">Studio Upload Mode:</strong> Opens your signed-in Studio upload screen with the MP4 highlighted and caption copied. For 100% hands-free background uploads to YouTube, connect <strong className="text-[var(--cf-text)]">Free YouTube OAuth</strong> in Social Accounts.
                  </p>
                )}
              </div>

              {/* STEP 2: Publish Now vs Schedule for Later */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[var(--cf-text)]">2. Action Mode</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPublishMode('publish_now')}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      publishMode === 'publish_now'
                        ? 'bg-[#172554] border-[#1d4ed8] text-white'
                        : 'cf-card-interactive'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <Zap className="w-4 h-4 shrink-0" />
                      <span>Publish Now</span>
                    </div>
                    <p className={`text-[11px] mt-1 leading-relaxed ${publishMode === 'publish_now' ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                      Uploads immediately right now (or opens Studio Upload ready to drop).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPublishMode('schedule_later')}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      publishMode === 'schedule_later'
                        ? 'bg-[#172554] border-[#1d4ed8] text-white'
                        : 'cf-card-interactive'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <CalendarClock className="w-4 h-4 shrink-0" />
                      <span>Schedule for Later</span>
                    </div>
                    <p className={`text-[11px] mt-1 leading-relaxed ${publishMode === 'schedule_later' ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                      Pick a daily peak slot or exact date inside Scheduler & Queue.
                    </p>
                  </button>
                </div>
              </div>

              {/* WHERE & WHEN TO SCHEDULE (Expanded cleanly when Schedule is selected) */}
              {publishMode === 'schedule_later' && (
                <div className="animate-cf-dropdown rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--cf-text)] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#2563eb]" />
                      <span>Where & When to Schedule</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {autoSlots.map((slot) => (
                        <span
                          key={slot}
                          className="font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text-2)]"
                        >
                          {slot}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setScheduleSlotMode('auto_slot')}
                      className={`h-9 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        scheduleSlotMode === 'auto_slot'
                          ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                          : 'cf-btn-secondary'
                      }`}
                    >
                      Next Open Peak Slot
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleSlotMode('custom')}
                      className={`h-9 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        scheduleSlotMode === 'custom'
                          ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                          : 'cf-btn-secondary'
                      }`}
                    >
                      Custom Date & Time
                    </button>
                  </div>

                  {scheduleSlotMode === 'custom' && (
                    <div>
                      <label className="text-[11px] font-medium text-[var(--cf-text-muted)] block mb-1">
                        Exact Publish Date & Time
                      </label>
                      <input
                        type="datetime-local"
                        value={customDateTime}
                        onChange={(e) => setCustomDateTime(e.target.value)}
                        className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                        required
                      />
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: Visibility */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--cf-text)]">3. Visibility</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['PUBLIC', 'Public'],
                      ['UNLISTED', 'Unlisted'],
                      ['SELF_ONLY', 'Private'],
                    ] as Array<[ScheduledPost['privacyLevel'], string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPrivacyLevel(val)}
                      className={`h-9 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        privacyLevel === val ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white' : 'cf-btn-secondary'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[var(--cf-border)] bg-[var(--cf-surface-2)] flex justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="cf-btn-secondary h-10 px-4 rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPublish || !activeClip.outputPath || targetAccIds.length === 0}
                className="cf-btn-primary h-10 px-5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                {submittingPublish ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>{publishMode === 'publish_now' ? 'Publishing...' : 'Scheduling...'}</span>
                  </>
                ) : publishMode === 'publish_now' ? (
                  <>
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>Publish Now ({targetAccIds.length})</span>
                  </>
                ) : (
                  <>
                    <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                    <span>Schedule to Queue ({targetAccIds.length})</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
