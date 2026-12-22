import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  CopyPlus,
  Download,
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
import { ModalPortal } from '../components/ModalPortal';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { SelectDropdown, StatusBadge, type DropdownOption } from '../components/SelectDropdown';

interface ClipStudioProps {
  clips: ClipItem[];
  sources: SourceVideo[];
  accounts: SocialAccount[];
  autoSlots: string[];
  initialClipId?: string | null;
  onConsumeInitialClip?: () => void;
  initialManualSourceId?: string | null;
  onConsumeManualSource?: () => void;
  onUpdateClip: (id: string, patch: Partial<ClipItem>) => Promise<void>;
  onRenderClip: (id: string) => Promise<void>;
  onDeleteClip: (id: string) => Promise<void>;
  onDeleteClipsBatch: (ids: string[]) => Promise<void>;
  onImportClips: () => Promise<void>;
  onCreateManualClip: (input: {
    sourceId: string;
    startSec: number;
    endSec: number;
    title?: string;
    framingMode?: FramingMode;
    captionStyle?: CaptionStyle;
  }) => Promise<ClipItem>;
  onDuplicateClip: (clipId: string) => Promise<ClipItem>;
  onCaptureThumb: (clipId: string, atSec: number) => Promise<ClipItem>;
  onExportClipCopy: (clipId: string) => Promise<string | null>;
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
  if (score >= 84) return { label: 'High Viral Potential', color: 'text-[#16a34a]', stroke: '#16a34a' };
  if (score >= 72) return { label: 'Strong Hook Cut', color: 'text-[#2563eb]', stroke: '#1d4ed8' };
  return { label: 'Solid Highlight', color: 'text-[#d97706]', stroke: '#d97706' };
}

function buildDescriptionPreset(
  preset: 'hook_question' | 'story_teaser' | 'punchy_cta',
  clip: ClipItem,
): string {
  const cleanTitle = clip.title.trim();
  const excerpt =
    clip.transcriptExcerpt &&
    !clip.transcriptExcerpt.toLowerCase().startsWith('audio energy') &&
    !clip.transcriptExcerpt.toLowerCase().startsWith('high-energy audio')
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

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export const ClipStudio: React.FC<ClipStudioProps> = ({
  clips,
  sources,
  accounts,
  autoSlots,
  initialClipId,
  onConsumeInitialClip,
  initialManualSourceId,
  onConsumeManualSource,
  onUpdateClip,
  onRenderClip,
  onDeleteClip,
  onDeleteClipsBatch,
  onImportClips,
  onCreateManualClip,
  onDuplicateClip,
  onCaptureThumb,
  onExportClipCopy,
  onScheduleClip,
  onPublishClipNow,
  onGoToIngest,
  onGoToAccounts,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(initialClipId ?? clips[0]?.id ?? null);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('all');
  const [viewMode, setViewMode] = useState<StudioViewMode>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSource, setFilterSource] = useState<string>('all');
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [batchRendering, setBatchRendering] = useState(false);
  const [importing, setImporting] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [capturingThumb, setCapturingThumb] = useState(false);
  const [mediaRevision, setMediaRevision] = useState(1);

  // Active video player ref for playhead Mark IN / OUT, Capture Frame & Space/Arrow hotkeys
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Multi-select & Delete Confirmation Pop-up
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<
    { mode: 'single'; clip: ClipItem } | { mode: 'batch'; ids: string[] } | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  // Manual Cut Creator Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualSourceId, setManualSourceId] = useState<string>('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualStart, setManualStart] = useState(0);
  const [manualEnd, setManualEnd] = useState(30);
  const [creatingManual, setCreatingManual] = useState(false);
  const manualVideoRef = useRef<HTMLVideoElement | null>(null);

  // Publish & Schedule Modal state
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [targetAccIds, setTargetAccIds] = useState<string[]>([]);
  const [publishMode, setPublishMode] = useState<PublishTimingMode>('publish_now');
  const [scheduleSlotMode, setScheduleSlotMode] = useState<ScheduleSlotMode>('auto_slot');
  const [customDateTime, setCustomDateTime] = useState('');
  const [privacyLevel, setPrivacyLevel] = useState<ScheduledPost['privacyLevel']>('PUBLIC');
  const [submittingPublish, setSubmittingPublish] = useState(false);
  const [publishDateError, setPublishDateError] = useState<string | null>(null);

  // Debounced local editor drafts so fast typing & slider drags never drop characters
  const [startDraft, setStartDraft] = useState('0');
  const [endDraft, setEndDraft] = useState('30');
  const [titleDraft, setTitleDraft] = useState('');
  const [captionDraft, setCaptionDraft] = useState('');
  const [cropDraft, setCropDraft] = useState(0);
  const saveTimerRef = useRef<number | null>(null);
  const pendingPatchRef = useRef<{ id: string; patch: Partial<ClipItem> } | null>(null);

  const readySources = useMemo(
    () => sources.filter((s) => Boolean(s.localVideoPath) && s.status !== 'downloading'),
    [sources],
  );

  // Handle deep-link from Dashboard / Command Palette
  useEffect(() => {
    if (initialClipId && clips.some((c) => c.id === initialClipId)) {
      setLibraryTab('all');
      setSearchQuery('');
      setFilterSource('all');
      setViewMode('split');
      setSelectedId(initialClipId);
      onConsumeInitialClip?.();
    }
  }, [initialClipId, clips, onConsumeInitialClip]);

  // Handle deep-link Manual Cut from Ingest page
  useEffect(() => {
    if (initialManualSourceId) {
      const target = sources.find((s) => s.id === initialManualSourceId && s.localVideoPath);
      if (target) {
        setManualSourceId(target.id);
        setManualTitle('');
        setManualStart(0);
        setManualEnd(Math.min(30, Math.max(5, Math.round(target.durationSec || 30))));
        setShowManualModal(true);
      }
      onConsumeManualSource?.();
    }
  }, [initialManualSourceId, sources, onConsumeManualSource]);

  const flushPendingDrafts = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingPatchRef.current) {
      const { id, patch } = pendingPatchRef.current;
      pendingPatchRef.current = null;
      void onUpdateClip(id, patch);
    }
  }, [onUpdateClip]);

  const scheduleDraftSave = useCallback(
    (id: string, patch: Partial<ClipItem>) => {
      if (pendingPatchRef.current && pendingPatchRef.current.id !== id) {
        flushPendingDrafts();
      }
      pendingPatchRef.current = {
        id,
        patch: { ...(pendingPatchRef.current?.patch ?? {}), ...patch },
      };
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        flushPendingDrafts();
      }, 260);
    },
    [flushPendingDrafts],
  );

  useEffect(() => () => flushPendingDrafts(), [flushPendingDrafts]);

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

  const manualSourceOptions: Array<DropdownOption<string>> = useMemo(
    () =>
      readySources.map((s) => ({
        value: s.id,
        label: s.title.length > 48 ? `${s.title.slice(0, 48)}...` : s.title,
        description: s.durationSec > 0 ? `${formatDuration(s.durationSec)} • ${s.platform.toUpperCase()}` : s.platform.toUpperCase(),
      })),
    [readySources],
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

  const filteredDraftsCount = useMemo(
    () => filteredClips.filter((c) => c.status === 'detected' || c.status === 'error').length,
    [filteredClips],
  );

  const allFilteredChecked =
    filteredClips.length > 0 && filteredClips.every((c) => checkedIds.includes(c.id));

  const activeIndex = useMemo(() => {
    const idx = filteredClips.findIndex((c) => c.id === selectedId);
    return idx >= 0 ? idx : filteredClips.length > 0 ? 0 : -1;
  }, [filteredClips, selectedId]);

  const activeClip = activeIndex >= 0 ? filteredClips[activeIndex] : null;

  // Sync local drafts when switching clips
  useEffect(() => {
    if (activeClip) {
      setSelectedId(activeClip.id);
      setStartDraft(String(activeClip.startSec));
      setEndDraft(String(activeClip.endSec));
      setTitleDraft(activeClip.title);
      setCaptionDraft(activeClip.captionText);
      setCropDraft(activeClip.cropOffsetX);
    }
  }, [activeClip?.id]);

  // Keep trim bounds synced when updated externally (e.g. Mark IN / OUT buttons)
  useEffect(() => {
    if (activeClip) {
      setStartDraft(String(activeClip.startSec));
      setEndDraft(String(activeClip.endSec));
    }
  }, [activeClip?.startSec, activeClip?.endSec]);

  // Prune stale checked IDs when clips change
  useEffect(() => {
    const valid = new Set(clips.map((c) => c.id));
    setCheckedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [clips]);

  const selectClipSafely = useCallback(
    (id: string) => {
      flushPendingDrafts();
      setSelectedId(id);
    },
    [flushPendingDrafts],
  );

  const toggleChecked = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const stepClip = useCallback(
    (dir: -1 | 1) => {
      if (filteredClips.length <= 1 || activeIndex < 0) return;
      flushPendingDrafts();
      const nextIdx = (activeIndex + dir + filteredClips.length) % filteredClips.length;
      setSelectedId(filteredClips[nextIdx].id);
    },
    [filteredClips, activeIndex, flushPendingDrafts],
  );

  const activeSource = useMemo(() => {
    if (!activeClip) return null;
    return sources.find((s) => s.id === activeClip.sourceId) ?? null;
  }, [activeClip, sources]);

  const videoPreviewUrl = useMemo(() => {
    if (!activeClip) return null;
    if (activeClip.outputPath) {
      return `cliforge-media://local?path=${encodeURIComponent(activeClip.outputPath)}&v=${mediaRevision}`;
    }
    if (activeSource?.localVideoPath) {
      return `cliforge-media://local?path=${encodeURIComponent(activeSource.localVideoPath)}&v=${mediaRevision}#t=${activeClip.startSec},${activeClip.endSec}`;
    }
    return null;
  }, [activeClip, activeSource, mediaRevision]);

  const commitTrim = useCallback(
    (nextStartRaw: string, nextEndRaw: string) => {
      if (!activeClip) return;
      const maxSourceDur = activeSource?.durationSec && activeSource.durationSec > 0 ? activeSource.durationSec : 99999;
      const minGap = maxSourceDur <= 3 ? 1 : 2;
      const s = Math.min(Math.max(0, maxSourceDur - minGap), Math.max(0, Number(nextStartRaw) || 0));
      const e = Math.min(maxSourceDur, Math.max(s + minGap, Number(nextEndRaw) || s + 10));
      const startVal = Number(s.toFixed(1));
      const endVal = Number(e.toFixed(1));
      setStartDraft(String(startVal));
      setEndDraft(String(endVal));
      void onUpdateClip(activeClip.id, { startSec: startVal, endSec: endVal });
    },
    [activeClip, activeSource, onUpdateClip],
  );

  const handleMarkPlayhead = useCallback(
    (edge: 'in' | 'out') => {
      if (!activeClip || activeClip.outputPath || !videoRef.current) return;
      const cur = Number(videoRef.current.currentTime.toFixed(1));
      if (!Number.isFinite(cur)) return;
      if (edge === 'in') {
        const nextEnd = Math.max(cur + 2, Number(endDraft) || cur + 15);
        commitTrim(String(cur), String(nextEnd));
      } else {
        const nextStart = Math.min(Number(startDraft) || 0, Math.max(0, cur - 2));
        commitTrim(String(nextStart), String(Math.max(nextStart + 2, cur)));
      }
    },
    [activeClip, startDraft, endDraft, commitTrim],
  );

  const handleRender = useCallback(
    async (clipId: string) => {
      flushPendingDrafts();
      setRenderingId(clipId);
      try {
        await onRenderClip(clipId);
        setMediaRevision((r) => r + 1);
      } finally {
        setRenderingId(null);
      }
    },
    [flushPendingDrafts, onRenderClip],
  );

  // Studio keyboard shortcuts (Space play/pause, Arrows seek/step, I/O mark IN/OUT, Ctrl+Enter render, Escape close modals)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPublishModal(false);
        setDeleteTarget(null);
        setShowManualModal(false);
        return;
      }
      if (showPublishModal || deleteTarget || showManualModal) return;
      if (isEditableElement(e.target)) return;

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && activeClip) {
        e.preventDefault();
        if (renderingId !== activeClip.id && activeClip.status !== 'rendering') {
          void handleRender(activeClip.id);
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === ' ' && videoRef.current) {
        e.preventDefault();
        if (videoRef.current.paused) void videoRef.current.play();
        else videoRef.current.pause();
      } else if (e.key === 'ArrowLeft' && videoRef.current) {
        e.preventDefault();
        videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - (e.shiftKey ? 5 : 2));
      } else if (e.key === 'ArrowRight' && videoRef.current) {
        e.preventDefault();
        videoRef.current.currentTime = videoRef.current.currentTime + (e.shiftKey ? 5 : 2);
      } else if (e.key === 'ArrowUp' || e.key === '[') {
        e.preventDefault();
        stepClip(-1);
      } else if (e.key === 'ArrowDown' || e.key === ']') {
        e.preventDefault();
        stepClip(1);
      } else if (e.key.toLowerCase() === 'i' && activeClip && !activeClip.outputPath) {
        e.preventDefault();
        handleMarkPlayhead('in');
      } else if (e.key.toLowerCase() === 'o' && activeClip && !activeClip.outputPath) {
        e.preventDefault();
        handleMarkPlayhead('out');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPublishModal, deleteTarget, showManualModal, activeClip, renderingId, handleRender, stepClip, handleMarkPlayhead]);

  const handleBatchRenderDrafts = async () => {
    const drafts = filteredClips.filter((c) => c.status === 'detected' || c.status === 'error');
    if (drafts.length === 0 || batchRendering) return;
    setBatchRendering(true);
    try {
      for (const c of drafts) {
        selectClipSafely(c.id);
        await handleRender(c.id);
      }
    } finally {
      setBatchRendering(false);
    }
  };

  const handleBatchRenderSelected = async () => {
    const targets = clips.filter((c) => checkedIds.includes(c.id) && c.status !== 'rendering');
    if (targets.length === 0 || batchRendering) return;
    setBatchRendering(true);
    try {
      for (const c of targets) {
        selectClipSafely(c.id);
        await handleRender(c.id);
      }
      setCheckedIds([]);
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

  const openManualModal = () => {
    const preferred = activeSource?.localVideoPath ? activeSource : readySources[0];
    if (!preferred) return;
    setManualSourceId(preferred.id);
    setManualTitle('');
    setManualStart(0);
    setManualEnd(Math.min(30, Math.max(5, Math.round(preferred.durationSec || 30))));
    setShowManualModal(true);
  };

  const handleCreateManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSourceId || creatingManual) return;
    setCreatingManual(true);
    try {
      const created = await onCreateManualClip({
        sourceId: manualSourceId,
        startSec: manualStart,
        endSec: manualEnd,
        title: manualTitle.trim() || undefined,
      });
      setShowManualModal(false);
      setLibraryTab('all');
      setSearchQuery('');
      setFilterSource('all');
      setViewMode('split');
      setSelectedId(created.id);
      setMediaRevision((r) => r + 1);
    } finally {
      setCreatingManual(false);
    }
  };

  const handleDuplicateActive = async () => {
    if (!activeClip || duplicating) return;
    flushPendingDrafts();
    setDuplicating(true);
    try {
      const copy = await onDuplicateClip(activeClip.id);
      setSelectedId(copy.id);
    } finally {
      setDuplicating(false);
    }
  };

  const handleCaptureFrame = async () => {
    if (!activeClip || capturingThumb) return;
    const atSec = videoRef.current?.currentTime ?? (activeClip.outputPath ? activeClip.durationSec * 0.35 : activeClip.startSec + 1);
    setCapturingThumb(true);
    try {
      await onCaptureThumb(activeClip.id, atSec);
      setMediaRevision((r) => r + 1);
    } finally {
      setCapturingThumb(false);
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
    flushPendingDrafts();
    setPublishDateError(null);
    setTargetAccIds(accounts.map((a) => a.id));
    setPublishMode(preferredMode);
    setScheduleSlotMode('auto_slot');
    setShowPublishModal(true);
  };

  const handlePublishOrScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClip || !activeClip.outputPath || targetAccIds.length === 0) return;
    flushPendingDrafts();
    setPublishDateError(null);

    let scheduledIso: string | undefined;
    if (publishMode === 'schedule_later' && scheduleSlotMode === 'custom') {
      const parsed = new Date(customDateTime);
      if (!customDateTime || Number.isNaN(parsed.getTime())) {
        setPublishDateError('Please choose a valid future date and time.');
        return;
      }
      scheduledIso = parsed.toISOString();
    }

    const effectiveTitle = titleDraft.trim() || activeClip.title;
    const effectiveDesc = captionDraft;

    setSubmittingPublish(true);
    try {
      for (const accId of targetAccIds) {
        const acc = accounts.find((a) => a.id === accId);
        if (!acc) continue;

        if (publishMode === 'publish_now') {
          try {
            await onPublishClipNow({
              clipId: activeClip.id,
              accountId: acc.id,
              platform: acc.platform,
              title: effectiveTitle,
              description: effectiveDesc,
              hashtags: activeClip.hashtags,
              privacyLevel,
            });
          } catch {
            /* error toast already shown by parent; continue processing remaining selected accounts */
          }
        } else {
          await onScheduleClip({
            clipId: activeClip.id,
            accountId: acc.id,
            platform: acc.platform,
            title: effectiveTitle,
            description: effectiveDesc,
            hashtags: activeClip.hashtags,
            privacyLevel,
            scheduledFor: scheduledIso,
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

  // Resolve best thumbnail for any clip (cache-busted local frame or parent source thumbnail fallback)
  const getClipThumbUrl = (clip: ClipItem): string | null => {
    if (clip.thumbnailPath) {
      return `cliforge-media://local?path=${encodeURIComponent(clip.thumbnailPath)}&v=${mediaRevision}`;
    }
    const parent = sources.find((s) => s.id === clip.sourceId);
    return parent?.thumbnailUrl || null;
  };

  const manualSourceObj = readySources.find((s) => s.id === manualSourceId) ?? null;

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Creative Workspace"
        icon={Film}
        title="Clip Studio & Library"
        subtitle="Review viral moments, create custom cuts, A/B duplicate variants, capture cover frames, render 9:16 MP4s, and publish."
        badge={<StatusBadge label={`${clips.length} Clips`} tone={clips.length > 0 ? 'royal' : 'neutral'} />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {readySources.length > 0 && (
              <button
                type="button"
                onClick={openManualModal}
                className="cf-btn-secondary h-9 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                title="Cut a custom clip manually from any downloaded or imported source video"
              >
                <Scissors className="w-3.5 h-3.5 shrink-0 text-[#2563eb]" />
                <span>+ New Cut</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleImportClick()}
              disabled={importing}
              className="cf-btn-primary h-9 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <FolderPlus className="w-3.5 h-3.5 shrink-0" />}
              <span>Import Clips</span>
            </button>

            {filteredDraftsCount > 1 && (
              <button
                type="button"
                onClick={() => void handleBatchRenderDrafts()}
                disabled={batchRendering}
                className="cf-btn-secondary h-9 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {batchRendering && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{batchRendering ? 'Rendering...' : `Render Drafts (${filteredDraftsCount})`}</span>
              </button>
            )}

            <div className="cf-seg-track">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={viewMode === 'split' ? 'cf-seg-item-contrast h-7 px-3 text-xs' : 'cf-seg-item h-7 px-3 text-xs'}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Editor</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={viewMode === 'grid' ? 'cf-seg-item-contrast h-7 px-3 text-xs' : 'cf-seg-item h-7 px-3 text-xs'}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
            </div>
          </div>
        }
      />

      {/* Floating Bulk Selection Bar when clips are checked */}
      {checkedIds.length > 0 && (
        <div className="animate-cf-dropdown rounded-xl bg-[var(--cf-surface)] border border-[#1d4ed8] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-[#1d4ed8] text-white font-mono-code text-xs font-bold">
              {checkedIds.length} Selected
            </span>
            <span className="text-xs text-[var(--cf-text-2)]">
              Batch-render selected cuts to 9:16 MP4 or discard clips you don&apos;t need.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCheckedIds(filteredClips.map((c) => c.id))}
              className="cf-btn-secondary h-8 px-3 rounded-lg text-xs cursor-pointer"
            >
              Select All ({filteredClips.length})
            </button>
            <button
              type="button"
              onClick={() => setCheckedIds([])}
              className="cf-btn-secondary h-8 px-3 rounded-lg text-xs cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={batchRendering}
              onClick={() => void handleBatchRenderSelected()}
              className="cf-btn-primary h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {batchRendering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
              <span>Render Selected ({checkedIds.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget({ mode: 'batch', ids: checkedIds })}
              className="cf-btn-danger h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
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
          description="Import finished MP4 clips directly into your library, ingest a YouTube/Twitch link, or create a manual cut from any downloaded source video."
          steps={[
            { title: 'Load Multiple Clips', detail: 'Click Import Clips, + New Cut, or paste a video link in the top bar.' },
            { title: 'Review & Trim', detail: 'Inspect viral scores, mark IN/OUT points, and refine copy & hashtags.' },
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
            subtitle="Check clips to batch-render or delete, or click any card to open the editor"
            badge={<StatusBadge label={`${filteredClips.length} shown`} tone="neutral" />}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-48">
                  <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search clips..."
                    className="cf-input w-full h-9 pl-9 pr-3 rounded-lg text-xs"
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
            <div className="cf-seg-track">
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
                  className={libraryTab === id ? 'cf-seg-item-active h-7 px-3 text-xs' : 'cf-seg-item h-7 px-3 text-xs'}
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
                        selectClipSafely(clip.id);
                        setViewMode('split');
                      }}
                      className={`group rounded-2xl overflow-hidden border cursor-pointer transition-colors flex flex-col ${
                        isSelected
                          ? 'border-[#1d4ed8] bg-[#172554] text-white'
                          : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] hover:border-[var(--cf-border-strong)]'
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
                          <span className={`text-xs font-semibold ${isSelected ? 'text-[#93c5fd]' : 'text-[#2563eb]'}`}>
                            Edit →
                          </span>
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
        /* SPACIOUS 2-COLUMN STUDIO WORKSPACE — Sticky Clip Library + One Unified Smooth Editor Card */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: Sticky Framed Clip Library (Glides With You — Zero Dead Black Void) */}
          <div className="xl:col-span-4 xl:sticky xl:top-6 cf-card rounded-2xl overflow-hidden flex flex-col max-h-[calc(100vh-11rem)]">
            <PanelHeader
              icon={Film}
              title="Clip Library"
              subtitle="Use ↑/↓ to switch • Checkboxes for bulk render/delete"
              badge={<StatusBadge label={`${filteredClips.length}`} tone="royal" />}
              actions={
                filteredClips.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCheckedIds(allFilteredChecked ? [] : filteredClips.map((c) => c.id))
                    }
                    className="cf-btn-secondary h-7 px-2.5 rounded-lg text-[10px] flex items-center gap-1 cursor-pointer"
                    title="Select all visible clips"
                  >
                    <CheckSquare className="w-3 h-3" />
                    <span>{allFilteredChecked ? 'Unselect' : 'Select'}</span>
                  </button>
                )
              }
            />

            <div className="p-4 space-y-3 border-b border-[var(--cf-border)]">
              <div className="cf-seg-track w-full">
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
                    className={`flex-1 ${
                      libraryTab === id ? 'cf-seg-item-active h-7 px-2 text-[11px]' : 'cf-seg-item h-7 px-2 text-[11px]'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="font-mono-code text-[10px] opacity-80">{count}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search clip titles or tags..."
                    className="cf-input w-full h-9 pl-9 pr-3 rounded-lg text-xs"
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
            <div className="p-3 space-y-2.5 flex-1 overflow-y-auto">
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
                    className="cf-btn-secondary h-8 px-3.5 rounded-lg text-xs cursor-pointer"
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
                      onClick={() => selectClipSafely(clip.id)}
                      className={`group rounded-xl p-3 cursor-pointer transition-colors border flex gap-3 ${
                        selected
                          ? 'bg-[#172554] border-[#1d4ed8] text-white'
                          : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] hover:border-[var(--cf-border-strong)] hover:bg-[var(--cf-surface-hover)]'
                      }`}
                    >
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
                          title="Select for batch render or delete"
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

          {/* RIGHT WORKSPACE: One Cohesive Smooth Categorized Clip Editor Card */}
          {activeClip && (
            <div className="xl:col-span-8 min-w-0">
              <div className="cf-card rounded-2xl overflow-hidden">
                <PanelHeader
                  icon={Play}
                  title="Clip Review & Studio Editor"
                  subtitle={activeClip.sourceTitle || 'Imported Library Clip'}
                  badge={
                    <span className="font-mono-code text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text)]">
                      Clip {activeIndex + 1} / {filteredClips.length}
                    </span>
                  }
                  actions={
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={filteredClips.length <= 1}
                        onClick={() => stepClip(-1)}
                        className="cf-btn-secondary h-8 px-2.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                        title="Previous clip (↑ or [)"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        disabled={filteredClips.length <= 1}
                        onClick={() => stepClip(1)}
                        className="cf-btn-secondary h-8 px-2.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                        title="Next clip (↓ or ])"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <div className="w-px h-5 bg-[var(--cf-border)] mx-0.5 hidden sm:block" />
                      <button
                        type="button"
                        onClick={() => openPublishModal('publish_now')}
                        className="cf-btn-primary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>Publish</span>
                      </button>
                    </div>
                  }
                />

                {/* SECTION 1: Video Preview, Viral Analysis & Trim */}
                <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* Video Theater Stage */}
                  <div className="md:col-span-5 flex flex-col items-center">
                    <div
                      className={`relative rounded-2xl overflow-hidden bg-black border border-[var(--cf-border-strong)] w-full ${
                        activeClip.framingMode === 'original' ? 'aspect-video' : 'aspect-[9/16] max-w-[235px]'
                      }`}
                    >
                      {videoPreviewUrl ? (
                        <video
                          ref={videoRef}
                          key={videoPreviewUrl}
                          src={videoPreviewUrl}
                          controls
                          className="w-full h-full object-cover"
                        />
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

                    {/* Timecode Strip */}
                    <div className="mt-3 w-full max-w-[250px] flex items-center justify-between text-[11px] font-mono-code px-3.5 py-2 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-muted)]">
                      <span>IN {formatDuration(activeClip.startSec)}</span>
                      <span className="text-[var(--cf-text)] font-bold">{Math.round(activeClip.durationSec)}s</span>
                      <span>OUT {formatDuration(activeClip.endSec)}</span>
                    </div>

                    {/* Playhead Mark IN / OUT + Cover Frame Capture + Export Actions */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                      {!activeClip.outputPath && videoPreviewUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleMarkPlayhead('in')}
                            className="cf-btn-secondary h-7 px-2.5 rounded-lg text-[11px] cursor-pointer"
                            title="Set clip start to current video playhead (Key: I)"
                          >
                            Mark IN (I)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkPlayhead('out')}
                            className="cf-btn-secondary h-7 px-2.5 rounded-lg text-[11px] cursor-pointer"
                            title="Set clip end to current video playhead (Key: O)"
                          >
                            Mark OUT (O)
                          </button>
                        </>
                      )}

                      {videoPreviewUrl && (
                        <button
                          type="button"
                          disabled={capturingThumb}
                          onClick={() => void handleCaptureFrame()}
                          className="cf-btn-secondary h-7 px-2.5 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer"
                          title="Save current video frame as this clip's cover thumbnail"
                        >
                          {capturingThumb ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Camera className="w-3 h-3 text-[#2563eb]" />
                          )}
                          <span>Cover Frame</span>
                        </button>
                      )}
                    </div>

                    {activeClip.outputPath && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void window.cliforge.shell.openPath(activeClip.outputPath!)}
                          className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
                          <span>Reveal MP4</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onExportClipCopy(activeClip.id)}
                          className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                          title="Save a standalone copy of this rendered MP4 anywhere on your PC"
                        >
                          <Download className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
                          <span>Save Copy...</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Viral Score + Trim Unified Inside One Smooth Panel (Zero Tiny Box Clutter) */}
                  <div className="md:col-span-7 rounded-2xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] divide-y divide-[var(--cf-border)] overflow-hidden">
                    {(() => {
                      const tier = getViralTier(activeClip.viralScore);
                      const radius = 28;
                      const circumference = 2 * Math.PI * radius;
                      const offset =
                        circumference - (Math.min(100, Math.max(0, activeClip.viralScore)) / 100) * circumference;

                      return (
                        <div className="p-5 space-y-4">
                          <div className="flex items-center gap-4">
                            <div className="relative w-[70px] h-[70px] shrink-0 flex items-center justify-center">
                              <svg className="w-full h-full -rotate-90" viewBox="0 0 70 70">
                                <circle cx="35" cy="35" r={radius} fill="none" stroke="var(--cf-border)" strokeWidth="6.5" />
                                <circle
                                  cx="35"
                                  cy="35"
                                  r={radius}
                                  fill="none"
                                  stroke={tier.stroke}
                                  strokeWidth="6.5"
                                  strokeLinecap="round"
                                  strokeDasharray={circumference}
                                  strokeDashoffset={offset}
                                />
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="font-display text-lg font-bold text-[var(--cf-text)] leading-none tabular-nums">
                                  {activeClip.viralScore}
                                </span>
                                <span className="text-[9px] font-mono-code text-[var(--cf-text-muted)]">/100</span>
                              </div>
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-[var(--cf-text)] flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5 text-[#2563eb]" />
                                  <span>Viral Moment Review</span>
                                </span>
                                <span
                                  className={`text-[10px] font-mono-code font-bold px-2.5 py-0.5 rounded-full bg-[var(--cf-surface)] border border-[var(--cf-border)] ${tier.color}`}
                                >
                                  {tier.label}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--cf-text-2)] leading-relaxed">
                                {activeClip.reason}
                              </p>
                            </div>
                          </div>

                          {/* 4 Sub-Scores Unified Cleanly Without 4 Separate Nested Boxes */}
                          <div className="grid grid-cols-2 gap-x-5 gap-y-3 pt-2 border-t border-[var(--cf-border)]">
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
                                  <span className="font-semibold text-[var(--cf-text-2)]">{label}</span>
                                  <span className="font-mono-code font-bold text-[#2563eb] tabular-nums">{val}</span>
                                </div>
                                <div className="h-1.5 rounded-full bg-[var(--cf-surface)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                      width: `${Math.min(100, Math.max(8, val))}%`,
                                      backgroundColor: val >= 84 ? '#16a34a' : val >= 70 ? '#1d4ed8' : '#d97706',
                                    }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Visual Source Timeline & Precision Trim (Inside Same Smooth Container) */}
                    <div className="p-5 space-y-3.5">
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
                              className="cf-btn-secondary h-9 w-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              step="0.5"
                              value={startDraft}
                              onChange={(e) => setStartDraft(e.target.value)}
                              onBlur={() => commitTrim(startDraft, endDraft)}
                              className="cf-input w-full h-9 px-2 rounded-xl text-xs font-mono-code text-center"
                            />
                            <button
                              type="button"
                              onClick={() => commitTrim(String(Number(startDraft) + 1), endDraft)}
                              className="cf-btn-secondary h-9 w-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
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
                              onClick={() =>
                                commitTrim(startDraft, String(Math.max(Number(startDraft) + 2, Number(endDraft) - 1)))
                              }
                              className="cf-btn-secondary h-9 w-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              step="0.5"
                              value={endDraft}
                              onChange={(e) => setEndDraft(e.target.value)}
                              onBlur={() => commitTrim(startDraft, endDraft)}
                              className="cf-input w-full h-9 px-2 rounded-xl text-xs font-mono-code text-center"
                            />
                            <button
                              type="button"
                              onClick={() => commitTrim(startDraft, String(Number(endDraft) + 1))}
                              className="cf-btn-secondary h-9 w-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: 9:16 Framing & Burned-In Captions (Cleanly Categorized Inside Same Card) */}
                <div className="px-6 py-5 border-t border-[var(--cf-border)] space-y-5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-[#172554] border border-[#1d4ed8]/60 text-white flex items-center justify-center shrink-0">
                      <Sliders className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <h3 className="font-display text-sm font-bold text-[var(--cf-text)]">
                        9:16 Framing & Burned-In Captions
                      </h3>
                      <p className="text-[11px] text-[var(--cf-text-muted)]">
                        Vertical layout mode, crop pan alignment, and caption typography
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {FRAMING_CARDS.map((f) => {
                      const active = activeClip.framingMode === f.mode;
                      return (
                        <button
                          key={f.mode}
                          type="button"
                          onClick={() => void onUpdateClip(activeClip.id, { framingMode: f.mode })}
                          className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#172554] border-[#1d4ed8] text-white'
                              : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-text)] hover:border-[var(--cf-border-strong)]'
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

                  {(activeClip.framingMode === 'smart_vertical' || activeClip.framingMode === 'split_gaming') && (
                    <div className="space-y-2 pt-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-[var(--cf-text)]">Horizontal Crop Pan</span>
                        <span className="font-mono-code font-bold text-[#2563eb]">
                          {cropDraft === 0
                            ? 'Center (0%)'
                            : `${cropDraft > 0 ? '+' : ''}${Math.round(cropDraft * 100)}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={cropDraft}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCropDraft(v);
                          scheduleDraftSave(activeClip.id, { cropOffsetX: v });
                        }}
                        onMouseUp={() => flushPendingDrafts()}
                        onTouchEnd={() => flushPendingDrafts()}
                        className="w-full accent-[#1d4ed8]"
                      />
                      <div className="flex justify-between text-[10px] font-mono-code text-[var(--cf-text-muted)]">
                        <span>Left</span>
                        <span>Center</span>
                        <span>Right</span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-bold text-[var(--cf-text)]">Caption Burn-In Style</div>
                    <div className="cf-seg-track flex-wrap">
                      {(Object.keys(CAPTION_PREVIEW_STYLE) as CaptionStyle[]).map((styleKey) => (
                        <button
                          key={styleKey}
                          type="button"
                          onClick={() => void onUpdateClip(activeClip.id, { captionStyle: styleKey })}
                          className={
                            activeCaptionStyle === styleKey
                              ? 'cf-seg-item-active h-8 px-3.5 text-xs'
                              : 'cf-seg-item h-8 px-3.5 text-xs'
                          }
                        >
                          {CAPTION_PREVIEW_STYLE[styleKey].label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* SECTION 3: Post Metadata, Smart Description Presets, Hashtags & Publish Bar */}
                <div className="px-6 py-5 border-t border-[var(--cf-border)] space-y-5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-[#172554] border border-[#1d4ed8]/60 text-white flex items-center justify-center shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <h3 className="font-display text-sm font-bold text-[var(--cf-text)]">
                        Post Details, Descriptions & Hashtags
                      </h3>
                      <p className="text-[11px] text-[var(--cf-text-muted)]">
                        Refine your title, caption, and tags before rendering and publishing
                      </p>
                    </div>
                  </div>

                  {/* Clip Title */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-[var(--cf-text)]">Clip Title</label>
                      <span
                        className={`text-[11px] font-mono-code ${
                          titleDraft.length > 95 ? 'text-[#f59e0b]' : 'text-[var(--cf-text-muted)]'
                        }`}
                      >
                        {titleDraft.length} / 100
                      </span>
                    </div>
                    <input
                      value={titleDraft}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTitleDraft(v);
                        scheduleDraftSave(activeClip.id, { title: v });
                      }}
                      onBlur={() => flushPendingDrafts()}
                      className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                    />
                  </div>

                  {/* Description with 1-Click Presets */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[var(--cf-text)]">Post Description / Caption</label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono-code text-[var(--cf-text-muted)] flex items-center gap-1">
                          <Wand2 className="w-3 h-3 text-[#2563eb]" />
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
                            onClick={() => {
                              const nextDesc = buildDescriptionPreset(preset, { ...activeClip, title: titleDraft });
                              setCaptionDraft(nextDesc);
                              void onUpdateClip(activeClip.id, { captionText: nextDesc });
                            }}
                            className="cf-btn-secondary h-7 px-2.5 rounded-lg text-[10px] cursor-pointer"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      rows={4}
                      value={captionDraft}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCaptionDraft(v);
                        scheduleDraftSave(activeClip.id, { captionText: v });
                      }}
                      onBlur={() => flushPendingDrafts()}
                      className="cf-input w-full px-3.5 py-2.5 rounded-xl text-xs leading-relaxed"
                    />
                  </div>

                  {/* Interactive Smooth Hashtag Editor */}
                  <div className="pt-2 border-t border-[var(--cf-border)]">
                    <HashtagEditor
                      value={activeClip.hashtags}
                      clipTitle={titleDraft}
                      sourceTitle={activeClip.sourceTitle}
                      onChange={(next) => void onUpdateClip(activeClip.id, { hashtags: next })}
                    />
                  </div>

                  {/* Clean Detection Note */}
                  <div className="text-xs text-[var(--cf-text-muted)] leading-relaxed pt-2 border-t border-[var(--cf-border)]">
                    <strong className="text-[var(--cf-text-2)]">Transcript / Detection Note: </strong>
                    {activeClip.transcriptExcerpt}
                  </div>
                </div>

                {/* Spacious Action Footer Bar */}
                <div className="px-6 py-4 border-t border-[var(--cf-border)] bg-[var(--cf-surface-2)]/60 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ mode: 'single', clip: activeClip })}
                      className="cf-btn-danger h-9 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete</span>
                    </button>
                    <button
                      type="button"
                      disabled={duplicating}
                      onClick={() => void handleDuplicateActive()}
                      className="cf-btn-secondary h-9 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                      title="Create an A/B variant copy to test a different hook, framing, or caption style"
                    >
                      {duplicating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CopyPlus className="w-3.5 h-3.5 shrink-0" />}
                      <span>Duplicate</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRender(activeClip.id)}
                      disabled={renderingId === activeClip.id || activeClip.status === 'rendering'}
                      className="cf-btn-contrast h-9 px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                      title="Render 9:16 MP4 (Ctrl+Enter)"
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
                      className="cf-btn-secondary h-9 px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <CalendarClock className="w-4 h-4 shrink-0" />
                      <span>Schedule</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPublishModal('publish_now')}
                      className="cf-btn-primary h-9 px-5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-4 h-4 shrink-0" />
                      <span>Publish Now</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MANUAL CUT CREATOR MODAL (+ New Cut) — PORTAL CENTERED */}
      <ModalPortal open={showManualModal} onClose={() => setShowManualModal(false)}>
        <form
          onSubmit={handleCreateManualSubmit}
          className="animate-cf-modal cf-card rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col border border-[var(--cf-border-strong)] overflow-hidden"
        >
            <div className="px-6 py-4 border-b border-[var(--cf-border)] bg-black flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#172554] border border-[#1d4ed8] text-white flex items-center justify-center shrink-0">
                  <Scissors className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-code font-bold uppercase tracking-wider text-[#3b82f6]">
                    Manual Clip Slicer
                  </div>
                  <h2 className="font-display text-base font-bold text-white truncate">
                    Create Custom Manual Cut
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="h-8 w-8 rounded-full bg-[#121622] border border-[#232b40] flex items-center justify-center text-[#9ca3af] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <SelectDropdown
                label="Source Video"
                value={manualSourceId}
                options={manualSourceOptions}
                onChange={(nextId) => {
                  setManualSourceId(nextId);
                  const found = readySources.find((s) => s.id === nextId);
                  setManualStart(0);
                  setManualEnd(Math.min(30, Math.max(5, Math.round(found?.durationSec || 30))));
                }}
              />

              {manualSourceObj?.localVideoPath && (
                <div className="space-y-3">
                  <div className="rounded-xl overflow-hidden bg-black border border-[var(--cf-border-strong)] aspect-video">
                    <video
                      ref={manualVideoRef}
                      key={manualSourceObj.localVideoPath}
                      src={`cliforge-media://local?path=${encodeURIComponent(manualSourceObj.localVideoPath)}`}
                      controls
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const cur = Number((manualVideoRef.current?.currentTime ?? 0).toFixed(1));
                          setManualStart(cur);
                          if (manualEnd <= cur + 2) {
                            const maxD = manualSourceObj.durationSec || cur + 30;
                            setManualEnd(Number(Math.min(maxD, cur + 30).toFixed(1)));
                          }
                        }}
                        className="cf-btn-primary h-8 px-3 rounded-lg text-xs cursor-pointer"
                      >
                        Mark IN at Playhead
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const cur = Number((manualVideoRef.current?.currentTime ?? 30).toFixed(1));
                          setManualEnd(Math.max(manualStart + 2, cur));
                        }}
                        className="cf-btn-secondary h-8 px-3 rounded-lg text-xs cursor-pointer"
                      >
                        Mark OUT at Playhead
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {[15, 30, 45, 60].map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => {
                            const maxD = manualSourceObj.durationSec || manualStart + len;
                            setManualEnd(Number(Math.min(maxD, manualStart + len).toFixed(1)));
                          }}
                          className="cf-btn-secondary h-7 px-2.5 rounded-lg text-[11px] font-mono-code cursor-pointer"
                        >
                          +{len}s
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[var(--cf-text-muted)] block mb-1">
                    Start (sec)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={manualStart}
                    onChange={(e) => setManualStart(Math.max(0, Number(e.target.value) || 0))}
                    className="cf-input w-full h-10 px-3 rounded-xl text-xs font-mono-code"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[var(--cf-text-muted)] block mb-1">
                    End (sec)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={manualStart + 2}
                    value={manualEnd}
                    onChange={(e) => setManualEnd(Math.max(manualStart + 2, Number(e.target.value) || manualStart + 10))}
                    className="cf-input w-full h-10 px-3 rounded-xl text-xs font-mono-code"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[var(--cf-text-muted)] block mb-1">
                    Clip Length
                  </label>
                  <div className="h-10 px-3 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center font-mono-code text-xs font-bold text-[var(--cf-text)]">
                    {Math.max(2, Math.round(manualEnd - manualStart))}s
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--cf-text-muted)] block mb-1">
                  Clip Title (Optional)
                </label>
                <input
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Leave blank to auto-name from source title & timecode"
                  className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[var(--cf-border)] bg-black flex justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="cf-btn-secondary h-9 px-4 rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingManual || !manualSourceId}
                className="cf-btn-primary h-9 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {creatingManual ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
                <span>{creatingManual ? 'Slicing Clip...' : 'Create Manual Cut'}</span>
              </button>
            </div>
          </form>
      </ModalPortal>

      {/* PUBLISH NOW & WHERE TO SCHEDULE POP-UP — PORTAL CENTERED IN VIEWPORT */}
      <ModalPortal open={Boolean(showPublishModal && activeClip)} onClose={() => setShowPublishModal(false)}>
        {activeClip && (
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
                    {titleDraft || activeClip.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="h-8 w-8 rounded-full bg-[#121622] border border-[#232b40] flex items-center justify-center text-[#9ca3af] hover:text-white cursor-pointer shrink-0"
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
                    className="cf-btn-primary h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {renderingId === activeClip.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {renderingId === activeClip.id ? `Rendering ${activeClip.renderProgress}%` : 'Render 9:16 MP4 Now'}
                    </span>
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
                    className="text-[11px] font-semibold text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer"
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
                      className="cf-btn-primary h-8 px-3.5 rounded-lg text-xs shrink-0 cursor-pointer"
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
                              : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-text)] hover:border-[var(--cf-border-strong)]'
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
                    <strong className="text-[var(--cf-text)]">Studio Upload Mode:</strong> Opens your signed-in Studio upload screen with the MP4 highlighted and caption copied. Connect <strong className="text-[var(--cf-text)]">Free YouTube OAuth</strong> in Social Accounts for hands-free background uploads.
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
                        : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-text)] hover:border-[var(--cf-border-strong)]'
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
                        : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-text)] hover:border-[var(--cf-border-strong)]'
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
                          className="font-mono-code text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text-2)]"
                        >
                          {slot}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="cf-seg-track">
                    <button
                      type="button"
                      onClick={() => setScheduleSlotMode('auto_slot')}
                      className={scheduleSlotMode === 'auto_slot' ? 'cf-seg-item-active h-7 px-3.5 text-xs' : 'cf-seg-item h-7 px-3.5 text-xs'}
                    >
                      Next Open Peak Slot
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleSlotMode('custom')}
                      className={scheduleSlotMode === 'custom' ? 'cf-seg-item-active h-7 px-3.5 text-xs' : 'cf-seg-item h-7 px-3.5 text-xs'}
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
                        onChange={(e) => {
                          setPublishDateError(null);
                          setCustomDateTime(e.target.value);
                        }}
                        className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                        required
                      />
                      {publishDateError && (
                        <p className="text-[11px] text-[#dc2626] mt-1">{publishDateError}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: Visibility */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--cf-text)]">3. Visibility</div>
                <div className="cf-seg-track">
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
                      className={privacyLevel === val ? 'cf-seg-item-active h-7 px-4 text-xs' : 'cf-seg-item h-7 px-4 text-xs'}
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
                className="cf-btn-secondary h-9 px-4 rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPublish || !activeClip.outputPath || targetAccIds.length === 0}
                className="cf-btn-primary h-9 px-5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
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
        )}
      </ModalPortal>

      {/* CLEAN CONFIRM DELETE CLIP(S) POP-UP — PORTAL CENTERED */}
      <ModalPortal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        {deleteTarget && (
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
                <p className="text-[11px] text-[#9ca3af] truncate">
                  {deleteTarget.mode === 'single'
                    ? deleteTarget.clip.title
                    : 'Removes selected clips from Clip Library and any queued slots'}
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-[var(--cf-text-2)] leading-relaxed">
                {deleteTarget.mode === 'single'
                  ? 'This clip will be removed from your Clip Studio library. Your original source video remains untouched so you can re-detect or cut anytime.'
                  : `${deleteTarget.ids.length} clip(s) will be removed from Clip Studio. Your original source videos remain safe in Ingest & Watchlist.`}
              </p>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="cf-btn-secondary h-9 px-4 rounded-lg text-xs cursor-pointer"
                >
                  Keep Clips
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                  className="cf-btn-danger h-9 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>{deleting ? 'Deleting...' : 'Delete'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
