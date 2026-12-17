import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ExternalLink,
  GitBranch,
  History,
  Info,
  Loader2,
  RefreshCw,
  Rocket,
  ShieldCheck,
} from 'lucide-react';
import type { ReleaseAsset, UpdateCheckResult } from '../types/cliforge';
import logoIcon from '../assets/logo-icon.png';
import { InlineErrorCard } from '../components/FeedbackUI';
import { StatusBadge } from '../components/SelectDropdown';

interface UpdatesPageProps {
  updateInfo: UpdateCheckResult | null;
  checking: boolean;
  downloadProgress: number | null;
  onCheckUpdates: () => Promise<void>;
  onDownloadAsset: (asset: ReleaseAsset) => Promise<string | null>;
  onInstallDownloaded: (filePath: string) => Promise<void>;
}

function formatMB(bytes: number): string {
  if (!bytes) return '—';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UpdatesPage: React.FC<UpdatesPageProps> = ({
  updateInfo,
  checking,
  downloadProgress,
  onCheckUpdates,
  onDownloadAsset,
  onInstallDownloaded,
}) => {
  const [downloadedPath, setDownloadedPath] = useState<string | null>(null);
  const [downloadingName, setDownloadingName] = useState<string | null>(null);

  const latest = updateInfo?.latestRelease ?? null;
  const preferredAsset =
    latest?.assets.find((a) => a.kind === 'installer') ??
    latest?.assets.find((a) => a.kind === 'portable') ??
    null;

  const handleDownload = async (asset: ReleaseAsset) => {
    setDownloadingName(asset.name);
    setDownloadedPath(null);
    try {
      const saved = await onDownloadAsset(asset);
      if (saved) setDownloadedPath(saved);
    } finally {
      setDownloadingName(null);
    }
  };

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Updates & Releases</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-1">
            Connected to GitHub Releases (<span className="font-mono-code text-[var(--cf-text-2)]">LONERXONE-ops/clipsforge</span>).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() =>
              void window.cliforge.shell.openExternal(
                updateInfo?.repoUrl ? `${updateInfo.repoUrl}/releases` : 'https://github.com/LONERXONE-ops/clipsforge/releases',
              )
            }
            className="cf-btn-secondary h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>GitHub Releases</span>
          </button>
          <button
            onClick={() => void onCheckUpdates()}
            disabled={checking}
            className="cf-btn-primary h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking...' : 'Check for Updates'}</span>
          </button>
        </div>
      </div>

      {updateInfo?.error && (
        <InlineErrorCard
          title="Could not reach GitHub Releases"
          message={updateInfo.error}
          actionLabel="Retry"
          onAction={() => void onCheckUpdates()}
        />
      )}

      {/* Version Status Card */}
      <div className="cf-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <img src={logoIcon} alt="Cliforge" className="w-14 h-14 rounded-2xl shrink-0" />
            <div>
              <div className="flex items-center gap-3">
                <h2 className="font-display text-lg font-bold text-[var(--cf-text)]">Cliforge Desktop</h2>
                <span className="font-mono-code text-xs font-bold px-2.5 py-0.5 rounded-md bg-[#172554] text-white">
                  v{updateInfo?.currentVersion ?? '2.1.0'}
                </span>
              </div>

              <div className="mt-2">
                {updateInfo?.updateAvailable && latest ? (
                  <StatusBadge label={`Update ${latest.tagName} Available`} tone="royal" pulse />
                ) : (
                  <StatusBadge label="Up to Date" tone="success" />
                )}
              </div>

              <p className="text-[11px] text-[var(--cf-text-muted)] mt-2 font-mono-code">
                {updateInfo?.checkedAt ? `Last checked: ${new Date(updateInfo.checkedAt).toLocaleString()}` : 'Checking...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {downloadedPath ? (
              <button
                onClick={() => void onInstallDownloaded(downloadedPath)}
                className="cf-btn-primary h-10 px-5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                <Rocket className="w-4 h-4 shrink-0" />
                <span>Install & Restart</span>
              </button>
            ) : preferredAsset && updateInfo?.updateAvailable ? (
              <button
                onClick={() => void handleDownload(preferredAsset)}
                disabled={Boolean(downloadingName)}
                className="cf-btn-primary h-10 px-5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                {downloadingName ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Downloading {downloadProgress ?? 0}%</span>
                  </>
                ) : (
                  <>
                    <ArrowDownToLine className="w-4 h-4 shrink-0" />
                    <span>Download {latest?.tagName} ({formatMB(preferredAsset.sizeBytes)})</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        </div>

        {downloadingName && downloadProgress !== null && (
          <div className="mt-6 space-y-2">
            <div className="flex justify-between text-xs font-mono-code text-[var(--cf-text)]">
              <span>Downloading {downloadingName}...</span>
              <span>{downloadProgress}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--cf-surface-2)] overflow-hidden">
              <div
                className="h-full cf-progress-active transition-all duration-200"
                style={{ width: `${Math.max(4, downloadProgress)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Latest Release Notes & Explained Build Downloads */}
      {latest && (
        <div className="cf-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cf-border)] pb-4">
            <div>
              <span className="text-[11px] font-mono-code uppercase tracking-wider text-[#2563eb] font-bold">
                Latest Public Release
              </span>
              <h3 className="font-display text-lg font-bold text-[var(--cf-text)] mt-0.5">
                {latest.name} ({latest.tagName})
              </h3>
            </div>
            <span className="text-xs font-mono-code text-[var(--cf-text-muted)]">
              Published {new Date(latest.publishedAt).toLocaleDateString()}
            </span>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--cf-text-2)] leading-relaxed bg-[var(--cf-surface-2)] border border-[var(--cf-border)] rounded-xl p-5">
            {latest.body}
          </pre>

          {latest.assets.filter((a) => a.name.endsWith('.exe')).length > 0 && (
            <div className="space-y-3.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[var(--cf-text)] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#2563eb] shrink-0" />
                  <span>Choose Your Windows Build</span>
                </div>
                <span className="text-[11px] text-[var(--cf-text-muted)] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Setup installs shortcuts • Portable runs anywhere without installing</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {latest.assets
                  .filter((a) => a.name.endsWith('.exe'))
                  .map((asset) => {
                    const isSetup = asset.kind === 'installer';
                    const isCurrent = !updateInfo?.updateAvailable;
                    return (
                      <div
                        key={asset.name}
                        className="rounded-2xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-5 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[var(--cf-text)] truncate">{asset.name}</span>
                            <StatusBadge
                              label={isSetup ? 'Recommended' : 'No Install'}
                              tone={isSetup ? 'royal' : 'neutral'}
                            />
                          </div>
                          <p className="text-[11px] text-[var(--cf-text-muted)] mt-2 leading-relaxed">
                            {isSetup
                              ? 'Standard Windows Installer — creates Desktop & Start Menu shortcuts and cleanly upgrades existing installs.'
                              : 'Standalone Portable App — double-click to run immediately or share with friends without installing.'}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--cf-border)]">
                          <span className="text-[11px] font-mono-code text-[var(--cf-text-muted)]">
                            {formatMB(asset.sizeBytes)}
                          </span>
                          <button
                            onClick={() => void handleDownload(asset)}
                            disabled={Boolean(downloadingName)}
                            className={`${isCurrent ? 'cf-btn-secondary' : 'cf-btn-primary'} h-8 px-4 rounded-lg text-xs cursor-pointer`}
                          >
                            {isCurrent ? 'Re-Download' : 'Download'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Release History */}
      <div className="cf-card rounded-2xl p-6 space-y-4">
        <h3 className="font-display font-bold text-base text-[var(--cf-text)] flex items-center gap-2">
          <History className="w-4 h-4 text-[#2563eb] shrink-0" />
          <span>Release History</span>
        </h3>

        {!updateInfo || updateInfo.allReleases.length === 0 ? (
          <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-5 text-xs text-[var(--cf-text-muted)] flex items-center gap-3">
            <GitBranch className="w-4 h-4 text-[#2563eb] shrink-0" />
            <span>Published releases from LONERXONE-ops/clipsforge appear here automatically.</span>
          </div>
        ) : (
          <div className="divide-y divide-[var(--cf-border)]">
            {updateInfo.allReleases.map((rel) => (
              <div key={rel.tagName} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-code text-xs font-bold text-[#2563eb]">{rel.tagName}</span>
                    <span className="text-xs font-bold text-[var(--cf-text)] truncate">{rel.name}</span>
                  </div>
                  <p className="text-xs text-[var(--cf-text-muted)] mt-1 line-clamp-1">{rel.body}</p>
                </div>
                <button
                  onClick={() => void window.cliforge.shell.openExternal(rel.htmlUrl)}
                  className="text-xs font-semibold text-[#2563eb] hover:underline shrink-0 flex items-center gap-1 cursor-pointer"
                >
                  <span>Release Notes</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
