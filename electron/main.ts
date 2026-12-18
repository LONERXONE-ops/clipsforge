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
        { label: 'Open Cliforge', click: () => mainWindow?.show() },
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
    tray.on('double-click', () => mainWindow?.show());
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
  ipcMain.handle('shell:openPath', async (_e, filePath: string) => {
    if (filePath && fs.existsSync(filePath)) shell.showItemInFolder(filePath);
  });
  ipcMain.handle('shell:openExternal', async (_e, url: string) => {
    if (url && /^https?:\/\//i.test(url)) await shell.openExternal(url);
  });

  // Binaries & System
  ipcMain.handle('binaries:status', () => binaries.getStatus());
  ipcMain.handle('binaries:installYtDlp', async () => {
    const p = await binaries.installOrUpdateYtDlp((pct) => {
      emitToRenderer({
        type: 'log',
        level: 'info',
        message: `Downloading official yt-dlp binary... ${pct}%`,
        progress: pct,
        timestamp: new Date().toISOString(),
      });
    });
    emitToRenderer({
      type: 'log',
      level: 'success',
      message: `yt-dlp installed and ready at ${p}`,
      timestamp: new Date().toISOString(),
    });
    return binaries.getStatus();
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

  // Sources & Ingestion
  ipcMain.handle('sources:list', () => db.listSources());
  ipcMain.handle('sources:ingestUrl', (_e, params) => pipeline.ingestUrl(params));
  ipcMain.handle('sources:ingestLocal', (_e, filePath: string, autoMode = false) =>
    pipeline.ingestLocalFile(filePath, autoMode),
  );
  ipcMain.handle('sources:reanalyze', (_e, sourceId: string) => pipeline.reanalyzeSource(sourceId));
  ipcMain.handle('sources:delete', (_e, sourceId: string) => {
    db.deleteSource(sourceId);
    return true;
  });

  // Clips & Direct Clip Library Import
  ipcMain.handle('clips:list', (_e, sourceId?: string) => db.listClips(sourceId));
  ipcMain.handle('clips:update', (_e, id: string, patch) => db.updateClip(id, patch));
  ipcMain.handle('clips:render', (_e, clipId: string) => pipeline.renderClip(clipId));
  ipcMain.handle('clips:delete', (_e, clipId: string) => {
    db.deleteClip(clipId);
    return true;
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

  // Watchlist
  ipcMain.handle('watchlist:list', () => db.listWatchlist());
  ipcMain.handle('watchlist:create', (_e, input) => db.createWatchlist(input));
  ipcMain.handle('watchlist:update', (_e, id: string, patch) => db.updateWatchlist(id, patch));
  ipcMain.handle('watchlist:delete', (_e, id: string) => {
    db.deleteWatchlist(id);
    return true;
  });
  ipcMain.handle('watchlist:checkNow', (_e, id: string) => scheduler.checkWatchlistChannelNow(id));

  // Social Accounts & Connectors
  ipcMain.handle('accounts:list', () => db.listAccounts());
  ipcMain.handle('accounts:connectOAuth', (_e, platform: 'youtube' | 'tiktok' | 'x') =>
    oauth.startOAuthConnect(platform),
  );
  ipcMain.handle('accounts:connectPublicChannel', async (_e, platform: 'youtube' | 'tiktok' | 'x', handleOrUrl: string) => {
    const clean = handleOrUrl.trim();
    if (!clean) throw new Error('Enter a channel @handle or URL.');
    let displayName = clean;
    let handle = clean.startsWith('@') ? clean : `@${clean.replace(/^https?:\/\/[^/]+\/@?/i, '').split(/[/?]/)[0]}`;
    let channelUrl = clean;
    let followers = 0;
    let totalViews = 0;
    let recentVideos: Array<{ id: string; title: string; views: number; likes: number; publishedAt: string }> = [];

    try {
      const stats = await ytdlp.fetchPublicChannelStats(platform, clean);
      displayName = stats.displayName;
      handle = stats.handle;
      channelUrl = stats.channelUrl;
      followers = stats.followers;
      totalViews = stats.totalViews;
      recentVideos = stats.recentVideos;
    } catch {
      // Still register channel handle cleanly so user can monitor or open Studio even if yt-dlp isn't installed yet
      if (!/^https?:\/\//i.test(clean)) {
        channelUrl =
          platform === 'youtube'
            ? `https://www.youtube.com/${handle}`
            : platform === 'tiktok'
              ? `https://www.tiktok.com/${handle}`
              : `https://x.com/${handle.replace(/^@/, '')}`;
      }
      displayName = handle.replace(/^@/, '');
    }

    const totalLikes = recentVideos.reduce((s, v) => s + v.likes, 0);
    const eng = totalViews > 0 ? Number(((totalLikes / totalViews) * 100).toFixed(2)) : 0;

    const acc = db.upsertAccount({
      platform,
      displayName,
      handle,
      externalAccountId: `pub_${platform}_${handle.toLowerCase()}`,
      connectionType: 'public_channel',
      status: 'connected',
      followers,
      totalViews,
      totalLikes,
      engagementRate: eng,
      metadata: { channelUrl },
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
  ipcMain.handle('accounts:openStudioLogin', async (_e, platform: 'youtube' | 'tiktok' | 'x', handle?: string) => {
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
    void studioWin.loadURL(urls[platform]);

    const cleanHandle = (handle || `@${platform}_studio`).trim();
    const formattedHandle = cleanHandle.startsWith('@') ? cleanHandle : `@${cleanHandle}`;
    const acc = db.upsertAccount({
      platform,
      displayName: `${platform === 'youtube' ? 'YouTube Studio' : platform === 'tiktok' ? 'TikTok Studio' : 'X Studio'} (${formattedHandle})`,
      handle: formattedHandle,
      externalAccountId: `studio_${platform}_${formattedHandle.toLowerCase()}`,
      connectionType: 'studio_session',
      status: 'connected',
      metadata: {
        studioUrl: urls[platform],
        channelUrl:
          platform === 'youtube'
            ? `https://www.youtube.com/${formattedHandle}`
            : platform === 'tiktok'
              ? `https://www.tiktok.com/${formattedHandle}`
              : `https://x.com/${formattedHandle.replace(/^@/, '')}`,
      },
    });
    return acc;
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

  // Analytics Monitor
  ipcMain.handle('analytics:overview', (_e, accountId?: string, days = 14) =>
    analytics.getOverview(accountId, days),
  );
  ipcMain.handle('analytics:syncAll', async () => {
    const res = await analytics.syncAllAccounts();
    emitToRenderer({ type: 'analytics_update', timestamp: new Date().toISOString() });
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

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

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
