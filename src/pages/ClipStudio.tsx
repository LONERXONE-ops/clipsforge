import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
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
  Square,
  Trash2,
  Wand2,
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
import { HashtagEditor } from '../components/HashtagEditor';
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
  onDeleteClipsBatch: (ids: string[]) => Promise<void>;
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

function getViralTier(score: number): { label: string; color: string; stroke: string } {
  if (score >= 84) return { label: 'High Viral Potential', color: 'text-[#4ade80]', stroke: '#16a34a' };
  if (score >= 72) return { label: 'Strong Hook Cut', color: 'text-[#60a5fa]', stroke: '#1d4ed8' };
  return { label: 'Solid Highlight', color: 'text-[#fbbf24]', stroke: '#d97706' };
}

function buildDescriptionPreset(
  preset: 'hook_question' | 'story_teaser' | 'punchy_cta',
  clip: ClipItem,
): string {
  const cleanTitle = clip.title.trim();
  const excerpt =
    clip.transcriptExcerpt && !clip.transcriptExcerpt.toLowerCase().startsWith('audio energy') && !clip.transcriptExcerpt.toLowerCase().startsWith('high-energy audio')
      ? clip.transcriptExcerpt.slice(0, 140).trim()
      : '';

  if (preset === 'hook_question') {
    return `${cleanTitle}\n\n${excerpt ? `"${excerpt}..."\n\n` : ''}Would you have reacted the same way? Let us know in the comments.`;
  }
  if (preset === 'story_teaser') {
    return `Wait until the end of this clip — ${cleanTitle}\n\n${clip.sourceTitle ? `Clipped from: ${clip.sourceTitle}\n` : ''}Follow & subscribe for more highlights daily.`;
  }
  return `${cleanTitle}\n\nDrop a like if you caught this moment and comment what clip we should drop next.`;
}

export const ClipStudio: React.FC<ClipStudioProps> = ({
  clips,
  sources,
  accounts,
  autoSlots,
  onUpdateClip,
  onRenderClip,
  onDeleteClip,
  onDeleteClipsBatch,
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

  // Multi-select & Delete Confirmation Pop-up
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ mode: 'single'; clip: ClipItem } | { mode: 'batch'; ids: string[] } | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPublishModal(false);
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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

  // Prune stale checked IDs when clips change
  useEffect(() => {
    const valid = new Set(clips.map((c) => c.id));
    setCheckedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [clips]);

  const toggleChecked = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.mode === 'single') {
        await onDeleteClip(deleteTarget.clip.id);
      } else {
        await onDeleteClipsBatch(deleteTarget.ids);
        setCheckedIds([]);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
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

  // Resolve best thumbnail for any clip (extracted frame or parent source thumbnail fallback)
  const getClipThumbUrl = (clip: ClipItem): string | null => {
    if (clip.thumbnailPath) {
      return `cliforge-media://local?path=${encodeURIComponent(clip.thumbnailPath)}`;
    }
    const parent = sources.find((s) => s.id === clip.sourceId);
    return parent?.thumbnailUrl || null;
  };

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Creative Workspace"
        icon={Film}
        title="Clip Studio & Library"
        subtitle="Review viral moment scores, discard unwanted cuts, craft descriptions & hashtag bubbles, render 9:16 MP4s, and publish."
        badge={<StatusBadge label={`${clips.length} Clips`} tone={clips.length > 0 ? 'royal' : 'neutral'} />}
        actions={
          <>
            <button
              type="button"
              onClick={() => void handleImportClick()}
              disabled={importing}
              className="cf-bubble-active h-9 px-4 text-xs"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <FolderPlus className="w-3.5 h-3.5 shrink-0" />}
              <span>Import Clips</span>
            </button>

            {tabCounts.drafts > 1 && (
              <button
                type="button"
                onClick={() => void handleBatchRenderDrafts()}
                disabled={batchRendering}
                className="cf-bubble h-9 px-4 text-xs"
              >
                {batchRendering && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{batchRendering ? 'Rendering...' : `Render Drafts (${tabCounts.drafts})`}</span>
              </button>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={viewMode === 'split' ? 'cf-bubble-contrast h-9 px-3.5 text-xs' : 'cf-bubble h-9 px-3.5 text-xs'}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Editor</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={viewMode === 'grid' ? 'cf-bubble-contrast h-9 px-3.5 text-xs' : 'cf-bubble h-9 px-3.5 text-xs'}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
            </div>
          </>
        }
      />

      {/* Floating Bulk Selection Bar when clips are checked */}
      {checkedIds.length > 0 && (
        <div className="animate-cf-dropdown rounded-2xl bg-black border border-[#1d4ed8] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-[#1d4ed8] text-white font-mono-code text-xs font-bold">
              {checkedIds.length} Selected
            </span>
            <span className="text-xs text-[var(--cf-text-2)]">
              Discard clips you don&apos;t plan to use to keep your studio clean.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCheckedIds(filteredClips.map((c) => c.id))}
              className="cf-bubble h-8 px-3 text-xs"
            >
              Select All ({filteredClips.length})
            </button>
            <button
              type="button"
              onClick={() => setCheckedIds([])}
              className="cf-bubble h-8 px-3 text-xs"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget({ mode: 'batch', ids: checkedIds })}
              className="cf-bubble-danger h-8 px-3.5 text-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected ({checkedIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Empty Library State */}
      {clips.length === 0 ? (
        <EmptyPlaceholder
          icon={Film}
          title="Your Clip Library is empty"
          description="Import finished MP4 clips directly into your library, or ingest a YouTube/Twitch link so Cliforge automatically detects viral clips."
          steps={[
            { title: 'Load Multiple Clips', detail: 'Click Import Clips or paste a video link in the top bar.' },
            { title: 'Review & Trim', detail: 'Inspect viral score gauges, discard extras, and refine copy.' },
            { title: 'Publish or Schedule', detail: 'Render 9:16 MP4s and publish now or queue for peak slots.' },
          ]}
          primaryLabel="Import Clips to Library"
          onPrimary={() => void handleImportClick()}
          secondaryLabel="Ingest YouTube / Twitch URL"
          onSecondary={onGoToIngest}
        />
      ) : viewMode === 'grid' ? (
        /* FULL LIBRARY GALLERY VIEW WITH QUICK-DELETE & MULTI-SELECT */
        <div className="cf-card rounded-2xl overflow-hidden">
          <PanelHeader
            icon={LayoutGrid}
            title="Clip Library Gallery"
            subtitle="Hover or check clips to bulk-delete unwanted cuts, or click any card to open the editor"
            badge={<StatusBadge label={`${filteredClips.length} shown`} tone="neutral" />}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-48">
                  <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search clips..."
                    className="cf-input w-full h-9 pl-9 pr-3 rounded-full text-xs"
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
                  type="button"
                  onClick={() => setLibraryTab(id)}
                  className={libraryTab === id ? 'cf-bubble-active h-8 px-3.5 text-xs' : 'cf-bubble h-8 px-3.5 text-xs'}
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
                  const thumbSrc = getClipThumbUrl(clip);
                  const isSelected = activeClip?.id === clip.id;
                  const isChecked = checkedIds.includes(clip.id);

                  return (
                    <div
                      key={clip.id}
                      onClick={() => {
                        setSelectedId(clip.id);
                        setViewMode('split');
                      }}
                      className={`group rounded-2xl overflow-hidden border cursor-pointer transition-colors flex flex-col ${
                        isSelected ? 'border-[#1d4ed8] bg-[#172554] text-white' : 'bg-black border-[var(--cf-border)] hover:border-[var(--cf-border-strong)]'
                      }`}
                    >
                      <div className="relative aspect-video bg-black border-b border-[var(--cf-border)] overflow-hidden">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={clip.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#6b7280]">
                            <Play className="w-8 h-8" />
                          </div>
                        )}

                        {/* Multi-select checkbox bubble */}
                        <button
                          type="button"
                          onClick={(e) => toggleChecked(clip.id, e)}
                          title="Select clip"
                          className={`absolute top-2 left-2 w-7 h-7 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                              : 'bg-black/80 border-white/25 text-white/75 hover:border-white'
                          }`}
                        >
                          {isChecked ? <Check className="w-3.5 h-3.5" /> : <Square className="w-3 h-3" />}
                        </button>

                        {/* Quick delete bubble */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget({ mode: 'single', clip });
                          }}
                          title="Delete unwanted clip"
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/80 border border-white/20 text-white/80 hover:bg-[#dc2626] hover:border-[#dc2626] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-[#172554] text-white font-mono-code text-[10px] font-bold">
                          Score {clip.viralScore}
                        </span>
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/85 text-white font-mono-code text-[10px] font-semibold">
                          {formatDuration(clip.durationSec)}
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
                            label={clip.status === 'detected' ? 'Draft' : clip.status === 'rendered' ? 'Ready' : clip.status}
                            tone={
                              clip.status === 'rendered' || clip.status === 'published'
                                ? 'success'
                                : clip.status === 'scheduled'
                                  ? 'royal'
                                  : 'neutral'
                            }
                          />
                          <span className="text-xs font-semibold text-[#3b82f6]">Edit →</span>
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
        /* REDESIGNED PRO STUDIO WORKSPACE */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: Framed Clip Library with Real Thumbnails, Checkboxes & Quick Delete */}
          <div className="xl:col-span-4 cf-card rounded-2xl overflow-hidden flex flex-col">
            <PanelHeader
              icon={Film}
              title="Clip Library"
              subtitle="Click to review • Use trash or checkboxes to delete"
              badge={<StatusBadge label={`${filteredClips.length}`} tone="royal" />}
              actions={
                filteredClips.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCheckedIds((prev) =>
                        prev.length === filteredClips.length ? [] : filteredClips.map((c) => c.id),
                      )
                    }
                    className="cf-bubble h-7 px-2.5 text-[10px]"
                    title="Select all visible clips for bulk delete"
                  >
                    <CheckSquare className="w-3 h-3" />
                    <span>{checkedIds.length === filteredClips.length ? 'Unselect' : 'Select'}</span>
                  </button>
                )
              }
            />

            <div className="p-4 space-y-3 border-b border-[var(--cf-border)]">
              {/* Filter Bubble Strip */}
              <div className="flex flex-wrap gap-1.5">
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
                    className={libraryTab === id ? 'cf-bubble-active h-7 px-3 text-[11px]' : 'cf-bubble h-7 px-3 text-[11px]'}
                  >
                    <span>{label}</span>
                    <span className="font-mono-code text-[10px] opacity-80">{count}</span>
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
                    className="cf-input w-full h-9 pl-9 pr-3 rounded-full text-xs"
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
            <div className="p-3 space-y-2.5 max-h-[700px] overflow-y-auto">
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
                    className="cf-bubble h-8 px-3.5 text-xs"
                  >
                    Reset Filter
                  </button>
                </div>
              ) : (
                filteredClips.map((clip, idx) => {
                  const selected = activeClip?.id === clip.id;
                  const isChecked = checkedIds.includes(clip.id);
                  const thumbSrc = getClipThumbUrl(clip);

                  return (
                    <div
                      key={clip.id}
                      onClick={() => setSelectedId(clip.id)}
                      className={`group rounded-xl p-3 cursor-pointer transition-colors border flex gap-3 ${
                        selected
                          ? 'bg-[#172554] border-[#1d4ed8] text-white'
                          : 'bg-black border-[var(--cf-border)] hover:border-[var(--cf-border-strong)] hover:bg-[var(--cf-surface-hover)]'
                      }`}
                    >
                      {/* Thumbnail with quick-select checkbox */}
                      <div className="w-16 h-[78px] rounded-lg bg-black border border-white/10 overflow-hidden shrink-0 relative flex items-center justify-center">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={clip.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Play className="w-4 h-4 text-[#6b7280]" />
                        )}

                        <button
                          type="button"
                          onClick={(e) => toggleChecked(clip.id, e)}
                          title="Select for bulk delete"
                          className={`absolute top-1 left-1 w-5 h-5 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                              : 'bg-black/75 border-white/30 text-transparent hover:border-white'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </button>

                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-black/85 text-white font-mono-code text-[9px] font-bold">
                          {Math.round(clip.durationSec)}s
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-[10px] font-mono-code ${selected ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                              #{idx + 1} • {formatDuration(clip.startSec)}–{formatDuration(clip.endSec)}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full ${
                                  selected ? 'bg-white text-black' : 'bg-[#172554] text-white'
                                }`}
                              >
                                {clip.viralScore}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteTarget({ mode: 'single', clip });
                                }}
                                title="Delete this clip"
                                className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                                  selected
                                    ? 'text-white/75 hover:bg-[#dc2626] hover:text-white'
                                    : 'text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white'
                                }`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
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

          {/* RIGHT WORKSPACE: 3 Pure-Black Pro Studio Panels */}
          {activeClip && (
            <div className="xl:col-span-8 flex flex-col gap-5 min-w-0">
              {/* PANEL 1: Clip Review, Viral Gauge & Precision Trim */}
              <div className="cf-card rounded-2xl overflow-hidden">
                <PanelHeader
                  icon={Play}
                  title="Clip Review & Viral Analysis"
                  subtitle={activeClip.sourceTitle || 'Imported Library Clip'}
                  badge={
                    <span className="font-mono-code text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-black border border-[var(--cf-border)] text-[var(--cf-text)]">
                      Clip {activeIndex + 1} / {filteredClips.length}
                    </span>
                  }
                  actions={
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={filteredClips.length <= 1}
                        onClick={() => stepClip(-1)}
                        className="cf-bubble h-8 px-3 text-xs"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        disabled={filteredClips.length <= 1}
                        onClick={() => stepClip(1)}
                        className="cf-bubble h-8 px-3 text-xs"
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
                        activeClip.framingMode === 'original' ? 'aspect-video' : 'aspect-[9/16] max-w-[235px]'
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

                    {/* Timecode Pill Strip */}
                    <div className="mt-3 w-full max-w-[250px] flex items-center justify-between text-[11px] font-mono-code px-3.5 py-2 rounded-full bg-black border border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                      <span>IN {formatDuration(activeClip.startSec)}</span>
                      <span className="text-white font-bold">{Math.round(activeClip.durationSec)}s</span>
                      <span>OUT {formatDuration(activeClip.endSec)}</span>
                    </div>

                    {activeClip.outputPath && (
                      <button
                        type="button"
                        onClick={() => void window.cliforge.shell.openPath(activeClip.outputPath!)}
                        className="mt-2.5 cf-bubble h-8 px-3.5 text-xs"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#3b82f6] shrink-0" />
                        <span>Reveal Rendered MP4</span>
                      </button>
                    )}
                  </div>

                  {/* Redesigned Viral Moment Review Gauge + Visual Timeline Trim */}
                  <div className="md:col-span-7 space-y-5">
                    {(() => {
                      const tier = getViralTier(activeClip.viralScore);
                      const radius = 30;
                      const circumference = 2 * Math.PI * radius;
                      const offset = circumference - (Math.min(100, Math.max(0, activeClip.viralScore)) / 100) * circumference;

                      return (
                        <div className="rounded-2xl bg-black border border-[var(--cf-border)] p-5 space-y-4">
                          <div className="flex items-center gap-4">
                            {/* Crisp Flat SVG Ring Score Gauge (Zero Glow) */}
                            <div className="relative w-[76px] h-[76px] shrink-0 flex items-center justify-center">
                              <svg className="w-full h-full -rotate-90" viewBox="0 0 76 76">
                                <circle
                                  cx="38"
                                  cy="38"
                                  r={radius}
                                  fill="none"
                                  stroke="#1a2030"
                                  strokeWidth="7"
                                />
                                <circle
                                  cx="38"
                                  cy="38"
                                  r={radius}
                                  fill="none"
                                  stroke={tier.stroke}
                                  strokeWidth="7"
                                  strokeLinecap="round"
                                  strokeDasharray={circumference}
                                  strokeDashoffset={offset}
                                />
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="font-display text-xl font-bold text-white leading-none tabular-nums">
                                  {activeClip.viralScore}
                                </span>
                                <span className="text-[9px] font-mono-code text-[var(--cf-text-muted)]">/100</span>
                              </div>
                            </div>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5 text-[#3b82f6]" />
                                  <span>Viral Moment Review</span>
                                </span>
                                <span className={`text-[10px] font-mono-code font-bold px-2.5 py-0.5 rounded-full bg-[var(--cf-surface-2)] border border-[var(--cf-border)] ${tier.color}`}>
                                  {tier.label}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--cf-text-2)] leading-relaxed">
                                {activeClip.reason}
                              </p>
                            </div>
                          </div>

                          {/* 4 Sub-Score Metric Cards */}
                          <div className="grid grid-cols-2 gap-2.5">
                            {(
                              [
                                ['Hook Strength', activeClip.scoreBreakdown.hook, 'First 3s attention grab'],
                                ['Audio Energy', activeClip.scoreBreakdown.energy, 'Peak volume & excitement'],
                                ['Pacing', activeClip.scoreBreakdown.pacing, 'Retention flow speed'],
                                ['Quotability', activeClip.scoreBreakdown.quotability, 'Shareable payoff lines'],
                              ] as Array<[string, number, string]>
                            ).map(([label, val, hint]) => (
                              <div
                                key={label}
                                className="rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-3 space-y-1.5"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-semibold text-[var(--cf-text)]">{label}</span>
                                  <span className="font-mono-code font-bold text-[#60a5fa] tabular-nums">{val}</span>
                                </div>
                                <div className="h-1.5 rounded-full bg-black overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                      width: `${Math.min(100, Math.max(8, val))}%`,
                                      backgroundColor: val >= 84 ? '#16a34a' : val >= 70 ? '#1d4ed8' : '#d97706',
                                    }}
                                  />
                                </div>
                                <div className="text-[10px] text-[var(--cf-text-muted)] truncate">{hint}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Visual Source Timeline & Precision Trim */}
                    <div className="rounded-2xl bg-black border border-[var(--cf-border)] p-4 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Scissors className="w-3.5 h-3.5 text-[#3b82f6]" />
                          <span>Timeline Trim Range</span>
                        </span>
                        <span className="text-[11px] font-mono-code text-[var(--cf-text-muted)]">
                          Length: <strong className="text-white">{Math.round(activeClip.durationSec)}s</strong>
                          {activeSource?.durationSec ? ` of ${formatDuration(activeSource.durationSec)}` : ''}
                        </span>
                      </div>

                      <div className="relative h-2.5 rounded-full bg-[var(--cf-surface-2)] border border-[var(--cf-border)] overflow-hidden">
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
                              className="cf-bubble h-9 w-9 p-0 shrink-0"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              step="0.5"
                              value={startDraft}
                              onChange={(e) => setStartDraft(e.target.value)}
                              onBlur={() => commitTrim(startDraft, endDraft)}
                              className="cf-input w-full h-9 px-2 rounded-full text-xs font-mono-code text-center"
                            />
                            <button
                              type="button"
                              onClick={() => commitTrim(String(Number(startDraft) + 1), endDraft)}
                              className="cf-bubble h-9 w-9 p-0 shrink-0"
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
                              className="cf-bubble h-9 w-9 p-0 shrink-0"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              step="0.5"
                              value={endDraft}
                              onChange={(e) => setEndDraft(e.target.value)}
                              onBlur={() => commitTrim(startDraft, endDraft)}
                              className="cf-input w-full h-9 px-2 rounded-full text-xs font-mono-code text-center"
                            />
                            <button
                              type="button"
                              onClick={() => commitTrim(startDraft, String(Number(endDraft) + 1))}
                              className="cf-bubble h-9 w-9 p-0 shrink-0"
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

              {/* PANEL 2: Framing & Caption Style with Bubble Presets */}
              <div className="cf-card rounded-2xl overflow-hidden">
                <PanelHeader
                  icon={Sliders}
                  title="9:16 Framing & Burned-In Captions"
                  subtitle="Configure vertical framing layout, crop pan position, and caption typography"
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
                              active ? 'bg-[#172554] border-[#1d4ed8] text-white' : 'bg-black border-[var(--cf-border)] hover:border-[var(--cf-border-strong)]'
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
                    <div className="rounded-xl bg-black border border-[var(--cf-border)] p-4 space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-white">Horizontal Crop Pan</span>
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
                          className={
                            activeCaptionStyle === styleKey
                              ? 'cf-bubble-active h-9 px-4 text-xs'
                              : 'cf-bubble h-9 px-4 text-xs'
                          }
                        >
                          {CAPTION_PREVIEW_STYLE[styleKey].label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* PANEL 3: Post Metadata, Smart Description Presets, Hashtag Bubbles & Publish Bar */}
              <div className="cf-card rounded-2xl overflow-hidden">
                <PanelHeader
                  icon={FileText}
                  title="Post Details, Descriptions & Hashtags"
                  subtitle="Craft scroll-stopping titles, descriptions, and bubble tags before rendering & publishing"
                />

                <div className="p-6 space-y-5">
                  {/* Clip Title */}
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

                  {/* Description with 1-Click Rewrite Bubble Presets */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[var(--cf-text)]">Post Description / Caption</label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono-code text-[var(--cf-text-muted)] flex items-center gap-1">
                          <Wand2 className="w-3 h-3 text-[#3b82f6]" />
                          Quick Style:
                        </span>
                        {(
                          [
                            ['hook_question', 'Hook Question'],
                            ['story_teaser', 'Story Teaser'],
                            ['punchy_cta', 'Short CTA'],
                          ] as Array<['hook_question' | 'story_teaser' | 'punchy_cta', string]>
                        ).map(([preset, label]) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              void onUpdateClip(activeClip.id, {
                                captionText: buildDescriptionPreset(preset, activeClip),
                              })
                            }
                            className="cf-bubble h-7 px-2.5 text-[10px]"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      rows={4}
                      value={activeClip.captionText}
                      onChange={(e) => void onUpdateClip(activeClip.id, { captionText: e.target.value })}
                      className="cf-input w-full px-3.5 py-2.5 rounded-xl text-xs leading-relaxed"
                    />
                  </div>

                  {/* Interactive Hashtag Bubble Editor */}
                  <div className="pt-2 border-t border-[var(--cf-border)]">
                    <HashtagEditor
                      value={activeClip.hashtags}
                      clipTitle={activeClip.title}
                      sourceTitle={activeClip.sourceTitle}
                      onChange={(next) => void onUpdateClip(activeClip.id, { hashtags: next })}
                    />
                  </div>

                  {/* Transcript / Detection Note */}
                  <div className="rounded-xl bg-black border border-[var(--cf-border)] p-3.5 text-xs text-[var(--cf-text-muted)] max-h-24 overflow-y-auto leading-relaxed">
                    <strong className="text-[var(--cf-text-2)]">Transcript / Detection Note: </strong>
                    {activeClip.transcriptExcerpt}
                  </div>

                  {/* Render & Publish Action Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--cf-border)]">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ mode: 'single', clip: activeClip })}
                      className="cf-bubble-danger h-10 px-4 text-xs"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete Clip</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleRender(activeClip.id)}
                        disabled={renderingId === activeClip.id || activeClip.status === 'rendering'}
                        className="cf-bubble-contrast h-10 px-5 text-xs"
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
                        className="cf-bubble h-10 px-4 text-xs"
                      >
                        <CalendarClock className="w-4 h-4 shrink-0" />
                        <span>Schedule</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openPublishModal('publish_now')}
                        className="cf-bubble-active h-10 px-5 text-xs"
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

      {/* REDESIGNED PURE-BLACK PUBLISH NOW & WHERE TO SCHEDULE POP-UP */}
      {showPublishModal && activeClip && (
        <div
          className="fixed inset-0 z-50 cf-modal-backdrop flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPublishModal(false);
          }}
        >
          <form
            onSubmit={handlePublishOrScheduleSubmit}
            className="animate-cf-modal cf-card rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col border border-[var(--cf-border-strong)] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--cf-border)] bg-black flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#172554] border border-[#1d4ed8] text-white flex items-center justify-center shrink-0">
                  {publishMode === 'publish_now' ? <Zap className="w-5 h-5" /> : <CalendarClock className="w-5 h-5" />}
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-code font-bold uppercase tracking-wider text-[#3b82f6]">
                    Distribution & Publishing
                  </div>
                  <h2 className="font-display text-base font-bold text-white truncate">
                    {activeClip.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="h-8 w-8 rounded-full bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center text-[var(--cf-text-muted)] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {!activeClip.outputPath && (
                <div className="rounded-xl border border-[#d97706] bg-[var(--cf-warn-bg)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <AlertCircle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
                    <div className="text-xs text-[var(--cf-text)] leading-relaxed">
                      <strong>Clip needs rendering first.</strong> Export the 9:16 MP4 before publishing or scheduling.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={renderingId === activeClip.id}
                    onClick={() => void handleRender(activeClip.id)}
                    className="cf-bubble-active h-8 px-3.5 text-xs shrink-0"
                  >
                    {renderingId === activeClip.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{renderingId === activeClip.id ? `Rendering ${activeClip.renderProgress}%` : 'Render 9:16 MP4 Now'}</span>
                  </button>
                </div>
              )}

              {/* STEP 1: Where to Publish */}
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
                  <div className="rounded-xl bg-black border border-[var(--cf-border)] p-4 text-xs text-[var(--cf-text-muted)] flex items-center justify-between gap-3">
                    <span>Connect YouTube, TikTok, or X in Social Accounts first.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPublishModal(false);
                        onGoToAccounts();
                      }}
                      className="cf-bubble-active h-8 px-3.5 text-xs shrink-0"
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
                              : 'bg-black border-[var(--cf-border)] text-[var(--cf-text)] hover:border-[var(--cf-border-strong)]'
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
                  <p className="text-[11px] text-[var(--cf-text-muted)] leading-relaxed bg-black border border-[var(--cf-border)] rounded-xl px-3.5 py-2.5">
                    <strong className="text-white">Studio Upload Mode:</strong> Opens your signed-in Studio upload screen with the MP4 highlighted and caption copied. Connect <strong className="text-white">Free YouTube OAuth</strong> in Social Accounts for hands-free background uploads.
                  </p>
                )}
              </div>

              {/* STEP 2: Publish Now vs Schedule */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[var(--cf-text)]">2. Action Mode</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPublishMode('publish_now')}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      publishMode === 'publish_now'
                        ? 'bg-[#172554] border-[#1d4ed8] text-white'
                        : 'bg-black border-[var(--cf-border)] hover:border-[var(--cf-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <Zap className="w-4 h-4 shrink-0" />
                      <span>Publish Now</span>
                    </div>
                    <p className={`text-[11px] mt-1 leading-relaxed ${publishMode === 'publish_now' ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                      Uploads immediately right now to your selected channel(s).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPublishMode('schedule_later')}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      publishMode === 'schedule_later'
                        ? 'bg-[#172554] border-[#1d4ed8] text-white'
                        : 'bg-black border-[var(--cf-border)] hover:border-[var(--cf-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <CalendarClock className="w-4 h-4 shrink-0" />
                      <span>Schedule for Later</span>
                    </div>
                    <p className={`text-[11px] mt-1 leading-relaxed ${publishMode === 'schedule_later' ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                      Choose a daily peak slot or custom date in Scheduler & Queue.
                    </p>
                  </button>
                </div>
              </div>

              {/* WHERE & WHEN TO SCHEDULE */}
              {publishMode === 'schedule_later' && (
                <div className="animate-cf-dropdown rounded-xl bg-black border border-[var(--cf-border)] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#3b82f6]" />
                      <span>Where & When to Schedule</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {autoSlots.map((slot) => (
                        <span
                          key={slot}
                          className="font-mono-code text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]"
                        >
                          {slot}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setScheduleSlotMode('auto_slot')}
                      className={scheduleSlotMode === 'auto_slot' ? 'cf-bubble-active h-9 px-4 text-xs' : 'cf-bubble h-9 px-4 text-xs'}
                    >
                      Next Open Peak Slot
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleSlotMode('custom')}
                      className={scheduleSlotMode === 'custom' ? 'cf-bubble-active h-9 px-4 text-xs' : 'cf-bubble h-9 px-4 text-xs'}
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

              {/* STEP 3: Visibility Bubbles */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--cf-text)]">3. Visibility</div>
                <div className="flex flex-wrap gap-2">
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
                      className={privacyLevel === val ? 'cf-bubble-active h-9 px-5 text-xs' : 'cf-bubble h-9 px-5 text-xs'}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[var(--cf-border)] bg-black flex justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="cf-bubble h-10 px-4 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPublish || !activeClip.outputPath || targetAccIds.length === 0}
                className="cf-bubble-active h-10 px-5 text-xs"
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

      {/* CLEAN PURE-BLACK CONFIRM DELETE CLIP(S) POP-UP */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 cf-modal-backdrop flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div className="animate-cf-modal cf-card rounded-2xl w-full max-w-md border border-[var(--cf-border-strong)] overflow-hidden">
            <div className="px-5 py-4 bg-black border-b border-[var(--cf-border)] flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#dc2626] text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-white">
                  {deleteTarget.mode === 'single'
                    ? 'Delete This Clip?'
                    : `Delete ${deleteTarget.ids.length} Selected Clips?`}
                </h3>
                <p className="text-[11px] text-[var(--cf-text-muted)] truncate">
                  {deleteTarget.mode === 'single'
                    ? deleteTarget.clip.title
                    : 'Removes selected clips from Clip Library and any queued slots'}
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-[var(--cf-text-2)] leading-relaxed">
                {deleteTarget.mode === 'single'
                  ? 'This clip will be removed from your Clip Studio library. Your original source video remains untouched so you can re-detect anytime.'
                  : `${deleteTarget.ids.length} clip(s) will be removed from Clip Studio. Your original source videos remain safe in Ingest & Watchlist.`}
              </p>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="cf-bubble h-9 px-4 text-xs"
                >
                  Keep Clips
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                  className="cf-bubble-danger h-9 px-4 text-xs"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>{deleting ? 'Deleting...' : 'Delete'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
