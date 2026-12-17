import React, { useEffect, useState } from 'react';
import {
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
import { StatusBadge } from '../components/SelectDropdown';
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
    shortDesc: 'Monitor channel Shorts views immediately, sign into YouTube Studio in-app, or enable OAuth auto-upload.',
    placeholder: '@yourchannel or https://www.youtube.com/@yourchannel',
    consoleName: 'Google Cloud Console',
    consoleUrl: 'https://console.cloud.google.com/apis/credentials',
    steps: [
      'Enable YouTube Data API v3 in Google Cloud Console.',
      'Create an OAuth 2.0 Client ID and register the Redirect URI below.',
      'Paste Client ID & Secret below, then click Save & Sign In.',
    ],
  },
  tiktok: {
    name: 'TikTok',
    shortDesc: 'Track your TikTok profile views, open TikTok Studio inside Cliforge, or enable Content Posting API.',
    placeholder: '@yourtiktokhandle',
    consoleName: 'TikTok Developer Portal',
    consoleUrl: 'https://developers.tiktok.com/apps/',
    steps: [
      'Create a TikTok Developer App with Login Kit & Content Posting API.',
      'Register your Redirect URI (use the included Vercel relay for HTTPS).',
      'Paste Client Key & Secret below, then click Save & Sign In.',
    ],
  },
  x: {
    name: 'X (Twitter)',
    shortDesc: 'Sign into X directly inside Cliforge Studio, track your handle, or configure OAuth 2.0 video posting.',
    placeholder: '@yourxhandle',
    consoleName: 'X Developer Portal',
    consoleUrl: 'https://developer.x.com/en/portal/dashboard',
    steps: [
      'Enable OAuth 2.0 User Authentication (Read & Write) in your X App.',
      'Register the Callback URI shown below.',
      'Paste your Client ID (and optional Client Secret), then Save & Sign In.',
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

  const openConnector = (p: ConnectPlatform) => {
    setModalError(null);
    setHandleInput('');
    setClientIdInput('');
    setClientSecretInput('');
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

      if (Object.keys(secrets).length > 0) await onSaveSecrets(secrets);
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
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Social Accounts</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-1">
            Connect YouTube, TikTok, and X via zero-key Studio Sign-In, Public Channel Monitor, OAuth, or Postiz.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {hasDemo ? (
            <button
              onClick={() => void onClearDemo()}
              className="cf-btn-secondary h-9 px-4 rounded-xl text-xs cursor-pointer"
            >
              Remove Demo Accounts
            </button>
          ) : (
            <button
              onClick={() => void onSeedDemo()}
              className="cf-btn-secondary h-9 px-4 rounded-xl text-xs cursor-pointer"
            >
              Load Demo Accounts
            </button>
          )}
        </div>
      </div>

      {/* Platform Connector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 cf-grid-gap">
        {(['youtube', 'tiktok', 'x'] as ConnectPlatform[]).map((pf, idx) => {
          const meta = PLATFORM_META[pf];
          const connectedCount = accounts.filter((a) => a.platform === pf).length;
          const oauthReady = isOAuthConfigured(pf);

          return (
            <div
              key={pf}
              className={`cf-card cf-stagger-${idx + 1} rounded-2xl p-6 flex flex-col justify-between gap-6`}
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(pf)}`}>
                    <PlatformIcon platform={pf} className="w-5 h-5" />
                  </span>
                  <StatusBadge
                    label={connectedCount > 0 ? `${connectedCount} Linked` : oauthReady ? 'OAuth Ready' : 'Not Connected'}
                    tone={connectedCount > 0 ? 'success' : oauthReady ? 'royal' : 'neutral'}
                    pulse={connectedCount > 0}
                  />
                </div>
                <h2 className="font-display text-base font-bold text-[var(--cf-text)] mt-5">
                  {meta.name}
                </h2>
                <p className="text-xs text-[var(--cf-text-muted)] mt-1.5 leading-relaxed">
                  {meta.shortDesc}
                </p>
              </div>

              <button
                onClick={() => openConnector(pf)}
                className="cf-btn-primary w-full h-10 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Link2 className="w-4 h-4 shrink-0" />
                <span>Connect {meta.name}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Postiz All-in-One Bridge */}
      <form onSubmit={handlePostizConnect} className="cf-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#172554] border border-[#1d4ed8] text-white flex items-center justify-center shrink-0">
              <PlugZap className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
                Postiz Bridge — All-in-One Auto-Publisher
              </h2>
              <p className="text-xs text-[var(--cf-text-muted)] mt-1 max-w-2xl leading-relaxed">
                Paste a single Postiz API Key (Cloud or self-hosted) to import all connected YouTube, TikTok, X, and Instagram Reels channels at once.
              </p>
            </div>
          </div>
          {settings?.hasPostizApiKey && <StatusBadge label="API Key Saved" tone="success" />}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <input
            type="password"
            value={postizKey}
            onChange={(e) => setPostizKey(e.target.value)}
            placeholder="Paste Postiz API Key..."
            className="cf-input md:col-span-5 h-10 px-3.5 rounded-xl text-xs"
          />
          <input
            type="text"
            value={postizUrl}
            onChange={(e) => setPostizUrl(e.target.value)}
            placeholder="https://api.postiz.com/public/v1"
            className="cf-input md:col-span-4 h-10 px-3.5 rounded-xl text-xs font-mono-code"
          />
          <button
            type="submit"
            disabled={busyAction === 'postiz' || !postizKey.trim()}
            className="cf-btn-contrast md:col-span-3 h-10 px-4 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {busyAction === 'postiz' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Import Channels</span>
          </button>
        </div>
      </form>

      {/* Connected Accounts */}
      <div className="space-y-4">
        <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
          Connected Accounts ({accounts.length})
        </h2>

        {accounts.length === 0 ? (
          <EmptyPlaceholder
            icon={Link2}
            title="No social accounts linked yet"
            description="Connect YouTube, TikTok, or X using our instant zero-key channel monitor, built-in Studio sign-in, Direct OAuth, or Postiz."
            steps={[
              { title: 'Pick Platform', detail: 'Click Connect on YouTube Shorts, TikTok, or X above.' },
              { title: 'Choose Method', detail: 'Use Instant No-Keys Studio Sign-In or OAuth Auto-Post.' },
              { title: 'Track & Publish', detail: 'Monitor views in Analytics and queue rendered clips.' },
            ]}
            primaryLabel="Connect YouTube Shorts"
            onPrimary={() => openConnector('youtube')}
            secondaryLabel="Load Demo Accounts"
            onSecondary={() => void onSeedDemo()}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 cf-grid-gap">
            {accounts.map((acc) => (
              <div key={acc.id} className="cf-card rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(acc.platform)}`}>
                      <PlatformIcon platform={acc.platform} className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{acc.displayName}</h3>
                      <p className="text-xs text-[var(--cf-text-muted)] truncate mt-0.5">{acc.handle}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => void onDeleteAccount(acc.id)}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors shrink-0"
                    title="Disconnect account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3 text-center">
                  <div>
                    <div className="font-mono-code text-xs font-bold text-[var(--cf-text)]">{formatCompact(acc.followers)}</div>
                    <div className="text-[10px] text-[var(--cf-text-muted)] mt-0.5">Followers</div>
                  </div>
                  <div>
                    <div className="font-mono-code text-xs font-bold text-[var(--cf-text)]">{formatCompact(acc.totalViews)}</div>
                    <div className="text-[10px] text-[var(--cf-text-muted)] mt-0.5">Views</div>
                  </div>
                  <div>
                    <div className="font-mono-code text-xs font-bold text-[#16a34a]">{acc.engagementRate}%</div>
                    <div className="text-[10px] text-[var(--cf-text-muted)] mt-0.5">Eng Rate</div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <StatusBadge
                    label={acc.connectionType.replace('_', ' ')}
                    tone={acc.connectionType === 'demo_sandbox' ? 'warn' : 'royal'}
                  />
                  {acc.platform !== 'postiz' && (
                    <button
                      onClick={() => void onOpenStudioLogin(acc.platform as ConnectPlatform, acc.handle)}
                      className="text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer font-semibold text-xs"
                    >
                      <span>Open Studio</span>
                      <ExternalLink className="w-3.5 h-3.5" />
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
            <div className="px-6 py-5 border-b border-[var(--cf-border)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(modalPlatform)}`}>
                  <PlatformIcon platform={modalPlatform} className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
                    Connect {PLATFORM_META[modalPlatform].name}
                  </h2>
                  <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
                    Pick the connection flow that works best for you
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalPlatform(null)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-5">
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
                    className={`h-9 rounded-lg font-semibold cursor-pointer transition-colors ${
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

            <div className="p-6 space-y-5">
              {modalError && (
                <InlineErrorCard
                  title="Connection could not complete"
                  message={modalError}
                  onDismiss={() => setModalError(null)}
                />
              )}

              {modalTab === 'quick_studio' && (
                <form onSubmit={handleQuickChannelConnect} className="space-y-5">
                  <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--cf-text)]">
                      <Globe className="w-4 h-4 text-[#2563eb] shrink-0" />
                      <span>Zero Developer Keys Required</span>
                    </div>
                    <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                      Enter your handle below to track real public channel views immediately — or launch the built-in {PLATFORM_META[modalPlatform].name} Studio sign-in window right inside Cliforge.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[var(--cf-text)]">
                      {PLATFORM_META[modalPlatform].name} Handle or Channel URL
                    </label>
                    <input
                      value={handleInput}
                      onChange={(e) => setHandleInput(e.target.value)}
                      placeholder={PLATFORM_META[modalPlatform].placeholder}
                      className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={Boolean(busyAction) || !handleInput.trim()}
                      className="cf-btn-primary h-10 px-4 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {busyAction === 'channel' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      <span>Link & Sync Channel</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleStudioWindowLogin()}
                      className="cf-btn-contrast h-10 px-4 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {busyAction === 'studio' ? <Loader2 className="w-4 h-4 animate-spin" /> : <MonitorPlay className="w-3.5 h-3.5" />}
                      <span>Open Studio Sign-In</span>
                    </button>
                  </div>
                </form>
              )}

              {modalTab === 'direct_oauth' && (
                <form onSubmit={handleSaveAndConnectOAuth} className="space-y-4">
                  <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--cf-text)] flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#2563eb] shrink-0" />
                        <span>Direct OAuth 2.0 Setup</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void window.cliforge.shell.openExternal(PLATFORM_META[modalPlatform].consoleUrl)}
                        className="text-[#2563eb] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <span>{PLATFORM_META[modalPlatform].consoleName}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-[11px] text-[var(--cf-text-muted)]">
                      {PLATFORM_META[modalPlatform].steps.map((st) => (
                        <li key={st}>{st}</li>
                      ))}
                    </ol>
                    <div className="flex items-center justify-between gap-2 font-mono-code text-[11px] bg-[var(--cf-input-bg)] border border-[var(--cf-border)] rounded-lg px-3 py-2">
                      <span className="truncate text-[var(--cf-text-2)]">{redirects[modalPlatform]}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(redirects[modalPlatform]);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1500);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#1d4ed8] text-white flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> {copied ? 'Copied' : 'Copy URI'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    <label className="space-y-1.5">
                      <span className="text-[var(--cf-text-muted)] font-medium">
                        {modalPlatform === 'tiktok' ? 'Client Key' : 'Client ID'}
                      </span>
                      <input
                        value={clientIdInput}
                        onChange={(e) => setClientIdInput(e.target.value)}
                        placeholder={isOAuthConfigured(modalPlatform) ? '•••••••• (Saved)' : 'Paste Client ID'}
                        className="cf-input w-full h-10 px-3 rounded-xl"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-[var(--cf-text-muted)] font-medium">Client Secret</span>
                      <input
                        type="password"
                        value={clientSecretInput}
                        onChange={(e) => setClientSecretInput(e.target.value)}
                        placeholder={isOAuthConfigured(modalPlatform) ? '•••••••• (Saved)' : 'Paste Client Secret'}
                        className="cf-input w-full h-10 px-3 rounded-xl"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1.5 text-xs">
                    <span className="text-[var(--cf-text-muted)] font-medium">
                      Optional HTTPS Relay URL (leave blank for local desktop loopback)
                    </span>
                    <input
                      value={relayUrl}
                      onChange={(e) => setRelayUrl(e.target.value)}
                      placeholder="https://your-relay.vercel.app"
                      className="cf-input w-full h-10 px-3 rounded-xl font-mono-code"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={Boolean(busyAction)}
                    className="cf-btn-primary w-full h-10 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busyAction === 'oauth' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Waiting for Browser Sign-In...</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4 shrink-0" />
                        <span>Save & Sign In with {PLATFORM_META[modalPlatform].name}</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              {modalTab === 'postiz' && (
                <form onSubmit={handlePostizConnect} className="space-y-4">
                  <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                    Connect Postiz once to publish across YouTube Shorts, TikTok, Instagram Reels, and X without registering separate developer apps.
                  </p>
                  <div className="space-y-3 text-xs">
                    <input
                      type="password"
                      value={postizKey}
                      onChange={(e) => setPostizKey(e.target.value)}
                      placeholder="Paste Postiz API Key..."
                      className="cf-input w-full h-10 px-3.5 rounded-xl"
                      required
                    />
                    <input
                      value={postizUrl}
                      onChange={(e) => setPostizUrl(e.target.value)}
                      placeholder="https://api.postiz.com/public/v1"
                      className="cf-input w-full h-10 px-3.5 rounded-xl font-mono-code"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={Boolean(busyAction) || !postizKey.trim()}
                    className="cf-btn-primary w-full h-10 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busyAction === 'postiz' && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Import All Postiz Channels</span>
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
