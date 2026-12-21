import http from 'node:http';
import crypto from 'node:crypto';
import { shell } from 'electron';
import type { CliforgeDatabase } from '../db/database';
import type { SecretVault } from './vault';
import type { SocialAccount, SocialPlatform } from '../../src/types/cliforge';

const OAUTH_PORT = 48291;
const LOCAL_BASE = `http://127.0.0.1:${OAUTH_PORT}`;

interface PendingAuth {
  platform: Exclude<SocialPlatform, 'postiz'>;
  codeVerifier: string;
  redirectUri: string;
  resolve: (account: SocialAccount) => void;
  reject: (err: Error) => void;
  timeout: NodeJS.Timeout;
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderCallbackPage(title: string, subtitle: string, ok: boolean): string {
  const badgeBg = ok ? '#1D4ED8' : '#DC2626';
  const safeTitle = escapeHtml(title);
  const safeSubtitle = escapeHtml(subtitle);
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Cliforge — ${safeTitle}</title>
  <style>
    body { margin:0; background:#000000; color:#ffffff; font-family:Inter,Segoe UI,sans-serif; display:grid; place-items:center; height:100vh; }
    .card { width:420px; padding:32px; border-radius:16px; background:#0B0C10; border:1px solid #1F2433; text-align:center; }
    .badge { display:inline-block; padding:6px 14px; border-radius:8px; background:${badgeBg}; color:#ffffff; font-weight:700; font-size:11px; letter-spacing:.08em; text-transform:uppercase; margin-bottom:14px; }
    h1 { margin:0 0 10px; font-size:21px; color:#ffffff; }
    p { margin:0; color:#9CA3AF; font-size:14px; line-height:1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${ok ? 'Connected' : 'Connection Failed'}</div>
    <h1>${safeTitle}</h1>
    <p>${safeSubtitle}</p>
  </div>
</body>
</html>`;
}

export class OAuthConnectorService {
  private server: http.Server | null = null;
  private pending = new Map<string, PendingAuth>();

  constructor(
    private db: CliforgeDatabase,
    private vault: SecretVault,
    private defaultOutputDir: string,
  ) {}

  getLocalRedirectUri(platform: Exclude<SocialPlatform, 'postiz'>): string {
    return `${LOCAL_BASE}/oauth/callback/${platform}`;
  }

  private ensureServer(): Promise<void> {
    if (this.server) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        this.handleHttpCallback(req, res).catch((err) => {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderCallbackPage('OAuth Error', err.message || 'Unexpected error', false));
        });
      });
      server.on('error', reject);
      server.listen(OAUTH_PORT, '127.0.0.1', () => {
        this.server = server;
        resolve();
      });
    });
  }

  stop(): void {
    if (this.server) {
      this.server.close();
      this.server = null;
    }
    for (const p of this.pending.values()) {
      clearTimeout(p.timeout);
    }
    this.pending.clear();
  }

  async startOAuthConnect(platform: Exclude<SocialPlatform, 'postiz'>): Promise<SocialAccount> {
    await this.ensureServer();

    const settings = this.db.getSettings(this.defaultOutputDir);
    const relayBase = settings.oauthRelayUrl.trim().replace(/\/$/, '');
    const state = base64Url(crypto.randomBytes(24));
    const codeVerifier = base64Url(crypto.randomBytes(32));
    const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());

    // Only TikTok requires an HTTPS relay URL — keep YouTube & X strictly on localhost so configuring TikTok never breaks them
    const redirectUri =
      platform === 'tiktok' && relayBase
        ? `${relayBase}/api/oauth/callback/${platform}`
        : this.getLocalRedirectUri(platform);

    let authUrl = '';

    if (platform === 'youtube') {
      const clientId = this.vault.decrypt(this.db.getKv('secret_youtube_client_id'));
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_youtube_client_secret'));
      if (!clientId || !clientSecret) {
        throw new Error(
          'YouTube Client ID & Client Secret are both required. Paste both in Accounts → YouTube Shorts → OAuth Auto-Post.',
        );
      }
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        access_type: 'offline',
        prompt: 'consent',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        scope: [
          'https://www.googleapis.com/auth/youtube.upload',
          'https://www.googleapis.com/auth/youtube.readonly',
          'https://www.googleapis.com/auth/yt-analytics.readonly',
        ].join(' '),
      });
      authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    } else if (platform === 'tiktok') {
      const clientKey = this.vault.decrypt(this.db.getKv('secret_tiktok_client_key'));
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_tiktok_client_secret'));
      if (!clientKey || !clientSecret) {
        throw new Error(
          'TikTok Client Key & Client Secret are both required. Add them in Accounts → TikTok → OAuth Auto-Post (or use Studio Sign-In / Postiz Bridge).',
        );
      }
      const params = new URLSearchParams({
        client_key: clientKey,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'user.info.basic,user.info.stats,video.list,video.publish',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      });
      authUrl = `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
    } else if (platform === 'x') {
      const clientId = this.vault.decrypt(this.db.getKv('secret_x_client_id'));
      if (!clientId) {
        throw new Error(
          'X Client ID not configured yet. Add your X OAuth 2.0 Client ID in Accounts → Setup Credentials, or connect via Postiz Bridge.',
        );
      }
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: 'tweet.read tweet.write users.read media.write offline.access',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      });
      authUrl = `https://x.com/i/oauth2/authorize?${params.toString()}`;
    }

    return new Promise<SocialAccount>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(state);
        reject(new Error(`OAuth sign-in timed out for ${platform}. Please try again.`));
      }, 180_000);

      this.pending.set(state, {
        platform,
        codeVerifier,
        redirectUri,
        resolve,
        reject,
        timeout,
      });

      shell.openExternal(authUrl).catch((err) => {
        clearTimeout(timeout);
        this.pending.delete(state);
        reject(err);
      });
    });
  }

  private async handleHttpCallback(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const parsedUrl = new URL(req.url || '/', LOCAL_BASE);
    const code = parsedUrl.searchParams.get('code');
    const state = parsedUrl.searchParams.get('state');
    const errorParam = parsedUrl.searchParams.get('error');

    if (!state || !this.pending.has(state)) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderCallbackPage('Invalid Session', 'This login link has expired or does not match an active Cliforge request.', false));
      return;
    }

    const flow = this.pending.get(state)!;
    this.pending.delete(state);
    clearTimeout(flow.timeout);

    if (errorParam || !code) {
      const msg = parsedUrl.searchParams.get('error_description') || errorParam || 'Authorization cancelled.';
      flow.reject(new Error(msg));
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderCallbackPage('Authorization Declined', msg, false));
      return;
    }

    try {
      const account = await this.exchangeCodeAndSave(flow.platform, code, flow.codeVerifier, flow.redirectUri);
      flow.resolve(account);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderCallbackPage(
          `${account.displayName} Connected!`,
          `Your ${flow.platform.toUpperCase()} account (${account.handle}) is now linked in Cliforge. You can close this browser tab.`,
          true,
        ),
      );
    } catch (err: any) {
      flow.reject(err);
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderCallbackPage('Token Exchange Failed', err.message || 'Could not verify account tokens.', false));
    }
  }

  private async exchangeCodeAndSave(
    platform: Exclude<SocialPlatform, 'postiz'>,
    code: string,
    codeVerifier: string,
    redirectUri: string,
  ): Promise<SocialAccount> {
    if (platform === 'youtube') {
      const clientId = this.vault.decrypt(this.db.getKv('secret_youtube_client_id'))!;
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_youtube_client_secret'))!;

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: codeVerifier,
        }),
      });
      const tokenJson: any = await tokenRes.json();
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error_description || tokenJson.error || 'Google token exchange failed');
      }

      const chanRes = await fetch(
        'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
        { headers: { Authorization: `Bearer ${tokenJson.access_token}` } },
      );
      const chanJson: any = await chanRes.json();
      const ch = chanJson?.items?.[0];
      if (!ch) {
        throw new Error(
          'This Google account does not have a YouTube channel yet. Visit youtube.com, create your channel first, then click Sign In again.',
        );
      }
      const snippet = ch.snippet ?? {};
      const stats = ch.statistics ?? {};

      const customHandle = snippet.customUrl
        ? (String(snippet.customUrl).startsWith('@') ? String(snippet.customUrl) : `@${snippet.customUrl}`)
        : `@${(snippet.title || 'channel').toLowerCase().replace(/\s+/g, '')}`;

      return this.db.upsertAccount({
        platform: 'youtube',
        displayName: snippet.title || 'YouTube Channel',
        handle: customHandle,
        avatarUrl: snippet.thumbnails?.medium?.url || snippet.thumbnails?.high?.url || snippet.thumbnails?.default?.url || '',
        externalAccountId: ch?.id || `yt_${Date.now()}`,
        connectionType: 'oauth_direct',
        status: 'connected',
        accessTokenEnc: this.vault.encrypt(tokenJson.access_token),
        refreshTokenEnc: tokenJson.refresh_token ? this.vault.encrypt(tokenJson.refresh_token) : null,
        tokenExpiresAt: new Date(Date.now() + Number(tokenJson.expires_in ?? 3600) * 1000).toISOString(),
        followers: Number(stats.subscriberCount ?? 0),
        totalViews: Number(stats.viewCount ?? 0),
        metadata: {
          channelId: ch?.id || null,
          channelUrl: customHandle.startsWith('@') ? `https://www.youtube.com/${customHandle}` : (ch?.id ? `https://www.youtube.com/channel/${ch.id}` : ''),
          videoCount: Number(stats.videoCount ?? 0),
          profileVerified: true,
        },
      });
    }

    if (platform === 'tiktok') {
      const clientKey = this.vault.decrypt(this.db.getKv('secret_tiktok_client_key'))!;
      const clientSecret = this.vault.decrypt(this.db.getKv('secret_tiktok_client_secret'))!;

      const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: clientKey,
          client_secret: clientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code_verifier: codeVerifier,
        }),
      });
      const tokenJson: any = await tokenRes.json();
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error_description || tokenJson.error || 'TikTok token exchange failed');
      }

      const infoRes = await fetch(
        'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username,avatar_url,follower_count,likes_count,video_count',
        { headers: { Authorization: `Bearer ${tokenJson.access_token}` } },
      );
      const infoJson: any = await infoRes.json();
      const user = infoJson?.data?.user ?? {};

      return this.db.upsertAccount({
        platform: 'tiktok',
        displayName: user.display_name || 'TikTok Creator',
        handle: user.username ? `@${user.username}` : '@tiktok_creator',
        avatarUrl: user.avatar_url || '',
        externalAccountId: user.open_id || tokenJson.open_id || `tt_${Date.now()}`,
        connectionType: 'oauth_direct',
        status: 'connected',
        accessTokenEnc: this.vault.encrypt(tokenJson.access_token),
        refreshTokenEnc: tokenJson.refresh_token ? this.vault.encrypt(tokenJson.refresh_token) : null,
        tokenExpiresAt: new Date(Date.now() + Number(tokenJson.expires_in ?? 86400) * 1000).toISOString(),
        followers: Number(user.follower_count ?? 0),
        totalLikes: Number(user.likes_count ?? 0),
        metadata: { videoCount: Number(user.video_count ?? 0) },
      });
    }

    // X (Twitter) OAuth 2.0 PKCE
    const clientId = this.vault.decrypt(this.db.getKv('secret_x_client_id'))!;
    const clientSecret = this.vault.decrypt(this.db.getKv('secret_x_client_secret'));
    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (clientSecret) {
      headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
    }

    const tokenRes = await fetch('https://api.x.com/2/oauth2/token', {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }),
    });
    const tokenJson: any = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || tokenJson.error || 'X token exchange failed');
    }

    const meRes = await fetch(
      'https://api.x.com/2/users/me?user.fields=profile_image_url,public_metrics,verified',
      { headers: { Authorization: `Bearer ${tokenJson.access_token}` } },
    );
    const meJson: any = await meRes.json();
    const user = meJson?.data ?? {};
    const metrics = user.public_metrics ?? {};

    return this.db.upsertAccount({
      platform: 'x',
      displayName: user.name || 'X Account',
      handle: user.username ? `@${user.username}` : '@x_creator',
      avatarUrl: user.profile_image_url || '',
      externalAccountId: user.id || `x_${Date.now()}`,
      connectionType: 'oauth_direct',
      status: 'connected',
      accessTokenEnc: this.vault.encrypt(tokenJson.access_token),
      refreshTokenEnc: tokenJson.refresh_token ? this.vault.encrypt(tokenJson.refresh_token) : null,
      tokenExpiresAt: new Date(Date.now() + Number(tokenJson.expires_in ?? 7200) * 1000).toISOString(),
      followers: Number(metrics.followers_count ?? 0),
      totalLikes: Number(metrics.like_count ?? 0),
      metadata: { tweetCount: Number(metrics.tweet_count ?? 0) },
    });
  }

  /**
   * 1-Click Postiz Bridge: Imports every channel connected in Postiz using just 1 API key!
   */
  async connectPostizBridge(apiKey: string, baseUrl: string): Promise<SocialAccount[]> {
    const cleanBase = baseUrl.replace(/\/$/, '');
    const res = await fetch(`${cleanBase}/integrations`, {
      headers: { Authorization: apiKey },
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Postiz connection failed (HTTP ${res.status}): ${errText.slice(0, 200)}`);
    }
    const list: any = await res.json();
    const integrations: any[] = Array.isArray(list) ? list : list.integrations ?? [];

    this.db.setKv('secret_postiz_api_key', this.vault.encrypt(apiKey));
    this.db.saveSettings({ postizBaseUrl: cleanBase }, this.defaultOutputDir);

    const saved: SocialAccount[] = [];
    for (const item of integrations) {
      const rawType = String(item.providerIdentifier || item.type || item.platform || '').toLowerCase();
      let platform: SocialPlatform = 'postiz';
      if (rawType.includes('youtube')) platform = 'youtube';
      else if (rawType.includes('tiktok')) platform = 'tiktok';
      else if (rawType === 'x' || rawType.includes('twitter')) platform = 'x';

      const acc = this.db.upsertAccount({
        platform,
        displayName: item.name || item.profile || `${platform.toUpperCase()} (Postiz)`,
        handle: item.profile ? (String(item.profile).startsWith('@') ? item.profile : `@${item.profile}`) : `@${rawType}`,
        avatarUrl: item.picture || '',
        externalAccountId: String(item.id),
        connectionType: 'postiz_bridge',
        status: 'connected',
        metadata: { postizIntegrationId: item.id, providerIdentifier: rawType },
      });
      saved.push(acc);
    }

    if (saved.length === 0) {
      saved.push(
        this.db.upsertAccount({
          platform: 'postiz',
          displayName: 'Postiz Workspace',
          handle: '@postiz_hub',
          externalAccountId: 'postiz_workspace_default',
          connectionType: 'postiz_bridge',
          status: 'connected',
          metadata: { postizBaseUrl: cleanBase },
        }),
      );
    }
    return saved;
  }
}
