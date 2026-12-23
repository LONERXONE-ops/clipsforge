import React from 'react';
import { ArrowRight, Film, Loader2, Radio, Wrench } from 'lucide-react';
import type { BinaryStatus, ClipEngineMode, ClipItem, ScheduledPost, SourceVideo } from '../types/cliforge';
import type { NavTab } from './Sidebar';

interface BottomDockProps {
  sources: SourceVideo[];
  clips: ClipItem[];
  posts: ScheduledPost[];
  binaries: BinaryStatus | null;
  binaryDownloadProgress: { id: string; pct: number; message: string } | null;
  clipEngine: ClipEngineMode;
  autopilotEnabled: boolean;
  onToggleAutopilot: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onOpenBinaries: () => void;
}

function formatMBCompact(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  sources,
  clips,
  posts,
  binaries,
  binaryDownloadProgress,
  clipEngine,
  autopilotEnabled,
  onToggleAutopilot,
  onNavigate,
  onOpenBinaries,
}) => {
  const engineLabel =
    clipEngine === 'clipsai_python'
      ? binaries?.clipsAiInstalled
        ? 'ClipsAI'
        : 'ClipsAI (Fallback)'
      : clipEngine === 'hybrid_cloud'
        ? 'Hybrid AI'
        : 'Local Fast';
  const activeSource = sources.find((s) => s.status === 'downloading' || s.status === 'analyzing' || s.status === 'queued');
  const renderingClip = clips.find((c) => c.status === 'rendering');
  const latestRendered = clips.find((c) => c.status === 'rendered');
  const scheduledCount = posts.filter((p) => p.status === 'scheduled').length;

  const activePhaseText = activeSource
    ? activeSource.phaseLabel ||
      (activeSource.status === 'downloading' ? 'Downloading Video' : 'Detecting Clips')
    : '';
  const activeBytesText =
    activeSource && ((activeSource.downloadedBytes ?? 0) > 0 || (activeSource.totalBytes ?? 0) > 0)
      ? `${formatMBCompact(activeSource.downloadedBytes)}${
          activeSource.totalBytes && activeSource.totalBytes > 0 ? ` / ${formatMBCompact(activeSource.totalBytes)}` : ''
        }`
      : '';
  const activeSpeedText =
    activeSource && activeSource.speedBytesPerSec && activeSource.speedBytesPerSec > 0
      ? `${(activeSource.speedBytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`
      : '';

  return (
    <footer className="h-12 shrink-0 border-t border-[var(--cf-border)] bg-[var(--cf-surface)] px-6 flex items-center justify-between gap-6 text-xs select-none">
      {/* Left: Live Engine / Active Job Status with Exact Phase & MB Counter */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {binaryDownloadProgress ? (
          <button
            onClick={onOpenBinaries}
            className="flex items-center gap-3 min-w-0 flex-1 max-w-lg text-left cursor-pointer"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563eb] shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--cf-text)] truncate">{binaryDownloadProgress.message}</span>
                <span className="font-mono-code text-[var(--cf-text-2)] font-semibold shrink-0">
                  {binaryDownloadProgress.pct}%
                </span>
              </div>
              <div className="h-1 rounded-full bg-[var(--cf-surface-2)] mt-1 overflow-hidden">
                <div
                  className="h-full cf-progress-active transition-all duration-150"
                  style={{ width: `${Math.max(6, binaryDownloadProgress.pct)}%` }}
                />
              </div>
            </div>
          </button>
        ) : activeSource ? (
          <button
            onClick={() => onNavigate('ingest')}
            className="flex items-center gap-3 min-w-0 flex-1 max-w-xl text-left cursor-pointer group"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563eb] shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate flex items-center gap-1.5 min-w-0">
                  <span className="px-1.5 py-px rounded bg-[#172554] text-[#93c5fd] font-mono-code text-[10px] font-bold shrink-0">
                    {activePhaseText}
                  </span>
                  <span className="font-semibold text-[var(--cf-text)] truncate group-hover:text-[#3b82f6] transition-colors">
                    {activeSource.title}
                  </span>
                </span>
                <span className="font-mono-code text-[var(--cf-text-2)] font-semibold shrink-0 flex items-center gap-2 tabular-nums">
                  {activeBytesText && <span className="text-[#3b82f6]">{activeBytesText}</span>}
                  {activeSpeedText && <span className="hidden xl:inline text-[var(--cf-text-muted)]">{activeSpeedText}</span>}
                  <span>{Math.round(activeSource.progress)}%</span>
                </span>
              </div>
              <div className="h-1 rounded-full bg-[var(--cf-surface-2)] mt-1 overflow-hidden">
                <div
                  className="h-full cf-progress-active transition-all duration-300"
                  style={{ width: `${Math.max(5, activeSource.progress)}%` }}
                />
              </div>
            </div>
          </button>
        ) : renderingClip ? (
          <button
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-3 min-w-0 flex-1 max-w-md text-left cursor-pointer"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563eb] shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--cf-text)] truncate">
                  Rendering 9:16: {renderingClip.title}
                </span>
                <span className="font-mono-code text-[var(--cf-text-2)] font-semibold shrink-0">
                  {renderingClip.renderProgress}%
                </span>
              </div>
              <div className="h-1 rounded-full bg-[var(--cf-surface-2)] mt-1 overflow-hidden">
                <div
                  className="h-full cf-progress-active transition-all duration-200"
                  style={{ width: `${Math.max(6, renderingClip.renderProgress)}%` }}
                />
              </div>
            </div>
          </button>
        ) : latestRendered ? (
          <button
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2.5 min-w-0 text-left hover:text-[var(--cf-text)] text-[var(--cf-text-2)] cursor-pointer transition-colors"
          >
            <Film className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
            <span className="truncate">
              Latest clip: <strong className="text-[var(--cf-text)] font-semibold">{latestRendered.title}</strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--cf-text-muted)] shrink-0" />
          </button>
        ) : (
          <div className="flex items-center gap-2.5 text-[var(--cf-text-muted)]">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="cf-live-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#16a34a]" />
            </span>
            <span className="font-medium text-[var(--cf-text-2)]">Ready</span>
            <span className="hidden xl:inline text-[var(--cf-border-strong)]">•</span>
            <span className="hidden xl:inline truncate">
              Paste a URL above or import clips in Studio
            </span>
          </div>
        )}
      </div>

      {/* Center: Calm Monochrome Engine Diagnostics — clicks straight into System & Binaries */}
      <button
        onClick={onOpenBinaries}
        title={
          binaries?.issues?.length
            ? `${binaries.issues[0].title} — click to open System & Binaries`
            : 'Manage media binaries & engine diagnostics'
        }
        className="hidden md:flex items-center gap-4 px-3.5 py-1.5 rounded-lg hover:bg-[var(--cf-surface-2)] text-[11px] font-mono-code text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] transition-colors cursor-pointer shrink-0"
      >
        <span className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              !binaries ? 'bg-[#64748b]' : binaries.ytDlpInstalled ? 'bg-[#16a34a]' : 'bg-[#d97706]'
            }`}
          />
          <span>{binaries?.ytDlpInstalled ? 'yt-dlp' : 'yt-dlp needed'}</span>
        </span>
        <span className="w-px h-3 bg-[var(--cf-border-strong)]" />
        <span className="flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full ${binaries?.ffmpegInstalled ? 'bg-[#16a34a]' : 'bg-[#dc2626]'}`} />
          <span>FFmpeg</span>
        </span>
        <span className="w-px h-3 bg-[var(--cf-border-strong)]" />
        <span className="flex items-center gap-1.5">
          <Wrench className="w-3 h-3 text-[var(--cf-text-muted)]" />
          <span>{engineLabel}</span>
        </span>
      </button>

      {/* Right: Library Counters + Clean Autopilot Toggle */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="hidden lg:flex items-center gap-3 text-[11px] font-mono-code text-[var(--cf-text-muted)]">
          <button
            onClick={() => onNavigate('studio')}
            className="hover:text-[var(--cf-text)] cursor-pointer transition-colors"
          >
            {clips.length} {clips.length === 1 ? 'clip' : 'clips'}
          </button>
          <span className="w-px h-3 bg-[var(--cf-border-strong)]" />
          <button
            onClick={() => onNavigate('calendar')}
            className="hover:text-[var(--cf-text)] cursor-pointer transition-colors"
          >
            {scheduledCount} queued
          </button>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={autopilotEnabled}
          onClick={() => void onToggleAutopilot()}
          className="flex items-center gap-2.5 pl-3 pr-2 py-1 rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-2)] hover:border-[var(--cf-border-strong)] transition-colors cursor-pointer"
        >
          <Radio className={`w-3.5 h-3.5 shrink-0 ${autopilotEnabled ? 'text-[#2563eb]' : 'text-[var(--cf-text-muted)]'}`} />
          <span className="text-[11px] font-semibold text-[var(--cf-text)]">Autopilot</span>
          <span
            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
              autopilotEnabled ? 'bg-[#1d4ed8]' : 'bg-[var(--cf-border-strong)]'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
                autopilotEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
      </div>
    </footer>
  );
};
