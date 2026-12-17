import React from 'react';
import { Activity, ArrowRight, Film, Loader2 } from 'lucide-react';
import type { BinaryStatus, ClipItem, SourceVideo } from '../types/cliforge';
import type { NavTab } from './Sidebar';
import { StatusBadge } from './SelectDropdown';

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
    <footer className="h-13 shrink-0 border-t border-[var(--cf-border)] bg-[var(--cf-surface)] px-6 flex items-center justify-between gap-6 text-xs">
      {/* Left: Live Activity Track */}
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        {activeSource ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-[#2563eb] shrink-0" />
            <div className="min-w-0 flex-1 max-w-md">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="font-semibold text-[var(--cf-text)] truncate">
                  {activeSource.status === 'downloading' ? 'Downloading' : 'Detecting clips'}: {activeSource.title}
                </span>
                <span className="font-mono-code text-[#3b82f6] font-bold shrink-0">
                  {activeSource.progress}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--cf-surface-2)] mt-1.5 overflow-hidden">
                <div
                  className="h-full cf-progress-active transition-all duration-300"
                  style={{ width: `${Math.max(6, activeSource.progress)}%` }}
                />
              </div>
            </div>
          </>
        ) : renderingClip ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-[#2563eb] shrink-0" />
            <div className="min-w-0 flex-1 max-w-md">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="font-semibold text-[var(--cf-text)] truncate">
                  Rendering 9:16 MP4: {renderingClip.title}
                </span>
                <span className="font-mono-code text-[#3b82f6] font-bold shrink-0">
                  {renderingClip.renderProgress}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--cf-surface-2)] mt-1.5 overflow-hidden">
                <div
                  className="h-full cf-progress-active transition-all duration-200"
                  style={{ width: `${Math.max(6, renderingClip.renderProgress)}%` }}
                />
              </div>
            </div>
          </>
        ) : latestRendered ? (
          <button
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-3 text-left hover:opacity-85 cursor-pointer min-w-0"
          >
            <span className="w-7 h-7 rounded-lg bg-[#172554] text-white flex items-center justify-center shrink-0">
              <Film className="w-3.5 h-3.5" />
            </span>
            <span className="truncate text-[var(--cf-text)] font-medium">
              Ready to post: <strong className="font-semibold">{latestRendered.title}</strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--cf-text-muted)] shrink-0" />
          </button>
        ) : (
          <div className="flex items-center gap-3">
            <StatusBadge label="Engine Ready" tone="success" pulse />
            <span className="text-[var(--cf-text-muted)] hidden sm:inline">
              Paste a link above or import a local MP4 to start clipping
            </span>
          </div>
        )}
      </div>

      {/* Right: Aligned Health Indicators + Autopilot Switch */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden lg:flex items-center gap-2">
          <StatusBadge
            label="yt-dlp"
            tone={binaries?.ytDlpInstalled ? 'success' : 'warn'}
          />
          <StatusBadge
            label="FFmpeg"
            tone={binaries?.ffmpegInstalled ? 'success' : 'danger'}
          />
          <StatusBadge
            label={binaries?.clipsAiInstalled ? 'ClipsAI' : 'Local Engine'}
            tone="royal"
          />
        </div>

        <button
          onClick={() => void onToggleAutopilot()}
          className={`h-8 px-3 rounded-lg text-[11px] font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
            autopilotEnabled
              ? 'bg-[#1d4ed8] text-white'
              : 'cf-btn-secondary text-[var(--cf-text-muted)]'
          }`}
        >
          <Activity className="w-3.5 h-3.5 shrink-0" />
          <span>Autopilot {autopilotEnabled ? 'ON' : 'OFF'}</span>
        </button>
      </div>
    </footer>
  );
};
