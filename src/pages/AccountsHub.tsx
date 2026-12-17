import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AppSettings, SocialAccount } from '../types/cliforge';
import { formatCompact, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';

interface AccountsHubProps {
  accounts: SocialAccount[];
  settings: AppSettings | null;
  onConnectOAuth: (platform: 'youtube' | 'tiktok' | 'x') => Promise<void>;
  onConnectPostiz: (apiKey: string, baseUrl: string) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
  onSaveSecrets: (payload: Record<string, string>) => Promise<void>;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSeedDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
}

export const AccountsHub: React.FC<AccountsHubProps> = ({
  accounts,
  settings,
  onConnectOAuth,
  onConnectPostiz,
  onDeleteAccount,
  onSaveSecrets,
  onSaveSettings,
  onSeedDemo,
  onClearDemo,
}) => {
  const [connecting, setConnecting] = useState<string | null>(null);
  const [postizKey, setPostizKey] = useState('');
  const [postizUrl, setPostizUrl] = useState(settings?.postizBaseUrl || 'https://api.postiz.com/public/v1');
  const [showCreds, setShowCreds] = useState(false);
  const [redirects, setRedirects] = useState({ youtube: '', tiktok: '', x: '' });
  const [copied, setCopied] = useState<string | null>(null);

  // Direct OAuth Credentials form
  const [ytId, setYtId] = useState('');
  const [ytSecret, setYtSecret] = useState('');
  const [ttKey, setTtKey] = useState('');
  const [ttSecret, setTtSecret] = useState('');
  const [xId, setXId] = useState('');
  const [xSecret, setXSecret] = useState('');
  const [relayUrl, setRelayUrl] = useState(settings?.oauthRelayUrl || '');
  const [savingCreds, setSavingCreds] = useState(false);

  useEffect(() => {
    void window.cliforge.settings.getRedirectUris().then(setRedirects);
  }, []);

  useEffect(() => {
    if (settings) {
      setPostizUrl(settings.postizBaseUrl);
      setRelayUrl(settings.oauthRelayUrl);
    }
  }, [settings]);

  const hasDemo = accounts.some((a) => a.connectionType === 'demo_sandbox');

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1600);
  };

  const handleDirectConnect = async (platform: 'youtube' | 'tiktok' | 'x') => {
    setConnecting(platform);
    try {
      await onConnectOAuth(platform);
    } finally {
      setConnecting(null);
    }
  };

  const handlePostizConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postizKey.trim()) return;
    setConnecting('postiz');
    try {
      await onConnectPostiz(postizKey.trim(), postizUrl.trim());
      setPostizKey('');
    } finally {
      setConnecting(null);
    }
  };

  const handleSaveCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCreds(true);
    try {
      const payload: Record<string, string> = {};
      if (ytId.trim()) payload.youtubeClientId = ytId.trim();
      if (ytSecret.trim()) payload.youtubeClientSecret = ytSecret.trim();
      if (ttKey.trim()) payload.tiktokClientKey = ttKey.trim();
      if (ttSecret.trim()) payload.tiktokClientSecret = ttSecret.trim();
      if (xId.trim()) payload.xClientId = xId.trim();
      if (xSecret.trim()) payload.xClientSecret = xSecret.trim();
      if (Object.keys(payload).length > 0) {
        await onSaveSecrets(payload);
      }
      await onSaveSettings({ oauthRelayUrl: relayUrl.trim() });
      setYtId('');
      setYtSecret('');
      setTtKey('');
      setTtSecret('');
      setXId('');
      setXSecret('');
    } finally {
      setSavingCreds(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Built-in Social Connectors</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Connect YouTube, TikTok, and X right inside Cliforge — via 1-Click Direct OAuth or the instant Postiz Bridge. Tokens are encrypted via Windows DPAPI.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasDemo ? (
            <button
              onClick={() => void onClearDemo()}
              className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-red-500/20 border border-white/10 text-xs text-zinc-300 hover:text-red-300 cursor-pointer"
            >
              Remove Demo Accounts
            </button>
          ) : (
            <button
              onClick={() => void onSeedDemo()}
              className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--vx-accent)]" />
              Load Demo Accounts
            </button>
          )}
          <button
            onClick={() => setShowCreds((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-[var(--vx-accent-soft)] border border-[var(--vx-accent)]/40 text-xs text-white font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-[var(--vx-accent)]" />
            {showCreds ? 'Hide OAuth Credentials' : 'Setup OAuth Keys / Relay'}
          </button>
        </div>
      </div>

      {/* Easiest Option Banner: 1-Click Postiz Bridge */}
      <form onSubmit={handlePostizConnect} className="vixen-card rounded-2xl p-5 border border-[#64DBE8]/35">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-code uppercase px-2 py-0.5 rounded-full bg-[#64DBE8]/15 text-[#64DBE8] mb-2">
              <PlugZap className="w-3 h-3" /> Easiest All-in-One Option (Zero Dev App Setup)
            </div>
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <PlatformIcon platform="postiz" className="w-4 h-4 text-[#FF6D04]" />
              1-Click Postiz Bridge (YouTube + TikTok + X + Reels)
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Paste a single Postiz API Key (from Postiz Cloud or self-hosted Postiz) to instantly import every connected channel without configuring individual TikTok/X developer apps.
            </p>
          </div>
          {settings?.hasPostizApiKey && (
            <span className="text-xs text-emerald-400 flex items-center gap-1 font-medium">
              <CheckCircle2 className="w-4 h-4" /> Postiz Key Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mt-4">
          <input
            type="password"
            value={postizKey}
            onChange={(e) => setPostizKey(e.target.value)}
            placeholder="Paste Postiz API Key..."
            className="md:col-span-5 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white"
          />
          <input
            type="text"
            value={postizUrl}
            onChange={(e) => setPostizUrl(e.target.value)}
            placeholder="https://api.postiz.com/public/v1"
            className="md:col-span-4 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-zinc-300 font-mono-code"
          />
          <button
            type="submit"
            disabled={connecting === 'postiz' || !postizKey.trim()}
            className="md:col-span-3 vixen-btn-primary px-4 py-2 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {connecting === 'postiz' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
            Import Postiz Channels
          </button>
        </div>
      </form>

      {/* Direct Native OAuth Connectors */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(
          [
            {
              id: 'youtube' as const,
              name: 'YouTube Shorts',
              desc: 'Direct resumable Shorts upload + live channel & Short views analytics.',
              configured: settings?.hasYoutubeClientCreds,
            },
            {
              id: 'tiktok' as const,
              name: 'TikTok Direct Post',
              desc: 'Binary FILE_UPLOAD directly from PC + TikTok creator & video stats.',
              configured: settings?.hasTiktokClientCreds,
            },
            {
              id: 'x' as const,
              name: 'X (Twitter)',
              desc: 'OAuth 2.0 PKCE chunked video upload + live impressions & repost tracking.',
              configured: settings?.hasXClientCreds,
            },
          ]
        ).map((item) => (
          <div key={item.id} className="vixen-card vixen-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <span className={`w-10 h-10 rounded-xl border flex items-center justify-center ${platformBadgeClass(item.id)}`}>
                  <PlatformIcon platform={item.id} className="w-5 h-5" />
                </span>
                <span
                  className={`text-[10px] font-mono-code px-2 py-0.5 rounded-full ${
                    item.configured
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {item.configured ? 'Keys Ready' : 'Needs OAuth Key'}
                </span>
              </div>
              <h3 className="font-display font-bold text-base text-white mt-3.5">{item.name}</h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{item.desc}</p>
            </div>

            <button
              onClick={() => void handleDirectConnect(item.id)}
              disabled={connecting === item.id}
              className="w-full py-2.5 rounded-xl bg-white/[0.07] hover:bg-[var(--vx-accent)] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {connecting === item.id ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Waiting for Browser Sign-In...
                </>
              ) : (
                <>Connect {item.name}</>
              )}
            </button>
          </div>
        ))}
      </div>

      {/* Collapsible Direct OAuth Credentials & Sharing Relay Drawer */}
      {showCreds && (
        <form onSubmit={handleSaveCreds} className="vixen-card rounded-2xl p-5 border border-[var(--vx-accent)]/35 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--vx-accent)]" />
              Direct OAuth App Credentials & Shareable Relay
            </h2>
            <span className="text-[11px] text-zinc-400">Encrypted locally with Windows DPAPI</span>
          </div>

          {/* Local Redirect URIs */}
          <div className="rounded-xl bg-black/35 border border-white/[0.06] p-3.5 space-y-2 text-xs">
            <p className="text-zinc-300 font-medium">Local Desktop OAuth Redirect URIs (register in your dev app):</p>
            {(['youtube', 'tiktok', 'x'] as const).map((pf) => (
              <div key={pf} className="flex items-center justify-between gap-2 font-mono-code text-[11px] text-zinc-400">
                <span className="truncate">
                  <strong className="uppercase text-zinc-200">{pf}:</strong> {redirects[pf]}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(pf, redirects[pf])}
                  className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> {copied === pf ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-2">
              <span className="font-semibold text-red-400">YouTube (Google Cloud)</span>
              <input
                value={ytId}
                onChange={(e) => setYtId(e.target.value)}
                placeholder={settings?.hasYoutubeClientCreds ? '•••••••• (Saved — replace)' : 'Google Client ID'}
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
              <input
                type="password"
                value={ytSecret}
                onChange={(e) => setYtSecret(e.target.value)}
                placeholder="Google Client Secret"
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
            </div>

            <div className="space-y-2">
              <span className="font-semibold text-cyan-300">TikTok Developer App</span>
              <input
                value={ttKey}
                onChange={(e) => setTtKey(e.target.value)}
                placeholder={settings?.hasTiktokClientCreds ? '•••••••• (Saved — replace)' : 'TikTok Client Key'}
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
              <input
                type="password"
                value={ttSecret}
                onChange={(e) => setTtSecret(e.target.value)}
                placeholder="TikTok Client Secret"
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
            </div>

            <div className="space-y-2">
              <span className="font-semibold text-zinc-200">X (Twitter) OAuth 2.0</span>
              <input
                value={xId}
                onChange={(e) => setXId(e.target.value)}
                placeholder={settings?.hasXClientCreds ? '•••••••• (Saved — replace)' : 'X Client ID'}
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
              <input
                type="password"
                value={xSecret}
                onChange={(e) => setXSecret(e.target.value)}
                placeholder="X Client Secret (optional for PKCE)"
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-end justify-between gap-3">
            <label className="flex-1 min-w-[260px] space-y-1 text-xs">
              <span className="text-zinc-400">
                Optional HTTPS OAuth Relay URL (for sharing Cliforge.exe & TikTok HTTPS callback — deploy included `relay/` folder to Vercel)
              </span>
              <input
                value={relayUrl}
                onChange={(e) => setRelayUrl(e.target.value)}
                placeholder="https://your-cliforge-relay.vercel.app (leave blank for local 127.0.0.1)"
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white font-mono-code"
              />
            </label>
            <button
              type="submit"
              disabled={savingCreds}
              className="vixen-btn-primary px-5 py-2 rounded-xl text-xs cursor-pointer"
            >
              {savingCreds ? 'Saving...' : 'Save Encrypted Keys'}
            </button>
          </div>
        </form>
      )}

      {/* Connected Accounts Roster */}
      <div className="space-y-3">
        <h2 className="font-display font-semibold text-base text-white">
          Connected & Monitored Accounts ({accounts.length})
        </h2>
        {accounts.length === 0 ? (
          <div className="vixen-card rounded-2xl p-8 text-center text-xs text-zinc-400">
            No social accounts connected yet. Connect via Postiz Bridge, Direct OAuth, or click <strong>Load Demo Accounts</strong> to test the full Analytics Monitor right away.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {accounts.map((acc) => (
              <div key={acc.id} className="vixen-card rounded-2xl p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(acc.platform)}`}>
                      <PlatformIcon platform={acc.platform} className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white truncate">{acc.displayName}</h3>
                      <p className="text-xs text-zinc-400 truncate">{acc.handle}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => void onDeleteAccount(acc.id)}
                    className="p-1.5 rounded-lg hover:bg-red-500/20 text-zinc-500 hover:text-red-400 cursor-pointer"
                    title="Disconnect account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/[0.03] border border-white/[0.05] p-2.5 text-center">
                  <div>
                    <div className="font-mono-code text-xs font-bold text-white">{formatCompact(acc.followers)}</div>
                    <div className="text-[10px] text-zinc-500">Followers</div>
                  </div>
                  <div>
                    <div className="font-mono-code text-xs font-bold text-white">{formatCompact(acc.totalViews)}</div>
                    <div className="text-[10px] text-zinc-500">Views</div>
                  </div>
                  <div>
                    <div className="font-mono-code text-xs font-bold text-emerald-400">{acc.engagementRate}%</div>
                    <div className="text-[10px] text-zinc-500">Eng Rate</div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono-code">
                  <span className="uppercase px-2 py-0.5 rounded bg-white/[0.05] text-zinc-300">
                    {acc.connectionType.replace('_', ' ')}
                  </span>
                  <span>
                    {acc.lastSyncedAt ? `Synced ${new Date(acc.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Not synced'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
