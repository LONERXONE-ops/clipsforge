import { contextBridge, ipcRenderer } from 'electron';
import type {
  AnalyticsOverview,
  AppSettings,
  AutopilotStatus,
  BinaryStatus,
  CaptionStyle,
  ClipItem,
  FramingMode,
  PipelineEvent,
  PublishOutcome,
  ScheduledPost,
  SocialAccount,
  SocialPlatform,
  SourceVideo,
  StorageSummary,
  SyncAllResult,
  UpdateCheckResult,
  WatchlistChannel,
  YtDlpInstallResult,
} from '../src/types/cliforge';

const cliforgeApi = {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
  },
  dialog: {
    pickVideo: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickVideo'),
    pickVideos: (): Promise<string[]> => ipcRenderer.invoke('dialog:pickVideos'),
    pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickFolder'),
    saveCsv: (defaultName: string, csvContent: string): Promise<string | null> =>
      ipcRenderer.invoke('dialog:saveCsv', defaultName, csvContent),
  },
  shell: {
    openPath: (filePath: string) => ipcRenderer.invoke('shell:openPath', filePath),
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  },
  binaries: {
    status: (): Promise<BinaryStatus> => ipcRenderer.invoke('binaries:status'),
    checkYtDlpUpdate: (): Promise<BinaryStatus> => ipcRenderer.invoke('binaries:checkYtDlpUpdate'),
    installYtDlp: (force?: boolean): Promise<YtDlpInstallResult> => ipcRenderer.invoke('binaries:installYtDlp', force),
    installDeno: (): Promise<BinaryStatus> => ipcRenderer.invoke('binaries:installDeno'),
    locateYtDlp: (): Promise<BinaryStatus | null> => ipcRenderer.invoke('binaries:locateYtDlp'),
    openBinFolder: (): Promise<void> => ipcRenderer.invoke('binaries:openBinFolder'),
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
    save: (patch: Partial<AppSettings>): Promise<AppSettings> => ipcRenderer.invoke('settings:save', patch),
    saveSecrets: (payload: Record<string, string>): Promise<AppSettings> => ipcRenderer.invoke('secrets:save', payload),
    getRedirectUris: (): Promise<{ youtube: string; tiktok: string; x: string }> =>
      ipcRenderer.invoke('oauth:redirectUris'),
  },
  sources: {
    list: (): Promise<SourceVideo[]> => ipcRenderer.invoke('sources:list'),
    ingestUrl: (params: {
      url: string;
      autoMode?: boolean;
      framingMode?: FramingMode;
      captionStyle?: CaptionStyle;
      minViralScore?: number;
      maxClips?: number;
      targetAccountIds?: string[];
    }): Promise<SourceVideo> => ipcRenderer.invoke('sources:ingestUrl', params),
    ingestLocal: (filePath: string, autoMode?: boolean): Promise<SourceVideo> =>
      ipcRenderer.invoke('sources:ingestLocal', filePath, autoMode),
    reanalyze: (sourceId: string): Promise<ClipItem[]> => ipcRenderer.invoke('sources:reanalyze', sourceId),
    retry: (sourceId: string): Promise<SourceVideo> => ipcRenderer.invoke('sources:retry', sourceId),
    cancel: (sourceId: string): Promise<boolean> => ipcRenderer.invoke('sources:cancel', sourceId),
    delete: (sourceId: string): Promise<boolean> => ipcRenderer.invoke('sources:delete', sourceId),
  },
  storage: {
    summary: (): Promise<StorageSummary> => ipcRenderer.invoke('storage:summary'),
    cleanOrphans: (): Promise<{ freedBytes: number; removedCount: number; summary: StorageSummary }> =>
      ipcRenderer.invoke('storage:cleanOrphans'),
    openOutputDir: (): Promise<void> => ipcRenderer.invoke('storage:openOutputDir'),
  },
  clips: {
    list: (sourceId?: string): Promise<ClipItem[]> => ipcRenderer.invoke('clips:list', sourceId),
    update: (id: string, patch: Partial<ClipItem>): Promise<ClipItem | null> =>
      ipcRenderer.invoke('clips:update', id, patch),
    render: (clipId: string): Promise<ClipItem> => ipcRenderer.invoke('clips:render', clipId),
    delete: (clipId: string): Promise<boolean> => ipcRenderer.invoke('clips:delete', clipId),
    deleteBatch: (clipIds: string[]): Promise<number> => ipcRenderer.invoke('clips:deleteBatch', clipIds),
    importFiles: (filePaths: string[]): Promise<ClipItem[]> => ipcRenderer.invoke('clips:importFiles', filePaths),
    createManual: (input: {
      sourceId: string;
      startSec: number;
      endSec: number;
      title?: string;
      framingMode?: FramingMode;
      captionStyle?: CaptionStyle;
    }): Promise<ClipItem> => ipcRenderer.invoke('clips:createManual', input),
    duplicate: (clipId: string): Promise<ClipItem> => ipcRenderer.invoke('clips:duplicate', clipId),
    captureThumb: (clipId: string, atSec: number): Promise<ClipItem> =>
      ipcRenderer.invoke('clips:captureThumb', clipId, atSec),
    exportCopy: (clipId: string): Promise<string | null> => ipcRenderer.invoke('clips:exportCopy', clipId),
  },
  watchlist: {
    list: (): Promise<WatchlistChannel[]> => ipcRenderer.invoke('watchlist:list'),
    create: (
      input: Omit<WatchlistChannel, 'id' | 'createdAt' | 'lastCheckedAt' | 'lastVideoId'>,
    ): Promise<WatchlistChannel> => ipcRenderer.invoke('watchlist:create', input),
    update: (id: string, patch: Partial<WatchlistChannel>): Promise<WatchlistChannel | null> =>
      ipcRenderer.invoke('watchlist:update', id, patch),
    delete: (id: string): Promise<boolean> => ipcRenderer.invoke('watchlist:delete', id),
    checkNow: (id: string): Promise<{ foundNew: boolean; videoTitle?: string }> =>
      ipcRenderer.invoke('watchlist:checkNow', id),
    checkAll: (): Promise<{ checked: number; foundNew: number; errors: string[] }> =>
      ipcRenderer.invoke('watchlist:checkAll'),
  },
  autopilot: {
    status: (): Promise<AutopilotStatus> => ipcRenderer.invoke('autopilot:status'),
  },
  accounts: {
    list: (): Promise<SocialAccount[]> => ipcRenderer.invoke('accounts:list'),
    connectOAuth: (platform: 'youtube' | 'tiktok' | 'x'): Promise<SocialAccount> =>
      ipcRenderer.invoke('accounts:connectOAuth', platform),
    connectPublicChannel: (platform: 'youtube' | 'tiktok' | 'x', handleOrUrl: string): Promise<SocialAccount> =>
      ipcRenderer.invoke('accounts:connectPublicChannel', platform, handleOrUrl),
    openStudioLogin: (
      platform: 'youtube' | 'tiktok' | 'x',
      handle?: string,
      existingAccountId?: string,
    ): Promise<SocialAccount> => ipcRenderer.invoke('accounts:openStudioLogin', platform, handle, existingAccountId),
    refreshProfile: (id: string): Promise<SocialAccount> => ipcRenderer.invoke('accounts:refreshProfile', id),
    connectPostiz: (apiKey: string, baseUrl: string): Promise<SocialAccount[]> =>
      ipcRenderer.invoke('accounts:connectPostiz', apiKey, baseUrl),
    delete: (id: string): Promise<boolean> => ipcRenderer.invoke('accounts:delete', id),
  },
  schedule: {
    list: (): Promise<ScheduledPost[]> => ipcRenderer.invoke('schedule:list'),
    create: (input: {
      clipId: string;
      accountId: string;
      platform: SocialPlatform;
      title: string;
      description: string;
      hashtags: string;
      privacyLevel: ScheduledPost['privacyLevel'];
      scheduledFor?: string;
    }): Promise<ScheduledPost> => ipcRenderer.invoke('schedule:create', input),
    update: (id: string, patch: Partial<ScheduledPost>): Promise<ScheduledPost | null> =>
      ipcRenderer.invoke('schedule:update', id, patch),
    delete: (id: string): Promise<boolean> => ipcRenderer.invoke('schedule:delete', id),
    publishNow: (id: string): Promise<PublishOutcome> => ipcRenderer.invoke('schedule:publishNow', id),
    publishClipNow: (input: {
      clipId: string;
      accountId: string;
      platform: SocialPlatform;
      title: string;
      description: string;
      hashtags: string;
      privacyLevel: ScheduledPost['privacyLevel'];
    }): Promise<PublishOutcome> => ipcRenderer.invoke('schedule:publishClipNow', input),
    markPublished: (id: string): Promise<boolean> => ipcRenderer.invoke('schedule:markPublished', id),
    clearFailed: (): Promise<number> => ipcRenderer.invoke('schedule:clearFailed'),
  },
  analytics: {
    overview: (accountId?: string, days?: number): Promise<AnalyticsOverview> =>
      ipcRenderer.invoke('analytics:overview', accountId, days),
    syncAll: (): Promise<SyncAllResult> => ipcRenderer.invoke('analytics:syncAll'),
  },
  updates: {
    check: (): Promise<UpdateCheckResult> => ipcRenderer.invoke('updates:check'),
    download: (downloadUrl: string, fileName: string): Promise<string> =>
      ipcRenderer.invoke('updates:download', downloadUrl, fileName),
    install: (filePath: string): Promise<boolean> => ipcRenderer.invoke('updates:install', filePath),
  },
  onEvent: (cb: (event: PipelineEvent) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: PipelineEvent) => cb(data);
    ipcRenderer.on('cliforge:event', handler);
    return () => ipcRenderer.removeListener('cliforge:event', handler);
  },
};

contextBridge.exposeInMainWorld('cliforge', cliforgeApi);

export type CliforgeBridge = typeof cliforgeApi;
