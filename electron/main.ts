import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, protocol, shell, Tray } from 'electron';
import { CliforgeDatabase } from './db/database';
import { BinaryManager } from './services/binaries';
import { YtDlpService } from './services/ytdlp';
import { VideoRendererService } from './services/renderer';
import { ClipDetectorService } from './services/clipDetector';
import { SecretVault } from './services/vault';
import { OAuthConnectorService } from './services/oauthServer';
import { SocialPublisherService } from './services/publishers';
import { AnalyticsMonitorService } from './services/analytics';
import { PipelineOrchestrator } from './services/pipeline';
import { BackgroundScheduler } from './services/scheduler';
import { AppUpdaterService } from './services/updater';
import { fetchPublicChannelProfile, normalizeSocialInput } from './services/profileFetcher';
import {
  cleanOrphanedMediaFiles,
  deleteManagedClipFiles,
  deleteManagedSourceFiles,
  getStorageSummary,
} from './services/storage';
import type { PipelineEvent } from '../src/types/cliforge';

// Register custom secure local media streaming protocol before app ready
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'cliforge-media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;

let db: CliforgeDatabase;
let binaries: BinaryManager;
let ytdlp: YtDlpService;
let renderer: VideoRendererService;
let detector: ClipDetectorService;
let vault: SecretVault;
let oauth: OAuthConnectorService;
let publishers: SocialPublisherService;
let analytics: AnalyticsMonitorService;
let pipeline: PipelineOrchestrator;
let scheduler: BackgroundScheduler;
let updater: AppUpdaterService;
let defaultOutputDir: string;

function emitToRenderer(event: PipelineEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('cliforge:event', event);
  }
}

function getResourcesDir(): string {
  if (app.isPackaged) return process.resourcesPath;
  return path.resolve(__dirname, '..', 'resources');
}

function registerMediaProtocol(): void {
  protocol.handle('cliforge-media', (request) => {
    try {
      const url = new URL(request.url);
      const filePath = url.searchParams.get('path');
      if (!filePath || !fs.existsSync(filePath)) {
        return new Response('Media file not found', { status: 404 });
      }

      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size <= 0) {
        return new Response('Media file unavailable', { status: 404 });
      }

      const ext = path.extname(filePath).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.mp4': 'video/mp4',
        '.webm': 'video/webm',
        '.mov': 'video/quicktime',
        '.mkv': 'video/x-matroska',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
      };
      const contentType = mimeMap[ext] || 'application/octet-stream';
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
        const start = match ? Number(match[1]) : 0;
        const end = match && match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= stat.size || end < start) {
          return new Response('Requested range not satisfiable', {
            status: 416,
            headers: {
              'Content-Range': `bytes */${stat.size}`,
              'Cache-Control': 'no-store',
            },
          });
        }
        const chunkSize = end - start + 1;
        const nodeStream = fs.createReadStream(filePath, { start, end });
        const webStream = Readable.toWeb(nodeStream) as ReadableStream;
        return new Response(webStream, {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkSize),
            'Cache-Control': 'no-store',
          },
        });
      }

      const nodeStream = fs.createReadStream(filePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(stat.size),
          'Cache-Control': 'no-store',
        },
      });
    } catch {
      return new Response('Failed reading media file', { status: 500 });
    }
  });
}

function resolveAppIconPath(): string | undefined {
  const resDir = getResourcesDir();
  const ico = path.join(resDir, 'icon.ico');
  const png = path.join(resDir, 'icon.png');
  if (process.platform === 'win32' && fs.existsSync(ico)) return ico;
  if (fs.existsSync(png)) return png;
  return undefined;
}

function createWindow(): void {
  const iconPath = resolveAppIconPath();
  const appIcon = iconPath ? nativeImage.createFromPath(iconPath) : undefined;
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 880,
    minWidth: 1120,
    minHeight: 700,
    backgroundColor: '#000000',
    title: 'Cliforge — Automated Clipping Studio',
    icon: appIcon && !appIcon.isEmpty() ? appIcon : iconPath,
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  if (appIcon && !appIcon.isEmpty()) {
    mainWindow.setIcon(appIcon);
  }

  const devUrl = process.env.CLIFORGE_DEV_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('close', (e) => {
    const settings = db.getSettings(defaultOutputDir);
    if (!isQuitting && settings.minimizeToTray && tray) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function showAndFocusMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function setupTray(): void {
  try {
    const iconPath = resolveAppIconPath();
    const icon = iconPath
      ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
      : nativeImage.createEmpty();
    tray = new Tray(icon);
    tray.setToolTip('Cliforge — Autopilot & Analytics Active');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open Cliforge', click: () => showAndFocusMainWindow() },
        { type: 'separator' },
        {
          label: 'Quit Cliforge',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ]),
    );
    tray.on('double-click', () => showAndFocusMainWindow());
  } catch {
    /* tray optional if OS denies */
  }
}

function registerIpcHandlers(): void {
  // Window Controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window:close', () => mainWindow?.close());

  // Shell / Dialog Helpers
  ipcMain.handle('dialog:pickVideo', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'Videos', extensions: ['mp4', 'mkv', 'mov', 'webm', 'avi'] }],
    });
    return res.canceled ? null : res.filePaths[0];
  });
  ipcMain.handle('dialog:pickVideos', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Videos & Clips', extensions: ['mp4', 'mkv', 'mov', 'webm', 'avi'] }],
    });
    return res.canceled ? [] : res.filePaths;
  });
  ipcMain.handle('dialog:pickFolder', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return res.canceled ? null : res.filePaths[0];
  });
  ipcMain.handle('dialog:saveCsv', async (_e, defaultName: string, csvContent: string) => {
    const safeName = (defaultName || 'cliforge-analytics.csv').replace(/[^a-zA-Z0-9._-]/g, '_');
    const res = await dialog.showSaveDialog({
      title: 'Export Analytics CSV',
      defaultPath: path.join(app.getPath('documents'), safeName),
      filters: [{ name: 'CSV Spreadsheet', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, csvContent, 'utf8');
    return res.filePath;
  });
  ipcMain.handle('shell:openPath', async (_e, filePath: string) => {
    if (filePath && fs.existsSync(filePath)) shell.showItemInFolder(filePath);
  });
  ipcMain.handle('shell:openExternal', async (_e, url: string) => {
    if (url && /^https?:\/\//i.test(url)) await shell.openExternal(url);
  });

  // Binaries & System
  ipcMain.handle('binaries:status', () => binaries.getStatus());
  ipcMain.handle('binaries:checkYtDlpUpdate', () => binaries.checkYtDlpUpdate());
  ipcMain.handle('binaries:openBinFolder', async () => {
    shell.openPath(binaries.getBinDir());
  });
  ipcMain.handle('binaries:locateYtDlp', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Locate yt-dlp Executable',
      properties: ['openFile'],
      filters: [{ name: 'yt-dlp Executable', extensions: ['exe'] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    await binaries.importLocalYtDlp(res.filePaths[0]);
    const st = await binaries.getStatus();
    emitToRenderer({
      type: 'log',
      level: 'success',
      message: `Imported yt-dlp ${st.ytDlpVersion || ''} into Cliforge bin folder.`,
      timestamp: new Date().toISOString(),
    });
    return st;
  });
  ipcMain.handle('binaries:installYtDlp', async (_e, force?: boolean) => {
    const result = await binaries.installOrUpdateYtDlp(
      (info) => {
        const mbDone = (info.receivedBytes / (1024 * 1024)).toFixed(1);
        const mbTotal = info.totalBytes > 0 ? ` / ${(info.totalBytes / (1024 * 1024)).toFixed(1)} MB` : '';
        emitToRenderer({
          type: 'binary_download',
          id: 'ytdlp',
          progress: info.pct,
          message: `Downloading yt-dlp... ${info.pct}% (${mbDone}${mbTotal})`,
          timestamp: new Date().toISOString(),
        });
      },
      { force: Boolean(force) },
    );
    const status = await binaries.getStatus();
    const logMsg =
      result.outcome === 'already_latest'
        ? `yt-dlp is already on the latest version (${result.currentVersion || status.ytDlpVersion || ''}).`
        : result.outcome === 'updated'
          ? `Updated yt-dlp from ${result.previousVersion || 'previous'} to ${result.currentVersion || status.ytDlpVersion || ''}.`
          : `yt-dlp ${result.currentVersion || status.ytDlpVersion || ''} installed and verified at ${result.path}`;
    emitToRenderer({
      type: 'log',
      level: 'success',
      message: logMsg,
      timestamp: new Date().toISOString(),
    });
    return {
      status,
      outcome: result.outcome,
      previousVersion: result.previousVersion,
      currentVersion: result.currentVersion ?? status.ytDlpVersion,
    };
  });
  ipcMain.handle('binaries:installDeno', async () => {
    const p = await binaries.installDenoRuntime((info) => {
      const mbDone = (info.receivedBytes / (1024 * 1024)).toFixed(1);
      const mbTotal = info.totalBytes > 0 ? ` / ${(info.totalBytes / (1024 * 1024)).toFixed(1)} MB` : '';
      emitToRenderer({
        type: 'binary_download',
        id: 'deno',
        progress: info.pct,
        message: `Downloading Deno runtime... ${info.pct}% (${mbDone}${mbTotal})`,
        timestamp: new Date().toISOString(),
      });
    });
    const status = await binaries.getStatus();
    emitToRenderer({
      type: 'log',
      level: 'success',
      message: `Deno JS runtime installed and ready at ${p}`,
      timestamp: new Date().toISOString(),
    });
    return status;
  });

  // Settings & Secrets
  ipcMain.handle('settings:get', () => db.getSettings(defaultOutputDir));
  ipcMain.handle('settings:save', (_e, patch) => db.saveSettings(patch, defaultOutputDir));
  ipcMain.handle('secrets:save', (_e, payload: Record<string, string>) => {
    const allowed: Record<string, string> = {
      cloudApiKey: 'secret_cloud_api_key',
      hfToken: 'secret_hf_token',
      postizApiKey: 'secret_postiz_api_key',
      youtubeClientId: 'secret_youtube_client_id',
      youtubeClientSecret: 'secret_youtube_client_secret',
      tiktokClientKey: 'secret_tiktok_client_key',
      tiktokClientSecret: 'secret_tiktok_client_secret',
      xClientId: 'secret_x_client_id',
      xClientSecret: 'secret_x_client_secret',
    };
    for (const [k, dbKey] of Object.entries(allowed)) {
      if (k in payload) {
        const val = payload[k]?.trim() ?? '';
        if (val) db.setKv(dbKey, vault.encrypt(val));
        else db.deleteKv(dbKey);
      }
    }
    return db.getSettings(defaultOutputDir);
  });
  ipcMain.handle('oauth:redirectUris', () => ({
    youtube: oauth.getLocalRedirectUri('youtube'),
    tiktok: oauth.getLocalRedirectUri('tiktok'),
    x: oauth.getLocalRedirectUri('x'),
  }));

  // Sources & Ingestion (with live MB/phase telemetry & disk-synced deletion)
  ipcMain.handle('sources:list', () => pipeline.enrichSourcesWithTelemetry(db.listSources()));
  ipcMain.handle('sources:ingestUrl', (_e, params) => pipeline.ingestUrl(params));
  ipcMain.handle('sources:ingestLocal', (_e, filePath: string, autoMode = false) =>
    pipeline.ingestLocalFile(filePath, autoMode),
  );
  ipcMain.handle('sources:reanalyze', (_e, sourceId: string) => pipeline.reanalyzeSource(sourceId));
  ipcMain.handle('sources:retry', (_e, sourceId: string) => pipeline.retrySource(sourceId));
  ipcMain.handle('sources:cancel', (_e, sourceId: string) => pipeline.cancelSource(sourceId));
  ipcMain.handle('sources:delete', (_e, sourceId: string) => {
    pipeline.cancelSource(sourceId);
    const source = db.getSource(sourceId);
    const sourceClips = db.listClips(sourceId);
    db.deleteSource(sourceId);
    if (source) {
      const outputRoot = db.getSettings(defaultOutputDir).outputDirectory || defaultOutputDir;
      const remainingClips = db.listClips();
      const cleaned = deleteManagedSourceFiles(source, sourceClips, remainingClips, outputRoot);
      if (cleaned.deletedBytes > 0) {
        const mb = (cleaned.deletedBytes / (1024 * 1024)).toFixed(1);
        emitToRenderer({
          type: 'log',
          level: 'info',
          message: `Deleted "${source.title}" and freed ${mb} MB from local storage.`,
          timestamp: new Date().toISOString(),
        });
      }
    }
    emitToRenderer({ type: 'source_update', id: sourceId, timestamp: new Date().toISOString() });
    emitToRenderer({ type: 'clip_update', timestamp: new Date().toISOString() });
    return true;
  });

  // Storage & Disk Hygiene
  ipcMain.handle('storage:summary', () => {
    const outputRoot = db.getSettings(defaultOutputDir).outputDirectory || defaultOutputDir;
    return getStorageSummary(outputRoot, db);
  });
  ipcMain.handle('storage:cleanOrphans', () => {
    const outputRoot = db.getSettings(defaultOutputDir).outputDirectory || defaultOutputDir;
    const res = cleanOrphanedMediaFiles(outputRoot, db, pipeline.getActiveSourceIds());
    if (res.removedCount > 0) {
      const mb = (res.freedBytes / (1024 * 1024)).toFixed(1);
      emitToRenderer({
        type: 'log',
        level: 'success',
        message: `Cleaned ${res.removedCount} orphaned file/folder(s) and freed ${mb} MB.`,
        timestamp: new Date().toISOString(),
      });
    }
    return { ...res, summary: getStorageSummary(outputRoot, db) };
  });
  ipcMain.handle('storage:openOutputDir', async () => {
    const outputRoot = db.getSettings(defaultOutputDir).outputDirectory || defaultOutputDir;
    fs.mkdirSync(outputRoot, { recursive: true });
    await shell.openPath(outputRoot);
  });

  // Clips & Direct Clip Library Import (with disk-synced deletion)
  ipcMain.handle('clips:list', (_e, sourceId?: string) => db.listClips(sourceId));
  ipcMain.handle('clips:update', (_e, id: string, patch) => db.updateClip(id, patch));
  ipcMain.handle('clips:render', (_e, clipId: string) => pipeline.renderClip(clipId));
  ipcMain.handle('clips:delete', (_e, clipId: string) => {
    const clip = db.getClip(clipId);
    db.deleteClip(clipId);
    if (clip) {
      const outputRoot = db.getSettings(defaultOutputDir).outputDirectory || defaultOutputDir;
      deleteManagedClipFiles(clip, db.listClips(), outputRoot);
    }
    emitToRenderer({ type: 'clip_update', id: clipId, timestamp: new Date().toISOString() });
    return true;
  });
  ipcMain.handle('clips:deleteBatch', (_e, clipIds: string[]) => {
    const clipsToRemove = clipIds.map((id) => db.getClip(id)).filter((c): c is NonNullable<typeof c> => Boolean(c));
    const removed = db.deleteClipsBatch(clipIds);
    const outputRoot = db.getSettings(defaultOutputDir).outputDirectory || defaultOutputDir;
    const remainingClips = db.listClips();
    for (const clip of clipsToRemove) {
      deleteManagedClipFiles(clip, remainingClips, outputRoot);
    }
    emitToRenderer({ type: 'clip_update', timestamp: new Date().toISOString() });
    return removed;
  });
  ipcMain.handle('clips:createManual', (_e, input) => pipeline.createManualClip(input));
  ipcMain.handle('clips:duplicate', (_e, clipId: string) => pipeline.duplicateClip(clipId));
  ipcMain.handle('clips:captureThumb', (_e, clipId: string, atSec: number) =>
    pipeline.captureClipThumbnail(clipId, atSec),
  );
  ipcMain.handle('clips:exportCopy', async (_e, clipId: string) => {
    const clip = db.getClip(clipId);
    if (!clip || !clip.outputPath || !fs.existsSync(clip.outputPath)) {
      throw new Error('Render this clip first before exporting a standalone MP4 copy.');
    }
    const safeName =
      (clip.title || 'cliforge-clip')
        .replace(/[^a-zA-Z0-9._ -]/g, '')
        .trim()
        .slice(0, 64) || 'cliforge-clip';
    const res = await dialog.showSaveDialog({
      title: 'Save MP4 Copy',
      defaultPath: path.join(app.getPath('videos'), `${safeName}.mp4`),
      filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
    });
    if (res.canceled || !res.filePath) return null;
    fs.copyFileSync(clip.outputPath, res.filePath);
    return res.filePath;
  });
  ipcMain.handle('clips:importFiles', async (_e, filePaths: string[]) => {
    const settings = db.getSettings(defaultOutputDir);
    const rootDir = settings.outputDirectory || defaultOutputDir;
    const imported = [];

    for (const filePath of filePaths) {
      if (!filePath || !fs.existsSync(filePath)) continue;
      const meta = await ytdlp.probeLocalFile(filePath);
      const dur = Math.max(1, Number((meta.durationSec || 30).toFixed(2)));
      const src = db.createSource({
        url: filePath,
        platform: 'local',
        title: meta.title,
        channelName: 'Clip Library Import',
        channelUrl: '',
        durationSec: dur,
        thumbnailUrl: '',
        localVideoPath: filePath,
        transcriptPath: null,
        status: 'ready',
        progress: 100,
        errorMessage: null,
        autoMode: false,
      });

      const thumbDest = path.join(rootDir, 'clips', `thumb-${src.id.slice(0, 8)}.jpg`);
      const thumbPath = await renderer.extractSourceThumbnail(filePath, thumbDest);
      if (thumbPath) {
        db.updateSource(src.id, { thumbnailUrl: `cliforge-media://local?path=${encodeURIComponent(thumbPath)}` });
      }

      const clip = db.createClip({
        sourceId: src.id,
        title: meta.title,
        captionText: `${meta.title}\n\n#shorts #clips`,
        hashtags: '#shorts #clips #viral',
        startSec: 0,
        endSec: dur,
        durationSec: dur,
        viralScore: 85,
        scoreBreakdown: { hook: 85, energy: 85, pacing: 85, quotability: 85 },
        reason: 'Imported directly into Clip Studio Library',
        engineUsed: 'library_import',
        framingMode: settings.defaultFraming,
        cropOffsetX: 0,
        captionStyle: settings.defaultCaptionStyle,
        transcriptExcerpt: 'Imported video clip — ready to preview, reframe, or schedule.',
        cues: [],
        outputPath: filePath,
        thumbnailPath: thumbPath,
        status: 'rendered',
        renderProgress: 100,
        errorMessage: null,
      });
      imported.push(clip);
    }

    emitToRenderer({ type: 'source_update', timestamp: new Date().toISOString() });
    emitToRenderer({ type: 'clip_update', timestamp: new Date().toISOString() });
    return imported;
  });

  // Watchlist & Autopilot
  ipcMain.handle('watchlist:list', () => db.listWatchlist());
  ipcMain.handle('watchlist:create', (_e, input) => db.createWatchlist(input));
  ipcMain.handle('watchlist:update', (_e, id: string, patch) => db.updateWatchlist(id, patch));
  ipcMain.handle('watchlist:delete', (_e, id: string) => {
    db.deleteWatchlist(id);
    return true;
  });
  ipcMain.handle('watchlist:checkNow', (_e, id: string) => scheduler.checkWatchlistChannelNow(id));
  ipcMain.handle('watchlist:checkAll', () => scheduler.checkAllWatchlistsNow());
  ipcMain.handle('autopilot:status', () => scheduler.getAutopilotStatus());

  // Social Accounts & Connectors
  ipcMain.handle('accounts:list', () => db.listAccounts());
  ipcMain.handle('accounts:connectOAuth', async (_e, platform: 'youtube' | 'tiktok' | 'x') => {
    const acc = await oauth.startOAuthConnect(platform);
    db.deduplicateAccounts();
    try {
      const synced = await analytics.syncAccount(acc);
      emitToRenderer({ type: 'analytics_update', timestamp: new Date().toISOString() });
      return synced;
    } catch {
      emitToRenderer({ type: 'analytics_update', timestamp: new Date().toISOString() });
      return acc;
    }
  });
  ipcMain.handle('accounts:connectPublicChannel', async (_e, platform: 'youtube' | 'tiktok' | 'x', handleOrUrl: string) => {
    const clean = handleOrUrl.trim();
    if (!clean) throw new Error('Enter a channel @handle or full channel URL.');

    const normalized = normalizeSocialInput(platform, clean);
    let displayName = normalized.handle.replace(/^@/, '');
    let handle = normalized.handle;
    let avatarUrl = '';
    let channelUrl = normalized.channelUrl;
    let channelId: string | null = normalized.channelId;
    let verified = false;
    let followers = 0;
    let totalViews = 0;
    let videoCount = 0;
    let recentVideos: Array<{
      id: string;
      title: string;
      thumbnailUrl: string;
      postUrl: string;
      contentType: 'short' | 'video' | 'post';
      durationSec: number;
      views: number;
      likes: number;
      publishedAt: string;
    }> = [];

    try {
      const stats = await ytdlp.fetchPublicChannelStats(platform, clean);
      displayName = stats.displayName || displayName;
      handle = stats.handle || handle;
      avatarUrl = stats.avatarUrl || '';
      channelUrl = stats.channelUrl || channelUrl;
      channelId = stats.channelId || channelId;
      verified = stats.verified;
      followers = stats.followers;
      totalViews = stats.totalViews;
      videoCount = stats.videoCount;
      recentVideos = stats.recentVideos;
    } catch {
      /* keep normalized handle cleanly even if offline */
    }

    const totalLikes = recentVideos.reduce((s, v) => s + v.likes, 0);
    const eng = totalViews > 0 ? Number(((totalLikes / totalViews) * 100).toFixed(2)) : 0;

    const acc = db.upsertAccount({
      platform,
      displayName,
      handle,
      avatarUrl,
      externalAccountId: `pub_${platform}_${(channelId || handle).toLowerCase()}`,
      connectionType: 'public_channel',
      status: 'connected',
      followers,
      totalViews,
      totalLikes,
      engagementRate: eng,
      metadata: {
        channelUrl,
        channelId,
        videoCount,
        profileVerified: verified,
      },
    });

    const now = new Date().toISOString();
    db.insertSnapshot({
      accountId: acc.id,
      platform,
      recordedAt: now,
      followers,
      views: totalViews,
      likes: totalLikes,
      comments: 0,
      shares: 0,
      impressions: totalViews,
      engagementRate: eng,
    });
    for (const v of recentVideos) {
      db.upsertPostPerformance({
        scheduledPostId: null,
        accountId: acc.id,
        platform,
        externalPostId: v.id,
        title: v.title,
        thumbnailUrl: v.thumbnailUrl,
        postUrl: v.postUrl,
        contentType: v.contentType,
        durationSec: v.durationSec,
        publishedAt: v.publishedAt,
        views: v.views,
        likes: v.likes,
        comments: 0,
        shares: 0,
        avgWatchSec: 0,
        engagementRate: v.views > 0 ? Number(((v.likes / v.views) * 100).toFixed(2)) : 0,
        syncedAt: now,
      });
    }
    emitToRenderer({ type: 'analytics_update', timestamp: now });
    return acc;
  });

  ipcMain.handle(
    'accounts:openStudioLogin',
    async (_e, platform: 'youtube' | 'tiktok' | 'x', handleOrUrl?: string, existingAccountId?: string) => {
      const urls: Record<'youtube' | 'tiktok' | 'x', string> = {
        youtube: 'https://studio.youtube.com',
        tiktok: 'https://www.tiktok.com/tiktokstudio',
        x: 'https://x.com/home',
      };

      const iconPath = resolveAppIconPath();
      const studioWin = new BrowserWindow({
        width: 1120,
        height: 760,
        backgroundColor: '#000000',
        title: `Cliforge Studio Sign-In — ${platform.toUpperCase()}`,
        icon: iconPath,
        autoHideMenuBar: true,
        webPreferences: {
          partition: `persist:cliforge-studio-${platform}`,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });

      const rawInput = (handleOrUrl || '').trim();
      const normalized = rawInput ? normalizeSocialInput(platform, rawInput) : null;

      let displayName =
        normalized?.handle.replace(/^@/, '') ||
        (platform === 'youtube' ? 'YouTube Studio' : platform === 'tiktok' ? 'TikTok Studio' : 'X Studio');
      let handle = normalized?.handle || `@${platform}_studio`;
      let avatarUrl = '';
      let channelUrl = normalized?.channelUrl || urls[platform];
      let channelId: string | null = normalized?.channelId ?? null;
      let verified = false;
      let followers = 0;
      let totalViews = 0;
      let totalLikes = 0;
      let engagementRate = 0;
      let videoCount = 0;
      let recentVideos: Array<{
        id: string;
        title: string;
        thumbnailUrl: string;
        postUrl: string;
        contentType: 'short' | 'video' | 'post';
        durationSec: number;
        views: number;
        likes: number;
        publishedAt: string;
      }> = [];

      // Track target account ID so navigation listeners attached immediately never miss fast redirects
      let targetAccountId: string | null = existingAccountId ?? null;
      let lastDetectedStudioChannelId = channelId;

      const inspectStudioNavigation = async (navUrl: string) => {
        if (!navUrl || studioWin.isDestroyed() || !targetAccountId) return;
        const currentAcc = db.getAccountRaw(targetAccountId);
        if (!currentAcc) return;
        const isOAuthAccount = currentAcc.connectionType === 'oauth_direct';
        try {
          if (platform === 'youtube') {
            const match = navUrl.match(/studio\.youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/i);
            if (match) {
              const detectedId = match[1];
              const alreadyMarked = Boolean(currentAcc.metadata?.studioSignedIn);
              if (detectedId !== lastDetectedStudioChannelId || !alreadyMarked) {
                lastDetectedStudioChannelId = detectedId;
                if (isOAuthAccount) {
                  db.updateAccountProfile(currentAcc.id, {
                    metadata: {
                      studioUrl: `https://studio.youtube.com/channel/${detectedId}`,
                      studioSignedIn: true,
                    },
                  });
                } else {
                  const liveProfile = await fetchPublicChannelProfile(
                    'youtube',
                    `https://www.youtube.com/channel/${detectedId}`,
                  );
                  db.updateAccountProfile(currentAcc.id, {
                    displayName: liveProfile.displayName || currentAcc.displayName,
                    handle: liveProfile.handle || currentAcc.handle,
                    avatarUrl: liveProfile.avatarUrl || currentAcc.avatarUrl,
                    followers: liveProfile.followers || currentAcc.followers,
                    totalViews: liveProfile.totalViews || currentAcc.totalViews,
                    status: 'connected',
                    metadata: {
                      studioUrl: `https://studio.youtube.com/channel/${detectedId}`,
                      channelUrl: liveProfile.channelUrl,
                      channelId: detectedId,
                      videoCount: liveProfile.videoCount,
                      profileVerified: true,
                      studioSignedIn: true,
                    },
                  });
                  emitToRenderer({
                    type: 'log',
                    level: 'success',
                    message: `Verified YouTube Studio sign-in for ${liveProfile.displayName} (${liveProfile.handle}).`,
                    timestamp: new Date().toISOString(),
                  });
                }
                emitToRenderer({ type: 'analytics_update', timestamp: new Date().toISOString() });
              }
            }
          } else if (platform === 'tiktok') {
            if (/tiktok\.com\/tiktokstudio/i.test(navUrl) && !/login/i.test(navUrl)) {
              db.updateAccountProfile(currentAcc.id, {
                status: 'connected',
                metadata: { studioSignedIn: true },
              });
              emitToRenderer({ type: 'analytics_update', timestamp: new Date().toISOString() });
            }
          } else if (platform === 'x') {
            if (/x\.com\/home/i.test(navUrl)) {
              db.updateAccountProfile(currentAcc.id, {
                status: 'connected',
                metadata: { studioSignedIn: true },
              });
              emitToRenderer({ type: 'analytics_update', timestamp: new Date().toISOString() });
            }
          }
        } catch {
          /* non-fatal detection */
        }
      };

      studioWin.webContents.on('did-navigate', (_ev, url) => void inspectStudioNavigation(url));
      studioWin.webContents.on('did-navigate-in-page', (_ev, url) => void inspectStudioNavigation(url));
      studioWin.webContents.on('did-finish-load', () => {
        if (!studioWin.isDestroyed()) void inspectStudioNavigation(studioWin.webContents.getURL());
      });
      void studioWin.loadURL(urls[platform]);

      const existing = existingAccountId ? db.getAccountRaw(existingAccountId) : null;
      const isExistingOAuth = existing?.connectionType === 'oauth_direct';

      // Only fetch public channel profile if not already an authoritative OAuth account
      if (normalized && !isExistingOAuth) {
        try {
          const stats = await ytdlp.fetchPublicChannelStats(platform, normalized.channelUrl);
          displayName = stats.displayName || displayName;
          handle = stats.handle || handle;
          avatarUrl = stats.avatarUrl || '';
          channelUrl = stats.channelUrl || channelUrl;
          channelId = stats.channelId || channelId;
          verified = stats.verified;
          followers = stats.followers;
          totalViews = stats.totalViews;
          videoCount = stats.videoCount;
          recentVideos = stats.recentVideos;
          totalLikes = recentVideos.reduce((s, v) => s + v.likes, 0);
          const recentViewsSum = recentVideos.reduce((s, v) => s + v.views, 0);
          const engDenom = recentViewsSum > 0 ? recentViewsSum : totalViews;
          engagementRate = engDenom > 0 ? Number(((totalLikes / engDenom) * 100).toFixed(2)) : 0;
        } catch {
          /* continue cleanly even if offline */
        }
      }

      const acc = existing
        ? isExistingOAuth
          ? existing
          : db.updateAccountProfile(existing.id, {
              displayName: verified ? displayName : existing.displayName,
              handle: normalized ? handle : existing.handle,
              avatarUrl: avatarUrl || existing.avatarUrl,
              followers: followers || existing.followers,
              totalViews: totalViews || existing.totalViews,
              totalLikes: totalLikes || existing.totalLikes,
              engagementRate: engagementRate || existing.engagementRate,
              status: 'connected',
              metadata: {
                studioUrl: urls[platform],
                channelUrl,
                channelId,
                videoCount: videoCount || existing.metadata?.videoCount || 0,
                profileVerified: verified || Boolean(existing.metadata?.profileVerified),
              },
            })!
        : db.upsertAccount({
            platform,
            displayName,
            handle,
            avatarUrl,
            externalAccountId: `studio_${platform}_${(channelId || handle).toLowerCase()}`,
            connectionType: 'studio_session',
            status: 'connected',
            followers,
            totalViews,
            totalLikes,
            engagementRate,
            metadata: {
              studioUrl: urls[platform],
              channelUrl,
              channelId,
              videoCount,
              profileVerified: verified,
              studioSignedIn: false,
            },
          });

      targetAccountId = acc.id;

      const now = new Date().toISOString();
      if (!isExistingOAuth && (recentVideos.length > 0 || followers > 0 || totalViews > 0)) {
        db.insertSnapshot({
          accountId: acc.id,
          platform,
          recordedAt: now,
          followers,
          views: totalViews,
          likes: totalLikes,
          comments: 0,
          shares: 0,
          impressions: totalViews,
          engagementRate,
        });
        for (const v of recentVideos) {
          db.upsertPostPerformance({
            scheduledPostId: null,
            accountId: acc.id,
            platform,
            externalPostId: v.id,
            title: v.title,
            thumbnailUrl: v.thumbnailUrl,
            postUrl: v.postUrl,
            contentType: v.contentType,
            durationSec: v.durationSec,
            publishedAt: v.publishedAt,
            views: v.views,
            likes: v.likes,
            comments: 0,
            shares: 0,
            avgWatchSec: 0,
            engagementRate: v.views > 0 ? Number(((v.likes / v.views) * 100).toFixed(2)) : 0,
            syncedAt: now,
          });
        }
      }

      // Catch up if Studio window already finished navigating while we were saving the account
      if (!studioWin.isDestroyed()) {
        void inspectStudioNavigation(studioWin.webContents.getURL());
      }

      emitToRenderer({ type: 'analytics_update', timestamp: now });
      return acc;
    },
  );

  ipcMain.handle('accounts:refreshProfile', async (_e, id: string) => {
    const existing = db.getAccountRaw(id);
    if (!existing) throw new Error('Social account not found.');
    try {
      const updated = await analytics.syncAccount(existing);
      const now = new Date().toISOString();
      emitToRenderer({ type: 'analytics_update', timestamp: now });
      emitToRenderer({ type: 'post_update', timestamp: now });
      emitToRenderer({ type: 'clip_update', timestamp: now });
      return updated;
    } catch (err) {
      // Ensure renderer immediately reflects status changes like 'expired' even when refresh fails
      emitToRenderer({ type: 'analytics_update', timestamp: new Date().toISOString() });
      throw err;
    }
  });
  ipcMain.handle('accounts:connectPostiz', (_e, apiKey: string, baseUrl: string) =>
    oauth.connectPostizBridge(apiKey, baseUrl),
  );
  ipcMain.handle('accounts:delete', (_e, id: string) => {
    db.deleteAccount(id);
    return true;
  });

  // Scheduler & Publishing
  ipcMain.handle('schedule:list', () => db.listScheduledPosts());
  ipcMain.handle('schedule:create', (_e, input) => {
    const settings = db.getSettings(defaultOutputDir);
    const scheduledFor =
      input.scheduledFor || pipeline.computeNextScheduleSlot(input.accountId, settings.autoScheduleSlots);
    const created = db.createScheduledPost({ ...input, scheduledFor });
    db.updateClip(input.clipId, { status: 'scheduled' });
    return created;
  });
  ipcMain.handle('schedule:update', (_e, id: string, patch) => db.updateScheduledPost(id, patch));
  ipcMain.handle('schedule:delete', (_e, id: string) => {
    db.deleteScheduledPost(id);
    return true;
  });
  ipcMain.handle('schedule:publishNow', (_e, id: string) => scheduler.publishPostNow(id));
  ipcMain.handle('schedule:publishClipNow', async (_e, input) => {
    const created = db.createScheduledPost({
      ...input,
      scheduledFor: new Date().toISOString(),
    });
    return scheduler.publishPostNow(created.id);
  });
  ipcMain.handle('schedule:markPublished', (_e, id: string) => {
    scheduler.markPostPublished(id);
    return true;
  });
  ipcMain.handle('schedule:clearFailed', () => {
    const removed = db.clearUnverifiedOrFailedPosts();
    const now = new Date().toISOString();
    emitToRenderer({ type: 'post_update', timestamp: now });
    emitToRenderer({ type: 'clip_update', timestamp: now });
    return removed;
  });

  // Analytics Monitor
  ipcMain.handle('analytics:overview', (_e, accountId?: string, days = 14) =>
    analytics.getOverview(accountId, days),
  );
  ipcMain.handle('analytics:syncAll', async () => {
    const res = await analytics.syncAllAccounts();
    const now = new Date().toISOString();
    emitToRenderer({ type: 'analytics_update', timestamp: now });
    emitToRenderer({ type: 'post_update', timestamp: now });
    emitToRenderer({ type: 'clip_update', timestamp: now });
    return res;
  });

  // App Updates (GitHub Releases: LONERXONE-ops/clipsforge)
  ipcMain.handle('updates:check', () => updater.checkForUpdates());
  ipcMain.handle('updates:download', async (_e, downloadUrl: string, fileName: string) => {
    const savedPath = await updater.downloadUpdateAsset(downloadUrl, fileName, (pct) => {
      emitToRenderer({
        type: 'update_download',
        progress: pct,
        message: `Downloading ${fileName}... ${pct}%`,
        timestamp: new Date().toISOString(),
      });
    });
    emitToRenderer({
      type: 'log',
      level: 'success',
      message: `Update downloaded and ready to install: ${fileName}`,
      timestamp: new Date().toISOString(),
    });
    return savedPath;
  });
  ipcMain.handle('updates:install', async (_e, filePath: string) => {
    await updater.launchDownloadedInstaller(filePath);
    isQuitting = true;
    setTimeout(() => app.quit(), 400);
    return true;
  });
}

if (process.platform === 'win32') {
  app.setAppUserModelId('com.cliforge.desktop');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showAndFocusMainWindow();
  });

  app.whenReady().then(async () => {
  const userDataDir = app.getPath('userData');
  defaultOutputDir = path.join(app.getPath('videos'), 'Cliforge');
  fs.mkdirSync(defaultOutputDir, { recursive: true });

  db = new CliforgeDatabase(userDataDir);
  await db.init();

  binaries = new BinaryManager(userDataDir);
  ytdlp = new YtDlpService(binaries);
  renderer = new VideoRendererService(binaries);
  detector = new ClipDetectorService(binaries, getResourcesDir());
  vault = new SecretVault();
  oauth = new OAuthConnectorService(db, vault, defaultOutputDir);
  publishers = new SocialPublisherService(db, vault, defaultOutputDir);
  analytics = new AnalyticsMonitorService(db, publishers, ytdlp);
  pipeline = new PipelineOrchestrator(db, ytdlp, detector, renderer, vault, defaultOutputDir, emitToRenderer);
  scheduler = new BackgroundScheduler(db, publishers, analytics, ytdlp, pipeline, defaultOutputDir, emitToRenderer);
  updater = new AppUpdaterService(userDataDir);

  registerMediaProtocol();
  registerIpcHandlers();
  setupTray();
  createWindow();
  scheduler.start();

  // Auto-repair any previously saved accounts with raw URL handles or missing channel PFPs/names
  setTimeout(() => {
    void analytics
      .repairAndHydrateAccounts()
      .then((repairedCount) => {
        if (repairedCount > 0) {
          emitToRenderer({
            type: 'log',
            level: 'success',
            message: `Auto-verified and updated profile details for ${repairedCount} connected account(s).`,
            timestamp: new Date().toISOString(),
          });
          emitToRenderer({ type: 'analytics_update', timestamp: new Date().toISOString() });
        }
      })
      .catch(() => {
        /* ignore offline startup */
      });
  }, 1500);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else showAndFocusMainWindow();
    });
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  scheduler?.stop();
  oauth?.stop();
  db?.flushNow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
