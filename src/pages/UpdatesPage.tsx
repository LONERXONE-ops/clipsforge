import React, { useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  History,
  Loader2,
  RefreshCw,
  Rocket,
  ShieldCheck,
} from 'lucide-react';
import type { ReleaseAsset, UpdateCheckResult } from '../types/cliforge';
import logoIcon from '../assets/logo-icon.png';
import { InlineErrorCard } from '../components/FeedbackUI';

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
    <div className="animate-cf-page flex flex-col cf-section-gap pb-8 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Updates & Releases</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
            Synced with GitHub Releases (<span className="font-mono-code text-[var(--cf-text-2)]">LONERXONE-ops/clipsforge</span>).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              void window.cliforge.shell.openExternal(
                updateInfo?.repoUrl ? `${updateInfo.repoUrl}/releases` : 'https://github.com/LONERXONE-ops/clipsforge/releases',
              )
            }
            className="cf-btn-secondary px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            GitHub Releases
          </button>
          <button
            onClick={() => void onCheckUpdates()}
            disabled={checking}
            className="cf-btn-primary px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking...' : 'Check for Updates'}
          </button>
        </div>
      </div>

      {updateInfo?.error && (
        <InlineErrorCard
          title="Could not check for updates"
          message={updateInfo.error}
          actionLabel="Retry Check"
          onAction={() => void onCheckUpdates()}
        />
      )}

      {/* Main Status Card */}
      <div className="cf-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <img src={logoIcon} alt="Cliforge" className="w-14 h-14 rounded-2xl shrink-0" />
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-lg font-bold text-[var(--cf-text)]">Cliforge Desktop</h2>
                <span className="font-mono-code text-xs font-bold px-2.5 py-0.5 rounded-md bg-[#172554] text-white">
                  v{updateInfo?.currentVersion ?? '2.0.0'}
                </span>
              </div>

              {updateInfo?.updateAvailable && latest ? (
                <p className="text-xs text-[#2563eb] font-bold mt-1.5">
                  Version {latest.tagName} is available to download and install.
                </p>
              ) : (
                <p className="text-xs text-[#16a34a] font-semibold mt-1.5 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  You are running the latest version of Cliforge.
                </p>
              )}

              <p className="text-[11px] text-[var(--cf-text-muted)] mt-1 font-mono-code">
                {updateInfo?.checkedAt ? `Last checked: ${new Date(updateInfo.checkedAt).toLocaleString()}` : 'Checking...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {downloadedPath ? (
              <button
                onClick={() => void onInstallDownloaded(downloadedPath)}
                className="cf-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                <Rocket className="w-4 h-4" />
                Install & Restart
              </button>
            ) : preferredAsset && updateInfo?.updateAvailable ? (
              <button
                onClick={() => void handleDownload(preferredAsset)}
                disabled={Boolean(downloadingName)}
                className="cf-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                {downloadingName ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Downloading {downloadProgress ?? 0}%
                  </>
                ) : (
                  <>
                    <ArrowDownToLine className="w-4 h-4" />
                    Download {latest?.tagName} ({formatMB(preferredAsset.sizeBytes)})
                  </>
                )}
              </button>
            ) : null}
          </div>
        </div>

        {downloadingName && downloadProgress !== null && (
          <div className="mt-5 space-y-1.5">
            <div className="flex justify-between text-xs font-mono-code text-[var(--cf-text)]">
              <span>Downloading {downloadingName}...</span>
              <span>{downloadProgress}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--cf-surface-2)] overflow-hidden">
              <div
                className="h-full bg-[#1d4ed8] transition-all duration-200"
                style={{ width: `${Math.max(4, downloadProgress)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Latest Release Notes */}
      {latest && (
        <div className="cf-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cf-border)] pb-3">
            <div>
              <span className="text-[10px] font-mono-code uppercase tracking-wider text-[#2563eb] font-bold">
                Latest Public Release
              </span>
              <h3 className="font-display text-lg font-bold text-[var(--cf-text)] mt-0.5">
                {latest.name} ({latest.tagName})
              </h3>
            </div>
            <span className="text-xs font-mono-code text-[var(--cf-text-muted)]">
              {new Date(latest.publishedAt).toLocaleDateString()}
            </span>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--cf-text-2)] leading-relaxed bg-[var(--cf-surface-2)] border border-[var(--cf-border)] rounded-xl p-4">
            {latest.body}
          </pre>

          {latest.assets.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--cf-text)] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#2563eb]" />
                Release Builds
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {latest.assets
                  .filter((a) => a.name.endsWith('.exe'))
                  .map((asset) => (
                    <div
                      key={asset.name}
                      className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--cf-text)] truncate">{asset.name}</div>
                        <div className="text-[11px] font-mono-code text-[var(--cf-text-muted)]">
                          {asset.kind === 'installer' ? 'Windows Setup' : 'Portable App'} • {formatMB(asset.sizeBytes)}
                        </div>
                      </div>
                      <button
                        onClick={() => void handleDownload(asset)}
                        disabled={Boolean(downloadingName)}
                        className="cf-btn-primary px-3 py-1.5 rounded-lg text-xs shrink-0 cursor-pointer"
                      >
                        Download
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Release History */}
      <div className="cf-card rounded-2xl p-5 space-y-3">
        <h3 className="font-display font-bold text-base text-[var(--cf-text)] flex items-center gap-2">
          <History className="w-4 h-4 text-[#2563eb]" />
          Release History
        </h3>

        {!updateInfo || updateInfo.allReleases.length === 0 ? (
          <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 text-xs text-[var(--cf-text-muted)] flex items-center gap-2.5">
            <GitBranch className="w-4 h-4 text-[#2563eb] shrink-0" />
            <span>Published releases from LONERXONE-ops/clipsforge appear here automatically.</span>
          </div>
        ) : (
          <div className="space-y-2">
            {updateInfo.allReleases.map((rel) => (
              <div
                key={rel.tagName}
                className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-xs font-bold text-[#2563eb]">{rel.tagName}</span>
                    <span className="text-xs font-bold text-[var(--cf-text)] truncate">{rel.name}</span>
                  </div>
                  <p className="text-[11px] text-[var(--cf-text-muted)] mt-0.5 line-clamp-1">{rel.body}</p>
                </div>
                <button
                  onClick={() => void window.cliforge.shell.openExternal(rel.htmlUrl)}
                  className="text-xs font-semibold text-[#2563eb] hover:underline shrink-0 flex items-center gap-1 cursor-pointer"
                >
                  Notes <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
