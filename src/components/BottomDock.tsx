import React from 'react';
import { Activity, ArrowRight, CheckCircle2, Film, Loader2 } from 'lucide-react';
import type { BinaryStatus, ClipItem, SourceVideo } from '../types/cliforge';
import type { NavTab } from './Sidebar';

interface BottomDockProps {
  sources: SourceVideo[];
  clips: ClipItem[];
  binaries: BinaryStatus | null;
  autopilotEnabled: boolean;
  onToggleAutopilot: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  sources,
  clips,
  binaries,
  autopilotEnabled,
  onToggleAutopilot,
  onNavigate,
}) => {
  const activeSource = sources.find((s) => s.status === 'downloading' || s.status === 'analyzing');
  const renderingClip = clips.find((c) => c.status === 'rendering');
  const latestRendered = clips.find((c) => c.status === 'rendered');

  return (
    <footer className="h-12 shrink-0 border-t border-[var(--cf-border)] bg-[var(--cf-surface)] px-5 flex items-center justify-between gap-4 text-xs">
      {/* Left: Live Pipeline Activity (Voxie-style docked status bar) */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {activeSource ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8] shrink-0" />
            <div className="min-w-0 flex-1 max-w-md">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--cf-text)] truncate">
                  {activeSource.status === 'downloading' ? 'Downloading' : 'Detecting clips'}: {activeSource.title}
                </span>
                <span className="font-mono-code text-[#3b82f6] shrink-0">{activeSource.progress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--cf-surface-2)] mt-1 overflow-hidden">
                <div
                  className="h-full bg-[#1d4ed8] transition-all duration-300"
                  style={{ width: `${Math.max(5, activeSource.progress)}%` }}
                />
              </div>
            </div>
          </>
        ) : renderingClip ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8] shrink-0" />
            <div className="min-w-0 flex-1 max-w-md">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--cf-text)] truncate">
                  Rendering 9:16 MP4: {renderingClip.title}
                </span>
                <span className="font-mono-code text-[#3b82f6] shrink-0">{renderingClip.renderProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--cf-surface-2)] mt-1 overflow-hidden">
                <div
                  className="h-full bg-[#1d4ed8] transition-all duration-200"
                  style={{ width: `${Math.max(5, renderingClip.renderProgress)}%` }}
                />
              </div>
            </div>
          </>
        ) : latestRendered ? (
          <button
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2.5 text-left hover:opacity-85 cursor-pointer min-w-0"
          >
            <span className="w-7 h-7 rounded-lg bg-[#172554] text-white flex items-center justify-center shrink-0">
              <Film className="w-3.5 h-3.5" />
            </span>
            <span className="truncate text-[var(--cf-text)] font-medium">
              Latest clip ready: <strong>{latestRendered.title}</strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--cf-text-muted)] shrink-0" />
          </button>
        ) : (
          <div className="flex items-center gap-2 text-[var(--cf-text-muted)]">
            <CheckCircle2 className="w-4 h-4 text-[#16a34a]" />
            <span>Pipeline idle — ready to ingest YouTube, Twitch, or local MP4</span>
          </div>
        )}
      </div>

      {/* Right: Binary Health Pills + Autopilot Switch */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden md:flex items-center gap-2 text-[11px] font-mono-code">
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]">
            <span className={`w-1.5 h-1.5 rounded-full ${binaries?.ytDlpInstalled ? 'bg-[#16a34a]' : 'bg-[#d97706]'}`} />
            yt-dlp
          </span>
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]">
            <span className={`w-1.5 h-1.5 rounded-full ${binaries?.ffmpegInstalled ? 'bg-[#16a34a]' : 'bg-[#dc2626]'}`} />
            FFmpeg
          </span>
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]">
            <span className={`w-1.5 h-1.5 rounded-full ${binaries?.clipsAiInstalled ? 'bg-[#16a34a]' : 'bg-[#1d4ed8]'}`} />
            {binaries?.clipsAiInstalled ? 'ClipsAI' : 'Local Fast'}
          </span>
        </div>

        <button
          onClick={() => void onToggleAutopilot()}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
            autopilotEnabled
              ? 'bg-[#1d4ed8] text-white'
              : 'bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-muted)]'
          }`}
        >
          <Activity className="w-3 h-3" />
          Autopilot: {autopilotEnabled ? 'ON' : 'OFF'}
        </button>
      </div>
    </footer>
  );
};
