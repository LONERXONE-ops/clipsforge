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
  Sparkles,
} from 'lucide-react';
import type { ReleaseAsset, UpdateCheckResult } from '../types/cliforge';
import logoIcon from '../assets/logo-icon.png';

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
    <div className="space-y-6 pb-8 max-w-4xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Software Updates & Releases</h1>
          <p className="text-xs text-[#9ac7d2] mt-1">
            Connected directly to GitHub Releases (<span className="font-mono-code text-[#64DBE8]">LONERXONE-ops/clipsforge</span>) for 1-click desktop updates.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() =>
              void window.cliforge.shell.openExternal(
                updateInfo?.repoUrl ? `${updateInfo.repoUrl}/releases` : 'https://github.com/LONERXONE-ops/clipsforge/releases',
              )
            }
            className="vixen-btn-sea px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            GitHub Releases
          </button>
          <button
            onClick={() => void onCheckUpdates()}
            disabled={checking}
            className="vixen-btn-primary px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking...' : 'Check for Updates'}
          </button>
        </div>
      </div>

      {/* Main Update Status Card */}
      <div className="vixen-card rounded-2xl p-6 relative overflow-hidden">
        <div
          className="absolute -right-24 -top-24 w-72 h-72 rounded-full blur-3xl opacity-20 pointer-events-none"
          style={{ background: 'radial-gradient(circle, #64DBE8, #FF6D04)' }}
        />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <img
              src={logoIcon}
              alt="Cliforge Logo"
              className="w-16 h-16 rounded-2xl shadow-2xl border border-[#64DBE8]/30 shrink-0"
            />
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-xl font-bold text-white">Cliforge Desktop</h2>
                <span className="font-mono-code text-xs px-2.5 py-0.5 rounded-full bg-[#64DBE8]/15 border border-[#64DBE8]/35 text-[#64DBE8]">
                  v{updateInfo?.currentVersion ?? '1.1.0'}
                </span>
              </div>

              {updateInfo?.error ? (
                <p className="text-xs text-amber-300 mt-1.5">{updateInfo.error}</p>
              ) : updateInfo?.updateAvailable && latest ? (
                <p className="text-xs text-[#FF6D04] font-semibold mt-1.5 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  New version {latest.tagName} is available to download and install!
                </p>
              ) : (
                <p className="text-xs text-emerald-400 mt-1.5 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  You are running the latest release of Cliforge.
                </p>
              )}

              <p className="text-[11px] text-[#7ea7b3] mt-1 font-mono-code">
                {updateInfo?.checkedAt
                  ? `Last checked: ${new Date(updateInfo.checkedAt).toLocaleString()}`
                  : 'Checking GitHub Releases...'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {downloadedPath ? (
              <button
                onClick={() => void onInstallDownloaded(downloadedPath)}
                className="vixen-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                <Rocket className="w-4 h-4" />
                Install & Restart Cliforge
              </button>
            ) : preferredAsset && updateInfo?.updateAvailable ? (
              <button
                onClick={() => void handleDownload(preferredAsset)}
                disabled={Boolean(downloadingName)}
                className="vixen-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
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

        {/* Live Download Progress Bar */}
        {downloadingName && downloadProgress !== null && (
          <div className="mt-5 space-y-1.5">
            <div className="flex justify-between text-xs font-mono-code text-[#64DBE8]">
              <span>Downloading {downloadingName}...</span>
              <span>{downloadProgress}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${Math.max(4, downloadProgress)}%`,
                  background: 'linear-gradient(90deg, #64DBE8, #FF6D04)',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Latest Release Notes & Downloadable Assets */}
      {latest && (
        <div className="vixen-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#64DBE8]/15 pb-3">
            <div>
              <span className="text-[10px] font-mono-code uppercase tracking-wider text-[#FF6D04] font-semibold">
                Latest Public Release
              </span>
              <h3 className="font-display text-lg font-bold text-white mt-0.5">
                {latest.name} ({latest.tagName})
              </h3>
            </div>
            <span className="text-xs font-mono-code text-[#7ea7b3]">
              Published {new Date(latest.publishedAt).toLocaleDateString()}
            </span>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs text-[#d6edf2] leading-relaxed bg-[#04141E]/70 border border-[#64DBE8]/15 rounded-xl p-4">
            {latest.body}
          </pre>

          {latest.assets.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#64DBE8] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Release Builds (Verified GitHub Artifacts)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {latest.assets
                  .filter((a) => a.name.endsWith('.exe'))
                  .map((asset) => (
                    <div
                      key={asset.name}
                      className="rounded-xl bg-[#04141E]/75 border border-[#64DBE8]/15 px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{asset.name}</div>
                        <div className="text-[11px] font-mono-code text-[#7ea7b3]">
                          {asset.kind === 'installer' ? 'Windows Setup Installer' : 'Portable Single-File App'} • {formatMB(asset.sizeBytes)}
                        </div>
                      </div>
                      <button
                        onClick={() => void handleDownload(asset)}
                        disabled={Boolean(downloadingName)}
                        className="vixen-btn-sea px-3 py-1.5 rounded-lg text-xs shrink-0 cursor-pointer"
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
      <div className="vixen-card rounded-2xl p-5 space-y-3">
        <h3 className="font-display font-semibold text-base text-white flex items-center gap-2">
          <History className="w-4 h-4 text-[#64DBE8]" />
          Release History
        </h3>

        {!updateInfo || updateInfo.allReleases.length === 0 ? (
          <div className="rounded-xl bg-[#04141E]/60 border border-[#64DBE8]/12 p-4 text-xs text-[#9ac7d2] flex items-center gap-2.5">
            <GitBranch className="w-4 h-4 text-[#FF6D04] shrink-0" />
            <span>
              Published releases from <span className="font-mono-code text-[#64DBE8]">LONERXONE-ops/clipsforge</span> appear here automatically as each build ships.
            </span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {updateInfo.allReleases.map((rel) => (
              <div
                key={rel.tagName}
                className="rounded-xl bg-[#04141E]/65 border border-[#64DBE8]/12 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-xs font-bold text-[#64DBE8]">{rel.tagName}</span>
                    <span className="text-xs font-semibold text-white truncate">{rel.name}</span>
                  </div>
                  <p className="text-[11px] text-[#7ea7b3] mt-0.5 line-clamp-1">{rel.body}</p>
                </div>
                <button
                  onClick={() => void window.cliforge.shell.openExternal(rel.htmlUrl)}
                  className="text-xs text-[#FF6D04] hover:underline shrink-0 flex items-center gap-1 cursor-pointer"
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
