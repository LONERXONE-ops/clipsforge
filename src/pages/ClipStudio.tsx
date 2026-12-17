import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Film,
  FolderOpen,
  Loader2,
  Play,
  Scissors,
  Send,
  Sliders,
  Sparkles,
  Trash2,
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
}

const CAPTION_PREVIEW_STYLE: Record<CaptionStyle, { label: string; css: string; sample: string }> = {
  forge_signature: {
    label: 'Forge Signature',
    css: 'text-[#64DBE8] font-black uppercase tracking-tight drop-shadow-[0_3px_10px_rgba(255,109,4,0.9)]',
    sample: 'CLIFORGE VIRAL HOOK',
  },
  vixen_pop: {
    label: 'Ember Pop',
    css: 'text-white font-black tracking-tight drop-shadow-[0_3px_10px_rgba(255,109,4,0.9)]',
    sample: 'THIS HOOK GOES VIRAL',
  },
  hormozi_gold: {
    label: 'Hormozi Gold',
    css: 'text-amber-300 font-black uppercase tracking-wide drop-shadow-[0_4px_4px_rgba(0,0,0,0.95)]',
    sample: 'STOP SCROLLING NOW',
  },
  neon_cyber: {
    label: 'Neon Cyber',
    css: 'text-cyan-300 font-extrabold uppercase drop-shadow-[0_0_12px_rgba(217,70,239,0.95)]',
    sample: 'AUTOMATED PIPELINE',
  },
  clean_minimal: {
    label: 'Clean Minimal',
    css: 'text-white font-semibold bg-black/75 px-3 py-1 rounded-lg',
    sample: 'Clean subtitle preview',
  },
  none: {
    label: 'No Captions',
    css: 'hidden',
    sample: '',
  },
};

export const ClipStudio: React.FC<ClipStudioProps> = ({
  clips,
  sources,
  accounts,
  onUpdateClip,
  onRenderClip,
  onDeleteClip,
  onScheduleClip,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(clips[0]?.id ?? null);
  const [filterSource, setFilterSource] = useState<string>('all');
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  // Schedule modal state
  const [targetAccIds, setTargetAccIds] = useState<string[]>([]);
  const [privacyLevel, setPrivacyLevel] = useState<ScheduledPost['privacyLevel']>('PUBLIC');
  const [scheduleMode, setScheduleMode] = useState<'auto_slot' | 'custom'>('auto_slot');
  const [customDateTime, setCustomDateTime] = useState('');
  const [scheduling, setScheduling] = useState(false);

  const filteredClips = useMemo(() => {
    return clips.filter((c) => filterSource === 'all' || c.sourceId === filterSource);
  }, [clips, filterSource]);

  const activeClip = useMemo(() => {
    return filteredClips.find((c) => c.id === selectedId) ?? filteredClips[0] ?? null;
  }, [filteredClips, selectedId]);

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

  return (
    <div className="h-full flex flex-col gap-4 pb-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Clip Studio</h1>
          <p className="text-xs text-zinc-400">
            Fine-tune viral moments, pick 9:16 framing & animated captions, render via FFmpeg, and send to your social queue.
          </p>
        </div>

        <select
          value={filterSource}
          onChange={(e) => setFilterSource(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-[#071D2B] border border-[#64DBE8]/20 text-xs text-zinc-200 focus:outline-none"
        >
          <option value="all">All Sources ({clips.length} clips)</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title.slice(0, 52)}
            </option>
          ))}
        </select>
      </div>

      {filteredClips.length === 0 ? (
        <div className="vixen-card rounded-2xl p-12 flex flex-col items-center justify-center text-center flex-1">
          <Film className="w-10 h-10 text-zinc-600 mb-3" />
          <h2 className="font-display text-lg font-semibold text-white">No Clips Detected Yet</h2>
          <p className="text-xs text-zinc-400 max-w-md mt-1">
            Paste a YouTube or Twitch link in the top bar or import a local video file. Cliforge will automatically locate high-retention viral segments and load them here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 flex-1 min-h-0">
          {/* Left: Clip Cards List */}
          <div className="xl:col-span-5 space-y-3 overflow-y-auto pr-1">
            {filteredClips.map((clip) => {
              const selected = activeClip?.id === clip.id;
              return (
                <div
                  key={clip.id}
                  onClick={() => setSelectedId(clip.id)}
                  className={`rounded-2xl p-4 cursor-pointer transition-all border ${
                    selected
                      ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)]/60 shadow-lg'
                      : 'vixen-card hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-mono-code uppercase px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                          {clip.engineUsed.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] font-mono-code text-zinc-400">
                          {formatDuration(clip.startSec)} – {formatDuration(clip.endSec)} ({Math.round(clip.durationSec)}s)
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-white line-clamp-2">{clip.title}</h3>
                    </div>

                    <div className="shrink-0 flex flex-col items-center justify-center w-12 h-12 rounded-xl bg-black/40 border border-[var(--vx-accent)]/40">
                      <span className="font-display font-bold text-base text-[var(--vx-accent)] leading-none">
                        {clip.viralScore}
                      </span>
                      <span className="text-[9px] text-zinc-400 uppercase mt-0.5">Viral</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-zinc-400 mt-2 line-clamp-2">{clip.reason}</p>

                  {/* 4-axis mini bars */}
                  <div className="grid grid-cols-4 gap-2 mt-3 text-[10px] text-zinc-400">
                    {(['hook', 'energy', 'pacing', 'quotability'] as const).map((k) => (
                      <div key={k}>
                        <div className="flex justify-between capitalize">
                          <span>{k}</span>
                          <span className="font-mono-code text-zinc-200">{clip.scoreBreakdown[k]}</span>
                        </div>
                        <div className="h-1 bg-white/10 rounded-full mt-1 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${clip.scoreBreakdown[k]}%`,
                              background: 'linear-gradient(90deg, var(--vx-accent), var(--vx-accent-2))',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400 capitalize">
                      {clip.framingMode.replace('_', ' ')} • {clip.captionStyle.replace('_', ' ')}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-medium capitalize ${
                        clip.status === 'rendered' || clip.status === 'published'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : clip.status === 'rendering'
                            ? 'bg-amber-500/20 text-amber-300'
                            : clip.status === 'scheduled'
                              ? 'bg-cyan-500/15 text-cyan-300'
                              : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {clip.status === 'rendering' ? `Rendering ${clip.renderProgress}%` : clip.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Interactive Studio Inspector & Preview */}
          {activeClip && (
            <div className="xl:col-span-7 vixen-card rounded-2xl p-5 overflow-y-auto space-y-5">
              {/* Top Video Preview + Controls */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                {/* Video Preview Canvas */}
                <div className="md:col-span-5 flex flex-col items-center">
                  <div
                    className={`relative rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl w-full ${
                      activeClip.framingMode === 'original' ? 'aspect-video' : 'aspect-[9/16] max-w-[235px]'
                    }`}
                  >
                    {videoPreviewUrl ? (
                      <video
                        key={videoPreviewUrl}
                        src={videoPreviewUrl}
                        controls
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 p-4 text-center">
                        <Play className="w-8 h-8 mb-2" />
                        <span className="text-xs">Preview available once downloaded</span>
                      </div>
                    )}

                    {/* Live Caption Style Preview Overlay (shown before render) */}
                    {!activeClip.outputPath && activeClip.captionStyle !== 'none' && (
                      <div className="pointer-events-none absolute inset-x-3 bottom-12 text-center">
                        <span className={`text-sm leading-tight inline-block ${CAPTION_PREVIEW_STYLE[activeClip.captionStyle].css}`}>
                          {CAPTION_PREVIEW_STYLE[activeClip.captionStyle].sample}
                        </span>
                      </div>
                    )}
                  </div>

                  {activeClip.outputPath && (
                    <button
                      onClick={() => void window.cliforge.shell.openPath(activeClip.outputPath!)}
                      className="mt-2.5 text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[var(--vx-accent)]" />
                      Show Rendered MP4 in Explorer
                    </button>
                  )}
                </div>

                {/* Framing, Trim & Caption Controls */}
                <div className="md:col-span-7 space-y-4">
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                      Clip Title
                    </label>
                    <input
                      value={activeClip.title}
                      onChange={(e) => void onUpdateClip(activeClip.id, { title: e.target.value })}
                      className="mt-1 w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white focus:outline-none focus:border-[var(--vx-accent)]/70"
                    />
                  </div>

                  {/* Trim Start / End */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-zinc-400 flex items-center gap-1">
                        <Scissors className="w-3 h-3 text-[var(--vx-accent)]" /> Start (sec)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={activeClip.startSec}
                        onChange={(e) =>
                          void onUpdateClip(activeClip.id, {
                            startSec: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="mt-1 w-full px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono-code text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-zinc-400">End (sec)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={activeClip.startSec + 2}
                        value={activeClip.endSec}
                        onChange={(e) =>
                          void onUpdateClip(activeClip.id, {
                            endSec: Math.max(activeClip.startSec + 2, Number(e.target.value)),
                          })
                        }
                        className="mt-1 w-full px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono-code text-white"
                      />
                    </div>
                  </div>

                  {/* 9:16 Framing Mode */}
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-[var(--vx-accent)]" />
                      9:16 Framing Layout
                    </label>
                    <div className="grid grid-cols-2 gap-2 mt-1.5">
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
                          className={`px-3 py-2 rounded-xl text-xs font-medium border text-left cursor-pointer transition-all ${
                            activeClip.framingMode === mode
                              ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)] text-white'
                              : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Horizontal Crop Pan Bias */}
                  {(activeClip.framingMode === 'smart_vertical' || activeClip.framingMode === 'split_gaming') && (
                    <div>
                      <div className="flex justify-between text-[11px] text-zinc-400">
                        <span>Active Speaker Horizontal Crop Pan</span>
                        <span className="font-mono-code text-zinc-200">
                          {Math.round(activeClip.cropOffsetX * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={activeClip.cropOffsetX}
                        onChange={(e) =>
                          void onUpdateClip(activeClip.id, { cropOffsetX: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--vx-accent)] mt-1"
                      />
                    </div>
                  )}

                  {/* Caption Style */}
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                      Animated Caption Style
                    </label>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {(Object.keys(CAPTION_PREVIEW_STYLE) as CaptionStyle[]).map((styleKey) => (
                        <button
                          key={styleKey}
                          onClick={() => void onUpdateClip(activeClip.id, { captionStyle: styleKey })}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                            activeClip.captionStyle === styleKey
                              ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)] text-white'
                              : 'bg-white/[0.03] border-white/[0.08] text-zinc-400'
                          }`}
                        >
                          {CAPTION_PREVIEW_STYLE[styleKey].label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Caption Copy & Hashtags */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
                <div>
                  <label className="text-[11px] text-zinc-400">Post Caption / Description</label>
                  <textarea
                    rows={3}
                    value={activeClip.captionText}
                    onChange={(e) => void onUpdateClip(activeClip.id, { captionText: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-zinc-200 focus:outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <div>
                    <label className="text-[11px] text-zinc-400">Hashtags</label>
                    <input
                      value={activeClip.hashtags}
                      onChange={(e) => void onUpdateClip(activeClip.id, { hashtags: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-cyan-300 font-mono-code"
                    />
                  </div>
                  <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-2.5 text-[11px] text-zinc-400 max-h-16 overflow-y-auto">
                    <span className="text-zinc-500 font-semibold">Transcript: </span>
                    {activeClip.transcriptExcerpt}
                  </div>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                <button
                  onClick={() => void onDeleteClip(activeClip.id)}
                  className="px-3 py-2 rounded-xl text-xs text-zinc-400 hover:text-red-400 hover:bg-red-500/10 flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => void handleRender(activeClip.id)}
                    disabled={renderingId === activeClip.id || activeClip.status === 'rendering'}
                    className="px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                  >
                    {renderingId === activeClip.id || activeClip.status === 'rendering' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[var(--vx-accent)]" />
                        Rendering {activeClip.renderProgress}%
                      </>
                    ) : activeClip.outputPath ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        Re-Render MP4
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-[var(--vx-accent)]" />
                        Render 9:16 Clip
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setTargetAccIds(accounts.map((a) => a.id));
                      setShowScheduleModal(true);
                    }}
                    disabled={!activeClip.outputPath}
                    title={!activeClip.outputPath ? 'Render the clip first before scheduling' : 'Schedule or publish to YouTube, TikTok & X'}
                    className="vixen-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <CalendarPlus className="w-4 h-4" />
                    Schedule / Publish
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Schedule / Publish Modal */}
      {showScheduleModal && activeClip && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleScheduleSubmit}
            className="vixen-card rounded-2xl w-full max-w-lg p-6 border border-[var(--vx-accent)]/40 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-[var(--vx-accent)]" />
              Schedule Across Social Accounts
            </h2>
            <p className="text-xs text-zinc-400">
              Clip: <span className="text-white font-medium">{activeClip.title}</span>
            </p>

            {accounts.length === 0 ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200">
                No connected social accounts found. Connect YouTube, TikTok, X, Postiz, or load Demo Accounts in the <strong>Social Connectors</strong> tab first.
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-xs text-zinc-400">Select Target Accounts</label>
                <div className="grid grid-cols-1 gap-2 max-h-40 overflow-y-auto">
                  {accounts.map((acc) => {
                    const checked = targetAccIds.includes(acc.id);
                    return (
                      <label
                        key={acc.id}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl border cursor-pointer ${
                          checked
                            ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)]/60 text-white'
                            : 'bg-white/[0.03] border-white/10 text-zinc-300'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 text-xs font-medium">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setTargetAccIds((prev) =>
                                prev.includes(acc.id) ? prev.filter((x) => x !== acc.id) : [...prev, acc.id],
                              )
                            }
                            className="accent-[var(--vx-accent)]"
                          />
                          <PlatformIcon platform={acc.platform} className="w-4 h-4" />
                          {acc.displayName} ({acc.handle})
                        </span>
                        <span className="text-[10px] font-mono-code uppercase text-zinc-400">
                          {acc.connectionType.replace('_', ' ')}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-zinc-400">Timing</span>
                <select
                  value={scheduleMode}
                  onChange={(e) => setScheduleMode(e.target.value as 'auto_slot' | 'custom')}
                  className="w-full px-3 py-2 rounded-xl bg-[#071D2B] border border-[#64DBE8]/20 text-white"
                >
                  <option value="auto_slot">Next Smart Peak Slot</option>
                  <option value="custom">Custom Date & Time</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-zinc-400">Privacy / Visibility</span>
                <select
                  value={privacyLevel}
                  onChange={(e) => setPrivacyLevel(e.target.value as ScheduledPost['privacyLevel'])}
                  className="w-full px-3 py-2 rounded-xl bg-[#071D2B] border border-[#64DBE8]/20 text-white"
                >
                  <option value="PUBLIC">Public</option>
                  <option value="UNLISTED">Unlisted / Friends</option>
                  <option value="SELF_ONLY">Private / Draft Inbox</option>
                </select>
              </label>
            </div>

            {scheduleMode === 'custom' && (
              <input
                type="datetime-local"
                value={customDateTime}
                onChange={(e) => setCustomDateTime(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white"
                required
              />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="px-4 py-2 rounded-xl text-xs bg-white/[0.06] text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={scheduling || targetAccIds.length === 0}
                className="vixen-btn-primary px-5 py-2 rounded-xl text-xs cursor-pointer"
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
