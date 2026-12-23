export type SocialPlatform = 'youtube' | 'tiktok' | 'x' | 'postiz';
export type SourcePlatform = 'youtube' | 'twitch' | 'local';
export type SourceStatus = 'queued' | 'downloading' | 'analyzing' | 'ready' | 'error';
export type SourcePhase =
  | 'queued'
  | 'finding_video'
  | 'downloading_video'
  | 'downloading_audio'
  | 'merging'
  | 'fetching_captions'
  | 'analyzing'
  | 'auto_rendering'
  | 'ready'
  | 'error';
export type ClipStatus = 'detected' | 'rendering' | 'rendered' | 'scheduled' | 'published' | 'error';
export type FramingMode = 'smart_vertical' | 'split_gaming' | 'blur_pad' | 'original';
export type CaptionStyle = 'royal_solid' | 'monochrome_bold' | 'hormozi_gold' | 'clean_minimal' | 'none';
export type ClipEngineMode = 'local_fast' | 'clipsai_python' | 'hybrid_cloud';
export type ThemeMode = 'solid_dark' | 'solid_light';
export type SidebarMode = 'rail' | 'expanded';
export type LayoutDensity = 'comfortable' | 'compact';

export interface TranscriptCue {
  start: number;
  end: number;
  text: string;
}

export interface SourceVideo {
  id: string;
  url: string;
  platform: SourcePlatform;
  title: string;
  channelName: string;
  channelUrl: string;
  durationSec: number;
  thumbnailUrl: string;
  localVideoPath: string | null;
  transcriptPath: string | null;
  status: SourceStatus;
  phase?: SourcePhase;
  phaseLabel?: string;
  progress: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speedBytesPerSec?: number;
  etaSec?: number | null;
  fileSizeBytes?: number;
  errorMessage: string | null;
  autoMode: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ClipItem {
  id: string;
  sourceId: string;
  sourceTitle?: string;
  title: string;
  captionText: string;
  hashtags: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  viralScore: number;
  scoreBreakdown: {
    hook: number;
    energy: number;
    pacing: number;
    quotability: number;
  };
  reason: string;
  engineUsed: string;
  framingMode: FramingMode;
  cropOffsetX: number;
  captionStyle: CaptionStyle;
  transcriptExcerpt: string;
  cues: TranscriptCue[];
  outputPath: string | null;
  thumbnailPath: string | null;
  status: ClipStatus;
  renderProgress: number;
  errorMessage: string | null;
  createdAt: string;
}

export interface WatchlistChannel {
  id: string;
  name: string;
  platform: 'youtube' | 'twitch';
  channelUrl: string;
  enabled: boolean;
  pollIntervalMin: number;
  minViralScore: number;
  maxClipsPerVideo: number;
  defaultFraming: FramingMode;
  defaultCaptionStyle: CaptionStyle;
  autoSchedule: boolean;
  targetAccountIds: string[];
  lastCheckedAt: string | null;
  lastVideoId: string | null;
  lastVideoTitle?: string | null;
  lastError?: string | null;
  createdAt: string;
}

export interface SocialAccount {
  id: string;
  platform: SocialPlatform;
  displayName: string;
  handle: string;
  avatarUrl: string;
  externalAccountId: string;
  connectionType: 'oauth_direct' | 'studio_session' | 'public_channel' | 'postiz_bridge';
  status: 'connected' | 'expired' | 'error';
  followers: number;
  totalViews: number;
  totalLikes: number;
  engagementRate: number;
  lastSyncedAt: string | null;
  tokenExpiresAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ScheduledPost {
  id: string;
  clipId: string;
  clipTitle?: string;
  clipThumbnailPath?: string | null;
  clipOutputPath?: string | null;
  accountId: string;
  accountHandle?: string;
  platform: SocialPlatform;
  title: string;
  description: string;
  hashtags: string;
  privacyLevel: 'PUBLIC' | 'UNLISTED' | 'PRIVATE' | 'SELF_ONLY';
  scheduledFor: string;
  publishedAt: string | null;
  externalPostId: string | null;
  externalPostUrl: string | null;
  status: 'scheduled' | 'publishing' | 'published' | 'failed' | 'draft_inbox' | 'awaiting_upload' | 'not_found';
  verifiedOnPlatform?: boolean;
  verificationNote?: string | null;
  lastVerifiedAt?: string | null;
  retryCount: number;
  errorMessage: string | null;
  createdAt: string;
}

export interface PublishOutcome {
  postId: string;
  clipId: string;
  mode: 'direct_api' | 'studio_assisted';
  status: 'published' | 'draft_inbox' | 'awaiting_upload';
  externalPostUrl: string;
  videoPath: string;
  title: string;
  description: string;
  hashtags: string;
  platform: SocialPlatform;
  accountHandle: string;
  accountDisplayName: string;
  message: string;
}

export interface AnalyticsSnapshot {
  id: string;
  accountId: string;
  platform: SocialPlatform;
  recordedAt: string;
  followers: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  engagementRate: number;
}

export interface PostPerformance {
  id: string;
  scheduledPostId: string | null;
  accountId: string;
  platform: SocialPlatform;
  externalPostId: string;
  title: string;
  thumbnailUrl?: string;
  postUrl?: string;
  contentType?: 'short' | 'video' | 'post';
  durationSec?: number;
  privacyStatus?: 'public' | 'private' | 'unlisted' | 'unknown';
  uploadStatus?: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  avgWatchSec: number;
  engagementRate: number;
  syncedAt: string;
}

export interface AnalyticsOverview {
  totalViews: number;
  totalFollowers: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  avgEngagementRate: number;
  viewsDeltaPct: number;
  followersDeltaPct: number;
  avgViewsPerVideo: number;
  medianViewsPerVideo: number;
  totalVideosTracked: number;
  snapshotDaysCount: number;
  hasExactTimestamps: boolean;
  uploadsLast7d: number;
  uploadsLast30d: number;
  avgViewsPerDay: number;
  privateVideosCount: number;
  unverifiedPostsCount: number;
  verifiedLivePostsCount: number;
  insights: Array<{
    id: string;
    label: string;
    value: string;
    detail: string;
    tone: 'royal' | 'success' | 'warn' | 'neutral';
  }>;
  byPlatform: Array<{
    platform: SocialPlatform;
    accounts: number;
    followers: number;
    views: number;
    likes: number;
    engagementRate: number;
  }>;
  timeSeries: Array<{
    date: string;
    youtube: number;
    tiktok: number;
    x: number;
    totalViews: number;
    followers: number;
  }>;
  recentPostSeries: Array<{
    label: string;
    fullTitle: string;
    views: number;
    likes: number;
    platform: SocialPlatform;
    publishedAt: string;
  }>;
  topPosts: PostPerformance[];
  hourlyPerformance: Array<{
    hour: string;
    avgViews: number;
    posts: number;
  }>;
  dayOfWeekPerformance: Array<{
    day: string;
    avgViews: number;
    posts: number;
  }>;
  timeBlockPerformance: Array<{
    block: string;
    range: string;
    avgViews: number;
    posts: number;
  }>;
  formatSplit: {
    shorts: { count: number; views: number; avgViews: number; avgEngagement: number };
    videos: { count: number; views: number; avgViews: number; avgEngagement: number };
  };
}

export interface AppSettings {
  themeMode: ThemeMode;
  sidebarMode: SidebarMode;
  layoutDensity: LayoutDensity;
  showBottomDock: boolean;
  reducedMotion: boolean;
  clipEngine: ClipEngineMode;
  cloudAiProvider: 'none' | 'groq' | 'openai' | 'gemini';
  cloudAiModel: string;
  hasCloudApiKey: boolean;
  hasHuggingFaceToken: boolean;
  hasPostizApiKey: boolean;
  postizBaseUrl: string;
  oauthRelayUrl: string;
  hasYoutubeClientCreds: boolean;
  hasTiktokClientCreds: boolean;
  hasXClientCreds: boolean;
  defaultFraming: FramingMode;
  defaultCaptionStyle: CaptionStyle;
  minClipSec: number;
  maxClipSec: number;
  maxClipsPerVideo: number;
  autoScheduleSlots: string[];
  autopilotEnabled: boolean;
  autopilotMinViralScore: number;
  analyticsPollIntervalMin: number;
  minimizeToTray: boolean;
  outputDirectory: string;
}

export interface StorageSummary {
  outputDirectory: string;
  sourcesBytes: number;
  sourcesCount: number;
  clipsBytes: number;
  clipsCount: number;
  orphanBytes: number;
  orphanCount: number;
  totalBytes: number;
}

export interface SyncAllResult {
  synced: number;
  errors: string[];
  prunedStaleVideos: number;
  reconciledPosts: number;
  verifiedPosts: number;
}

export interface AutopilotStatus {
  enabled: boolean;
  activeChannels: number;
  totalChannels: number;
  duePostsCount: number;
  autoPostAccountsCount: number;
  lastCheckAt: string | null;
  checkingNow: boolean;
}

export interface BinaryDiagnostic {
  id: 'ytdlp' | 'jsruntime' | 'ffmpeg' | 'ffprobe';
  severity: 'error' | 'warn';
  title: string;
  detail: string;
  fixAction: 'install_ytdlp' | 'install_deno' | 'rescan';
  fixLabel: string;
}

export interface BinaryStatus {
  ytDlpInstalled: boolean;
  ytDlpVersion: string | null;
  ytDlpLatestVersion: string | null;
  ytDlpUpdateAvailable: boolean;
  ytDlpCheckedAt: string | null;
  ytDlpPath: string;
  ytDlpSource: 'managed' | 'system' | 'missing';
  ytDlpNote: string | null;
  jsRuntimeInstalled: boolean;
  jsRuntimeName: 'deno' | 'node' | 'bun' | null;
  jsRuntimeVersion: string | null;
  jsRuntimePath: string | null;
  ffmpegInstalled: boolean;
  ffmpegPath: string;
  ffprobeInstalled: boolean;
  ffprobePath: string;
  pythonInstalled: boolean;
  pythonVersion: string | null;
  clipsAiInstalled: boolean;
  hasNvidiaGpu: boolean;
  issues: BinaryDiagnostic[];
}

export interface YtDlpInstallResult {
  status: BinaryStatus;
  outcome: 'installed' | 'updated' | 'already_latest';
  previousVersion: string | null;
  currentVersion: string | null;
}

export interface ReleaseAsset {
  name: string;
  sizeBytes: number;
  downloadUrl: string;
  kind: 'installer' | 'portable' | 'other';
}

export interface ReleaseInfo {
  tagName: string;
  version: string;
  name: string;
  body: string;
  publishedAt: string;
  htmlUrl: string;
  prerelease: boolean;
  assets: ReleaseAsset[];
}

export interface UpdateCheckResult {
  currentVersion: string;
  repoUrl: string;
  checkedAt: string;
  updateAvailable: boolean;
  latestRelease: ReleaseInfo | null;
  allReleases: ReleaseInfo[];
  error: string | null;
}

export interface PipelineEvent {
  type: 'source_update' | 'clip_update' | 'post_update' | 'analytics_update' | 'update_download' | 'binary_download' | 'log';
  id?: string;
  message?: string;
  level?: 'info' | 'success' | 'warn' | 'error';
  progress?: number;
  timestamp: string;
}
