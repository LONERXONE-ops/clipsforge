import fs from 'node:fs';
import path from 'node:path';
import { BrowserWindow, clipboard, shell } from 'electron';
import type { CliforgeDatabase } from '../db/database';
import type { SecretVault } from './vault';
import type { ScheduledPost } from '../../src/types/cliforge';

export interface PublishResult {
  externalPostId: string;
  externalPostUrl: string;
  status: 'published' | 'draft_inbox' | 'awaiting_upload';
  mode: 'direct_api' | 'studio_assisted';
  videoPath: string;
  accountHandle: string;
  accountDisplayName: string;
  message: string;
}

async function readJsonSafe(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text.slice(0, 400) };
  }
}

export class SocialPublisherService {
  private studioWindows = new Map<string, BrowserWindow>();

  constructor(
    private db: CliforgeDatabase,
    private vault: SecretVault,
    private defaultOutputDir: string,
  ) {}

  async getValidAccessToken(accountId: string): Promise<string> {
    const raw = this.db.getAccountRaw(accountId);
    if (!raw) throw new Error('Social account not found');
    const access = this.vault.decrypt(raw.accessTokenEnc);
    const refresh = this.vault.decrypt(raw.refreshTokenEnc);

    const expiresSoon =
      raw.tokenExpiresAt && new Date(raw.tokenExpiresAt).getTime() - Date.now() < 120_000;

    if (access && !expiresSoon) return access;
    if (!refresh) {
      if (access) return access;
      this.db.updateAccountProfile(accountId, { status: 'expired' });
      throw new Error(`Account ${raw.handle} session expired — reconnect in Accounts.`);
    }

    // Refresh expired token
    if (raw.platform === 'youtube') {
      const clientId = this.vault.decrypt(this.db.getKv('secret_youtube_client_id'));
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_youtube_client_secret'));
      if (!clientId || !clientSecret) {
        this.db.updateAccountProfile(accountId, { status: 'expired' });
        throw new Error('YouTube OAuth Client ID/Secret missing in Accounts → OAuth Auto-Post.');
      }
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refresh,
          grant_type: 'refresh_token',
        }),
      });
      const json = await readJsonSafe(res);
      if (!res.ok || !json.access_token) {
        if (res.status === 400 || res.status === 401) {
          this.db.updateAccountProfile(accountId, { status: 'expired' });
        }
        throw new Error(`YouTube token refresh failed (${res.status}): ${json.error_description || json.error || 'Reconnect YouTube in Accounts.'}`);
      }
      this.db.updateAccountTokens(
        accountId,
        this.vault.encrypt(json.access_token),
        null,
        new Date(Date.now() + Number(json.expires_in ?? 3600) * 1000).toISOString(),
      );
      return json.access_token;
    }

    if (raw.platform === 'tiktok') {
      const clientKey = this.vault.decrypt(this.db.getKv('secret_tiktok_client_key'));
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_tiktok_client_secret'));
      if (!clientKey || !clientSecret) {
        this.db.updateAccountProfile(accountId, { status: 'expired' });
        throw new Error('TikTok Client Key/Secret missing in Accounts → OAuth Auto-Post.');
      }
      const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: clientKey,
          client_secret: clientSecret,
          grant_type: 'refresh_token',
          refresh_token: refresh,
        }),
      });
      const json = await readJsonSafe(res);
      if (!res.ok || !json.access_token) {
        if (res.status === 400 || res.status === 401) {
          this.db.updateAccountProfile(accountId, { status: 'expired' });
        }
        throw new Error(`TikTok token refresh failed (${res.status}): ${json.error_description || json.error || 'Reconnect TikTok in Accounts.'}`);
      }
      this.db.updateAccountTokens(
        accountId,
        this.vault.encrypt(json.access_token),
        json.refresh_token ? this.vault.encrypt(json.refresh_token) : null,
        new Date(Date.now() + Number(json.expires_in ?? 86400) * 1000).toISOString(),
      );
      return json.access_token;
    }

    if (raw.platform === 'x') {
      const clientId = this.vault.decrypt(this.db.getKv('secret_x_client_id'));
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_x_client_secret'));
      if (!clientId) {
        this.db.updateAccountProfile(accountId, { status: 'expired' });
        throw new Error('X Client ID missing in Accounts → OAuth Auto-Post.');
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
      if (clientSecret) {
        headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
      }
      const res = await fetch('https://api.x.com/2/oauth2/token', {
        method: 'POST',
        headers,
        body: new URLSearchParams({
          refresh_token: refresh,
          grant_type: 'refresh_token',
          client_id: clientId,
        }),
      });
      const json = await readJsonSafe(res);
      if (!res.ok || !json.access_token) {
        if (res.status === 400 || res.status === 401) {
          this.db.updateAccountProfile(accountId, { status: 'expired' });
        }
        throw new Error(`X token refresh failed (${res.status}): ${json.error_description || json.error || 'Reconnect X in Accounts.'}`);
      }
      this.db.updateAccountTokens(
        accountId,
        this.vault.encrypt(json.access_token),
        json.refresh_token ? this.vault.encrypt(json.refresh_token) : null,
        new Date(Date.now() + Number(json.expires_in ?? 7200) * 1000).toISOString(),
      );
      return json.access_token;
    }

    throw new Error('Unsupported platform token refresh');
  }

  async publishScheduledPost(post: ScheduledPost): Promise<PublishResult> {
    const account = this.db.getAccountRaw(post.accountId);
    if (!account) throw new Error('Target social account no longer exists.');

    const clip = this.db.getClip(post.clipId);
    if (!clip || !clip.outputPath || !fs.existsSync(clip.outputPath)) {
      throw new Error('Clip video file is not rendered yet. Render the clip before publishing.');
    }

    // Studio Session / Public Channel assisted publish:
    // Opens the exact signed-in Studio Upload page inside Cliforge, copies caption details,
    // highlights the rendered MP4 in Explorer, and marks status honestly as 'awaiting_upload' (never falsely 'published').
    if (account.connectionType === 'studio_session' || account.connectionType === 'public_channel') {
      const channelId = typeof account.metadata?.channelId === 'string' ? account.metadata.channelId : '';
      const targetUrl =
        account.platform === 'youtube'
          ? channelId
            ? `https://studio.youtube.com/channel/${channelId}/videos/upload?d=ud`
            : 'https://studio.youtube.com/?d=ud'
          : account.platform === 'tiktok'
            ? 'https://www.tiktok.com/tiktokstudio/upload'
            : account.platform === 'x'
              ? 'https://x.com/compose/post'
              : 'https://postiz.com';

      // Copy ready-to-paste caption & hashtags to clipboard automatically
      const copyBlock = `${post.title}\n\n${post.description}\n\n${post.hashtags}`.trim();
      try {
        clipboard.writeText(copyBlock);
      } catch {
        /* ignore headless clipboard errors */
      }

      // Highlight the rendered MP4 in Windows Explorer so user can drag-and-drop immediately
      shell.showItemInFolder(clip.outputPath);

      // Open inside the persistent signed-in Cliforge Studio window (tracked cleanly in a Map)
      try {
        const partition = `persist:cliforge-studio-${account.platform}`;
        const existingWin = this.studioWindows.get(account.platform);
        if (existingWin && !existingWin.isDestroyed()) {
          if (existingWin.isMinimized()) existingWin.restore();
          existingWin.show();
          existingWin.focus();
          void existingWin.loadURL(targetUrl);
        } else {
          const uploadWin = new BrowserWindow({
            width: 1180,
            height: 780,
            backgroundColor: '#000000',
            title: `Cliforge Studio Upload — ${account.platform.toUpperCase()} (${account.displayName})`,
            autoHideMenuBar: true,
            webPreferences: {
              partition,
              contextIsolation: true,
              nodeIntegration: false,
            },
          });
          this.studioWindows.set(account.platform, uploadWin);
          uploadWin.on('closed', () => {
            if (this.studioWindows.get(account.platform) === uploadWin) {
              this.studioWindows.delete(account.platform);
            }
          });
          void uploadWin.loadURL(targetUrl);
        }
      } catch {
        await shell.openExternal(targetUrl);
      }

      return {
        externalPostId: `studio_${Date.now().toString(36)}`,
        externalPostUrl: targetUrl,
        status: 'awaiting_upload',
        mode: 'studio_assisted',
        videoPath: clip.outputPath,
        accountHandle: account.handle,
        accountDisplayName: account.displayName,
        message: `Opened ${account.platform.toUpperCase()} Studio Upload with your MP4 highlighted and details copied. Drop the MP4 in Studio, then click "Mark as Published".`,
      };
    }

    // Postiz Bridge Publisher (Direct API Auto-Upload)
    if (account.connectionType === 'postiz_bridge') {
      const r = await this.publishViaPostiz(
        post,
        clip.outputPath,
        String(account.metadata?.postizIntegrationId || account.externalAccountId),
      );
      return {
        ...r,
        mode: 'direct_api',
        videoPath: clip.outputPath,
        accountHandle: account.handle,
        accountDisplayName: account.displayName,
        message: `Uploaded directly to ${account.displayName} via Postiz.`,
      };
    }

    // Direct Native OAuth Publishers (Real Background API Auto-Upload)
    const token = await this.getValidAccessToken(account.id);
    if (account.platform === 'youtube') {
      const r = await this.publishYouTubeShort(post, clip.outputPath, token);
      return {
        ...r,
        mode: 'direct_api',
        videoPath: clip.outputPath,
        accountHandle: account.handle,
        accountDisplayName: account.displayName,
        message: `Uploaded directly to YouTube Shorts (${account.displayName}).`,
      };
    }
    if (account.platform === 'tiktok') {
      const r = await this.publishTikTokFileUpload(post, clip.outputPath, token);
      return {
        ...r,
        mode: 'direct_api',
        videoPath: clip.outputPath,
        accountHandle: account.handle,
        accountDisplayName: account.displayName,
        message:
          r.status === 'draft_inbox'
            ? `Uploaded to your TikTok Drafts Inbox (${account.displayName}) — finish posting inside TikTok.`
            : `Uploaded directly to TikTok (${account.displayName}).`,
      };
    }
    if (account.platform === 'x') {
      const r = await this.publishXVideo(post, clip.outputPath, token);
      return {
        ...r,
        mode: 'direct_api',
        videoPath: clip.outputPath,
        accountHandle: account.handle,
        accountDisplayName: account.displayName,
        message: `Published directly to X (${account.displayName}).`,
      };
    }

    throw new Error(`Unsupported publishing platform: ${account.platform}`);
  }

  private async publishYouTubeShort(
    post: ScheduledPost,
    videoPath: string,
    accessToken: string,
  ): Promise<Pick<PublishResult, 'externalPostId' | 'externalPostUrl' | 'status'>> {
    const fileBuf = fs.readFileSync(videoPath);
    const fullDesc = `${post.description}\n\n${post.hashtags}\n#Shorts`.trim();
    const tags = post.hashtags
      .split(/\s+/)
      .filter((t) => t.startsWith('#'))
      .map((t) => t.slice(1));

    const privacyMap: Record<string, string> = {
      PUBLIC: 'public',
      UNLISTED: 'unlisted',
      PRIVATE: 'private',
      SELF_ONLY: 'private',
    };

    const initRes = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(fileBuf.length),
          'X-Upload-Content-Type': 'video/mp4',
        },
        body: JSON.stringify({
          snippet: {
            title: post.title.slice(0, 98),
            description: fullDesc.slice(0, 4900),
            tags,
            categoryId: '24', // Entertainment
          },
          status: {
            privacyStatus: privacyMap[post.privacyLevel] ?? 'public',
            selfDeclaredMadeForKids: false,
          },
        }),
      },
    );

    if (!initRes.ok) {
      throw new Error(`YouTube upload init failed (${initRes.status}): ${await initRes.text()}`);
    }

    const uploadUrl = initRes.headers.get('location');
    if (!uploadUrl) throw new Error('YouTube did not return a resumable upload URL');

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(fileBuf.length),
      },
      body: fileBuf,
    });
    const uploaded = await readJsonSafe(uploadRes);
    if (!uploadRes.ok || !uploaded.id) {
      throw new Error(`YouTube video upload failed (${uploadRes.status}): ${JSON.stringify(uploaded)}`);
    }

    return {
      externalPostId: uploaded.id,
      externalPostUrl: `https://youtube.com/shorts/${uploaded.id}`,
      status: 'published',
    };
  }

  private async publishTikTokFileUpload(
    post: ScheduledPost,
    videoPath: string,
    accessToken: string,
  ): Promise<Pick<PublishResult, 'externalPostId' | 'externalPostUrl' | 'status'>> {
    const stat = fs.statSync(videoPath);
    const totalSize = stat.size;
    if (totalSize <= 0) {
      throw new Error('Rendered MP4 file is empty (0 bytes). Re-render the clip before publishing.');
    }

    // TikTok Content Posting API v2 chunking rules:
    // - Files <= 64 MB can be uploaded in a single chunk (chunk_size = totalSize, total_chunk_count = 1).
    // - Larger files use 10 MB chunks with Math.floor(totalSize / chunkSize), merging any trailing remainder (<10 MB)
    //   into the final chunk so the final chunk stays strictly between 5 MB and 64 MB.
    const MAX_SINGLE_CHUNK = 64 * 1024 * 1024;
    const MULTI_CHUNK_SIZE = 10 * 1024 * 1024;
    const chunkSize = totalSize <= MAX_SINGLE_CHUNK ? totalSize : MULTI_CHUNK_SIZE;
    const totalChunks = totalSize <= MAX_SINGLE_CHUNK ? 1 : Math.floor(totalSize / MULTI_CHUNK_SIZE);

    // 1. Mandatory Creator Info Check per TikTok Content Posting API guidelines
    const creatorRes = await fetch('https://open.tiktokapis.com/v2/post/publish/creator_info/query/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({}),
    });
    const creatorJson = await readJsonSafe(creatorRes);
    const allowedPrivacy: string[] = creatorJson?.data?.privacy_level_options ?? ['SELF_ONLY'];
    const requestedPrivacy =
      post.privacyLevel === 'PUBLIC'
        ? 'PUBLIC_TO_EVERYONE'
        : post.privacyLevel === 'UNLISTED'
          ? 'MUTUAL_FOLLOW_FRIENDS'
          : 'SELF_ONLY';
    const privacyLevel = allowedPrivacy.includes(requestedPrivacy) ? requestedPrivacy : allowedPrivacy[0] || 'SELF_ONLY';

    // 2. Initialize FILE_UPLOAD direct post
    const initRes = await fetch('https://open.tiktokapis.com/v2/post/publish/video/init/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({
        post_info: {
          title: `${post.title} ${post.hashtags}`.trim().slice(0, 2200),
          privacy_level: privacyLevel,
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
        },
        source_info: {
          source: 'FILE_UPLOAD',
          video_size: totalSize,
          chunk_size: chunkSize,
          total_chunk_count: totalChunks,
        },
      }),
    });
    const initJson = await readJsonSafe(initRes);
    if (!initRes.ok || !initJson?.data?.upload_url) {
      throw new Error(`TikTok init failed: ${initJson?.error?.message || JSON.stringify(initJson)}`);
    }

    const uploadUrl: string = initJson.data.upload_url;
    const publishId: string = initJson.data.publish_id;
    const fileBuf = fs.readFileSync(videoPath);

    // 3. Upload binary chunks (final chunk extends to totalSize to absorb remainder)
    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const end = i === totalChunks - 1 ? totalSize : Math.min(totalSize, start + chunkSize);
      const chunk = fileBuf.subarray(start, end);
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(chunk.length),
          'Content-Range': `bytes ${start}-${end - 1}/${totalSize}`,
        },
        body: chunk,
      });
      if (!putRes.ok && putRes.status !== 206) {
        throw new Error(`TikTok chunk ${i + 1}/${totalChunks} upload failed (${putRes.status})`);
      }
    }

    return {
      externalPostId: publishId,
      externalPostUrl: 'https://www.tiktok.com',
      status: privacyLevel === 'SELF_ONLY' ? 'draft_inbox' : 'published',
    };
  }

  private async publishXVideo(
    post: ScheduledPost,
    videoPath: string,
    accessToken: string,
  ): Promise<Pick<PublishResult, 'externalPostId' | 'externalPostUrl' | 'status'>> {
    const fileBuf = fs.readFileSync(videoPath);
    const totalBytes = fileBuf.length;

    // 1. INIT
    const initRes = await fetch('https://api.x.com/2/media/upload/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        media_type: 'video/mp4',
        total_bytes: totalBytes,
        media_category: 'tweet_video',
      }),
    });
    const initJson = await readJsonSafe(initRes);
    const mediaId: string | undefined = initJson?.data?.id || initJson?.media_id_string;
    if (!initRes.ok || !mediaId) {
      throw new Error(`X media INIT failed (${initRes.status}): ${JSON.stringify(initJson)}`);
    }

    // 2. APPEND chunks (4 MB each)
    const chunkSize = 4 * 1024 * 1024;
    let segIdx = 0;
    for (let offset = 0; offset < totalBytes; offset += chunkSize) {
      const chunk = fileBuf.subarray(offset, Math.min(totalBytes, offset + chunkSize));
      const form = new FormData();
      form.append('segment_index', String(segIdx));
      form.append('media', new Blob([chunk], { type: 'video/mp4' }), path.basename(videoPath));

      const appRes = await fetch(`https://api.x.com/2/media/upload/${mediaId}/append`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: form,
      });
      if (!appRes.ok) {
        throw new Error(`X media APPEND failed on segment ${segIdx} (${appRes.status})`);
      }
      segIdx++;
    }

    // 3. FINALIZE
    const finRes = await fetch(`https://api.x.com/2/media/upload/${mediaId}/finalize`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const finJson = await readJsonSafe(finRes);
    if (!finRes.ok) {
      throw new Error(`X media FINALIZE failed (${finRes.status}): ${JSON.stringify(finJson)}`);
    }

    // 4. Poll async processing status
    let lastProcInfo: any = finJson?.data?.processing_info ?? finJson?.processing_info;
    let state: string | undefined = lastProcInfo?.state;
    let waitSec: number = lastProcInfo?.check_after_secs ?? 2;
    let polls = 0;
    while (state && state !== 'succeeded' && polls < 25) {
      if (state === 'failed') {
        throw new Error(`X video processing failed: ${JSON.stringify(lastProcInfo)}`);
      }
      await new Promise((r) => setTimeout(r, Math.min(10, Math.max(1, waitSec)) * 1000));
      const stRes = await fetch(
        `https://api.x.com/2/media/upload?command=STATUS&media_id=${encodeURIComponent(mediaId)}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const stJson = await readJsonSafe(stRes);
      if (!stRes.ok) {
        throw new Error(`X video status check failed (${stRes.status}): ${JSON.stringify(stJson)}`);
      }
      lastProcInfo = stJson?.data?.processing_info ?? stJson?.processing_info;
      state = lastProcInfo?.state;
      waitSec = lastProcInfo?.check_after_secs ?? 3;
      polls++;
    }
    if (state === 'failed') {
      throw new Error(`X video processing failed: ${JSON.stringify(lastProcInfo)}`);
    }
    if (state && state !== 'succeeded') {
      throw new Error('X video processing timed out before finishing. Please retry publishing.');
    }

    // 5. Create Tweet
    const text = `${post.title}\n\n${post.hashtags}`.trim().slice(0, 275);
    const tweetRes = await fetch('https://api.x.com/2/tweets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        media: { media_ids: [mediaId] },
      }),
    });
    const tweetJson = await readJsonSafe(tweetRes);
    if (!tweetRes.ok || !tweetJson?.data?.id) {
      throw new Error(`X post creation failed (${tweetRes.status}): ${JSON.stringify(tweetJson)}`);
    }

    return {
      externalPostId: tweetJson.data.id,
      externalPostUrl: `https://x.com/i/status/${tweetJson.data.id}`,
      status: 'published',
    };
  }

  private async publishViaPostiz(
    post: ScheduledPost,
    videoPath: string,
    integrationId: string,
  ): Promise<Pick<PublishResult, 'externalPostId' | 'externalPostUrl' | 'status'>> {
    const apiKey = this.vault.decrypt(this.db.getKv('secret_postiz_api_key'));
    if (!apiKey) throw new Error('Postiz API key is not configured.');
    const settings = this.db.getSettings(this.defaultOutputDir);
    const base = settings.postizBaseUrl.replace(/\/$/, '');

    // 1. Upload media file to Postiz
    const fileBuf = fs.readFileSync(videoPath);
    const form = new FormData();
    form.append('file', new Blob([fileBuf], { type: 'video/mp4' }), path.basename(videoPath));

    const upRes = await fetch(`${base}/upload`, {
      method: 'POST',
      headers: { Authorization: apiKey },
      body: form,
    });
    const upJson = await readJsonSafe(upRes);
    if (!upRes.ok || !upJson?.path) {
      throw new Error(`Postiz media upload failed (${upRes.status}): ${JSON.stringify(upJson)}`);
    }

    // 2. Schedule or Publish immediately via Postiz Public API
    const postRes = await fetch(`${base}/posts`, {
      method: 'POST',
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'now',
        date: new Date().toISOString(),
        shortLink: false,
        tags: [],
        posts: [
          {
            integration: { id: integrationId },
            value: [
              {
                content: `${post.title}\n\n${post.description}\n${post.hashtags}`.trim(),
                image: [{ id: upJson.id, path: upJson.path }],
              },
            ],
            settings: {
              title: post.title,
              privacy_level: post.privacyLevel === 'PUBLIC' ? 'PUBLIC_TO_EVERYONE' : 'SELF_ONLY',
            },
          },
        ],
      }),
    });
    const postJson = await readJsonSafe(postRes);
    if (!postRes.ok) {
      throw new Error(`Postiz publish failed (${postRes.status}): ${JSON.stringify(postJson)}`);
    }

    const postId = String(postJson?.[0]?.postId || postJson?.id || `postiz_${Date.now()}`);
    return {
      externalPostId: postId,
      externalPostUrl: postJson?.[0]?.releaseURL || 'https://postiz.com',
      status: 'published',
    };
  }
}
