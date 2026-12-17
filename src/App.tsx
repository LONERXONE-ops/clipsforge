import React, { useCallback, useEffect, useState } from 'react';
import { Sidebar, type NavTab } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { Dashboard } from './pages/Dashboard';
import { IngestWatchlist } from './pages/IngestWatchlist';
import { ClipStudio } from './pages/ClipStudio';
import { SchedulerCalendar } from './pages/SchedulerCalendar';
import { AccountsHub } from './pages/AccountsHub';
import { AnalyticsMonitor } from './pages/AnalyticsMonitor';
import { UpdatesPage } from './pages/UpdatesPage';
import { SettingsPage } from './pages/SettingsPage';
import type {
  AnalyticsOverview,
  AppSettings,
  BinaryStatus,
  ClipItem,
  PipelineEvent,
  ReleaseAsset,
  ScheduledPost,
  SocialAccount,
  SourceVideo,
  UpdateCheckResult,
  WatchlistChannel,
} from './types/cliforge';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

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
  const [analyticsTick, setAnalyticsTick] = useState(0);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateDownloadPct, setUpdateDownloadPct] = useState<number | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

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
          if (res.error) pushToast(res.error, 'info');
          else if (res.updateAvailable && res.latestRelease) {
            pushToast(`Update ${res.latestRelease.tagName} is available in the Updates tab!`, 'success');
          } else {
            pushToast(`Cliforge v${res.currentVersion} is up to date.`, 'success');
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
    if (settings?.themePreset) {
      document.documentElement.setAttribute('data-theme', settings.themePreset);
    }
  }, [settings?.themePreset]);

  const handleIngestUrl = async (params: Parameters<typeof window.cliforge.sources.ingestUrl>[0]) => {
    try {
      await window.cliforge.sources.ingestUrl(params);
      setSources(await window.cliforge.sources.list());
      pushToast('Started ingesting video via yt-dlp & viral detector!', 'success');
      setActiveTab('ingest');
    } catch (err: any) {
      pushToast(err.message || 'Failed to start ingest', 'error');
    }
  };

  const handlePickLocalVideo = async (autoMode = false) => {
    const file = await window.cliforge.dialog.pickVideo();
    if (!file) return;
    try {
      await window.cliforge.sources.ingestLocal(file, autoMode);
      setSources(await window.cliforge.sources.list());
      pushToast('Imported local video — analyzing viral highlights!', 'success');
      setActiveTab('ingest');
    } catch (err: any) {
      pushToast(err.message || 'Failed importing video', 'error');
    }
  };

  const handleSyncAnalytics = async () => {
    setSyncing(true);
    try {
      const res = await window.cliforge.analytics.syncAll();
      await refreshAll();
      if (res.errors.length > 0) {
        pushToast(`Synced ${res.synced} account(s). Warning: ${res.errors[0]}`, 'info');
      } else {
        pushToast(`Synced live analytics across ${res.synced} account(s).`, 'success');
      }
    } catch (err: any) {
      pushToast(err.message || 'Analytics sync failed', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleInstallYtDlp = async () => {
    setInstallingYtDlp(true);
    try {
      const status = await window.cliforge.binaries.installYtDlp();
      setBinaries(status);
      pushToast(`yt-dlp ${status.ytDlpVersion || ''} installed and ready!`, 'success');
    } catch (err: any) {
      pushToast(err.message || 'Failed to download yt-dlp', 'error');
    } finally {
      setInstallingYtDlp(false);
    }
  };

  const handleSeedDemo = async () => {
    await window.cliforge.accounts.seedDemo();
    await refreshAll();
    pushToast('Loaded YouTube, TikTok & X Demo Sandbox accounts with 14-day analytics!', 'success');
  };

  const handleClearDemo = async () => {
    await window.cliforge.accounts.clearDemo();
    await refreshAll();
    pushToast('Removed Sandbox Demo accounts.', 'info');
  };

  const activeJobsCount = sources.filter((s) => s.status === 'downloading' || s.status === 'analyzing').length;
  const scheduledCount = posts.filter((p) => p.status === 'scheduled').length;

  return (
    <div className="h-screen w-screen flex overflow-hidden vixen-ambient text-[#ecf9fb]">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        counts={{
          activeJobs: activeJobsCount,
          clipsReady: clips.length,
          scheduled: scheduledCount,
          accounts: accounts.length,
        }}
        binaries={binaries}
        autopilotEnabled={settings?.autopilotEnabled ?? true}
        updateAvailable={Boolean(updateInfo?.updateAvailable)}
        currentVersion={updateInfo?.currentVersion ?? '1.1.0'}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full">
        <TopBar
          onQuickIngest={(url, autoMode) => handleIngestUrl({ url, autoMode })}
          onSyncAnalytics={handleSyncAnalytics}
          syncing={syncing}
        />

        <main className="flex-1 overflow-y-auto px-6 pt-5 min-h-0">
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
              onPickLocalVideo={() => handlePickLocalVideo(false)}
              onInstallYtDlp={handleInstallYtDlp}
              onSeedDemo={handleSeedDemo}
              installingYtDlp={installingYtDlp}
            />
          )}

          {activeTab === 'ingest' && (
            <IngestWatchlist
              sources={sources}
              watchlist={watchlist}
              accounts={accounts}
              onIngestUrl={handleIngestUrl}
              onPickLocalVideo={handlePickLocalVideo}
              onReanalyzeSource={async (id) => {
                try {
                  await window.cliforge.sources.reanalyze(id);
                  await refreshAll();
                  pushToast('Re-analyzed video for fresh viral highlights.', 'success');
                } catch (err: any) {
                  pushToast(err.message, 'error');
                }
              }}
              onDeleteSource={async (id) => {
                await window.cliforge.sources.delete(id);
                await refreshAll();
              }}
              onCreateWatchlist={async (input) => {
                await window.cliforge.watchlist.create(input);
                setWatchlist(await window.cliforge.watchlist.list());
                pushToast(`Added ${input.name} to Autopilot Watchlist!`, 'success');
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
                    res.foundNew ? `Found new upload: "${res.videoTitle}"!` : 'Channel checked — no new uploads yet.',
                    res.foundNew ? 'success' : 'info',
                  );
                } catch (err: any) {
                  pushToast(err.message || 'Watchlist check failed', 'error');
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
              onUpdateClip={async (id, patch) => {
                const updated = await window.cliforge.clips.update(id, patch);
                if (updated) {
                  setClips((prev) => prev.map((c) => (c.id === id ? updated : c)));
                }
              }}
              onRenderClip={async (id) => {
                try {
                  await window.cliforge.clips.render(id);
                  setClips(await window.cliforge.clips.list());
                  pushToast('Clip rendered cleanly to MP4!', 'success');
                } catch (err: any) {
                  pushToast(err.message || 'Render failed', 'error');
                }
              }}
              onDeleteClip={async (id) => {
                await window.cliforge.clips.delete(id);
                await refreshAll();
              }}
              onScheduleClip={async (input) => {
                await window.cliforge.schedule.create(input);
                await refreshAll();
                pushToast('Clip added to publishing queue!', 'success');
              }}
            />
          )}

          {activeTab === 'calendar' && (
            <SchedulerCalendar
              posts={posts}
              autoSlots={settings?.autoScheduleSlots ?? ['09:00', '14:00', '19:30']}
              onPublishNow={async (id) => {
                try {
                  await window.cliforge.schedule.publishNow(id);
                  await refreshAll();
                  pushToast('Clip published successfully!', 'success');
                } catch (err: any) {
                  await refreshAll();
                  pushToast(err.message || 'Publish failed', 'error');
                }
              }}
              onDeletePost={async (id) => {
                await window.cliforge.schedule.delete(id);
                await refreshAll();
              }}
            />
          )}

          {activeTab === 'accounts' && (
            <AccountsHub
              accounts={accounts}
              settings={settings}
              onConnectOAuth={async (platform) => {
                try {
                  const acc = await window.cliforge.accounts.connectOAuth(platform);
                  await refreshAll();
                  pushToast(`Connected ${acc.displayName} (${acc.handle})!`, 'success');
                } catch (err: any) {
                  pushToast(err.message || `Failed to connect ${platform}`, 'error');
                }
              }}
              onConnectPostiz={async (apiKey, baseUrl) => {
                try {
                  const imported = await window.cliforge.accounts.connectPostiz(apiKey, baseUrl);
                  await refreshAll();
                  pushToast(`Connected Postiz Bridge — imported ${imported.length} channel(s)!`, 'success');
                } catch (err: any) {
                  pushToast(err.message || 'Postiz connection failed', 'error');
                }
              }}
              onDeleteAccount={async (id) => {
                await window.cliforge.accounts.delete(id);
                await refreshAll();
                pushToast('Disconnected social account.', 'info');
              }}
              onSaveSecrets={async (payload) => {
                const st = await window.cliforge.settings.saveSecrets(payload);
                setSettings(st);
                pushToast('Credentials encrypted & saved securely!', 'success');
              }}
              onSaveSettings={async (patch) => {
                const st = await window.cliforge.settings.save(patch);
                setSettings(st);
              }}
              onSeedDemo={handleSeedDemo}
              onClearDemo={handleClearDemo}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsMonitor
              accounts={accounts}
              onSyncAll={handleSyncAnalytics}
              onSeedDemo={handleSeedDemo}
              syncing={syncing}
              refreshToken={analyticsTick}
            />
          )}

          {activeTab === 'updates' && (
            <UpdatesPage
              updateInfo={updateInfo}
              checking={checkingUpdates}
              downloadProgress={updateDownloadPct}
              onCheckUpdates={() => handleCheckUpdates(false)}
              onDownloadAsset={async (asset: ReleaseAsset) => {
                setUpdateDownloadPct(0);
                try {
                  const savedPath = await window.cliforge.updates.download(asset.downloadUrl, asset.name);
                  setUpdateDownloadPct(100);
                  pushToast(`Downloaded ${asset.name} — ready to install!`, 'success');
                  return savedPath;
                } catch (err: any) {
                  setUpdateDownloadPct(null);
                  pushToast(err.message || 'Failed downloading update', 'error');
                  return null;
                }
              }}
              onInstallDownloaded={async (filePath: string) => {
                try {
                  await window.cliforge.updates.install(filePath);
                } catch (err: any) {
                  pushToast(err.message || 'Could not launch installer', 'error');
                }
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsPage
              settings={settings}
              binaries={binaries}
              onSaveSettings={async (patch) => {
                const st = await window.cliforge.settings.save(patch);
                setSettings(st);
                pushToast('Studio settings saved!', 'success');
              }}
              onSaveSecrets={async (payload) => {
                const st = await window.cliforge.settings.saveSecrets(payload);
                setSettings(st);
                pushToast('Secret keys encrypted & saved!', 'success');
              }}
              onInstallYtDlp={handleInstallYtDlp}
              onRefreshBinaries={async () => {
                setBinaries(await window.cliforge.binaries.status());
                pushToast('Re-scanned local binaries & Python environment.', 'info');
              }}
              installingYtDlp={installingYtDlp}
            />
          )}
        </main>
      </div>

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-xl text-xs font-medium shadow-2xl border backdrop-blur-xl ${
              t.tone === 'error'
                ? 'bg-red-950/90 border-red-500/40 text-red-100'
                : t.tone === 'success'
                  ? 'bg-[#071D2B]/95 border-[#64DBE8]/45 text-[#ecf9fb]'
                  : 'bg-[#071D2B]/95 border-[#FF6D04]/45 text-[#ecf9fb]'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
