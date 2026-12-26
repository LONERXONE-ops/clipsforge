import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import type {
  AnalyticsSnapshot,
  AppSettings,
  ClipItem,
  PostPerformance,
  ScheduledPost,
  SocialAccount,
  SourceVideo,
  WatchlistChannel,
} from '../../src/types/cliforge';

export class CliforgeDatabase {
  private db!: Database;
  private dbPath: string;
  private dataDir: string;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(userDataDir: string) {
    this.dataDir = userDataDir;
    this.dbPath = path.join(userDataDir, 'cliforge.sqlite');
  }

  async init(): Promise<void> {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const wasmPath = path.join(__dirname, 'sql-wasm.wasm');
    const SQL = await initSqlJs({
      locateFile: () => wasmPath,
    });

    if (fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(fileBuffer);
    } else {
      this.db = new SQL.Database();
    }

    this.migrate();
    this.recoverInterruptedJobs();
    this.flushNow();
  }

  private recoverInterruptedJobs(): void {
    const now = new Date().toISOString();
    this.db.run(
      `UPDATE sources SET status = 'error', error_message = 'Interrupted when Cliforge closed. Click Retry to resume.', updated_at = ?
       WHERE status IN ('downloading', 'analyzing')`,
      [now],
    );
    this.db.run(
      `UPDATE clips SET status = 'detected', render_progress = 0, error_message = 'Render interrupted when Cliforge closed. Render again.'
       WHERE status = 'rendering'`,
    );
    this.db.run(
      `UPDATE scheduled_posts SET status = 'failed', error_message = 'Publishing interrupted when Cliforge closed. Retry from Queue.'
       WHERE status = 'publishing'`,
    );
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushNow(), 250);
  }

  flushNow(): void {
    if (!this.db) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      const data = this.db.export();
      const buf = Buffer.from(data);
      const tmpPath = `${this.dbPath}.tmp`;
      fs.writeFileSync(tmpPath, buf);
      try {
        fs.renameSync(tmpPath, this.dbPath);
      } catch {
        // Windows antivirus / Explorer lock fallback: write directly and clean up temp file
        fs.writeFileSync(this.dbPath, buf);
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* non-fatal transient disk lock; next mutation will persist */
    }
  }

  private migrate(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS kv_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sources (
        id TEXT PRIMARY KEY,
        url TEXT NOT NULL,
        platform TEXT NOT NULL,
        title TEXT NOT NULL,
        channel_name TEXT NOT NULL DEFAULT '',
        channel_url TEXT NOT NULL DEFAULT '',
        duration_sec REAL NOT NULL DEFAULT 0,
        thumbnail_url TEXT NOT NULL DEFAULT '',
        local_video_path TEXT,
        transcript_path TEXT,
        status TEXT NOT NULL DEFAULT 'queued',
        progress REAL NOT NULL DEFAULT 0,
        error_message TEXT,
        auto_mode INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clips (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL,
        title TEXT NOT NULL,
        caption_text TEXT NOT NULL DEFAULT '',
        hashtags TEXT NOT NULL DEFAULT '',
        start_sec REAL NOT NULL,
        end_sec REAL NOT NULL,
        duration_sec REAL NOT NULL,
        viral_score INTEGER NOT NULL DEFAULT 75,
        score_breakdown_json TEXT NOT NULL DEFAULT '{}',
        reason TEXT NOT NULL DEFAULT '',
        engine_used TEXT NOT NULL DEFAULT 'local_fast',
        framing_mode TEXT NOT NULL DEFAULT 'smart_vertical',
        crop_offset_x REAL NOT NULL DEFAULT 0,
        caption_style TEXT NOT NULL DEFAULT 'royal_solid',
        transcript_excerpt TEXT NOT NULL DEFAULT '',
        cues_json TEXT NOT NULL DEFAULT '[]',
        output_path TEXT,
        thumbnail_path TEXT,
        status TEXT NOT NULL DEFAULT 'detected',
        render_progress REAL NOT NULL DEFAULT 0,
        error_message TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS watchlist (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        platform TEXT NOT NULL,
        channel_url TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        poll_interval_min INTEGER NOT NULL DEFAULT 30,
        min_viral_score INTEGER NOT NULL DEFAULT 75,
        max_clips_per_video INTEGER NOT NULL DEFAULT 4,
        default_framing TEXT NOT NULL DEFAULT 'smart_vertical',
        default_caption_style TEXT NOT NULL DEFAULT 'royal_solid',
        auto_schedule INTEGER NOT NULL DEFAULT 1,
        target_account_ids_json TEXT NOT NULL DEFAULT '[]',
        last_checked_at TEXT,
        last_video_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS social_accounts (
        id TEXT PRIMARY KEY,
        platform TEXT NOT NULL,
        display_name TEXT NOT NULL,
        handle TEXT NOT NULL,
        avatar_url TEXT NOT NULL DEFAULT '',
        external_account_id TEXT NOT NULL DEFAULT '',
        connection_type TEXT NOT NULL DEFAULT 'oauth_direct',
        status TEXT NOT NULL DEFAULT 'connected',
        access_token_enc TEXT,
        refresh_token_enc TEXT,
        token_expires_at TEXT,
        followers INTEGER NOT NULL DEFAULT 0,
        total_views INTEGER NOT NULL DEFAULT 0,
        total_likes INTEGER NOT NULL DEFAULT 0,
        engagement_rate REAL NOT NULL DEFAULT 0,
        last_synced_at TEXT,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scheduled_posts (
        id TEXT PRIMARY KEY,
        clip_id TEXT NOT NULL,
        account_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        hashtags TEXT NOT NULL DEFAULT '',
        privacy_level TEXT NOT NULL DEFAULT 'PUBLIC',
        scheduled_for TEXT NOT NULL,
        published_at TEXT,
        external_post_id TEXT,
        external_post_url TEXT,
        status TEXT NOT NULL DEFAULT 'scheduled',
        retry_count INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS analytics_snapshots (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        followers INTEGER NOT NULL DEFAULT 0,
        views INTEGER NOT NULL DEFAULT 0,
        likes INTEGER NOT NULL DEFAULT 0,
        comments INTEGER NOT NULL DEFAULT 0,
        shares INTEGER NOT NULL DEFAULT 0,
        impressions INTEGER NOT NULL DEFAULT 0,
        engagement_rate REAL NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS post_performance (
        id TEXT PRIMARY KEY,
        scheduled_post_id TEXT,
        account_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        external_post_id TEXT NOT NULL,
        title TEXT NOT NULL,
        published_at TEXT NOT NULL,
        views INTEGER NOT NULL DEFAULT 0,
        likes INTEGER NOT NULL DEFAULT 0,
        comments INTEGER NOT NULL DEFAULT 0,
        shares INTEGER NOT NULL DEFAULT 0,
        avg_watch_sec REAL NOT NULL DEFAULT 0,
        engagement_rate REAL NOT NULL DEFAULT 0,
        synced_at TEXT NOT NULL
      );

      DELETE FROM analytics_snapshots WHERE account_id IN (SELECT id FROM social_accounts WHERE connection_type = 'demo_sandbox');
      DELETE FROM post_performance WHERE account_id IN (SELECT id FROM social_accounts WHERE connection_type = 'demo_sandbox');
      DELETE FROM scheduled_posts WHERE account_id IN (SELECT id FROM social_accounts WHERE connection_type = 'demo_sandbox');
      DELETE FROM social_accounts WHERE connection_type = 'demo_sandbox';
    `);

    // Safe additive migrations for existing user SQLite databases
    const ppCols = this.queryAll<{ name: string }>('PRAGMA table_info(post_performance)').map((c) => c.name);
    if (!ppCols.includes('thumbnail_url')) {
      this.db.run("ALTER TABLE post_performance ADD COLUMN thumbnail_url TEXT NOT NULL DEFAULT ''");
    }
    if (!ppCols.includes('post_url')) {
      this.db.run("ALTER TABLE post_performance ADD COLUMN post_url TEXT NOT NULL DEFAULT ''");
    }
    if (!ppCols.includes('content_type')) {
      this.db.run("ALTER TABLE post_performance ADD COLUMN content_type TEXT NOT NULL DEFAULT 'short'");
    }
    if (!ppCols.includes('duration_sec')) {
      this.db.run('ALTER TABLE post_performance ADD COLUMN duration_sec REAL NOT NULL DEFAULT 0');
    }
    if (!ppCols.includes('privacy_status')) {
      this.db.run("ALTER TABLE post_performance ADD COLUMN privacy_status TEXT NOT NULL DEFAULT 'unknown'");
    }
    if (!ppCols.includes('upload_status')) {
      this.db.run("ALTER TABLE post_performance ADD COLUMN upload_status TEXT NOT NULL DEFAULT 'processed'");
    }

    const srcCols = this.queryAll<{ name: string }>('PRAGMA table_info(sources)').map((c) => c.name);
    if (!srcCols.includes('phase')) {
      this.db.run("ALTER TABLE sources ADD COLUMN phase TEXT NOT NULL DEFAULT 'queued'");
    }
    if (!srcCols.includes('phase_label')) {
      this.db.run("ALTER TABLE sources ADD COLUMN phase_label TEXT NOT NULL DEFAULT ''");
    }
    if (!srcCols.includes('file_size_bytes')) {
      this.db.run('ALTER TABLE sources ADD COLUMN file_size_bytes INTEGER NOT NULL DEFAULT 0');
    }

    const wlCols = this.queryAll<{ name: string }>('PRAGMA table_info(watchlist)').map((c) => c.name);
    if (!wlCols.includes('last_video_title')) {
      this.db.run('ALTER TABLE watchlist ADD COLUMN last_video_title TEXT');
    }
    if (!wlCols.includes('last_error')) {
      this.db.run('ALTER TABLE watchlist ADD COLUMN last_error TEXT');
    }

    const spCols = this.queryAll<{ name: string }>('PRAGMA table_info(scheduled_posts)').map((c) => c.name);
    if (!spCols.includes('verified_on_platform')) {
      this.db.run('ALTER TABLE scheduled_posts ADD COLUMN verified_on_platform INTEGER NOT NULL DEFAULT 0');
    }
    if (!spCols.includes('verification_note')) {
      this.db.run('ALTER TABLE scheduled_posts ADD COLUMN verification_note TEXT');
    }
    if (!spCols.includes('last_verified_at')) {
      this.db.run('ALTER TABLE scheduled_posts ADD COLUMN last_verified_at TEXT');
    }
  }

  private queryAll<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as unknown as T);
    }
    stmt.free();
    return rows;
  }

  private queryOne<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows[0] ?? null;
  }

  private exec(sql: string, params: SqlValue[] = []): void {
    const stmt = this.db.prepare(sql);
    stmt.run(params);
    stmt.free();
    this.scheduleSave();
  }

  // ---- KV Settings & Encrypted Secrets ----

  getKv(key: string): string | null {
    const row = this.queryOne<{ value: string }>('SELECT value FROM kv_settings WHERE key = ?', [key]);
    return row ? row.value : null;
  }

  setKv(key: string, value: string): void {
    this.exec(
      'INSERT INTO kv_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }

  deleteKv(key: string): void {
    this.exec('DELETE FROM kv_settings WHERE key = ?', [key]);
  }

  getSettings(defaultOutputDir: string): AppSettings {
    const raw = this.getKv('app_settings');
    let parsed: Partial<AppSettings> = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw) as Partial<AppSettings>;
      } catch {
        parsed = {};
      }
    }
    const validModes = new Set(['solid_dark', 'solid_light']);
    const themeMode = parsed.themeMode && validModes.has(parsed.themeMode) ? parsed.themeMode : 'solid_dark';
    const sidebarMode = parsed.sidebarMode === 'rail' || parsed.sidebarMode === 'expanded' ? parsed.sidebarMode : 'expanded';
    const layoutDensity = parsed.layoutDensity === 'compact' || parsed.layoutDensity === 'comfortable' ? parsed.layoutDensity : 'comfortable';
    const validCaptions = new Set(['royal_solid', 'monochrome_bold', 'hormozi_gold', 'clean_minimal', 'none']);
    const defaultCaptionStyle =
      parsed.defaultCaptionStyle && validCaptions.has(parsed.defaultCaptionStyle)
        ? parsed.defaultCaptionStyle
        : 'royal_solid';

    return {
      themeMode,
      sidebarMode,
      layoutDensity,
      showBottomDock: parsed.showBottomDock ?? true,
      reducedMotion: parsed.reducedMotion ?? false,
      clipEngine: parsed.clipEngine ?? 'local_fast',
      cloudAiProvider: parsed.cloudAiProvider ?? 'none',
      cloudAiModel: parsed.cloudAiModel ?? 'llama-3.3-70b-versatile',
      hasCloudApiKey: Boolean(this.getKv('secret_cloud_api_key')),
      hasHuggingFaceToken: Boolean(this.getKv('secret_hf_token')),
      hasPostizApiKey: Boolean(this.getKv('secret_postiz_api_key')),
      postizBaseUrl: parsed.postizBaseUrl ?? 'https://api.postiz.com/public/v1',
      oauthRelayUrl: parsed.oauthRelayUrl ?? '',
      hasYoutubeClientCreds: Boolean(this.getKv('secret_youtube_client_id') && this.getKv('secret_youtube_client_secret')),
      hasTiktokClientCreds: Boolean(this.getKv('secret_tiktok_client_key') && this.getKv('secret_tiktok_client_secret')),
      hasXClientCreds: Boolean(this.getKv('secret_x_client_id')),
      defaultFraming: parsed.defaultFraming ?? 'smart_vertical',
      defaultCaptionStyle,
      minClipSec: parsed.minClipSec ?? 22,
      maxClipSec: parsed.maxClipSec ?? 58,
      maxClipsPerVideo: parsed.maxClipsPerVideo ?? 5,
      autoScheduleSlots: parsed.autoScheduleSlots ?? ['09:00', '14:00', '19:30'],
      autopilotEnabled: parsed.autopilotEnabled ?? true,
      autopilotMinViralScore:
        typeof parsed.autopilotMinViralScore === 'number' && Number.isFinite(parsed.autopilotMinViralScore)
          ? Math.max(40, Math.min(95, Math.round(parsed.autopilotMinViralScore)))
          : 65,
      analyticsPollIntervalMin: parsed.analyticsPollIntervalMin ?? 30,
      minimizeToTray: parsed.minimizeToTray ?? true,
      outputDirectory: parsed.outputDirectory ?? defaultOutputDir,
    };
  }

  saveSettings(patch: Partial<AppSettings>, defaultOutputDir: string): AppSettings {
    const current = this.getSettings(defaultOutputDir);
    const merged = { ...current, ...patch };
    const {
      hasCloudApiKey: _a,
      hasHuggingFaceToken: _b,
      hasPostizApiKey: _c,
      hasYoutubeClientCreds: _d,
      hasTiktokClientCreds: _e,
      hasXClientCreds: _f,
      ...persistable
    } = merged;
    this.setKv('app_settings', JSON.stringify(persistable));
    return this.getSettings(defaultOutputDir);
  }

  // ---- Sources ----

  listSources(): SourceVideo[] {
    const rows = this.queryAll<Record<string, any>>('SELECT * FROM sources ORDER BY created_at DESC');
    return rows.map(this.mapSource);
  }

  getSource(id: string): SourceVideo | null {
    const row = this.queryOne<Record<string, any>>('SELECT * FROM sources WHERE id = ?', [id]);
    return row ? this.mapSource(row) : null;
  }

  createSource(input: Omit<SourceVideo, 'id' | 'createdAt' | 'updatedAt'>): SourceVideo {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.exec(
      `INSERT INTO sources (
        id, url, platform, title, channel_name, channel_url, duration_sec, thumbnail_url,
        local_video_path, transcript_path, status, phase, phase_label, progress, file_size_bytes,
        error_message, auto_mode, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.url,
        input.platform,
        input.title,
        input.channelName,
        input.channelUrl,
        input.durationSec,
        input.thumbnailUrl,
        input.localVideoPath,
        input.transcriptPath,
        input.status,
        input.phase ?? (input.status === 'ready' ? 'ready' : input.status === 'error' ? 'error' : 'finding_video'),
        input.phaseLabel ?? '',
        input.progress,
        input.fileSizeBytes ?? 0,
        input.errorMessage,
        input.autoMode ? 1 : 0,
        now,
        now,
      ],
    );
    return this.getSource(id)!;
  }

  updateSource(id: string, patch: Partial<SourceVideo>): SourceVideo | null {
    const existing = this.getSource(id);
    if (!existing) return null;
    const merged = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.exec(
      `UPDATE sources SET
        url = ?, platform = ?, title = ?, channel_name = ?, channel_url = ?, duration_sec = ?,
        thumbnail_url = ?, local_video_path = ?, transcript_path = ?, status = ?, phase = ?,
        phase_label = ?, progress = ?, file_size_bytes = ?, error_message = ?, auto_mode = ?, updated_at = ?
      WHERE id = ?`,
      [
        merged.url,
        merged.platform,
        merged.title,
        merged.channelName,
        merged.channelUrl,
        merged.durationSec,
        merged.thumbnailUrl,
        merged.localVideoPath,
        merged.transcriptPath,
        merged.status,
        merged.phase ?? 'queued',
        merged.phaseLabel ?? '',
        merged.progress,
        merged.fileSizeBytes ?? 0,
        merged.errorMessage,
        merged.autoMode ? 1 : 0,
        merged.updatedAt,
        id,
      ],
    );
    return this.getSource(id);
  }

  deleteSource(id: string): void {
    this.exec('DELETE FROM scheduled_posts WHERE clip_id IN (SELECT id FROM clips WHERE source_id = ?)', [id]);
    this.exec('DELETE FROM clips WHERE source_id = ?', [id]);
    this.exec('DELETE FROM sources WHERE id = ?', [id]);
  }

  private mapSource(r: Record<string, any>): SourceVideo {
    const status = r.status as SourceVideo['status'];
    const phase = (r.phase as SourceVideo['phase']) || (status === 'ready' ? 'ready' : status === 'error' ? 'error' : 'queued');
    return {
      id: r.id,
      url: r.url,
      platform: r.platform,
      title: r.title,
      channelName: r.channel_name,
      channelUrl: r.channel_url,
      durationSec: Number(r.duration_sec ?? 0),
      thumbnailUrl: r.thumbnail_url ?? '',
      localVideoPath: r.local_video_path ?? null,
      transcriptPath: r.transcript_path ?? null,
      status,
      phase,
      phaseLabel: r.phase_label ?? '',
      progress: Number(r.progress ?? 0),
      fileSizeBytes: Number(r.file_size_bytes ?? 0),
      errorMessage: r.error_message ?? null,
      autoMode: Boolean(r.auto_mode),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  // ---- Clips ----

  listClips(sourceId?: string): ClipItem[] {
    const sql = sourceId
      ? `SELECT c.*, s.title as source_title FROM clips c LEFT JOIN sources s ON s.id = c.source_id WHERE c.source_id = ? ORDER BY c.viral_score DESC, c.created_at DESC`
      : `SELECT c.*, s.title as source_title FROM clips c LEFT JOIN sources s ON s.id = c.source_id ORDER BY c.created_at DESC`;
    const rows = this.queryAll<Record<string, any>>(sql, sourceId ? [sourceId] : []);
    return rows.map(this.mapClip);
  }

  getClip(id: string): ClipItem | null {
    const row = this.queryOne<Record<string, any>>(
      `SELECT c.*, s.title as source_title FROM clips c LEFT JOIN sources s ON s.id = c.source_id WHERE c.id = ?`,
      [id],
    );
    return row ? this.mapClip(row) : null;
  }

  createClip(input: Omit<ClipItem, 'id' | 'createdAt' | 'sourceTitle'>): ClipItem {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.exec(
      `INSERT INTO clips (
        id, source_id, title, caption_text, hashtags, start_sec, end_sec, duration_sec,
        viral_score, score_breakdown_json, reason, engine_used, framing_mode, crop_offset_x,
        caption_style, transcript_excerpt, cues_json, output_path, thumbnail_path, status,
        render_progress, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.sourceId,
        input.title,
        input.captionText,
        input.hashtags,
        input.startSec,
        input.endSec,
        input.durationSec,
        input.viralScore,
        JSON.stringify(input.scoreBreakdown),
        input.reason,
        input.engineUsed,
        input.framingMode,
        input.cropOffsetX,
        input.captionStyle,
        input.transcriptExcerpt,
        JSON.stringify(input.cues),
        input.outputPath,
        input.thumbnailPath,
        input.status,
        input.renderProgress,
        input.errorMessage,
        now,
      ],
    );
    return this.getClip(id)!;
  }

  updateClip(id: string, patch: Partial<ClipItem>): ClipItem | null {
    const existing = this.getClip(id);
    if (!existing) return null;
    const merged = { ...existing, ...patch };
    const safeStart = Number.isFinite(Number(merged.startSec)) ? Math.max(0, Number(merged.startSec)) : existing.startSec;
    const safeEnd = Number.isFinite(Number(merged.endSec)) ? Math.max(safeStart + 1, Number(merged.endSec)) : existing.endSec;
    merged.startSec = Number(safeStart.toFixed(2));
    merged.endSec = Number(safeEnd.toFixed(2));
    const duration = Math.max(1, Number((merged.endSec - merged.startSec).toFixed(2)));
    this.exec(
      `UPDATE clips SET
        title = ?, caption_text = ?, hashtags = ?, start_sec = ?, end_sec = ?, duration_sec = ?,
        viral_score = ?, score_breakdown_json = ?, reason = ?, engine_used = ?, framing_mode = ?,
        crop_offset_x = ?, caption_style = ?, transcript_excerpt = ?, cues_json = ?,
        output_path = ?, thumbnail_path = ?, status = ?, render_progress = ?, error_message = ?
      WHERE id = ?`,
      [
        merged.title,
        merged.captionText,
        merged.hashtags,
        merged.startSec,
        merged.endSec,
        duration,
        merged.viralScore,
        JSON.stringify(merged.scoreBreakdown),
        merged.reason,
        merged.engineUsed,
        merged.framingMode,
        merged.cropOffsetX,
        merged.captionStyle,
        merged.transcriptExcerpt,
        JSON.stringify(merged.cues),
        merged.outputPath,
        merged.thumbnailPath,
        merged.status,
        merged.renderProgress,
        merged.errorMessage,
        id,
      ],
    );
    return this.getClip(id);
  }

  deleteClip(id: string): void {
    this.exec('DELETE FROM scheduled_posts WHERE clip_id = ?', [id]);
    this.exec('DELETE FROM clips WHERE id = ?', [id]);
  }

  deleteClipsBatch(ids: string[]): number {
    let removed = 0;
    for (const id of ids) {
      if (!id) continue;
      this.exec('DELETE FROM scheduled_posts WHERE clip_id = ?', [id]);
      this.exec('DELETE FROM clips WHERE id = ?', [id]);
      removed++;
    }
    return removed;
  }

  private mapClip(r: Record<string, any>): ClipItem {
    let breakdown = { hook: 80, energy: 78, pacing: 82, quotability: 76 };
    let cues = [];
    try {
      breakdown = { ...breakdown, ...JSON.parse(r.score_breakdown_json || '{}') };
    } catch {
      /* ignore */
    }
    try {
      cues = JSON.parse(r.cues_json || '[]');
    } catch {
      /* ignore */
    }
    return {
      id: r.id,
      sourceId: r.source_id,
      sourceTitle: r.source_title ?? undefined,
      title: r.title,
      captionText: r.caption_text ?? '',
      hashtags: r.hashtags ?? '',
      startSec: Number(r.start_sec),
      endSec: Number(r.end_sec),
      durationSec: Number(r.duration_sec),
      viralScore: Number(r.viral_score ?? 75),
      scoreBreakdown: breakdown,
      reason: r.reason ?? '',
      engineUsed: r.engine_used ?? 'local_fast',
      framingMode: r.framing_mode ?? 'smart_vertical',
      cropOffsetX: Number(r.crop_offset_x ?? 0),
      captionStyle:
        r.caption_style === 'forge_signature' || r.caption_style === 'vixen_pop' || r.caption_style === 'neon_cyber'
          ? 'royal_solid'
          : (r.caption_style ?? 'royal_solid'),
      transcriptExcerpt: r.transcript_excerpt ?? '',
      cues,
      outputPath: r.output_path ?? null,
      thumbnailPath: r.thumbnail_path ?? null,
      status: r.status,
      renderProgress: Number(r.render_progress ?? 0),
      errorMessage: r.error_message ?? null,
      createdAt: r.created_at,
    };
  }

  // ---- Watchlist ----

  listWatchlist(): WatchlistChannel[] {
    const rows = this.queryAll<Record<string, any>>('SELECT * FROM watchlist ORDER BY created_at DESC');
    return rows.map(this.mapWatchlist);
  }

  createWatchlist(input: Omit<WatchlistChannel, 'id' | 'createdAt' | 'lastCheckedAt' | 'lastVideoId'>): WatchlistChannel {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.exec(
      `INSERT INTO watchlist (
        id, name, platform, channel_url, enabled, poll_interval_min, min_viral_score,
        max_clips_per_video, default_framing, default_caption_style, auto_schedule,
        target_account_ids_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name,
        input.platform,
        input.channelUrl,
        input.enabled ? 1 : 0,
        input.pollIntervalMin,
        input.minViralScore,
        input.maxClipsPerVideo,
        input.defaultFraming,
        input.defaultCaptionStyle,
        input.autoSchedule ? 1 : 0,
        JSON.stringify(input.targetAccountIds),
        now,
      ],
    );
    return this.listWatchlist().find((w) => w.id === id)!;
  }

  updateWatchlist(id: string, patch: Partial<WatchlistChannel>): WatchlistChannel | null {
    const existing = this.listWatchlist().find((w) => w.id === id);
    if (!existing) return null;
    const merged = { ...existing, ...patch };
    this.exec(
      `UPDATE watchlist SET
        name = ?, platform = ?, channel_url = ?, enabled = ?, poll_interval_min = ?,
        min_viral_score = ?, max_clips_per_video = ?, default_framing = ?, default_caption_style = ?,
        auto_schedule = ?, target_account_ids_json = ?, last_checked_at = ?, last_video_id = ?,
        last_video_title = ?, last_error = ?
      WHERE id = ?`,
      [
        merged.name,
        merged.platform,
        merged.channelUrl,
        merged.enabled ? 1 : 0,
        merged.pollIntervalMin,
        merged.minViralScore,
        merged.maxClipsPerVideo,
        merged.defaultFraming,
        merged.defaultCaptionStyle,
        merged.autoSchedule ? 1 : 0,
        JSON.stringify(merged.targetAccountIds),
        merged.lastCheckedAt,
        merged.lastVideoId,
        merged.lastVideoTitle ?? null,
        merged.lastError ?? null,
        id,
      ],
    );
    return this.listWatchlist().find((w) => w.id === id) ?? null;
  }

  deleteWatchlist(id: string): void {
    this.exec('DELETE FROM watchlist WHERE id = ?', [id]);
  }

  private mapWatchlist(r: Record<string, any>): WatchlistChannel {
    let targets: string[] = [];
    try {
      targets = JSON.parse(r.target_account_ids_json || '[]');
    } catch {
      /* ignore */
    }
    return {
      id: r.id,
      name: r.name,
      platform: r.platform,
      channelUrl: r.channel_url,
      enabled: Boolean(r.enabled),
      pollIntervalMin: Number(r.poll_interval_min ?? 30),
      minViralScore: Number(r.min_viral_score ?? 75),
      maxClipsPerVideo: Number(r.max_clips_per_video ?? 4),
      defaultFraming: r.default_framing ?? 'smart_vertical',
      defaultCaptionStyle:
        r.default_caption_style === 'vixen_pop' || r.default_caption_style === 'forge_signature' || r.default_caption_style === 'neon_cyber'
          ? 'royal_solid'
          : (r.default_caption_style ?? 'royal_solid'),
      autoSchedule: Boolean(r.auto_schedule),
      targetAccountIds: targets,
      lastCheckedAt: r.last_checked_at ?? null,
      lastVideoId: r.last_video_id ?? null,
      lastVideoTitle: r.last_video_title ?? null,
      lastError: r.last_error ?? null,
      createdAt: r.created_at,
    };
  }

  // ---- Social Accounts ----

  listAccounts(): SocialAccount[] {
    const rows = this.queryAll<Record<string, any>>('SELECT * FROM social_accounts ORDER BY created_at DESC');
    return rows.map(this.mapAccount);
  }

  getAccountRaw(id: string): (SocialAccount & { accessTokenEnc: string | null; refreshTokenEnc: string | null }) | null {
    const r = this.queryOne<Record<string, any>>('SELECT * FROM social_accounts WHERE id = ?', [id]);
    if (!r) return null;
    return {
      ...this.mapAccount(r),
      accessTokenEnc: r.access_token_enc ?? null,
      refreshTokenEnc: r.refresh_token_enc ?? null,
    };
  }

  upsertAccount(input: {
    id?: string;
    platform: SocialAccount['platform'];
    displayName: string;
    handle: string;
    avatarUrl?: string;
    externalAccountId: string;
    connectionType: SocialAccount['connectionType'];
    status: SocialAccount['status'];
    accessTokenEnc?: string | null;
    refreshTokenEnc?: string | null;
    tokenExpiresAt?: string | null;
    followers?: number;
    totalViews?: number;
    totalLikes?: number;
    engagementRate?: number;
    metadata?: Record<string, unknown>;
  }): SocialAccount {
    let existing = input.id ? this.getAccountRaw(input.id) : null;
    if (!existing) {
      const byExt = this.queryOne<{ id: string }>(
        'SELECT id FROM social_accounts WHERE platform = ? AND external_account_id = ?',
        [input.platform, input.externalAccountId],
      );
      if (byExt?.id) existing = this.getAccountRaw(byExt.id);
    }

    // Prevent duplicate cards when upgrading a Studio/Public handle to OAuth (or matching by handle/channelId)
    if (!existing && input.handle) {
      const normHandle = input.handle.trim().toLowerCase();
      const inputChanId = typeof input.metadata?.channelId === 'string' ? input.metadata.channelId : input.externalAccountId;
      const allSamePlatform = this.listAccounts().filter((a) => a.platform === input.platform);
      const match = allSamePlatform.find((a) => {
        const aHandle = (a.handle || '').trim().toLowerCase();
        const aChanId = typeof a.metadata?.channelId === 'string' ? a.metadata.channelId : a.externalAccountId;
        return (normHandle && aHandle === normHandle) || (inputChanId && aChanId && aChanId === inputChanId);
      });
      if (match) {
        existing = this.getAccountRaw(match.id);
      }
    }

    const id = existing ? existing.id : input.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    if (existing) {
      const mergedMetadata = {
        ...(existing.metadata ?? {}),
        ...(input.metadata ?? {}),
      };
      this.exec(
        `UPDATE social_accounts SET
          display_name = ?, handle = ?, avatar_url = ?, external_account_id = ?, connection_type = ?, status = ?,
          access_token_enc = COALESCE(?, access_token_enc),
          refresh_token_enc = COALESCE(?, refresh_token_enc),
          token_expires_at = COALESCE(?, token_expires_at),
          followers = ?, total_views = ?, total_likes = ?, engagement_rate = ?,
          last_synced_at = ?, metadata_json = ?
        WHERE id = ?`,
        [
          input.displayName,
          input.handle,
          input.avatarUrl || existing.avatarUrl || '',
          input.externalAccountId || existing.externalAccountId || '',
          input.connectionType,
          input.status,
          input.accessTokenEnc ?? null,
          input.refreshTokenEnc ?? null,
          input.tokenExpiresAt ?? null,
          input.followers ?? existing.followers ?? 0,
          input.totalViews ?? existing.totalViews ?? 0,
          input.totalLikes ?? existing.totalLikes ?? 0,
          input.engagementRate ?? existing.engagementRate ?? 0,
          now,
          JSON.stringify(mergedMetadata),
          id,
        ],
      );
    } else {
      this.exec(
        `INSERT INTO social_accounts (
          id, platform, display_name, handle, avatar_url, external_account_id, connection_type,
          status, access_token_enc, refresh_token_enc, token_expires_at, followers, total_views,
          total_likes, engagement_rate, last_synced_at, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.platform,
          input.displayName,
          input.handle,
          input.avatarUrl ?? '',
          input.externalAccountId,
          input.connectionType,
          input.status,
          input.accessTokenEnc ?? null,
          input.refreshTokenEnc ?? null,
          input.tokenExpiresAt ?? null,
          input.followers ?? 0,
          input.totalViews ?? 0,
          input.totalLikes ?? 0,
          input.engagementRate ?? 0,
          now,
          JSON.stringify(input.metadata ?? {}),
          now,
        ],
      );
    }
    return this.listAccounts().find((a) => a.id === id)!;
  }

  updateAccountMetrics(
    id: string,
    metrics: { followers: number; totalViews: number; totalLikes: number; engagementRate: number; status?: SocialAccount['status'] },
  ): void {
    const now = new Date().toISOString();
    this.exec(
      `UPDATE social_accounts SET followers = ?, total_views = ?, total_likes = ?, engagement_rate = ?, status = COALESCE(?, status), last_synced_at = ? WHERE id = ?`,
      [metrics.followers, metrics.totalViews, metrics.totalLikes, metrics.engagementRate, metrics.status ?? null, now, id],
    );
  }

  updateAccountProfile(
    id: string,
    patch: {
      displayName?: string;
      handle?: string;
      avatarUrl?: string;
      externalAccountId?: string;
      status?: SocialAccount['status'];
      followers?: number;
      totalViews?: number;
      totalLikes?: number;
      engagementRate?: number;
      metadata?: Record<string, unknown>;
    },
  ): SocialAccount | null {
    const existing = this.getAccountRaw(id);
    if (!existing) return null;
    const isFailureStatus = patch.status === 'expired' || patch.status === 'error';
    const nextSyncedAt = isFailureStatus ? existing.lastSyncedAt : new Date().toISOString();
    const mergedMeta = patch.metadata ? { ...existing.metadata, ...patch.metadata } : existing.metadata;

    this.exec(
      `UPDATE social_accounts SET
        display_name = ?, handle = ?, avatar_url = ?, external_account_id = ?, status = ?,
        followers = ?, total_views = ?, total_likes = ?, engagement_rate = ?,
        last_synced_at = ?, metadata_json = ?
      WHERE id = ?`,
      [
        patch.displayName ?? existing.displayName,
        patch.handle ?? existing.handle,
        patch.avatarUrl !== undefined ? patch.avatarUrl : existing.avatarUrl,
        patch.externalAccountId ?? existing.externalAccountId,
        patch.status ?? existing.status,
        patch.followers ?? existing.followers,
        patch.totalViews ?? existing.totalViews,
        patch.totalLikes ?? existing.totalLikes,
        patch.engagementRate ?? existing.engagementRate,
        nextSyncedAt,
        JSON.stringify(mergedMeta),
        id,
      ],
    );
    return this.listAccounts().find((a) => a.id === id) ?? null;
  }

  updateAccountTokens(id: string, accessTokenEnc: string, refreshTokenEnc: string | null, expiresAt: string | null): void {
    this.exec(
      `UPDATE social_accounts SET access_token_enc = ?, refresh_token_enc = COALESCE(?, refresh_token_enc), token_expires_at = ?, status = 'connected' WHERE id = ?`,
      [accessTokenEnc, refreshTokenEnc, expiresAt, id],
    );
  }

  deleteAccount(id: string): void {
    const affectedClips = this.queryAll<{ clip_id: string }>(
      'SELECT DISTINCT clip_id FROM scheduled_posts WHERE account_id = ?',
      [id],
    ).map((r) => r.clip_id);

    this.exec('DELETE FROM analytics_snapshots WHERE account_id = ?', [id]);
    this.exec('DELETE FROM post_performance WHERE account_id = ?', [id]);
    this.exec('DELETE FROM scheduled_posts WHERE account_id = ?', [id]);
    this.exec('DELETE FROM social_accounts WHERE id = ?', [id]);

    // Revert clips that are no longer scheduled on any remaining account
    for (const clipId of affectedClips) {
      this.reconcileClipScheduleStatus(clipId);
    }

    // Prune deleted account ID from watchlist channel target lists
    for (const ch of this.listWatchlist()) {
      if (ch.targetAccountIds.includes(id)) {
        this.updateWatchlist(ch.id, {
          targetAccountIds: ch.targetAccountIds.filter((tid) => tid !== id),
        });
      }
    }
  }

  reconcileClipScheduleStatus(clipId: string): void {
    const clip = this.getClip(clipId);
    if (!clip || (clip.status !== 'scheduled' && clip.status !== 'published')) return;
    const published = this.queryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM scheduled_posts WHERE clip_id = ? AND status = 'published'",
      [clipId],
    );
    if (published && Number(published.cnt) > 0) {
      if (clip.status !== 'published') this.updateClip(clipId, { status: 'published' });
      return;
    }
    const active = this.queryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM scheduled_posts WHERE clip_id = ? AND status IN ('scheduled', 'publishing', 'awaiting_upload', 'draft_inbox')",
      [clipId],
    );
    if (active && Number(active.cnt) > 0) {
      if (clip.status !== 'scheduled') this.updateClip(clipId, { status: 'scheduled' });
      return;
    }
    this.updateClip(clipId, { status: clip.outputPath ? 'rendered' : 'detected' });
  }

  /**
   * Deduplicates multiple cards pointing to the same social channel (e.g. a Studio Sign-In card
   * and an OAuth card for the same YouTube channel) so Analytics never double-counts followers/views.
   */
  deduplicateAccounts(): number {
    const priority: Record<SocialAccount['connectionType'], number> = {
      oauth_direct: 4,
      postiz_bridge: 3,
      studio_session: 2,
      public_channel: 1,
    };
    const accounts = this.listAccounts();
    const groups = new Map<string, SocialAccount[]>();

    for (const acc of accounts) {
      const chanId = typeof acc.metadata?.channelId === 'string' && acc.metadata.channelId ? acc.metadata.channelId : '';
      const key = `${acc.platform}::${(chanId || acc.handle || acc.id).toLowerCase()}`;
      const list = groups.get(key) ?? [];
      list.push(acc);
      groups.set(key, list);
    }

    let mergedCount = 0;
    for (const list of groups.values()) {
      if (list.length <= 1) continue;
      const sorted = [...list].sort((a, b) => (priority[b.connectionType] ?? 0) - (priority[a.connectionType] ?? 0));
      const keeper = sorted[0];
      for (const dup of sorted.slice(1)) {
        this.exec('UPDATE scheduled_posts SET account_id = ? WHERE account_id = ?', [keeper.id, dup.id]);
        this.exec('UPDATE analytics_snapshots SET account_id = ? WHERE account_id = ?', [keeper.id, dup.id]);
        this.exec('DELETE FROM post_performance WHERE account_id = ?', [dup.id]);
        this.exec('DELETE FROM social_accounts WHERE id = ?', [dup.id]);
        for (const ch of this.listWatchlist()) {
          if (ch.targetAccountIds.includes(dup.id)) {
            const remapped = Array.from(
              new Set(ch.targetAccountIds.map((tid) => (tid === dup.id ? keeper.id : tid))),
            );
            this.updateWatchlist(ch.id, { targetAccountIds: remapped });
          }
        }
        mergedCount++;
      }
    }
    return mergedCount;
  }

  private mapAccount(r: Record<string, any>): SocialAccount {
    let metadata: Record<string, unknown> = {};
    try {
      metadata = JSON.parse(r.metadata_json || '{}');
    } catch {
      /* ignore */
    }
    return {
      id: r.id,
      platform: r.platform,
      displayName: r.display_name,
      handle: r.handle,
      avatarUrl: r.avatar_url ?? '',
      externalAccountId: r.external_account_id ?? '',
      connectionType: r.connection_type,
      status: r.status,
      followers: Number(r.followers ?? 0),
      totalViews: Number(r.total_views ?? 0),
      totalLikes: Number(r.total_likes ?? 0),
      engagementRate: Number(r.engagement_rate ?? 0),
      lastSyncedAt: r.last_synced_at ?? null,
      tokenExpiresAt: r.token_expires_at ?? null,
      metadata,
      createdAt: r.created_at,
    };
  }

  // ---- Scheduled Posts ----

  listScheduledPosts(): ScheduledPost[] {
    const rows = this.queryAll<Record<string, any>>(
      `SELECT p.*, c.title as clip_title, c.thumbnail_path as clip_thumbnail_path, c.output_path as clip_output_path, a.handle as account_handle
       FROM scheduled_posts p
       LEFT JOIN clips c ON c.id = p.clip_id
       LEFT JOIN social_accounts a ON a.id = p.account_id
       ORDER BY p.scheduled_for ASC`,
    );
    return rows.map(this.mapScheduledPost);
  }

  getScheduledPost(id: string): ScheduledPost | null {
    const r = this.queryOne<Record<string, any>>(
      `SELECT p.*, c.title as clip_title, c.thumbnail_path as clip_thumbnail_path, c.output_path as clip_output_path, a.handle as account_handle
       FROM scheduled_posts p
       LEFT JOIN clips c ON c.id = p.clip_id
       LEFT JOIN social_accounts a ON a.id = p.account_id
       WHERE p.id = ?`,
      [id],
    );
    return r ? this.mapScheduledPost(r) : null;
  }

  createScheduledPost(input: {
    clipId: string;
    accountId: string;
    platform: ScheduledPost['platform'];
    title: string;
    description: string;
    hashtags: string;
    privacyLevel: ScheduledPost['privacyLevel'];
    scheduledFor: string;
  }): ScheduledPost {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.exec(
      `INSERT INTO scheduled_posts (
        id, clip_id, account_id, platform, title, description, hashtags, privacy_level,
        scheduled_for, status, retry_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', 0, ?)`,
      [
        id,
        input.clipId,
        input.accountId,
        input.platform,
        input.title,
        input.description,
        input.hashtags,
        input.privacyLevel,
        input.scheduledFor,
        now,
      ],
    );
    return this.getScheduledPost(id)!;
  }

  updateScheduledPost(id: string, patch: Partial<ScheduledPost>): ScheduledPost | null {
    const existing = this.getScheduledPost(id);
    if (!existing) return null;
    const merged = { ...existing, ...patch };
    this.exec(
      `UPDATE scheduled_posts SET
        title = ?, description = ?, hashtags = ?, privacy_level = ?, scheduled_for = ?,
        published_at = ?, external_post_id = ?, external_post_url = ?, status = ?,
        verified_on_platform = ?, verification_note = ?, last_verified_at = ?,
        retry_count = ?, error_message = ?
      WHERE id = ?`,
      [
        merged.title,
        merged.description,
        merged.hashtags,
        merged.privacyLevel,
        merged.scheduledFor,
        merged.publishedAt,
        merged.externalPostId,
        merged.externalPostUrl,
        merged.status,
        merged.verifiedOnPlatform ? 1 : 0,
        merged.verificationNote ?? null,
        merged.lastVerifiedAt ?? null,
        merged.retryCount,
        merged.errorMessage,
        id,
      ],
    );
    if (patch.status && existing.clipId) {
      this.reconcileClipScheduleStatus(existing.clipId);
    }
    return this.getScheduledPost(id);
  }

  deleteScheduledPost(id: string): void {
    const existing = this.getScheduledPost(id);
    this.exec('DELETE FROM scheduled_posts WHERE id = ?', [id]);
    if (existing?.clipId) {
      this.reconcileClipScheduleStatus(existing.clipId);
    }
  }

  clearUnverifiedOrFailedPosts(): number {
    const targets = this.queryAll<{ id: string; clip_id: string }>(
      "SELECT id, clip_id FROM scheduled_posts WHERE status IN ('failed', 'not_found')",
    );
    for (const row of targets) {
      this.exec('DELETE FROM scheduled_posts WHERE id = ?', [row.id]);
      if (row.clip_id) this.reconcileClipScheduleStatus(row.clip_id);
    }
    return targets.length;
  }

  private mapScheduledPost(r: Record<string, any>): ScheduledPost {
    return {
      id: r.id,
      clipId: r.clip_id,
      clipTitle: r.clip_title ?? undefined,
      clipThumbnailPath: r.clip_thumbnail_path ?? null,
      clipOutputPath: r.clip_output_path ?? null,
      accountId: r.account_id,
      accountHandle: r.account_handle ?? undefined,
      platform: r.platform,
      title: r.title,
      description: r.description ?? '',
      hashtags: r.hashtags ?? '',
      privacyLevel: r.privacy_level ?? 'PUBLIC',
      scheduledFor: r.scheduled_for,
      publishedAt: r.published_at ?? null,
      externalPostId: r.external_post_id ?? null,
      externalPostUrl: r.external_post_url ?? null,
      status: r.status,
      verifiedOnPlatform: Boolean(r.verified_on_platform),
      verificationNote: r.verification_note ?? null,
      lastVerifiedAt: r.last_verified_at ?? null,
      retryCount: Number(r.retry_count ?? 0),
      errorMessage: r.error_message ?? null,
      createdAt: r.created_at,
    };
  }

  // ---- Analytics Snapshots & Post Performance ----

  insertSnapshot(snap: Omit<AnalyticsSnapshot, 'id'>): AnalyticsSnapshot {
    const id = crypto.randomUUID();
    this.exec(
      `INSERT INTO analytics_snapshots (
        id, account_id, platform, recorded_at, followers, views, likes, comments, shares, impressions, engagement_rate
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        snap.accountId,
        snap.platform,
        snap.recordedAt,
        snap.followers,
        snap.views,
        snap.likes,
        snap.comments,
        snap.shares,
        snap.impressions,
        snap.engagementRate,
      ],
    );
    return { id, ...snap };
  }

  listSnapshots(accountId?: string, days = 30): AnalyticsSnapshot[] {
    const cutoff = new Date(Date.now() - days * 86400 * 1000).toISOString();
    const sql = accountId
      ? 'SELECT * FROM analytics_snapshots WHERE account_id = ? AND recorded_at >= ? ORDER BY recorded_at ASC'
      : 'SELECT * FROM analytics_snapshots WHERE recorded_at >= ? ORDER BY recorded_at ASC';
    const rows = this.queryAll<Record<string, any>>(sql, accountId ? [accountId, cutoff] : [cutoff]);
    return rows.map((r) => ({
      id: r.id,
      accountId: r.account_id,
      platform: r.platform,
      recordedAt: r.recorded_at,
      followers: Number(r.followers ?? 0),
      views: Number(r.views ?? 0),
      likes: Number(r.likes ?? 0),
      comments: Number(r.comments ?? 0),
      shares: Number(r.shares ?? 0),
      impressions: Number(r.impressions ?? 0),
      engagementRate: Number(r.engagement_rate ?? 0),
    }));
  }

  upsertPostPerformance(item: Omit<PostPerformance, 'id'>): void {
    const existing = this.queryOne<{ id: string }>(
      'SELECT id FROM post_performance WHERE account_id = ? AND external_post_id = ?',
      [item.accountId, item.externalPostId],
    );
    const contentType = item.contentType || (item.platform === 'x' ? 'post' : 'short');
    const durationSec = Number.isFinite(Number(item.durationSec)) ? Number(item.durationSec) : 0;
    const privacyStatus = item.privacyStatus || 'unknown';
    const uploadStatus = item.uploadStatus || 'processed';

    if (existing) {
      this.exec(
        `UPDATE post_performance SET
          scheduled_post_id = COALESCE(?, scheduled_post_id),
          title = ?, thumbnail_url = COALESCE(NULLIF(?, ''), thumbnail_url), post_url = COALESCE(NULLIF(?, ''), post_url),
          content_type = COALESCE(NULLIF(?, ''), content_type), duration_sec = CASE WHEN ? > 0 THEN ? ELSE duration_sec END,
          privacy_status = CASE WHEN ? != 'unknown' THEN ? ELSE privacy_status END,
          upload_status = COALESCE(NULLIF(?, ''), upload_status),
          published_at = COALESCE(NULLIF(?, ''), published_at),
          views = ?, likes = ?, comments = ?, shares = ?, avg_watch_sec = ?, engagement_rate = ?, synced_at = ?
        WHERE id = ?`,
        [
          item.scheduledPostId,
          item.title,
          item.thumbnailUrl ?? '',
          item.postUrl ?? '',
          contentType,
          durationSec,
          durationSec,
          privacyStatus,
          privacyStatus,
          uploadStatus,
          item.publishedAt,
          item.views,
          item.likes,
          item.comments,
          item.shares,
          item.avgWatchSec,
          item.engagementRate,
          item.syncedAt,
          existing.id,
        ],
      );
    } else {
      this.exec(
        `INSERT INTO post_performance (
          id, scheduled_post_id, account_id, platform, external_post_id, title, thumbnail_url, post_url, content_type, duration_sec,
          privacy_status, upload_status, published_at, views, likes, comments, shares, avg_watch_sec, engagement_rate, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          item.scheduledPostId,
          item.accountId,
          item.platform,
          item.externalPostId,
          item.title,
          item.thumbnailUrl ?? '',
          item.postUrl ?? '',
          contentType,
          durationSec,
          privacyStatus,
          uploadStatus,
          item.publishedAt,
          item.views,
          item.likes,
          item.comments,
          item.shares,
          item.avgWatchSec,
          item.engagementRate,
          item.syncedAt,
        ],
      );
    }
  }

  /**
   * Prunes stale/deleted post_performance rows for an account after a verified live sync so deleted
   * or phantom videos never linger in Analytics.
   */
  pruneAccountPostPerformance(accountId: string, liveExternalIds: Set<string>): number {
    const existing = this.queryAll<{ id: string; external_post_id: string }>(
      'SELECT id, external_post_id FROM post_performance WHERE account_id = ?',
      [accountId],
    );
    let pruned = 0;
    for (const row of existing) {
      if (!liveExternalIds.has(String(row.external_post_id))) {
        this.exec('DELETE FROM post_performance WHERE id = ?', [row.id]);
        pruned++;
      }
    }
    return pruned;
  }

  listPostPerformance(accountId?: string): PostPerformance[] {
    const sql = accountId
      ? 'SELECT * FROM post_performance WHERE account_id = ? ORDER BY views DESC, published_at DESC LIMIT 100'
      : 'SELECT * FROM post_performance ORDER BY views DESC, published_at DESC LIMIT 100';
    const rows = this.queryAll<Record<string, any>>(sql, accountId ? [accountId] : []);
    return rows.map((r) => ({
      id: r.id,
      scheduledPostId: r.scheduled_post_id ?? null,
      accountId: r.account_id,
      platform: r.platform,
      externalPostId: r.external_post_id,
      title: r.title,
      thumbnailUrl: r.thumbnail_url ?? '',
      postUrl: r.post_url ?? '',
      contentType: (r.content_type as PostPerformance['contentType']) || (r.platform === 'x' ? 'post' : 'short'),
      durationSec: Number(r.duration_sec ?? 0),
      privacyStatus: (r.privacy_status as PostPerformance['privacyStatus']) || 'unknown',
      uploadStatus: r.upload_status ?? 'processed',
      publishedAt: r.published_at,
      views: Number(r.views ?? 0),
      likes: Number(r.likes ?? 0),
      comments: Number(r.comments ?? 0),
      shares: Number(r.shares ?? 0),
      avgWatchSec: Number(r.avg_watch_sec ?? 0),
      engagementRate: Number(r.engagement_rate ?? 0),
      syncedAt: r.synced_at,
    }));
  }
}
