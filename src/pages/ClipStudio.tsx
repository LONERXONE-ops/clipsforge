import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Film,
  FolderOpen,
  Loader2,
  Minus,
  Play,
  Plus,
  Scissors,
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
import { EmptyPlaceholder } from '../components/FeedbackUI';
import { SelectDropdown, StatusBadge, type DropdownOption } from '../components/SelectDropdown';

interface ClipStudioProps {
  clips: ClipItem[];
  sources: SourceVideo[];
  accounts: SocialAccount[];
  onUpdateClip: (id: string, patch: Partial<ClipItem>) => Promise<void>;
  onRenderClip: (id: string) => Promise<void>;
  onDeleteClip: (id: string) => Promise<void>;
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
  { value: 'auto_slot', label: 'Next Peak Auto-Slot', description: 'Schedules into your next open daily peak slot' },
  { value: 'custom', label: 'Custom Date & Time', description: 'Pick an exact publish date and time' },
];

const PRIVACY_OPTIONS: Array<DropdownOption<ScheduledPost['privacyLevel']>> = [
  { value: 'PUBLIC', label: 'Public', description: 'Visible to everyone immediately' },
  { value: 'UNLISTED', label: 'Unlisted / Friends', description: 'Shareable link or mutual followers' },
  { value: 'SELF_ONLY', label: 'Private / Draft Inbox', description: 'Review privately before going public' },
];

export const ClipStudio: React.FC<ClipStudioProps> = ({
  clips,
  sources,
  accounts,
  onUpdateClip,
  onRenderClip,
  onDeleteClip,
  onScheduleClip,
  onGoToIngest,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(clips[0]?.id ?? null);
  const [filterSource, setFilterSource] = useState<string>('all');
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  const [targetAccIds, setTargetAccIds] = useState<string[]>([]);
  const [privacyLevel, setPrivacyLevel] = useState<ScheduledPost['privacyLevel']>('PUBLIC');
  const [scheduleMode, setScheduleMode] = useState<'auto_slot' | 'custom'>('auto_slot');
  const [customDateTime, setCustomDateTime] = useState('');
  const [scheduling, setScheduling] = useState(false);

  const [startDraft, setStartDraft] = useState('0');
  const [endDraft, setEndDraft] = useState('30');

  const sourceDropdownOptions: Array<DropdownOption<string>> = useMemo(
    () => [
      { value: 'all', label: `All Sources (${clips.length} clips)` },
      ...sources.map((s) => ({
        value: s.id,
        label: s.title.length > 48 ? `${s.title.slice(0, 48)}...` : s.title,
      })),
    ],
    [sources, clips.length],
  );

  const filteredClips = useMemo(() => {
    return clips.filter((c) => filterSource === 'all' || c.sourceId === filterSource);
  }, [clips, filterSource]);

  const activeClip = useMemo(() => {
    return filteredClips.find((c) => c.id === selectedId) ?? filteredClips[0] ?? null;
  }, [filteredClips, selectedId]);

  useEffect(() => {
    if (activeClip) {
      setSelectedId(activeClip.id);
      setStartDraft(String(activeClip.startSec));
      setEndDraft(String(activeClip.endSec));
    }
  }, [activeClip?.id, activeClip?.startSec, activeClip?.endSec]);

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
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Clip Studio</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-1">
            Trim moments, select 9:16 framing & burned-in captions, render MP4s, and schedule posts.
          </p>
        </div>

        <SelectDropdown
          value={filterSource}
          options={sourceDropdownOptions}
          onChange={setFilterSource}
          className="w-64"
        />
      </div>

      {filteredClips.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-full max-w-2xl">
            <EmptyPlaceholder
              icon={Film}
              title="No clips in Studio yet"
              description="Ingest a YouTube URL, Twitch stream, or local video first. Cliforge detects high-retention viral moments and loads them here automatically."
              steps={[
                { title: 'Ingest Video', detail: 'Paste a YouTube or Twitch link in the top bar.' },
                { title: 'Viral Detection', detail: 'Local engine or ClipsAI scores hooks and energy peaks.' },
                { title: 'Render & Publish', detail: 'Export 1080×1920 vertical clips with captions.' },
              ]}
              primaryLabel="Go to Ingest & Watchlist"
              onPrimary={onGoToIngest}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 flex-1 min-h-0">
          {/* Left: Clip Selector List */}
          <div className="xl:col-span-5 space-y-3 overflow-y-auto pr-1">
            {filteredClips.map((clip) => {
              const selected = activeClip?.id === clip.id;
              return (
                <div
                  key={clip.id}
                  onClick={() => setSelectedId(clip.id)}
                  className={`rounded-2xl p-5 cursor-pointer transition-colors border ${
                    selected ? 'bg-[#172554] border-[#1d4ed8] text-white' : 'cf-card-interactive'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span
                          className={`text-[10px] font-mono-code uppercase font-semibold px-2 py-0.5 rounded-md ${
                            selected ? 'bg-[#1d4ed8] text-white' : 'bg-[var(--cf-surface-2)] text-[var(--cf-text-muted)]'
                          }`}
                        >
                          {clip.engineUsed.replace('_', ' ')}
                        </span>
                        <span className={`text-[11px] font-mono-code ${selected ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                          {formatDuration(clip.startSec)} – {formatDuration(clip.endSec)} ({Math.round(clip.durationSec)}s)
                        </span>
                      </div>
                      <h3 className={`text-sm font-bold leading-snug line-clamp-2 ${selected ? 'text-white' : 'text-[var(--cf-text)]'}`}>
                        {clip.title}
                      </h3>
                    </div>

                    <div
                      className={`shrink-0 flex flex-col items-center justify-center w-12 h-12 rounded-xl font-display font-bold tabular-nums ${
                        selected ? 'bg-white text-black' : 'bg-[#172554] text-white'
                      }`}
                    >
                      <span className="text-base leading-none">{clip.viralScore}</span>
                      <span className="text-[8px] uppercase mt-0.5 opacity-75">Score</span>
                    </div>
                  </div>

                  <p className={`text-xs mt-2 line-clamp-1 ${selected ? 'text-[#dbeafe]' : 'text-[var(--cf-text-muted)]'}`}>
                    {clip.reason}
                  </p>

                  <div className="grid grid-cols-4 gap-2.5 mt-4 text-[10px]">
                    {(['hook', 'energy', 'pacing', 'quotability'] as const).map((k) => (
                      <div key={k}>
                        <div className={`flex justify-between capitalize ${selected ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                          <span>{k}</span>
                          <span className={`font-mono-code font-semibold ${selected ? 'text-white' : 'text-[var(--cf-text)]'}`}>
                            {clip.scoreBreakdown[k]}
                          </span>
                        </div>
                        <div className={`h-1.5 rounded-full mt-1 overflow-hidden ${selected ? 'bg-black/40' : 'bg-[var(--cf-surface-2)]'}`}>
                          <div
                            className={`h-full rounded-full ${selected ? 'bg-white' : 'bg-[#1d4ed8]'}`}
                            style={{ width: `${clip.scoreBreakdown[k]}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div
                    className={`mt-4 pt-3 border-t flex items-center justify-between text-xs ${
                      selected ? 'border-white/15 text-[#dbeafe]' : 'border-[var(--cf-border)] text-[var(--cf-text-muted)]'
                    }`}
                  >
                    <span className="capitalize text-[11px]">
                      {clip.framingMode.replace('_', ' ')} • {clip.captionStyle.replace('_', ' ')}
                    </span>
                    <StatusBadge
                      label={clip.status === 'rendering' ? `Rendering ${clip.renderProgress}%` : clip.status}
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
              );
            })}
          </div>

          {/* Right: Spacious Studio Inspector */}
          {activeClip && (
            <div className="xl:col-span-7 cf-card rounded-2xl p-6 overflow-y-auto space-y-6">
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
                      <span>Show Rendered MP4</span>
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

                  {/* Trim Start / End */}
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

                  {/* 9:16 Framing */}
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

                  {/* Caption Style */}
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
                    <strong className="text-[var(--cf-text-2)]">Transcript: </strong>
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
                        <span>Re-Render MP4</span>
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
                  return (
                    <label
                      key={acc.id}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#172554] border-[#1d4ed8] text-white'
                          : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-text)]'
                      }`}
                    >
                      <span className="flex items-center gap-3 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTargetAccIds((prev) =>
                              prev.includes(acc.id) ? prev.filter((x) => x !== acc.id) : [...prev, acc.id],
                            )
                          }
                          className="accent-[#1d4ed8]"
                        />
                        <PlatformIcon platform={acc.platform} className="w-4 h-4 shrink-0" />
                        <span>
                          {acc.displayName} ({acc.handle})
                        </span>
                      </span>
                      <span className="text-[10px] font-mono-code uppercase opacity-75">
                        {acc.connectionType.replace('_', ' ')}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SelectDropdown
                label="Timing"
                value={scheduleMode}
                options={TIMING_OPTIONS}
                onChange={setScheduleMode}
              />
              <SelectDropdown
                label="Visibility"
                value={privacyLevel}
                options={PRIVACY_OPTIONS}
                onChange={setPrivacyLevel}
              />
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
