import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FolderOpen,
  Info,
  KeyRound,
  Upload,
  X,
} from 'lucide-react';
import type { PublishOutcome } from '../types/cliforge';
import { PlatformIcon, platformBadgeClass } from './PlatformIcon';

interface StudioUploadModalProps {
  outcome: PublishOutcome | null;
  onClose: () => void;
  onMarkPublished: (postId: string) => Promise<void>;
  onGoToAccounts: () => void;
}

export const StudioUploadModal: React.FC<StudioUploadModalProps> = ({
  outcome,
  onClose,
  onMarkPublished,
  onGoToAccounts,
}) => {
  const [copiedField, setCopiedField] = useState<'title' | 'desc' | null>(null);
  const [marking, setMarking] = useState(false);

  if (!outcome) return null;

  const fullCaption = `${outcome.description}\n\n${outcome.hashtags}`.trim();

  const copyValue = async (field: 'title' | 'desc', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      /* ignore */
    }
  };

  const handleConfirmPublished = async () => {
    setMarking(true);
    try {
      await onMarkPublished(outcome.postId);
      onClose();
    } finally {
      setMarking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 cf-modal-backdrop flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-cf-modal cf-card rounded-2xl w-full max-w-xl border border-[var(--cf-border-strong)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--cf-border)] bg-black flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(outcome.platform)}`}>
              <PlatformIcon platform={outcome.platform} className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-mono-code font-bold uppercase tracking-wider text-[#3b82f6]">
                Guided Studio Upload • Ready to Drop
              </div>
              <h2 className="font-display text-base font-bold text-[var(--cf-text)] truncate">
                Finish Uploading to {outcome.accountDisplayName} ({outcome.accountHandle})
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface-hover)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Honest Explanation */}
          <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-[#3b82f6] shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--cf-text-2)] leading-relaxed space-y-1">
              <p>
                <strong className="text-[var(--cf-text)]">Your video is NOT posted yet.</strong> Because this channel uses{' '}
                <strong>Studio Sign-In</strong> (zero API keys), Cliforge opened your signed-in Studio upload screen and highlighted your rendered MP4 file.
              </p>
              <p className="text-[var(--cf-text-muted)]">
                Drag the highlighted MP4 into the Studio upload box, paste your copied details below, and click{' '}
                <strong className="text-[var(--cf-text)]">Mark as Published</strong> once it finishes uploading.
              </p>
            </div>
          </div>

          {/* 3 Quick Action Steps */}
          <div className="space-y-3">
            {/* Step 1: MP4 File */}
            <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-mono-code uppercase tracking-wider text-[var(--cf-text-muted)]">
                  Step 1 • Rendered Vertical Video File
                </div>
                <div className="text-xs font-mono-code text-[var(--cf-text)] truncate mt-0.5">
                  {outcome.videoPath}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void window.cliforge.shell.openPath(outcome.videoPath)}
                className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Reveal MP4</span>
              </button>
            </div>

            {/* Step 2: Copy Title */}
            <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-mono-code uppercase tracking-wider text-[var(--cf-text-muted)]">
                  Step 2 • Video Title
                </div>
                <div className="text-xs font-semibold text-[var(--cf-text)] truncate mt-0.5">
                  {outcome.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyValue('title', outcome.title)}
                className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedField === 'title' ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedField === 'title' ? 'Copied' : 'Copy Title'}</span>
              </button>
            </div>

            {/* Step 3: Copy Description & Hashtags */}
            <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3.5 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-mono-code uppercase tracking-wider text-[var(--cf-text-muted)]">
                  Step 3 • Description & Hashtags (Already Copied to Clipboard)
                </div>
                <p className="text-xs text-[var(--cf-text-2)] line-clamp-2 mt-0.5 leading-relaxed">
                  {fullCaption || 'No caption entered'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyValue('desc', fullCaption)}
                className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedField === 'desc' ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedField === 'desc' ? 'Copied' : 'Copy Caption'}</span>
              </button>
            </div>
          </div>

          {/* Upgrade Tip for 100% Free Automatic Uploads */}
          {outcome.platform === 'youtube' && (
            <div className="rounded-xl border border-[#1d4ed8]/60 bg-[#172554]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <KeyRound className="w-4 h-4 text-[#60a5fa] shrink-0" />
                <span className="text-xs text-[var(--cf-text-2)]">
                  Want <strong className="text-[var(--cf-text)]">1-click automatic background uploads</strong> to YouTube? Direct YouTube OAuth is{' '}
                  <strong className="text-[var(--cf-text)]">100% free</strong> (no Postiz subscription needed).
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToAccounts();
                }}
                className="text-xs font-bold text-[#60a5fa] hover:underline shrink-0 cursor-pointer"
              >
                Set Up Free OAuth →
              </button>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--cf-border)]">
            <button
              type="button"
              onClick={() => void window.cliforge.shell.openExternal(outcome.externalPostUrl)}
              className="cf-btn-secondary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Studio in Browser</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="cf-btn-secondary h-10 px-4 rounded-xl text-xs cursor-pointer"
              >
                Keep as Awaiting Upload
              </button>
              <button
                type="button"
                disabled={marking}
                onClick={() => void handleConfirmPublished()}
                className="h-10 px-5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
              >
                {marking ? <Upload className="w-3.5 h-3.5 animate-pulse" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Mark as Published</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
