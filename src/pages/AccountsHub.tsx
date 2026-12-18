import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  BookOpen,
  ChevronDown,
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
import { AccountAvatar, formatRelativeSyncTime, getAccountConnectionSummary } from '../components/AccountAvatar';
import { EmptyPlaceholder, InlineErrorCard } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { StatusBadge } from '../components/SelectDropdown';
import { cleanErrorMessage } from '../utils/errors';

interface AccountsHubProps {
  accounts: SocialAccount[];
  settings: AppSettings | null;
  onConnectOAuth: (platform: 'youtube' | 'tiktok' | 'x') => Promise<void>;
  onConnectPublicChannel: (platform: 'youtube' | 'tiktok' | 'x', handleOrUrl: string) => Promise<void>;
  onOpenStudioLogin: (platform: 'youtube' | 'tiktok' | 'x', handle?: string, existingAccountId?: string) => Promise<void>;
  onRefreshAccount: (id: string) => Promise<void>;
  onConnectPostiz: (apiKey: string, baseUrl: string) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
  onSaveSecrets: (payload: Record<string, string>) => Promise<void>;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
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
    quickSteps: string[];
    oauthSteps: string[];
    postizSteps: string[];
  }
> = {
  youtube: {
    name: 'YouTube Shorts',
    shortDesc: 'Track real Shorts views by handle, open YouTube Studio inside Cliforge, or enable OAuth auto-upload.',
    placeholder: '@yourchannel or https://www.youtube.com/@yourchannel',
    consoleName: 'Google Cloud Console',
    consoleUrl: 'https://console.cloud.google.com/apis/credentials',
    quickSteps: [
      'Type your YouTube @handle (e.g. @yourchannel) or paste your full channel URL below.',
      'Click "Link & Sync Channel" to immediately pull real public video views into Analytics — zero API keys needed.',
      'Or click "Open Studio Sign-In" to sign into YouTube Studio directly inside Cliforge so you can upload rendered clips in 1 click.',
    ],
    oauthSteps: [
      '100% FREE on Google Cloud (no credit card & no Postiz subscription needed — 10,000 free API units/day ≈ 6 auto-uploaded Shorts/day).',
      'Open Google Cloud Console (link below), create/select a project, and enable "YouTube Data API v3".',
      'Go to APIs & Services → Credentials → Create Credentials → OAuth Client ID (Web Application), paste the Redirect URI below into "Authorized redirect URIs", and add your Gmail as a Test User under OAuth Consent Screen.',
      'Paste your Client ID & Client Secret below and click "Save & Sign In with YouTube Shorts" to unlock true 1-click automatic background uploads.',
    ],
    postizSteps: [
      'Note: Postiz Cloud (postiz.com) requires a paid subscription (or you can self-host open-source Postiz for free with Docker). If you want free automatic YouTube uploads without Postiz, use the "OAuth Auto-Post" tab instead.',
      'Sign into Postiz and link your YouTube channel there, then open Postiz Settings → API Keys and copy your Public API Key.',
      'Paste the key below and click Import — Cliforge automatically discovers your channels and unlocks scheduled auto-uploading.',
    ],
  },
  tiktok: {
    name: 'TikTok',
    shortDesc: 'Track your TikTok profile, launch TikTok Studio inside Cliforge, or enable Content Posting API.',
    placeholder: '@yourtiktokhandle',
    consoleName: 'TikTok Developer Portal',
    consoleUrl: 'https://developers.tiktok.com/apps/',
    quickSteps: [
      'Enter your TikTok @username below.',
      'Click "Link & Sync Channel" to register your profile and track public views with zero developer setup.',
      'Click "Open Studio Sign-In" to sign into TikTok Studio inside Cliforge so Publish Now opens your upload studio alongside your rendered MP4.',
    ],
    oauthSteps: [
      'Open TikTok Developer Portal and create an app with "Login Kit" and "Content Posting API" products added.',
      'TikTok requires an HTTPS Redirect URI — deploy the included relay/ folder to Vercel and register https://your-relay.vercel.app/api/oauth/callback/tiktok.',
      'Paste your Client Key, Client Secret, and Relay URL below, then click Save & Sign In.',
      'Note: Until TikTok approves your app audit, direct API posts land in your TikTok Drafts/Private inbox for 1-tap publishing.',
    ],
    postizSteps: [
      'Connect your TikTok account inside Postiz (already audited for direct TikTok publishing).',
      'Copy your Postiz Public API Key from Postiz Settings.',
      'Paste it below — Cliforge imports your TikTok account immediately with full auto-scheduling.',
    ],
  },
  x: {
    name: 'X (Twitter)',
    shortDesc: 'Sign into X directly inside Cliforge Studio, track your handle, or configure OAuth 2.0 video posting.',
    placeholder: '@yourxhandle',
    consoleName: 'X Developer Portal',
    consoleUrl: 'https://developer.x.com/en/portal/dashboard',
    quickSteps: [
      'Enter your X @handle below.',
      'Click "Open Studio Sign-In" to sign into X inside Cliforge\'s persisted browser window (zero API keys or X API credits needed).',
      'Whenever you click Publish Now on a clip, Cliforge opens X Compose with your rendered MP4 folder highlighted.',
    ],
    oauthSteps: [
      'Open X Developer Portal → select your App → User Authentication Settings → Enable OAuth 2.0 (Read and Write).',
      'Add the Redirect URI shown below to your App Callback URLs.',
      'Copy your OAuth 2.0 Client ID (and optional Client Secret) below and click Save & Sign In.',
      'Note: X API posting uses pay-per-use developer credits in the X Developer Console.',
    ],
    postizSteps: [
      'Connect your X account inside Postiz.',
      'Copy your Postiz Public API Key and paste it below to import your X handle for automatic scheduled posting.',
    ],
  },
};

const METHOD_GUIDES: Array<{
  id: string;
  badge: string;
  badgeTone: 'success' | 'royal' | 'neutral';
  title: string;
  summary: string;
  bestFor: string;
  steps: string[];
}> = [
  {
    id: 'method_instant',
    badge: 'Free • Guided Upload',
    badgeTone: 'success',
    title: 'Method 1 — Instant Channel Monitor & Built-In Studio Sign-In',
    summary: 'Works immediately with zero API keys. Monitors live public views & opens your signed-in Studio upload screen with your MP4 highlighted and caption copied.',
    bestFor: 'Getting started in 10 seconds, monitoring YouTube/TikTok stats, and assisted drag-and-drop uploading inside Cliforge Studio.',
    steps: [
      'Click Connect on YouTube Shorts, TikTok, or X above.',
      'Stay on the "Instant (No Keys)" tab and enter your @handle or channel URL.',
      'Click "Link & Sync Channel" to monitor views, or "Open Studio Sign-In" to sign into your real account inside Cliforge.',
    ],
  },
  {
    id: 'method_oauth',
    badge: 'Free Auto-Upload',
    badgeTone: 'royal',
    title: 'Method 2 — Direct OAuth 2.0 (100% Free YouTube Auto-Upload)',
    summary: 'Uploads MP4s directly in the background to YouTube Data API v3 (100% free tier, no credit card or subscription), TikTok FILE_UPLOAD API, and X API v2 with tokens encrypted via Windows DPAPI.',
    bestFor: 'True 1-click automatic background uploads to YouTube Shorts without paying for any third-party scheduler.',
    steps: [
      'Click Connect on YouTube Shorts above and switch to the "OAuth Auto-Post" tab.',
      'Enable "YouTube Data API v3" in Google Cloud Console (free), create an OAuth Client ID, and paste the Cliforge Redirect URI.',
      'Paste your Client ID & Client Secret and click Save & Sign In — Publish Now will now upload directly into YouTube Shorts automatically.',
    ],
  },
  {
    id: 'method_postiz',
    badge: 'Paid Cloud / Free Docker',
    badgeTone: 'neutral',
    title: 'Method 3 — Postiz 1-Click Bridge (Optional Third-Party Scheduler)',
    summary: 'Connect YouTube, TikTok, X, and Reels with a single API key. Postiz Cloud is a paid subscription service; self-hosting Postiz is free with Docker.',
    bestFor: 'Users who already pay for Postiz Cloud or self-host Postiz and want all platforms routed through one API key.',
    steps: [
      'Sign into your Postiz Cloud account (paid subscription) or self-hosted Postiz server and link your channels.',
      'Go to Postiz Settings → API and copy your Public API Key.',
      'Paste your key in the Postiz Bridge section below and click "Import Channels".',
    ],
  },
];

export const AccountsHub: React.FC<AccountsHubProps> = ({
  accounts,
  settings,
  onConnectOAuth,
  onConnectPublicChannel,
  onOpenStudioLogin,
  onRefreshAccount,
  onConnectPostiz,
  onDeleteAccount,
  onSaveSecrets,
  onSaveSettings,
}) => {
  const [modalPlatform, setModalPlatform] = useState<ConnectPlatform | null>(null);
  const [modalTab, setModalTab] = useState<ModalTab>('quick_studio');
  const [modalGuideOpen, setModalGuideOpen] = useState(true);
  const [openGuideId, setOpenGuideId] = useState<string | null>('method_instant');
  const [modalError, setModalError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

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

  const isOAuthConfigured = (p: ConnectPlatform): boolean => {
    if (!settings) return false;
    if (p === 'youtube') return settings.hasYoutubeClientCreds;
    if (p === 'tiktok') return settings.hasTiktokClientCreds;
    return settings.hasXClientCreds;
  };

  const openConnector = (p: ConnectPlatform, preferredTab?: ModalTab) => {
    setModalError(null);
    setHandleInput('');
    setClientIdInput('');
    setClientSecretInput('');
    setModalPlatform(p);
    setModalGuideOpen(true);
    setModalTab(preferredTab ?? (isOAuthConfigured(p) ? 'direct_oauth' : 'quick_studio'));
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
      {/* Page Header */}
      <PageHeader
        eyebrow="Account Integrations"
        icon={Link2}
        title="Social Accounts & Connectors"
        subtitle="Connect YouTube Shorts, TikTok, and X via Free Direct OAuth (auto-upload), Zero-Key Studio Sign-In (guided upload + stats), or optional Postiz Bridge."
        badge={
          <StatusBadge
            label={`${accounts.length} Connected`}
            tone={accounts.length > 0 ? 'success' : 'neutral'}
            pulse={accounts.length > 0}
          />
        }
      />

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

      {/* Expandable Dropdown Instructions for Every Connection Method */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#2563eb]" />
          <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
            Connection Methods & Step-by-Step Instructions
          </h2>
        </div>

        <div className="space-y-2.5">
          {METHOD_GUIDES.map((guide) => {
            const isOpen = openGuideId === guide.id;
            return (
              <div key={guide.id} className="cf-card rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenGuideId(isOpen ? null : guide.id)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--cf-surface-hover)] transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                    <StatusBadge label={guide.badge} tone={guide.badgeTone} />
                    <span className="text-sm font-bold text-[var(--cf-text)]">{guide.title}</span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--cf-text-muted)] shrink-0 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-[#2563eb]' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="animate-cf-dropdown px-6 pb-5 pt-2 border-t border-[var(--cf-border)] space-y-4">
                    <p className="text-xs text-[var(--cf-text-2)] leading-relaxed">{guide.summary}</p>
                    <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 space-y-2.5">
                      <div className="text-[11px] font-mono-code uppercase tracking-wider text-[var(--cf-text-muted)]">
                        How To Set It Up
                      </div>
                      <ol className="space-y-2 text-xs text-[var(--cf-text-2)]">
                        {guide.steps.map((step, i) => (
                          <li key={step} className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-md bg-[#172554] text-white font-mono-code text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {i + 1}
                            </span>
                            <span className="leading-relaxed">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div className="text-[11px] text-[var(--cf-text-muted)]">
                      <strong className="text-[var(--cf-text)]">Best for:</strong> {guide.bestFor}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Postiz All-in-One Bridge */}
      <form onSubmit={handlePostizConnect} className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={PlugZap}
          title="Postiz Bridge (Optional)"
          subtitle="Postiz Cloud requires a paid subscription (or free self-hosting with Docker). For free YouTube auto-uploads, use Direct YouTube OAuth above."
          badge={settings?.hasPostizApiKey ? <StatusBadge label="API Key Saved" tone="success" /> : <StatusBadge label="Optional" tone="neutral" />}
        />

        <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-3">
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

      {/* Connected Accounts Roster */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
              Connected Accounts ({accounts.length})
            </h2>
            <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
              Verified channel names, profile pictures, and live connection status for each linked account.
            </p>
          </div>
        </div>

        {accounts.length === 0 ? (
          <EmptyPlaceholder
            icon={Link2}
            title="No social accounts linked yet"
            description="Choose YouTube Shorts, TikTok, or X above to link your real account. You can start with zero API keys using Instant Channel Monitor or Built-In Studio Sign-In."
            steps={[
              { title: 'Pick Platform', detail: 'Click Connect on YouTube Shorts, TikTok, or X above.' },
              { title: 'Follow Built-In Guide', detail: 'Expand the step-by-step dropdown for your chosen method.' },
              { title: 'Publish & Monitor', detail: 'Schedule rendered clips and track live views in Analytics.' },
            ]}
            primaryLabel="Connect YouTube Shorts"
            onPrimary={() => openConnector('youtube')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 cf-grid-gap">
            {accounts.map((acc) => {
              const summary = getAccountConnectionSummary(acc);
              const channelUrl = typeof acc.metadata?.channelUrl === 'string' ? acc.metadata.channelUrl : '';
              const isRefreshing = refreshingId === acc.id;

              return (
                <div key={acc.id} className="cf-card rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    {/* Top Row: Real Channel PFP + Name + Handle + Actions */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <AccountAvatar account={acc} size="lg" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{acc.displayName}</h3>
                            {summary.isVerified && (
                              <span title="Verified channel profile">
                                <BadgeCheck className="w-4 h-4 text-[#2563eb] shrink-0" />
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-[var(--cf-text-muted)]">
                            <span className="truncate font-mono-code text-[11px]">{acc.handle}</span>
                            <span>•</span>
                            <span className="shrink-0 font-medium text-[var(--cf-text-2)]">{summary.platformName}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isRefreshing}
                          onClick={async () => {
                            setRefreshingId(acc.id);
                            try {
                              await onRefreshAccount(acc.id);
                            } finally {
                              setRefreshingId(null);
                            }
                          }}
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[var(--cf-surface-2)] hover:text-[var(--cf-text)] cursor-pointer transition-colors"
                          title="Refresh channel PFP, name, and live stats"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#2563eb]' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteAccount(acc.id)}
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                          title="Disconnect account"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Connection Status Clarity Box */}
                    <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge
                          label={summary.badgeLabel}
                          tone={summary.tone}
                          pulse={summary.tone === 'success'}
                        />
                        <span className="text-[10px] font-mono-code text-[var(--cf-text-muted)]">
                          {formatRelativeSyncTime(acc.lastSyncedAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--cf-text-muted)] leading-snug">
                        {summary.capabilityText}
                      </p>
                    </div>

                    {/* Metrics */}
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3 text-center">
                      <div>
                        <div className="font-mono-code text-xs font-bold text-[var(--cf-text)]">{formatCompact(acc.followers)}</div>
                        <div className="text-[10px] text-[var(--cf-text-muted)] mt-0.5">
                          {acc.platform === 'youtube' ? 'Subscribers' : 'Followers'}
                        </div>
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
                  </div>

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--cf-border)]">
                    {channelUrl ? (
                      <button
                        type="button"
                        onClick={() => void window.cliforge.shell.openExternal(channelUrl)}
                        className="text-xs font-medium text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>View Channel</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    {acc.platform !== 'postiz' && (
                      <button
                        type="button"
                        onClick={() => void onOpenStudioLogin(acc.platform as ConnectPlatform, acc.handle, acc.id)}
                        className="text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer font-semibold text-xs"
                      >
                        <span>{acc.metadata?.studioSignedIn ? 'Open Studio' : 'Sign In via Studio'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Guided Connect Account Modal with Per-Method Dropdown Instructions */}
      {modalPlatform && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="animate-cf-modal cf-card rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col border border-[var(--cf-border-strong)] overflow-hidden">
            <div className="px-6 py-5 border-b border-[var(--cf-border)] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3.5">
                <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(modalPlatform)}`}>
                  <PlatformIcon platform={modalPlatform} className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--cf-text)]">
                    Connect {PLATFORM_META[modalPlatform].name}
                  </h2>
                  <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
                    Pick a connection method and follow the dropdown instructions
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

            <div className="px-6 pt-5 shrink-0">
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
                      setModalGuideOpen(true);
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

            <div className="p-6 space-y-5 overflow-y-auto">
              {modalError && (
                <InlineErrorCard
                  title="Connection could not complete"
                  message={modalError}
                  onDismiss={() => setModalError(null)}
                />
              )}

              {/* Collapsible Dropdown Instructions Inside Modal */}
              <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setModalGuideOpen((v) => !v)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-[var(--cf-text)] hover:bg-[var(--cf-surface-hover)] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {modalTab === 'quick_studio' ? (
                      <Globe className="w-4 h-4 text-[#2563eb]" />
                    ) : modalTab === 'direct_oauth' ? (
                      <ShieldCheck className="w-4 h-4 text-[#2563eb]" />
                    ) : (
                      <PlugZap className="w-4 h-4 text-[#2563eb]" />
                    )}
                    <span>
                      Step-by-Step Instructions ({PLATFORM_META[modalPlatform].name})
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--cf-text-muted)] transition-transform duration-150 ${
                      modalGuideOpen ? 'rotate-180 text-[#2563eb]' : ''
                    }`}
                  />
                </button>

                {modalGuideOpen && (
                  <div className="animate-cf-dropdown px-4 pb-4 pt-2 border-t border-[var(--cf-border)] space-y-3">
                    <ol className="space-y-2 text-xs text-[var(--cf-text-2)]">
                      {(modalTab === 'quick_studio'
                        ? PLATFORM_META[modalPlatform].quickSteps
                        : modalTab === 'direct_oauth'
                          ? PLATFORM_META[modalPlatform].oauthSteps
                          : PLATFORM_META[modalPlatform].postizSteps
                      ).map((step, idx) => (
                        <li key={step} className="flex items-start gap-2.5">
                          <span className="w-5 h-5 rounded-md bg-[#172554] text-white font-mono-code text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="leading-relaxed">{step}</span>
                        </li>
                      ))}
                    </ol>

                    {modalTab === 'direct_oauth' && (
                      <div className="space-y-2 pt-1">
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
                        <button
                          type="button"
                          onClick={() => void window.cliforge.shell.openExternal(PLATFORM_META[modalPlatform].consoleUrl)}
                          className="text-xs text-[#2563eb] hover:underline font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Open {PLATFORM_META[modalPlatform].consoleName}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {modalTab === 'quick_studio' && (
                <form onSubmit={handleQuickChannelConnect} className="space-y-4">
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
                    <p className="text-[11px] text-[var(--cf-text-muted)] leading-relaxed">
                      Paste your <span className="font-mono-code">@handle</span> or full channel share link — Cliforge automatically cleans the URL and pulls your real channel name, profile picture, and stats.
                    </p>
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
                      Optional HTTPS Relay URL (required for TikTok production)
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
