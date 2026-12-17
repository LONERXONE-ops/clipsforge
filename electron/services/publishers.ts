import fs from 'node:fs';
import path from 'node:path';
import { shell } from 'electron';
import type { CliforgeDatabase } from '../db/database';
import type { SecretVault } from './vault';
import type { ScheduledPost } from '../../src/types/cliforge';

export interface PublishResult {
  externalPostId: string;
  externalPostUrl: string;
  status: 'published' | 'draft_inbox';
}

export class SocialPublisherService {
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
      throw new Error(`Account ${raw.handle} needs to be reconnected.`);
    }

    // Refresh expired token
    if (raw.platform === 'youtube') {
      const clientId = this.vault.decrypt(this.db.getKv('secret_youtube_client_id'))!;
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_youtube_client_secret'))!;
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
      const json: any = await res.json();
      if (!res.ok || !json.access_token) throw new Error('YouTube token refresh failed');
      this.db.updateAccountTokens(
        accountId,
        this.vault.encrypt(json.access_token),
        null,
        new Date(Date.now() + Number(json.expires_in ?? 3600) * 1000).toISOString(),
      );
      return json.access_token;
    }

    if (raw.platform === 'tiktok') {
      const clientKey = this.vault.decrypt(this.db.getKv('secret_tiktok_client_key'))!;
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_tiktok_client_secret'))!;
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
      const json: any = await res.json();
      if (!res.ok || !json.access_token) throw new Error('TikTok token refresh failed');
      this.db.updateAccountTokens(
        accountId,
        this.vault.encrypt(json.access_token),
        json.refresh_token ? this.vault.encrypt(json.refresh_token) : null,
        new Date(Date.now() + Number(json.expires_in ?? 86400) * 1000).toISOString(),
      );
      return json.access_token;
    }

    if (raw.platform === 'x') {
      const clientId = this.vault.decrypt(this.db.getKv('secret_x_client_id'))!;
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_x_client_secret'));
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
      const json: any = await res.json();
      if (!res.ok || !json.access_token) throw new Error('X token refresh failed');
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

    // Sandbox Demo Account flow (for testing entire UI without live API spend)
    if (account.connectionType === 'demo_sandbox') {
      const fakeId = `demo_${post.platform}_${Date.now().toString(36)}`;
      const baseUrls: Record<string, string> = {
        youtube: `https://youtube.com/shorts/${fakeId}`,
        tiktok: `https://www.tiktok.com/${account.handle}/video/${fakeId}`,
        x: `https://x.com/${account.handle.replace('@', '')}/status/${fakeId}`,
        postiz: `https://postiz.com/posts/${fakeId}`,
      };
      this.db.upsertPostPerformance({
        scheduledPostId: post.id,
        accountId: account.id,
        platform: account.platform,
        externalPostId: fakeId,
        title: post.title,
        publishedAt: new Date().toISOString(),
        views: 1200 + Math.floor(Math.random() * 8500),
        likes: 90 + Math.floor(Math.random() * 680),
        comments: 8 + Math.floor(Math.random() * 48),
        shares: 12 + Math.floor(Math.random() * 95),
        avgWatchSec: Math.min(clip.durationSec, Math.round(clip.durationSec * 0.78)),
        engagementRate: Number((6.2 + Math.random() * 4.5).toFixed(2)),
        syncedAt: new Date().toISOString(),
      });
      return {
        externalPostId: fakeId,
        externalPostUrl: baseUrls[post.platform] ?? '',
        status: 'published',
      };
    }

    // Studio Session / Public Channel assisted publish: open official upload studio + highlight rendered MP4!
    if (account.connectionType === 'studio_session' || account.connectionType === 'public_channel') {
      const studioUrls: Record<string, string> = {
        youtube: 'https://studio.youtube.com',
        tiktok: 'https://www.tiktok.com/tiktokstudio/upload',
        x: 'https://x.com/compose/post',
        postiz: 'https://postiz.com',
      };
      const targetUrl = studioUrls[account.platform] ?? 'https://studio.youtube.com';
      shell.showItemInFolder(clip.outputPath);
      await shell.openExternal(targetUrl);
      return {
        externalPostId: `studio_${Date.now().toString(36)}`,
        externalPostUrl: targetUrl,
        status: 'draft_inbox',
      };
    }

    // Postiz Bridge Publisher
    if (account.connectionType === 'postiz_bridge') {
      return this.publishViaPostiz(post, clip.outputPath, String(account.metadata?.postizIntegrationId || account.externalAccountId));
    }

    // Direct Native OAuth Publishers
    const token = await this.getValidAccessToken(account.id);
    if (account.platform === 'youtube') {
      return this.publishYouTubeShort(post, clip.outputPath, token);
    }
    if (account.platform === 'tiktok') {
      return this.publishTikTokFileUpload(post, clip.outputPath, token);
    }
    if (account.platform === 'x') {
      return this.publishXVideo(post, clip.outputPath, token);
    }

    throw new Error(`Unsupported publishing platform: ${account.platform}`);
  }

  private async publishYouTubeShort(post: ScheduledPost, videoPath: string, accessToken: string): Promise<PublishResult> {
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
    const uploaded: any = await uploadRes.json();
    if (!uploadRes.ok || !uploaded.id) {
      throw new Error(`YouTube video upload failed (${uploadRes.status}): ${JSON.stringify(uploaded)}`);
    }

    return {
      externalPostId: uploaded.id,
      externalPostUrl: `https://youtube.com/shorts/${uploaded.id}`,
      status: 'published',
    };
  }

  private async publishTikTokFileUpload(post: ScheduledPost, videoPath: string, accessToken: string): Promise<PublishResult> {
    const stat = fs.statSync(videoPath);
    const totalSize = stat.size;
    const chunkSize = Math.min(totalSize, 10 * 1024 * 1024); // 10 MB chunks
    const totalChunks = Math.ceil(totalSize / chunkSize);

    // 1. Mandatory Creator Info Check per TikTok Content Posting API guidelines
    const creatorRes = await fetch('https://open.tiktokapis.com/v2/post/publish/creator_info/query/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({}),
    });
    const creatorJson: any = await creatorRes.json();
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
    const initJson: any = await initRes.json();
    if (!initRes.ok || !initJson?.data?.upload_url) {
      throw new Error(`TikTok init failed: ${initJson?.error?.message || JSON.stringify(initJson)}`);
    }

    const uploadUrl: string = initJson.data.upload_url;
    const publishId: string = initJson.data.publish_id;
    const fileBuf = fs.readFileSync(videoPath);

    // 3. Upload binary chunks
    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const end = Math.min(totalSize, start + chunkSize);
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

  private async publishXVideo(post: ScheduledPost, videoPath: string, accessToken: string): Promise<PublishResult> {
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
    const initJson: any = await initRes.json();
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
    const finJson: any = await finRes.json();
    if (!finRes.ok) {
      throw new Error(`X media FINALIZE failed (${finRes.status}): ${JSON.stringify(finJson)}`);
    }

    // 4. Poll async processing status
    let state = finJson?.data?.processing_info?.state;
    let waitSec = finJson?.data?.processing_info?.check_after_secs ?? 2;
    let polls = 0;
    while (state && state !== 'succeeded' && polls < 25) {
      if (state === 'failed') {
        throw new Error(`X video processing failed: ${JSON.stringify(finJson?.data?.processing_info)}`);
      }
      await new Promise((r) => setTimeout(r, Math.min(10, waitSec) * 1000));
      const stRes = await fetch(
        `https://api.x.com/2/media/upload?command=STATUS&media_id=${encodeURIComponent(mediaId)}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const stJson: any = await stRes.json();
      state = stJson?.data?.processing_info?.state;
      waitSec = stJson?.data?.processing_info?.check_after_secs ?? 3;
      polls++;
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
    const tweetJson: any = await tweetRes.json();
    if (!tweetRes.ok || !tweetJson?.data?.id) {
      throw new Error(`X post creation failed (${tweetRes.status}): ${JSON.stringify(tweetJson)}`);
    }

    return {
      externalPostId: tweetJson.data.id,
      externalPostUrl: `https://x.com/i/status/${tweetJson.data.id}`,
      status: 'published',
    };
  }

  private async publishViaPostiz(post: ScheduledPost, videoPath: string, integrationId: string): Promise<PublishResult> {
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
    const upJson: any = await upRes.json();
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
    const postJson: any = await postRes.json();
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
