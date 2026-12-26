import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sidebar, type NavTab } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { BottomDock } from './components/BottomDock';
import { CommandPalette } from './components/CommandPalette';
import { ToastStack, type ToastItem } from './components/FeedbackUI';
import { StudioUploadModal } from './components/StudioUploadModal';
import { Dashboard } from './pages/Dashboard';
import { IngestWatchlist } from './pages/IngestWatchlist';
import { ClipStudio } from './pages/ClipStudio';
import { SchedulerCalendar } from './pages/SchedulerCalendar';
import { AccountsHub } from './pages/AccountsHub';
import { AnalyticsMonitor } from './pages/AnalyticsMonitor';
import { UpdatesPage } from './pages/UpdatesPage';
import { SettingsPage, type SettingsSection } from './pages/SettingsPage';
import { cleanErrorMessage } from './utils/errors';
import type {
  AnalyticsOverview,
  AppSettings,
  BinaryStatus,
  ClipItem,
  PipelineEvent,
  PublishOutcome,
  ReleaseAsset,
  ScheduledPost,
  SocialAccount,
  SourceVideo,
  UpdateCheckResult,
  WatchlistChannel,
} from './types/cliforge';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [sources, setSources] = useState<SourceVideo[]>([]);
  const [clips, setClips] = useState<ClipItem[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistChannel[]>([]);
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [posts, setPosts] = useState<ScheduledPost[]>([]);
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [binaries, setBinaries] = useState<BinaryStatus | null>(null);
  const [logs, setLogs] = useState<PipelineEvent[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [installingYtDlp, setInstallingYtDlp] = useState(false);
  const [checkingYtDlpUpdate, setCheckingYtDlpUpdate] = useState(false);
  const [installingDeno, setInstallingDeno] = useState(false);
  const [binaryDownloadProgress, setBinaryDownloadProgress] = useState<{ id: string; pct: number; message: string } | null>(null);
  const [binaryError, setBinaryError] = useState<string | null>(null);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSection | null>(null);
  const [analyticsTick, setAnalyticsTick] = useState(0);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateDownloadPct, setUpdateDownloadPct] = useState<number | null>(null);
  const [updateDownloadingName, setUpdateDownloadingName] = useState<string | null>(null);
  const [updateDownloadedPath, setUpdateDownloadedPath] = useState<string | null>(null);
  const [studioHandoff, setStudioHandoff] = useState<PublishOutcome | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [studioClipDeepLink, setStudioClipDeepLink] = useState<string | null>(null);
  const [manualCutSourceId, setManualCutSourceId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const topBarUrlInputRef = useRef<HTMLInputElement | null>(null);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      title: string,
      opts?: {
        detail?: string;
        tone?: ToastItem['tone'];
        actionLabel?: string;
        onAction?: () => void;
      },
    ) => {
      const id = Date.now() + Math.random();
      const tone = opts?.tone ?? 'info';
      setToasts((prev) => [
        ...prev.slice(-2),
        {
          id,
          title,
          detail: opts?.detail,
          tone,
          actionLabel: opts?.actionLabel,
          onAction: opts?.onAction,
        },
      ]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, tone === 'error' ? 7000 : 4500);
    },
    [],
  );

  const refreshAll = useCallback(async () => {
    const [srcList, clipList, watchList, accList, postList, ov, st, bin] = await Promise.all([
      window.cliforge.sources.list(),
      window.cliforge.clips.list(),
      window.cliforge.watchlist.list(),
      window.cliforge.accounts.list(),
      window.cliforge.schedule.list(),
      window.cliforge.analytics.overview(undefined, 14),
      window.cliforge.settings.get(),
      window.cliforge.binaries.status(),
    ]);
    setSources(srcList);
    setClips(clipList);
    setWatchlist(watchList);
    setAccounts(accList);
    setPosts(postList);
    setOverview(ov);
    setSettings(st);
    setBinaries(bin);
    setAnalyticsTick((n) => n + 1);
  }, []);

  const handleCheckUpdates = useCallback(
    async (silent = false) => {
      setCheckingUpdates(true);
      try {
        const res = await window.cliforge.updates.check();
        setUpdateInfo(res);
        if (!silent) {
          if (res.error) {
            pushToast('Update check failed', { detail: cleanErrorMessage(res.error), tone: 'error' });
          } else if (res.updateAvailable && res.latestRelease) {
            pushToast(`Cliforge ${res.latestRelease.tagName} is available`, {
              detail: 'Open Updates to download and install the new release.',
              tone: 'success',
              actionLabel: 'Open Updates',
              onAction: () => setActiveTab('updates'),
            });
          } else {
            pushToast(`You're up to date (v${res.currentVersion})`, { tone: 'success' });
          }
        }
      } finally {
        setCheckingUpdates(false);
      }
    },
    [pushToast],
  );

  useEffect(() => {
    void refreshAll();
    void handleCheckUpdates(true);
    const unsub = window.cliforge.onEvent((ev) => {
      if (ev.type === 'log') {
        setLogs((prev) => [ev, ...prev].slice(0, 60));
      }
      if (ev.type === 'update_download' && typeof ev.progress === 'number') {
        setUpdateDownloadPct(ev.progress);
      }
      if (ev.type === 'binary_download' && typeof ev.progress === 'number') {
        setBinaryDownloadProgress({
          id: ev.id || 'ytdlp',
          pct: ev.progress,
          message: ev.message || `Downloading... ${ev.progress}%`,
        });
      }
      if (ev.type === 'source_update') {
        void window.cliforge.sources.list().then(setSources);
      }
      if (ev.type === 'clip_update') {
        void window.cliforge.clips.list().then(setClips);
      }
      if (ev.type === 'post_update') {
        void window.cliforge.schedule.list().then(setPosts);
      }
      if (ev.type === 'analytics_update') {
        void Promise.all([
          window.cliforge.accounts.list(),
          window.cliforge.analytics.overview(undefined, 14),
        ]).then(([a, o]) => {
          setAccounts(a);
          setOverview(o);
          setAnalyticsTick((n) => n + 1);
        });
      }
    });
    return unsub;
  }, [refreshAll, handleCheckUpdates]);

  useEffect(() => {
    if (!settings) return;
    document.documentElement.setAttribute('data-theme', settings.themeMode);
    document.documentElement.setAttribute('data-density', settings.layoutDensity);
    document.documentElement.setAttribute('data-motion', settings.reducedMotion ? 'reduced' : 'normal');
  }, [settings]);

  const handleSaveSettings = useCallback(
    async (patch: Partial<AppSettings>, showToast = false) => {
      const st = await window.cliforge.settings.save(patch);
      setSettings(st);
      if (showToast) pushToast('Settings saved', { tone: 'success' });
    },
    [pushToast],
  );

  // Global keyboard shortcuts: Ctrl+K (Command Palette), Ctrl+B (Toggle Side Dock), Ctrl+L (Focus URL), Ctrl+1..8 (Tabs)
  useEffect(() => {
    const tabMap: NavTab[] = ['dashboard', 'ingest', 'studio', 'calendar', 'accounts', 'analytics', 'updates', 'settings'];
    const onGlobalKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if (key === 'b') {
        e.preventDefault();
        void handleSaveSettings({
          sidebarMode: settings?.sidebarMode === 'rail' ? 'expanded' : 'rail',
        });
      } else if (key === 'l') {
        e.preventDefault();
        topBarUrlInputRef.current?.focus();
        topBarUrlInputRef.current?.select();
      } else if (key >= '1' && key <= '8') {
        e.preventDefault();
        const target = tabMap[Number(key) - 1];
        if (target) setActiveTab(target);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [handleSaveSettings, settings?.sidebarMode]);

  const handleOpenClipDeepLink = useCallback((clipId: string) => {
    setStudioClipDeepLink(clipId);
    setActiveTab('studio');
  }, []);

  const handleOpenManualCutForSource = useCallback((sourceId: string) => {
    setManualCutSourceId(sourceId);
    setActiveTab('studio');
  }, []);

  const handleRefreshSingleAccount = useCallback(
    async (id: string) => {
      try {
        const updated = await window.cliforge.accounts.refreshProfile(id);
        await refreshAll();
        pushToast(`Refreshed ${updated.displayName}`, {
          detail: `${updated.handle} • Profile picture & stats synced.`,
          tone: 'success',
        });
      } catch (err) {
        await refreshAll();
        const detail = cleanErrorMessage(err);
        const isExpired = /expired|revoked|invalid_grant|reconnect/i.test(detail);
        const acc = accounts.find((a) => a.id === id);
        pushToast(isExpired ? 'Account sign-in expired' : 'Profile refresh failed', {
          detail,
          tone: 'error',
          actionLabel: isExpired && acc && acc.platform !== 'postiz' ? 'Reconnect Now' : undefined,
          onAction:
            isExpired && acc && acc.platform !== 'postiz'
              ? () => {
                  const pf = acc.platform as 'youtube' | 'tiktok' | 'x';
                  void window.cliforge.accounts
                    .connectOAuth(pf)
                    .then(async (reconnected) => {
                      await refreshAll();
                      pushToast(`Reconnected ${reconnected.displayName}`, {
                        detail: `${reconnected.handle} is signed in and synced.`,
                        tone: 'success',
                      });
                    })
                    .catch((reErr) => {
                      pushToast('Reconnect failed', { detail: cleanErrorMessage(reErr), tone: 'error' });
                    });
                }
              : undefined,
        });
      }
    },
    [refreshAll, pushToast, accounts],
  );

  const handleIngestUrl = async (params: Parameters<typeof window.cliforge.sources.ingestUrl>[0]) => {
    try {
      await window.cliforge.sources.ingestUrl(params);
      setSources(await window.cliforge.sources.list());
      pushToast('Video ingest started', {
        detail: 'Downloading via yt-dlp and scanning for viral hooks.',
        tone: 'success',
      });
      setActiveTab('ingest');
    } catch (err) {
      pushToast('Could not ingest URL', { detail: cleanErrorMessage(err), tone: 'error' });
    }
  };

  const handlePickLocalVideo = async (autoMode = false) => {
    const file = await window.cliforge.dialog.pickVideo();
    if (!file) return;
    try {
      await window.cliforge.sources.ingestLocal(file, autoMode);
      setSources(await window.cliforge.sources.list());
      pushToast('Local MP4 imported', { detail: 'Scanning video for viral moments...', tone: 'success' });
      setActiveTab('ingest');
    } catch (err) {
      pushToast('Import failed', { detail: cleanErrorMessage(err), tone: 'error' });
    }
  };

  const handleSyncAnalytics = async () => {
    setSyncing(true);
    try {
      const res = await window.cliforge.analytics.syncAll();
      await refreshAll();
      const details: string[] = [];
      if (res.verifiedPosts > 0) details.push(`${res.verifiedPosts} live post(s) verified`);
      if (res.prunedStaleVideos > 0) details.push(`removed ${res.prunedStaleVideos} deleted video(s) from cache`);
      if (res.reconciledPosts > 0) details.push(`flagged ${res.reconciledPosts} unverified history record(s)`);
      if (res.errors.length > 0) {
        const firstErr = cleanErrorMessage(res.errors[0]);
        const isExpired = /expired|revoked|invalid_grant|reconnect/i.test(firstErr);
        pushToast(isExpired ? 'Account sign-in expired' : `Synced ${res.synced} account(s) with notices`, {
          detail: firstErr,
          tone: isExpired ? 'error' : 'info',
          actionLabel: isExpired ? 'Open Accounts' : undefined,
          onAction: isExpired ? () => setActiveTab('accounts') : undefined,
        });
      } else {
        pushToast(`Synced ${res.synced} social account(s)`, {
          detail: details.length > 0 ? details.join(' • ') : 'All live metrics & history are up to date.',
          tone: 'success',
        });
      }
    } catch (err) {
      pushToast('Sync failed', { detail: cleanErrorMessage(err), tone: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenBinaries = useCallback(() => {
    setSettingsInitialSection('binaries');
    setActiveTab('settings');
  }, []);

  const handleInstallYtDlp = async (force = false) => {
    setInstallingYtDlp(true);
    setBinaryError(null);
    setBinaryDownloadProgress({ id: 'ytdlp', pct: 0, message: 'Checking latest yt-dlp version on GitHub...' });
    try {
      const result = await window.cliforge.binaries.installYtDlp(force);
      setBinaries(result.status);
      if (result.outcome === 'already_latest') {
        pushToast(`yt-dlp is already up to date (${result.currentVersion || ''})`, {
          detail: 'No download needed — you already have the latest yt-dlp release installed.',
          tone: 'success',
        });
      } else if (result.outcome === 'updated') {
        pushToast(`Updated yt-dlp to ${result.currentVersion || ''}`, {
          detail: result.previousVersion
            ? `Upgraded from ${result.previousVersion} → ${result.currentVersion}`
            : result.status.ytDlpPath,
          tone: 'success',
        });
      } else {
        pushToast(`yt-dlp ${result.currentVersion || ''} installed & ready`, {
          detail: result.status.ytDlpPath,
          tone: 'success',
        });
      }
    } catch (err) {
      const msg = cleanErrorMessage(err);
      setBinaryError(msg);
      pushToast('yt-dlp install failed', { detail: msg, tone: 'error' });
    } finally {
      setInstallingYtDlp(false);
      setBinaryDownloadProgress(null);
    }
  };

  const handleCheckYtDlpUpdate = async () => {
    setCheckingYtDlpUpdate(true);
    setBinaryError(null);
    try {
      const fresh = await window.cliforge.binaries.checkYtDlpUpdate();
      setBinaries(fresh);
      if (!fresh.ytDlpLatestVersion) {
        pushToast('Could not reach GitHub to check yt-dlp version', {
          detail: 'Your installed yt-dlp is verified and ready locally.',
          tone: 'info',
        });
      } else if (fresh.ytDlpUpdateAvailable) {
        pushToast(`yt-dlp ${fresh.ytDlpLatestVersion} is available`, {
          detail: `Installed: ${fresh.ytDlpVersion} — click Update yt-dlp to upgrade.`,
          tone: 'info',
        });
      } else {
        pushToast(`yt-dlp is up to date (${fresh.ytDlpVersion || fresh.ytDlpLatestVersion})`, {
          detail: 'No newer yt-dlp release is available on GitHub.',
          tone: 'success',
        });
      }
    } catch (err) {
      pushToast('Update check failed', { detail: cleanErrorMessage(err), tone: 'error' });
    } finally {
      setCheckingYtDlpUpdate(false);
    }
  };

  const handleInstallDeno = async () => {
    setInstallingDeno(true);
    setBinaryError(null);
    setBinaryDownloadProgress({ id: 'deno', pct: 0, message: 'Downloading Deno JS runtime...' });
    try {
      const status = await window.cliforge.binaries.installDeno();
      setBinaries(status);
      pushToast(`Deno JS runtime ${status.jsRuntimeVersion || ''} installed`, {
        detail: 'YouTube format extraction now runs with full JavaScript runtime support.',
        tone: 'success',
      });
    } catch (err) {
      const msg = cleanErrorMessage(err);
      setBinaryError(msg);
      pushToast('Deno install failed', { detail: msg, tone: 'error' });
    } finally {
      setInstallingDeno(false);
      setBinaryDownloadProgress(null);
    }
  };

  const handleLocateYtDlp = async () => {
    setBinaryError(null);
    try {
      const status = await window.cliforge.binaries.locateYtDlp();
      if (status) {
        setBinaries(status);
        pushToast(`Imported yt-dlp ${status.ytDlpVersion || ''}`, { tone: 'success' });
      }
    } catch (err) {
      const msg = cleanErrorMessage(err);
      setBinaryError(msg);
      pushToast('Could not import yt-dlp.exe', { detail: msg, tone: 'error' });
    }
  };

  const handleImportClipsToLibrary = async () => {
    const files = await window.cliforge.dialog.pickVideos();
    if (!files || files.length === 0) return;
    try {
      const added = await window.cliforge.clips.importFiles(files);
      await refreshAll();
      pushToast(`Imported ${added.length} clip(s) into Clip Library`, {
        detail: 'Switch between clips in Studio or Library Grid to preview, trim, or schedule.',
        tone: 'success',
      });
    } catch (err) {
      pushToast('Clip import failed', { detail: cleanErrorMessage(err), tone: 'error' });
    }
  };

  const activeJobsCount = sources.filter((s) => s.status === 'downloading' || s.status === 'analyzing').length;
  const scheduledCount = posts.filter((p) => p.status === 'scheduled').length;

  return (
    /* Outer Pure Solid Black Bezel (Arc / Learnify Architectural Shell) */
    <div className="h-screen w-screen flex bg-black overflow-hidden">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        onOpenBinaries={handleOpenBinaries}
        sidebarMode={settings?.sidebarMode ?? 'expanded'}
        onToggleSidebarMode={() =>
          void handleSaveSettings({
            sidebarMode: settings?.sidebarMode === 'rail' ? 'expanded' : 'rail',
          })
        }
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        counts={{
          activeJobs: activeJobsCount,
          clipsReady: clips.length,
          scheduled: scheduledCount,
          accounts: accounts.length,
        }}
        binaries={binaries}
        binaryDownloadPct={binaryDownloadProgress?.pct ?? null}
        updateAvailable={Boolean(updateInfo?.updateAvailable)}
        currentVersion={updateInfo?.currentVersion ?? '2.9.1'}
      />

      {/* Inset Rounded Solid Main Canvas */}
      <div className="flex-1 min-w-0 h-full py-2 pr-2 pl-0 flex">
        <div className="flex-1 min-w-0 h-full rounded-2xl border border-[var(--cf-border)] bg-[var(--cf-canvas)] flex flex-col overflow-hidden">
          <TopBar
            onQuickIngest={(url, autoMode) => handleIngestUrl({ url, autoMode })}
            onSyncAnalytics={handleSyncAnalytics}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            urlInputRef={topBarUrlInputRef}
            syncing={syncing}
          />

          <main className="flex-1 overflow-y-auto min-h-0">
            {activeTab === 'dashboard' && (
              <Dashboard
                sources={sources}
                clips={clips}
                posts={posts}
                accounts={accounts}
                overview={overview}
                logs={logs}
                binaries={binaries}
                onNavigate={setActiveTab}
                onOpenClip={handleOpenClipDeepLink}
                onPickLocalVideo={() => handlePickLocalVideo(false)}
                onInstallYtDlp={handleInstallYtDlp}
                installingYtDlp={installingYtDlp}
              />
            )}

            {activeTab === 'ingest' && (
              <IngestWatchlist
                sources={sources}
                clips={clips}
                watchlist={watchlist}
                accounts={accounts}
                autopilotEnabled={settings?.autopilotEnabled ?? true}
                autopilotMinViralScore={settings?.autopilotMinViralScore ?? 65}
                onToggleAutopilot={() =>
                  handleSaveSettings({ autopilotEnabled: !(settings?.autopilotEnabled ?? true) }, false)
                }
                onIngestUrl={handleIngestUrl}
                onPickLocalVideo={handlePickLocalVideo}
                onReanalyzeSource={async (id) => {
                  try {
                    await window.cliforge.sources.reanalyze(id);
                    await refreshAll();
                    pushToast('Re-analyzed video for clips', { tone: 'success' });
                  } catch (err) {
                    pushToast('Re-analysis failed', { detail: cleanErrorMessage(err), tone: 'error' });
                  }
                }}
                onRetrySource={async (id) => {
                  try {
                    await window.cliforge.sources.retry(id);
                    setSources(await window.cliforge.sources.list());
                    pushToast('Retrying video download', {
                      detail: 'Finding video & streaming cleanly via yt-dlp.',
                      tone: 'info',
                    });
                  } catch (err) {
                    pushToast('Retry failed', { detail: cleanErrorMessage(err), tone: 'error' });
                  }
                }}
                onCancelSource={async (id) => {
                  await window.cliforge.sources.cancel(id);
                  setSources(await window.cliforge.sources.list());
                  pushToast('Download cancelled', { tone: 'info' });
                }}
                onDeleteSource={async (id) => {
                  await window.cliforge.sources.delete(id);
                  await refreshAll();
                  pushToast('Deleted source & local media folder', { tone: 'info' });
                }}
                onCreateManualCutForSource={handleOpenManualCutForSource}
                onOpenClipInStudio={handleOpenClipDeepLink}
                onCreateWatchlist={async (input) => {
                  await window.cliforge.watchlist.create(input);
                  setWatchlist(await window.cliforge.watchlist.list());
                  pushToast(`Added ${input.name} to Autopilot Watchlist`, { tone: 'success' });
                }}
                onUpdateWatchlist={async (id, patch) => {
                  await window.cliforge.watchlist.update(id, patch);
                  setWatchlist(await window.cliforge.watchlist.list());
                  pushToast('Watchlist rule updated', { tone: 'success' });
                }}
                onToggleWatchlist={async (id, enabled) => {
                  await window.cliforge.watchlist.update(id, { enabled });
                  setWatchlist(await window.cliforge.watchlist.list());
                }}
                onCheckWatchlistNow={async (id) => {
                  try {
                    const res = await window.cliforge.watchlist.checkNow(id);
                    await refreshAll();
                    pushToast(
                      res.foundNew ? `Found new upload: ${res.videoTitle}` : 'Channel checked — no new uploads',
                      { tone: res.foundNew ? 'success' : 'info' },
                    );
                  } catch (err) {
                    pushToast('Watchlist check failed', { detail: cleanErrorMessage(err), tone: 'error' });
                  }
                }}
                onCheckAllWatchlist={async () => {
                  try {
                    const res = await window.cliforge.watchlist.checkAll();
                    await refreshAll();
                    pushToast(
                      res.foundNew > 0
                        ? `Autopilot found ${res.foundNew} new upload(s)`
                        : `Checked ${res.checked} watchlist channel(s) — all caught up`,
                      {
                        detail: res.errors.length > 0 ? res.errors[0] : undefined,
                        tone: res.foundNew > 0 ? 'success' : 'info',
                      },
                    );
                  } catch (err) {
                    pushToast('Watchlist scan failed', { detail: cleanErrorMessage(err), tone: 'error' });
                  }
                }}
                onDeleteWatchlist={async (id) => {
                  await window.cliforge.watchlist.delete(id);
                  setWatchlist(await window.cliforge.watchlist.list());
                }}
              />
            )}

            {activeTab === 'studio' && (
              <ClipStudio
                clips={clips}
                sources={sources}
                accounts={accounts}
                autoSlots={settings?.autoScheduleSlots ?? ['09:00', '14:00', '19:30']}
                initialClipId={studioClipDeepLink}
                onConsumeInitialClip={() => setStudioClipDeepLink(null)}
                initialManualSourceId={manualCutSourceId}
                onConsumeManualSource={() => setManualCutSourceId(null)}
                onUpdateClip={async (id, patch) => {
                  const updated = await window.cliforge.clips.update(id, patch);
                  if (updated) setClips((prev) => prev.map((c) => (c.id === id ? updated : c)));
                }}
                onRenderClip={async (id) => {
                  try {
                    await window.cliforge.clips.render(id);
                    setClips(await window.cliforge.clips.list());
                    pushToast('Clip rendered cleanly to MP4', { tone: 'success' });
                  } catch (err) {
                    pushToast('Render failed', { detail: cleanErrorMessage(err), tone: 'error' });
                  }
                }}
                onDeleteClip={async (id) => {
                  await window.cliforge.clips.delete(id);
                  await refreshAll();
                  pushToast('Clip deleted from library', { tone: 'info' });
                }}
                onDeleteClipsBatch={async (ids) => {
                  const removed = await window.cliforge.clips.deleteBatch(ids);
                  await refreshAll();
                  pushToast(`Deleted ${removed} clip(s) from library`, { tone: 'info' });
                }}
                onImportClips={handleImportClipsToLibrary}
                onCreateManualClip={async (input) => {
                  try {
                    const created = await window.cliforge.clips.createManual(input);
                    await refreshAll();
                    pushToast('Manual cut added to Clip Studio', { detail: created.title, tone: 'success' });
                    return created;
                  } catch (err) {
                    pushToast('Could not create manual cut', { detail: cleanErrorMessage(err), tone: 'error' });
                    throw err;
                  }
                }}
                onDuplicateClip={async (clipId) => {
                  try {
                    const copy = await window.cliforge.clips.duplicate(clipId);
                    setClips(await window.cliforge.clips.list());
                    pushToast('Created A/B clip variant', { detail: copy.title, tone: 'success' });
                    return copy;
                  } catch (err) {
                    pushToast('Duplicate failed', { detail: cleanErrorMessage(err), tone: 'error' });
                    throw err;
                  }
                }}
                onCaptureThumb={async (clipId, atSec) => {
                  try {
                    const updated = await window.cliforge.clips.captureThumb(clipId, atSec);
                    setClips(await window.cliforge.clips.list());
                    pushToast('Cover frame updated', { tone: 'success' });
                    return updated;
                  } catch (err) {
                    pushToast('Could not capture frame', { detail: cleanErrorMessage(err), tone: 'error' });
                    throw err;
                  }
                }}
                onExportClipCopy={async (clipId) => {
                  try {
                    const saved = await window.cliforge.clips.exportCopy(clipId);
                    if (saved) {
                      pushToast('MP4 copy exported', {
                        detail: saved,
                        tone: 'success',
                        actionLabel: 'Reveal',
                        onAction: () => void window.cliforge.shell.openPath(saved),
                      });
                    }
                    return saved;
                  } catch (err) {
                    pushToast('Export failed', { detail: cleanErrorMessage(err), tone: 'error' });
                    return null;
                  }
                }}
                onScheduleClip={async (input) => {
                  await window.cliforge.schedule.create(input);
                  await refreshAll();
                  pushToast('Clip scheduled in publishing queue', {
                    detail: 'View or adjust scheduled time in Scheduler & Queue.',
                    tone: 'success',
                    actionLabel: 'Open Scheduler',
                    onAction: () => setActiveTab('calendar'),
                  });
                }}
                onPublishClipNow={async (input) => {
                  try {
                    const outcome = await window.cliforge.schedule.publishClipNow(input);
                    await refreshAll();
                    if (outcome.mode === 'studio_assisted') {
                      setStudioHandoff(outcome);
                    } else if (outcome.status === 'published') {
                      pushToast(`Published to ${outcome.accountDisplayName}`, {
                        detail: outcome.message,
                        tone: 'success',
                        actionLabel: 'View Live',
                        onAction: () => void window.cliforge.shell.openExternal(outcome.externalPostUrl),
                      });
                    } else {
                      pushToast(`Sent to ${outcome.platform.toUpperCase()} Drafts`, {
                        detail: outcome.message,
                        tone: 'info',
                      });
                    }
                    return outcome;
                  } catch (err) {
                    await refreshAll();
                    pushToast('Publish failed', { detail: cleanErrorMessage(err), tone: 'error' });
                    throw err;
                  }
                }}
                onGoToIngest={() => setActiveTab('ingest')}
                onGoToAccounts={() => setActiveTab('accounts')}
              />
            )}

            {activeTab === 'calendar' && (
              <SchedulerCalendar
                posts={posts}
                autoSlots={settings?.autoScheduleSlots ?? ['09:00', '14:00', '19:30']}
                syncing={syncing}
                onPublishNow={async (id) => {
                  try {
                    const outcome = await window.cliforge.schedule.publishNow(id);
                    await refreshAll();
                    if (outcome.mode === 'studio_assisted') {
                      setStudioHandoff(outcome);
                    } else if (outcome.status === 'published') {
                      pushToast(`Published to ${outcome.accountDisplayName}`, {
                        detail: outcome.message,
                        tone: 'success',
                        actionLabel: 'View Live',
                        onAction: () => void window.cliforge.shell.openExternal(outcome.externalPostUrl),
                      });
                    } else {
                      pushToast(`Uploaded to ${outcome.platform.toUpperCase()} Drafts`, {
                        detail: outcome.message,
                        tone: 'info',
                      });
                    }
                  } catch (err) {
                    await refreshAll();
                    pushToast('Publish failed', { detail: cleanErrorMessage(err), tone: 'error' });
                  }
                }}
                onMarkPublished={async (id) => {
                  await window.cliforge.schedule.markPublished(id);
                  await refreshAll();
                  pushToast('Marked as published', { tone: 'success' });
                }}
                onDeletePost={async (id) => {
                  await window.cliforge.schedule.delete(id);
                  await refreshAll();
                }}
                onVerifyWithAccounts={handleSyncAnalytics}
                onClearFailedPosts={async () => {
                  const removed = await window.cliforge.schedule.clearFailed();
                  await refreshAll();
                  pushToast(`Cleared ${removed} unverified / failed history item(s)`, { tone: 'info' });
                }}
                onOpenStudio={() => setActiveTab('studio')}
              />
            )}

            {activeTab === 'accounts' && (
              <AccountsHub
                accounts={accounts}
                settings={settings}
                onConnectOAuth={async (platform) => {
                  const acc = await window.cliforge.accounts.connectOAuth(platform);
                  await refreshAll();
                  pushToast(`Connected ${acc.displayName}`, { detail: acc.handle, tone: 'success' });
                }}
                onConnectPublicChannel={async (platform, handleOrUrl) => {
                  const acc = await window.cliforge.accounts.connectPublicChannel(platform, handleOrUrl);
                  await refreshAll();
                  pushToast(`Linked ${acc.displayName}`, {
                    detail: `${acc.handle} is now monitored in Analytics.`,
                    tone: 'success',
                  });
                }}
                onOpenStudioLogin={async (platform, handle, existingAccountId) => {
                  const acc = await window.cliforge.accounts.openStudioLogin(platform, handle, existingAccountId);
                  await refreshAll();
                  pushToast(`Opened ${platform.toUpperCase()} Studio for ${acc.displayName}`, {
                    detail: `Sign in inside the window — Cliforge automatically detects and verifies ${acc.handle}.`,
                    tone: 'success',
                  });
                }}
                onRefreshAccount={handleRefreshSingleAccount}
                onConnectPostiz={async (apiKey, baseUrl) => {
                  const imported = await window.cliforge.accounts.connectPostiz(apiKey, baseUrl);
                  await refreshAll();
                  pushToast(`Postiz connected`, {
                    detail: `Imported ${imported.length} channel(s).`,
                    tone: 'success',
                  });
                }}
                onDeleteAccount={async (id) => {
                  await window.cliforge.accounts.delete(id);
                  await refreshAll();
                  pushToast('Account disconnected', { tone: 'info' });
                }}
                onSaveSecrets={async (payload) => {
                  const st = await window.cliforge.settings.saveSecrets(payload);
                  setSettings(st);
                }}
                onSaveSettings={(patch) => handleSaveSettings(patch, false)}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsMonitor
                accounts={accounts}
                isLight={settings?.themeMode === 'solid_light'}
                onSyncAll={handleSyncAnalytics}
                onRefreshAccount={handleRefreshSingleAccount}
                onIngestVideo={(url) => handleIngestUrl({ url, autoMode: false })}
                onGoToAccounts={() => setActiveTab('accounts')}
                onGoToScheduler={() => setActiveTab('calendar')}
                onNotify={(title, detail, tone) => pushToast(title, { detail, tone })}
                syncing={syncing}
                refreshToken={analyticsTick}
              />
            )}

            {activeTab === 'updates' && (
              <UpdatesPage
                updateInfo={updateInfo}
                checking={checkingUpdates}
                downloadProgress={updateDownloadPct}
                downloadingName={updateDownloadingName}
                downloadedPath={updateDownloadedPath}
                onCheckUpdates={() => handleCheckUpdates(false)}
                onDownloadAsset={async (asset: ReleaseAsset) => {
                  setUpdateDownloadingName(asset.name);
                  setUpdateDownloadedPath(null);
                  setUpdateDownloadPct(0);
                  try {
                    const savedPath = await window.cliforge.updates.download(asset.downloadUrl, asset.name);
                    setUpdateDownloadPct(100);
                    setUpdateDownloadedPath(savedPath);
                    pushToast('Update downloaded', { detail: `${asset.name} is ready to install.`, tone: 'success' });
                  } catch (err) {
                    setUpdateDownloadPct(null);
                    pushToast('Update download failed', { detail: cleanErrorMessage(err), tone: 'error' });
                  } finally {
                    setUpdateDownloadingName(null);
                  }
                }}
                onInstallDownloaded={async (filePath: string) => {
                  try {
                    await window.cliforge.updates.install(filePath);
                  } catch (err) {
                    pushToast('Could not launch installer', { detail: cleanErrorMessage(err), tone: 'error' });
                  }
                }}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsPage
                settings={settings}
                binaries={binaries}
                initialSection={settingsInitialSection}
                onConsumeInitialSection={() => setSettingsInitialSection(null)}
                onSaveSettings={(patch) => handleSaveSettings(patch, true)}
                onSaveSecrets={async (payload) => {
                  const st = await window.cliforge.settings.saveSecrets(payload);
                  setSettings(st);
                  pushToast('Encrypted credentials saved', { tone: 'success' });
                }}
                onInstallYtDlp={handleInstallYtDlp}
                onCheckYtDlpUpdate={handleCheckYtDlpUpdate}
                onInstallDeno={handleInstallDeno}
                onLocateYtDlp={handleLocateYtDlp}
                onRefreshBinaries={async () => {
                  const fresh = await window.cliforge.binaries.status();
                  setBinaries(fresh);
                  pushToast(
                    fresh.issues.length === 0 ? 'All core binaries verified' : `Scan complete (${fresh.issues.length} issue found)`,
                    { tone: fresh.issues.length === 0 ? 'success' : 'info' },
                  );
                }}
                installingYtDlp={installingYtDlp}
                checkingYtDlpUpdate={checkingYtDlpUpdate}
                installingDeno={installingDeno}
                binaryDownloadProgress={binaryDownloadProgress}
                binaryError={binaryError}
                onDismissBinaryError={() => setBinaryError(null)}
              />
            )}
          </main>

          {/* Refined Bottom Status & Transport Dock */}
          {(settings?.showBottomDock ?? true) && (
            <BottomDock
              sources={sources}
              clips={clips}
              posts={posts}
              binaries={binaries}
              binaryDownloadProgress={binaryDownloadProgress}
              clipEngine={settings?.clipEngine ?? 'local_fast'}
              autopilotEnabled={settings?.autopilotEnabled ?? true}
              onToggleAutopilot={() =>
                handleSaveSettings({ autopilotEnabled: !(settings?.autopilotEnabled ?? true) }, false)
              }
              onNavigate={setActiveTab}
              onOpenBinaries={handleOpenBinaries}
            />
          )}
        </div>
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        clips={clips}
        sources={sources}
        accounts={accounts}
        themeMode={settings?.themeMode ?? 'solid_dark'}
        onNavigate={setActiveTab}
        onOpenClip={handleOpenClipDeepLink}
        onPickLocalVideo={() => handlePickLocalVideo(false)}
        onImportClips={handleImportClipsToLibrary}
        onSyncAnalytics={handleSyncAnalytics}
        onToggleSidebar={() =>
          void handleSaveSettings({
            sidebarMode: settings?.sidebarMode === 'rail' ? 'expanded' : 'rail',
          })
        }
        onToggleTheme={() =>
          void handleSaveSettings({
            themeMode: settings?.themeMode === 'solid_dark' ? 'solid_light' : 'solid_dark',
          })
        }
        onCheckUpdates={() => handleCheckUpdates(false)}
      />

      <StudioUploadModal
        outcome={studioHandoff}
        onClose={() => setStudioHandoff(null)}
        onMarkPublished={async (postId) => {
          await window.cliforge.schedule.markPublished(postId);
          await refreshAll();
          pushToast('Marked video as published', { tone: 'success' });
        }}
        onGoToAccounts={() => setActiveTab('accounts')}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
