import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  MonitorPlay,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, SocialAccount } from '../types/cliforge';
import { formatCompact, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { EmptyPlaceholder, InlineErrorCard } from '../components/FeedbackUI';
import { cleanErrorMessage } from '../utils/errors';

interface AccountsHubProps {
  accounts: SocialAccount[];
  settings: AppSettings | null;
  onConnectOAuth: (platform: 'youtube' | 'tiktok' | 'x') => Promise<void>;
  onConnectPublicChannel: (platform: 'youtube' | 'tiktok' | 'x', handleOrUrl: string) => Promise<void>;
  onOpenStudioLogin: (platform: 'youtube' | 'tiktok' | 'x', handle?: string) => Promise<void>;
  onConnectPostiz: (apiKey: string, baseUrl: string) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
  onSaveSecrets: (payload: Record<string, string>) => Promise<void>;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSeedDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
}

type ConnectPlatform = 'youtube' | 'tiktok' | 'x';
type ModalTab = 'quick_studio' | 'direct_oauth' | 'postiz';

const PLATFORM_META: Record<
  ConnectPlatform,
  {
    name: string;
    shortDesc: string;
    placeholder: string;
    consoleName: string;
    consoleUrl: string;
    steps: string[];
  }
> = {
  youtube: {
    name: 'YouTube Shorts',
    shortDesc: 'Track channel Shorts views immediately, sign into YouTube Studio in-app, or enable full OAuth auto-upload.',
    placeholder: '@yourchannel or https://www.youtube.com/@yourchannel',
    consoleName: 'Google Cloud Console',
    consoleUrl: 'https://console.cloud.google.com/apis/credentials',
    steps: [
      'Enable YouTube Data API v3 in Google Cloud Console.',
      'Create an OAuth 2.0 Client ID (Desktop or Web) and add the Redirect URI below.',
      'Paste Client ID & Secret below, then click Save & Sign In with Google.',
    ],
  },
  tiktok: {
    name: 'TikTok',
    shortDesc: 'Connect your TikTok handle for view tracking, launch TikTok Studio in-app, or enable Content Posting API.',
    placeholder: '@yourtiktokhandle',
    consoleName: 'TikTok Developer Portal',
    consoleUrl: 'https://developers.tiktok.com/apps/',
    steps: [
      'Create a TikTok Developer App with Login Kit & Content Posting API enabled.',
      'Add your Redirect URI (use the included Vercel relay for HTTPS in production).',
      'Paste Client Key & Client Secret below, then click Save & Sign In.',
    ],
  },
  x: {
    name: 'X (Twitter)',
    shortDesc: 'Sign into X directly inside Cliforge Studio, track your handle, or configure OAuth 2.0 PKCE video posting.',
    placeholder: '@yourxhandle',
    consoleName: 'X Developer Portal',
    consoleUrl: 'https://developer.x.com/en/portal/dashboard',
    steps: [
      'Open your X App Settings and enable OAuth 2.0 User Authentication (Read & Write).',
      'Add the Redirect URI shown below as your Callback URL.',
      'Paste your OAuth 2.0 Client ID (and optional Client Secret), then Save & Sign In.',
    ],
  },
};

export const AccountsHub: React.FC<AccountsHubProps> = ({
  accounts,
  settings,
  onConnectOAuth,
  onConnectPublicChannel,
  onOpenStudioLogin,
  onConnectPostiz,
  onDeleteAccount,
  onSaveSecrets,
  onSaveSettings,
  onSeedDemo,
  onClearDemo,
}) => {
  const [modalPlatform, setModalPlatform] = useState<ConnectPlatform | null>(null);
  const [modalTab, setModalTab] = useState<ModalTab>('quick_studio');
  const [modalError, setModalError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [handleInput, setHandleInput] = useState('');
  const [clientIdInput, setClientIdInput] = useState('');
  const [clientSecretInput, setClientSecretInput] = useState('');
  const [relayUrl, setRelayUrl] = useState(settings?.oauthRelayUrl || '');
  const [postizKey, setPostizKey] = useState('');
  const [postizUrl, setPostizUrl] = useState(settings?.postizBaseUrl || 'https://api.postiz.com/public/v1');
  const [redirects, setRedirects] = useState({ youtube: '', tiktok: '', x: '' });
  const [copied, setCopied] = useState(false);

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

  const isOAuthConfigured = (p: ConnectPlatform): boolean => {
    if (!settings) return false;
    if (p === 'youtube') return settings.hasYoutubeClientCreds;
    if (p === 'tiktok') return settings.hasTiktokClientCreds;
    return settings.hasXClientCreds;
  };

  const openConnector = async (p: ConnectPlatform) => {
    setModalError(null);
    setHandleInput('');
    setClientIdInput('');
    setClientSecretInput('');

    // If OAuth keys are already configured, let user choose or default straight to OAuth tab
    setModalPlatform(p);
    setModalTab(isOAuthConfigured(p) ? 'direct_oauth' : 'quick_studio');
  };

  const handleQuickChannelConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPlatform || !handleInput.trim()) return;
    setModalError(null);
    setBusyAction('channel');
    try {
      await onConnectPublicChannel(modalPlatform, handleInput.trim());
      setModalPlatform(null);
    } catch (err) {
      setModalError(cleanErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleStudioWindowLogin = async () => {
    if (!modalPlatform) return;
    setModalError(null);
    setBusyAction('studio');
    try {
      await onOpenStudioLogin(modalPlatform, handleInput.trim() || undefined);
      setModalPlatform(null);
    } catch (err) {
      setModalError(cleanErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAndConnectOAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPlatform) return;
    setModalError(null);
    setBusyAction('oauth');
    try {
      const secrets: Record<string, string> = {};
      if (modalPlatform === 'youtube') {
        if (clientIdInput.trim()) secrets.youtubeClientId = clientIdInput.trim();
        if (clientSecretInput.trim()) secrets.youtubeClientSecret = clientSecretInput.trim();
      } else if (modalPlatform === 'tiktok') {
        if (clientIdInput.trim()) secrets.tiktokClientKey = clientIdInput.trim();
        if (clientSecretInput.trim()) secrets.tiktokClientSecret = clientSecretInput.trim();
      } else {
        if (clientIdInput.trim()) secrets.xClientId = clientIdInput.trim();
        if (clientSecretInput.trim()) secrets.xClientSecret = clientSecretInput.trim();
      }

      if (Object.keys(secrets).length > 0) {
        await onSaveSecrets(secrets);
      }
      if (relayUrl.trim() !== (settings?.oauthRelayUrl || '')) {
        await onSaveSettings({ oauthRelayUrl: relayUrl.trim() });
      }

      await onConnectOAuth(modalPlatform);
      setModalPlatform(null);
    } catch (err) {
      setModalError(cleanErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handlePostizConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postizKey.trim()) return;
    setModalError(null);
    setBusyAction('postiz');
    try {
      await onConnectPostiz(postizKey.trim(), postizUrl.trim());
      setPostizKey('');
      setModalPlatform(null);
    } catch (err) {
      setModalError(cleanErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="animate-cf-page flex flex-col cf-section-gap pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Social Accounts</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
            Connect YouTube, TikTok, and X via zero-key Studio Sign-In, Public Channel Monitor, Direct OAuth, or 1-Click Postiz.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasDemo ? (
            <button
              onClick={() => void onClearDemo()}
              className="cf-btn-secondary px-3.5 py-2 rounded-xl text-xs cursor-pointer"
            >
              Remove Demo Accounts
            </button>
          ) : (
            <button
              onClick={() => void onSeedDemo()}
              className="cf-btn-secondary px-3.5 py-2 rounded-xl text-xs cursor-pointer"
            >
              Load Demo Accounts
            </button>
          )}
        </div>
      </div>

      {/* Platform Connector Cards (Solid Flat Architecture) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['youtube', 'tiktok', 'x'] as ConnectPlatform[]).map((pf) => {
          const meta = PLATFORM_META[pf];
          const connectedCount = accounts.filter((a) => a.platform === pf).length;
          const oauthReady = isOAuthConfigured(pf);

          return (
            <div key={pf} className="cf-card rounded-2xl p-5 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center ${platformBadgeClass(pf)}`}>
                    <PlatformIcon platform={pf} className="w-5 h-5" />
                  </span>
                  <span
                    className={`text-[10px] font-mono-code font-bold uppercase px-2 py-0.5 rounded-md ${
                      connectedCount > 0
                        ? 'bg-[#16a34a] text-white'
                        : oauthReady
                          ? 'bg-[#172554] text-white'
                          : 'bg-[var(--cf-surface-2)] text-[var(--cf-text-muted)] border border-[var(--cf-border)]'
                    }`}
                  >
                    {connectedCount > 0 ? `${connectedCount} Linked` : oauthReady ? 'OAuth Ready' : 'Ready to Link'}
                  </span>
                </div>
                <h2 className="font-display text-base font-bold text-[var(--cf-text)] mt-4">
                  {meta.name}
                </h2>
                <p className="text-xs text-[var(--cf-text-muted)] mt-1 leading-relaxed">
                  {meta.shortDesc}
                </p>
              </div>

              <button
                onClick={() => void openConnector(pf)}
                className="cf-btn-primary w-full py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                Connect {meta.name}
              </button>
            </div>
          );
        })}
      </div>

      {/* 1-Click Postiz Bridge Banner */}
      <form onSubmit={handlePostizConnect} className="cf-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#1d4ed8] text-white flex items-center justify-center">
                <PlugZap className="w-4 h-4" />
              </span>
              <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
                Postiz Bridge (All-in-One Auto-Publisher)
              </h2>
            </div>
            <p className="text-xs text-[var(--cf-text-muted)] mt-1">
              Have a Postiz account (Cloud or self-hosted)? Paste one API key to import all connected YouTube, TikTok, X & Reels channels at once.
            </p>
          </div>
          {settings?.hasPostizApiKey && (
            <span className="text-xs font-semibold text-[#16a34a] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Key Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="password"
            value={postizKey}
            onChange={(e) => setPostizKey(e.target.value)}
            placeholder="Paste Postiz API Key..."
            className="cf-input md:col-span-5 px-3.5 py-2 rounded-xl text-xs"
          />
          <input
            type="text"
            value={postizUrl}
            onChange={(e) => setPostizUrl(e.target.value)}
            placeholder="https://api.postiz.com/public/v1"
            className="cf-input md:col-span-4 px-3.5 py-2 rounded-xl text-xs font-mono-code"
          />
          <button
            type="submit"
            disabled={busyAction === 'postiz' || !postizKey.trim()}
            className="cf-btn-contrast md:col-span-3 px-4 py-2 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {busyAction === 'postiz' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Import Channels
          </button>
        </div>
      </form>

      {/* Connected Accounts Roster */}
      <div className="space-y-3">
        <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
          Connected Accounts ({accounts.length})
        </h2>

        {accounts.length === 0 ? (
          <EmptyPlaceholder
            icon={Link2}
            title="No social accounts linked yet"
            description="Click Connect YouTube, TikTok, or X above. You can sign in directly through Cliforge's built-in Studio window or track a channel handle immediately with zero API keys."
            steps={['Click any platform card above', 'Choose Instant Studio Sign-In or OAuth', 'Start publishing & tracking views']}
            primaryLabel="Connect YouTube Shorts"
            onPrimary={() => void openConnector('youtube')}
            secondaryLabel="Load Demo Accounts"
            onSecondary={() => void onSeedDemo()}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {accounts.map((acc) => (
              <div key={acc.id} className="cf-card rounded-2xl p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(acc.platform)}`}>
                      <PlatformIcon platform={acc.platform} className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{acc.displayName}</h3>
                      <p className="text-xs text-[var(--cf-text-muted)] truncate">{acc.handle}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => void onDeleteAccount(acc.id)}
                    className="p-1.5 rounded-lg text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                    title="Disconnect account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-2.5 text-center">
                  <div>
                    <div className="font-mono-code text-xs font-bold text-[var(--cf-text)]">{formatCompact(acc.followers)}</div>
                    <div className="text-[10px] text-[var(--cf-text-muted)]">Followers</div>
                  </div>
                  <div>
                    <div className="font-mono-code text-xs font-bold text-[var(--cf-text)]">{formatCompact(acc.totalViews)}</div>
                    <div className="text-[10px] text-[var(--cf-text-muted)]">Views</div>
                  </div>
                  <div>
                    <div className="font-mono-code text-xs font-bold text-[#16a34a]">{acc.engagementRate}%</div>
                    <div className="text-[10px] text-[var(--cf-text-muted)]">Eng Rate</div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono-code">
                  <span className="uppercase px-2 py-0.5 rounded bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]">
                    {acc.connectionType.replace('_', ' ')}
                  </span>
                  {acc.platform !== 'postiz' && (
                    <button
                      onClick={() => void onOpenStudioLogin(acc.platform as ConnectPlatform, acc.handle)}
                      className="text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer font-sans font-semibold text-[11px]"
                    >
                      Open Studio <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Guided Connect Account Modal */}
      {modalPlatform && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="animate-cf-modal cf-card rounded-2xl w-full max-w-xl border border-[var(--cf-border-strong)] overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--cf-border)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className={`w-9 h-9 rounded-xl border flex items-center justify-center ${platformBadgeClass(modalPlatform)}`}>
                  <PlatformIcon platform={modalPlatform} className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
                    Connect {PLATFORM_META[modalPlatform].name}
                  </h2>
                  <p className="text-[11px] text-[var(--cf-text-muted)]">
                    Choose the easiest way to connect your account
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalPlatform(null)}
                className="p-1.5 rounded-lg text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Method Selector Tabs */}
            <div className="px-6 pt-4">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-xs">
                {(
                  [
                    ['quick_studio', 'Instant (No Keys)'],
                    ['direct_oauth', 'OAuth Auto-Post'],
                    ['postiz', 'Postiz Bridge'],
                  ] as Array<[ModalTab, string]>
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => {
                      setModalTab(tabId);
                      setModalError(null);
                    }}
                    className={`py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
                      modalTab === tabId
                        ? 'bg-[#1d4ed8] text-white'
                        : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6 space-y-4">
              {modalError && (
                <InlineErrorCard
                  title="Connection could not complete"
                  message={modalError}
                  onDismiss={() => setModalError(null)}
                />
              )}

              {/* TAB 1: Zero-Key Instant Studio Sign-In & Channel Monitor */}
              {modalTab === 'quick_studio' && (
                <form onSubmit={handleQuickChannelConnect} className="space-y-4">
                  <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--cf-text)]">
                      <Globe className="w-4 h-4 text-[#2563eb]" />
                      No Google Cloud or Developer App Required
                    </div>
                    <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                      Enter your channel handle below to immediately track real public views & videos in Analytics — or open the built-in {PLATFORM_META[modalPlatform].name} Studio sign-in window right inside Cliforge.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[var(--cf-text)]">
                      Your {PLATFORM_META[modalPlatform].name} Handle or Channel URL
                    </label>
                    <input
                      value={handleInput}
                      onChange={(e) => setHandleInput(e.target.value)}
                      placeholder={PLATFORM_META[modalPlatform].placeholder}
                      className="cf-input w-full px-3.5 py-2.5 rounded-xl text-xs"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={Boolean(busyAction) || !handleInput.trim()}
                      className="cf-btn-primary py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {busyAction === 'channel' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      Link & Sync Channel Stats
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleStudioWindowLogin()}
                      className="cf-btn-contrast py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {busyAction === 'studio' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <MonitorPlay className="w-3.5 h-3.5" />
                      )}
                      Open In-App Studio Sign-In
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: Official Direct OAuth 2.0 */}
              {modalTab === 'direct_oauth' && (
                <form onSubmit={handleSaveAndConnectOAuth} className="space-y-4">
                  <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--cf-text)] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#2563eb]" />
                        Official OAuth 2.0 Setup (Full Hands-Free Auto-Upload)
                      </span>
                      <button
                        type="button"
                        onClick={() => void window.cliforge.shell.openExternal(PLATFORM_META[modalPlatform].consoleUrl)}
                        className="text-[#2563eb] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {PLATFORM_META[modalPlatform].consoleName} <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-[11px] text-[var(--cf-text-muted)]">
                      {PLATFORM_META[modalPlatform].steps.map((st) => (
                        <li key={st}>{st}</li>
                      ))}
                    </ol>
                    <div className="pt-1.5 flex items-center justify-between gap-2 font-mono-code text-[11px] bg-[var(--cf-input-bg)] border border-[var(--cf-border)] rounded-lg px-2.5 py-1.5">
                      <span className="truncate text-[var(--cf-text-2)]">{redirects[modalPlatform]}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(redirects[modalPlatform]);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1500);
                        }}
                        className="px-2 py-0.5 rounded bg-[#1d4ed8] text-white flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> {copied ? 'Copied' : 'Copy URI'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-[var(--cf-text-muted)] font-medium">
                        {modalPlatform === 'tiktok' ? 'Client Key' : 'Client ID'}
                      </span>
                      <input
                        value={clientIdInput}
                        onChange={(e) => setClientIdInput(e.target.value)}
                        placeholder={isOAuthConfigured(modalPlatform) ? '•••••••• (Saved — leave blank to reuse)' : 'Paste Client ID'}
                        className="cf-input w-full px-3 py-2 rounded-xl"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--cf-text-muted)] font-medium">Client Secret</span>
                      <input
                        type="password"
                        value={clientSecretInput}
                        onChange={(e) => setClientSecretInput(e.target.value)}
                        placeholder={isOAuthConfigured(modalPlatform) ? '•••••••• (Saved)' : 'Paste Client Secret'}
                        className="cf-input w-full px-3 py-2 rounded-xl"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs">
                    <span className="text-[var(--cf-text-muted)] font-medium">
                      Optional HTTPS OAuth Relay URL (leave blank for local desktop loopback)
                    </span>
                    <input
                      value={relayUrl}
                      onChange={(e) => setRelayUrl(e.target.value)}
                      placeholder="https://your-relay.vercel.app"
                      className="cf-input w-full px-3 py-2 rounded-xl font-mono-code"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={Boolean(busyAction)}
                    className="cf-btn-primary w-full py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busyAction === 'oauth' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Waiting for Browser Authorization...
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-3.5 h-3.5" />
                        Save Credentials & Sign In with {PLATFORM_META[modalPlatform].name}
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* TAB 3: Postiz 1-Click */}
              {modalTab === 'postiz' && (
                <form onSubmit={handlePostizConnect} className="space-y-4">
                  <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                    Connect Postiz once to publish to YouTube Shorts, TikTok, Instagram Reels, and X without registering separate developer apps.
                  </p>
                  <div className="space-y-2.5 text-xs">
                    <input
                      type="password"
                      value={postizKey}
                      onChange={(e) => setPostizKey(e.target.value)}
                      placeholder="Paste Postiz API Key..."
                      className="cf-input w-full px-3.5 py-2.5 rounded-xl"
                      required
                    />
                    <input
                      value={postizUrl}
                      onChange={(e) => setPostizUrl(e.target.value)}
                      placeholder="https://api.postiz.com/public/v1"
                      className="cf-input w-full px-3.5 py-2.5 rounded-xl font-mono-code"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={Boolean(busyAction) || !postizKey.trim()}
                    className="cf-btn-primary w-full py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busyAction === 'postiz' ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Import All Postiz Channels
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
