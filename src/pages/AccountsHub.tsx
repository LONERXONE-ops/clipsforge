import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  MonitorPlay,
  PlugZap,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, SocialAccount } from '../types/cliforge';
import { formatCompact, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { AccountAvatar, formatRelativeSyncTime, getAccountConnectionSummary } from '../components/AccountAvatar';
import { InlineErrorCard } from '../components/FeedbackUI';
import { ModalPortal } from '../components/ModalPortal';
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

interface StepItem {
  title: string;
  badge?: string;
  detail: string;
}

interface PlatformGuideSpec {
  name: string;
  shortDesc: string;
  freeSummary: string;
  placeholder: string;
  consoleName: string;
  consoleUrl: string;
  oauthBadge: string;
  oauthNote: string;
  quickSteps: StepItem[];
  oauthSteps: StepItem[];
  postizSteps: StepItem[];
}

const PLATFORM_META: Record<ConnectPlatform, PlatformGuideSpec> = {
  youtube: {
    name: 'YouTube Shorts',
    shortDesc: '100% free automatic Shorts uploads via YouTube OAuth, or zero-key Studio Sign-In + live channel stats.',
    freeSummary: 'Free Direct OAuth (≈6 Shorts/day) • Zero-Key Studio',
    placeholder: '@yourchannel or https://www.youtube.com/@yourchannel',
    consoleName: 'Google Cloud Console',
    consoleUrl: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
    oauthBadge: '100% Free • No Credit Card',
    oauthNote:
      'Google locks uploads from new unverified personal projects to Private by default — videos appear immediately in YouTube Studio Content → Shorts ready to flip Public in 1 click.',
    quickSteps: [
      {
        title: 'Enter your @handle or channel link',
        badge: 'Zero Keys',
        detail: 'Paste @yourchannel or your full YouTube share URL (Cliforge automatically cleans ?si= links and fetches your real channel PFP, name, subscribers, and views).',
      },
      {
        title: 'Choose Link & Sync or Studio Sign-In',
        detail: '"Link & Sync Channel" monitors live public stats. "Open Studio Sign-In" logs into YouTube Studio inside Cliforge so Publish Now opens your direct upload dialog with the MP4 highlighted.',
      },
    ],
    oauthSteps: [
      {
        title: 'Enable YouTube Data API v3 (Skip Billing Trial)',
        badge: 'Free Tier',
        detail: 'Open Google Cloud Console below, create or select a project, search "YouTube Data API v3" and click Enable. Click Dismiss on any "$300 free trial" banner — no credit card is needed (10,000 free API units/day ≈ 6 Shorts uploads/day).',
      },
      {
        title: 'Set Up Google Auth Platform (Consent Screen)',
        detail: 'In the left menu click "OAuth consent screen" → click "Get started". Enter App name "Cliforge", pick your Gmail, select Audience: "External", enter your Gmail under Contact Info, agree to the policy, and click Create.',
      },
      {
        title: 'Add Yourself as a Test User (Prevents Error 403)',
        badge: 'Required',
        detail: 'In the Google Auth Platform left sidebar click "Audience" → scroll to "Test users" → click "+ Add users" → enter the exact Gmail that owns your YouTube channel → Save.',
      },
      {
        title: 'Create Web Client & Paste Redirect URI',
        detail: 'Click "Clients" on the left → "+ Create client" → Application type: "Web application" → Name: "Cliforge Desktop" → under "Authorized redirect URIs" click "+ Add URI" and paste the exact Redirect URI below → Create.',
      },
      {
        title: 'Paste Keys & Sign In (Leave Relay Blank)',
        detail: 'Copy your Client ID and Client Secret into the fields below, leave Optional HTTPS Relay URL blank, and click "Save & Sign In". When Google shows "Google hasn\'t verified this app", click Advanced → Continue (normal for your own personal project) and check the YouTube permissions.',
      },
      {
        title: 'Stop 7-Day Sign-In Expiries Permanently (Recommended)',
        badge: 'No Re-Login',
        detail: 'Google expires OAuth tokens every 7 days while Publishing Status is "Testing". To stay signed in permanently, open Google Auth Platform → Audience → click "Publish app" → Confirm (no verification review required for personal use — it switches status to "In Production" immediately).',
      },
    ],
    postizSteps: [
      {
        title: 'Understand Postiz Pricing First',
        badge: 'Paid Cloud / Free Docker',
        detail: 'Postiz Cloud (postiz.com) requires a paid subscription. Self-hosting Postiz is free with Docker. For 100% free automatic YouTube uploads without Postiz, use the "OAuth Auto-Post" tab instead.',
      },
      {
        title: 'Connect & Copy Public API Key',
        detail: 'Link your YouTube channel inside Postiz, open Postiz Settings → API Keys, copy your Public API Key, and paste it below.',
      },
    ],
  },
  tiktok: {
    name: 'TikTok',
    shortDesc: 'Instant zero-key TikTok Studio upload assistant & profile tracking, or Content Posting API via HTTPS relay.',
    freeSummary: 'Zero-Key Studio • API Requires HTTPS Relay',
    placeholder: '@yourtiktokhandle or https://www.tiktok.com/@handle',
    consoleName: 'TikTok Developer Portal',
    consoleUrl: 'https://developers.tiktok.com/apps/',
    oauthBadge: 'Needs HTTPS Relay',
    oauthNote:
      'TikTok blocks localhost redirect URLs (127.0.0.1) and requires an HTTPS callback URL plus app review before direct public posting (unaudited apps upload into your TikTok Drafts Inbox for 1-tap posting).',
    quickSteps: [
      {
        title: 'Enter your TikTok @username',
        badge: 'Easiest',
        detail: 'Paste your @handle or profile link. Cliforge cleans the URL and pulls available public profile info.',
      },
      {
        title: 'Use Built-In TikTok Studio Sign-In',
        detail: 'Click "Open Studio Sign-In" to log into TikTok Studio inside Cliforge — no developer app or audit wait required. Clicking Publish Now opens TikTok Studio Upload with your rendered 9:16 MP4 highlighted and caption copied.',
      },
    ],
    oauthSteps: [
      {
        title: 'Create a TikTok Developer App',
        detail: 'Sign into TikTok for Developers (link below), click "Manage apps" → "Connect an app", and enter Cliforge as your app name.',
      },
      {
        title: 'Add Login Kit & Content Posting API Products',
        badge: 'Required',
        detail: 'Inside your TikTok app dashboard, click "+ Add products" and enable both "Login Kit" and "Content Posting API" (select Direct Post / Inbox scopes: user.info.basic, user.info.stats, video.list, video.publish).',
      },
      {
        title: 'Deploy the Free Vercel HTTPS Relay',
        badge: 'Important',
        detail: 'TikTok does not accept http://127.0.0.1 callbacks. Deploy the included relay/ folder to Vercel (free hobby plan) and add https://your-relay.vercel.app/api/oauth/callback/tiktok as your TikTok Redirect URI.',
      },
      {
        title: 'Paste Client Key, Secret & Relay URL Below',
        detail: 'Copy your Client Key and Client Secret from TikTok Sandbox/Production, paste your Vercel Relay URL below, and click Save & Sign In. Unaudited apps automatically deliver uploads safely to your TikTok Drafts Inbox.',
      },
    ],
    postizSteps: [
      {
        title: 'Skip TikTok Audit via Postiz (Optional)',
        badge: 'Paid Cloud',
        detail: 'Postiz Cloud already has an audited TikTok app for direct scheduling (paid subscription required). If you prefer staying 100% free, use the "Instant (No Keys)" TikTok Studio tab.',
      },
      {
        title: 'Paste Postiz API Key',
        detail: 'Connect TikTok inside Postiz, copy your Public API Key from Postiz Settings, and paste it below.',
      },
    ],
  },
  x: {
    name: 'X (Twitter)',
    shortDesc: 'Free built-in X Studio Sign-In for instant video posting, or direct X API v2 OAuth 2.0 video uploads.',
    freeSummary: 'Zero-Key X Studio (Free) • API v2 OAuth 2.0',
    placeholder: '@yourxhandle or https://x.com/yourhandle',
    consoleName: 'X Developer Portal',
    consoleUrl: 'https://developer.x.com/en/portal/dashboard',
    oauthBadge: 'OAuth 2.0 PKCE',
    oauthNote:
      'X Developer Portal requires setting a Website URL in User Authentication Settings, and X API video upload/read analytics quotas depend on your X Developer API tier (Studio Sign-In is 100% free with no API limits).',
    quickSteps: [
      {
        title: 'Enter your X @handle',
        badge: '100% Free',
        detail: 'Paste @handle or your x.com profile link — zero X API credits or developer portal setup needed.',
      },
      {
        title: 'Sign Into X Inside Cliforge Studio',
        detail: 'Click "Open Studio Sign-In" to sign into X in a persistent Cliforge window. Publish Now opens X Compose with your MP4 highlighted and post text + hashtags copied.',
      },
    ],
    oauthSteps: [
      {
        title: 'Open X Developer Portal & Select Your App',
        detail: 'Open developer.x.com (link below), create a Project & App if you do not have one, and open your App settings.',
      },
      {
        title: 'Configure User Authentication Settings',
        badge: 'Required',
        detail: 'Under "User authentication settings" click Set up / Edit → App permissions: choose "Read and write" → Type of App: choose "Web App, Automated App or Bot".',
      },
      {
        title: 'Add Callback URI & Website URL',
        detail: 'In "Callback URI / Redirect URL", paste the exact URI shown below (http://127.0.0.1:48291/oauth/callback/x). For Website URL, X requires any valid https:// link (e.g. your X profile URL). Click Save.',
      },
      {
        title: 'Copy OAuth 2.0 Client ID & Secret',
        detail: 'Switch to the "Keys and tokens" tab → scroll to "OAuth 2.0 Client ID and Client Secret" (NOT API Key/Consumer Key!) → paste them below and click Save & Sign In.',
      },
    ],
    postizSteps: [
      {
        title: 'Connect X via Postiz (Optional)',
        badge: 'Paid Cloud',
        detail: 'If you already use Postiz Cloud (paid subscription) or self-host Postiz, connect X inside Postiz and paste your Public API Key below.',
      },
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
    id: 'method_oauth',
    badge: 'Recommended • Free YT Auto-Post',
    badgeTone: 'royal',
    title: 'Direct OAuth 2.0 (Automatic Background Uploads + Exact Analytics)',
    summary:
      'Uploads rendered 9:16 MP4s straight into YouTube Shorts (100% free via Google Cloud API, no credit card), TikTok, or X in the background and pulls exact subscribers, views, likes, comments, and video thumbnails.',
    bestFor: 'Creators who want true 1-click Publish Now & scheduled auto-posting on YouTube without paying for Postiz.',
    steps: [
      'Click Connect on YouTube Shorts, TikTok, or X above and switch to the "OAuth Auto-Post" tab.',
      'Open each collapsible step dropdown inside the modal (updated for Google Auth Platform, TikTok Developer Portal, and X Developer Portal).',
      'Copy the exact Redirect URI, paste your Client ID & Secret, and complete browser sign-in.',
    ],
  },
  {
    id: 'method_instant',
    badge: 'Zero Keys • Instant Setup',
    badgeTone: 'success',
    title: 'Instant Channel Link & Built-In Studio Sign-In (Guided Upload)',
    summary:
      'Works immediately with zero developer portals. Fetches your real channel PFP, name, subscribers, and public views — and opens your signed-in Studio upload screen with your MP4 highlighted and caption copied.',
    bestFor: 'Getting started in 10 seconds on YouTube, TikTok, or X without touching any developer portal.',
    steps: [
      'Click Connect on a platform card above and stay on "Instant (No Keys)".',
      'Paste your @handle or full channel URL (Cliforge automatically cleans share links).',
      'Click "Link & Sync Channel" for live public stats, or "Open Studio Sign-In" to log into your creator studio inside Cliforge.',
    ],
  },
  {
    id: 'method_postiz',
    badge: 'Paid Cloud / Free Docker',
    badgeTone: 'neutral',
    title: 'Postiz Bridge (Optional All-in-One Third-Party Scheduler)',
    summary:
      'Routes YouTube, TikTok, X, and Reels through a single Postiz Public API key. Postiz Cloud requires a paid subscription; self-hosting Postiz is free with Docker.',
    bestFor: 'Creators who already subscribe to Postiz Cloud or run a self-hosted Postiz server.',
    steps: [
      'Sign into your Postiz workspace and connect your channels there.',
      'Copy your Public API Key from Postiz Settings → API.',
      'Paste the key into the Postiz Bridge card below and click Import Channels.',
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
  const [openStepIdx, setOpenStepIdx] = useState<number | null>(0);
  const [openGuideId, setOpenGuideId] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [postizError, setPostizError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [reconnectingId, setReconnectingId] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<SocialAccount | null>(null);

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
      setPostizUrl((prev) => prev || settings.postizBaseUrl);
      setRelayUrl((prev) => prev || settings.oauthRelayUrl);
    }
  }, [settings?.postizBaseUrl, settings?.oauthRelayUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalPlatform(null);
        setConfirmDisconnect(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
    setOpenStepIdx(0);
    setModalTab(preferredTab ?? (p === 'youtube' || isOAuthConfigured(p) ? 'direct_oauth' : 'quick_studio'));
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
    setPostizError(null);
    setBusyAction('postiz');
    try {
      await onConnectPostiz(postizKey.trim(), postizUrl.trim());
      setPostizKey('');
      setModalPlatform(null);
    } catch (err) {
      const msg = cleanErrorMessage(err);
      if (modalPlatform) setModalError(msg);
      else setPostizError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const activeModalSteps: StepItem[] = modalPlatform
    ? modalTab === 'quick_studio'
      ? PLATFORM_META[modalPlatform].quickSteps
      : modalTab === 'direct_oauth'
        ? PLATFORM_META[modalPlatform].oauthSteps
        : PLATFORM_META[modalPlatform].postizSteps
    : [];

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Account Integrations"
        icon={Link2}
        title="Social Accounts & Connectors"
        subtitle="Connect YouTube Shorts, TikTok, and X with clear step-by-step dropdown guides, live channel PFPs, and accurate analytics."
        badge={
          <StatusBadge
            label={`${accounts.length} Connected`}
            tone={accounts.length > 0 ? 'success' : 'neutral'}
            pulse={accounts.length > 0}
          />
        }
      />

      {/* Connected Accounts Roster — Prominently Featured First */}
      <div className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={BadgeCheck}
          title={`Connected Accounts (${accounts.length})`}
          subtitle="Verified channel identities, live upload mode, and real-time audience metrics"
          actions={
            <div className="flex items-center gap-1.5">
              {(['youtube', 'tiktok', 'x'] as ConnectPlatform[]).map((pf) => (
                <button
                  key={pf}
                  type="button"
                  onClick={() => openConnector(pf)}
                  className="cf-btn-secondary h-8 px-3 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <PlatformIcon platform={pf} className="w-3.5 h-3.5" />
                  <span className="capitalize">+ {pf === 'x' ? 'X' : pf}</span>
                </button>
              ))}
            </div>
          }
        />

        <div className="p-5">
          {accounts.length === 0 ? (
            <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-8 text-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[10px] font-mono-code font-bold uppercase tracking-wider text-[#3b82f6]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1d4ed8]" />
                <span>Ready to Link Your Channels</span>
              </div>

              <div className="max-w-lg mx-auto space-y-2">
                <h3 className="font-display text-lg font-bold text-[var(--cf-text)]">
                  Connect your first social channel
                </h3>
                <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                  Link YouTube Shorts, TikTok, or X to pull your real profile picture, track live subscribers & views, and publish vertical clips straight from Clip Studio.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openConnector('youtube', 'direct_oauth')}
                  className="cf-btn-primary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                >
                  <PlatformIcon platform="youtube" className="w-4 h-4" />
                  <span>Connect YouTube (Free Auto-Upload)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openConnector('tiktok', 'quick_studio')}
                  className="cf-btn-secondary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                >
                  <PlatformIcon platform="tiktok" className="w-4 h-4" />
                  <span>Connect TikTok</span>
                </button>
                <button
                  type="button"
                  onClick={() => openConnector('x', 'quick_studio')}
                  className="cf-btn-secondary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                >
                  <PlatformIcon platform="x" className="w-3.5 h-3.5" />
                  <span>Connect X</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 cf-grid-gap">
              {accounts.map((acc, idx) => {
                const summary = getAccountConnectionSummary(acc);
                const channelUrl = typeof acc.metadata?.channelUrl === 'string' ? acc.metadata.channelUrl : '';
                const videoCount = Number(acc.metadata?.videoCount ?? 0);
                const isRefreshing = refreshingId === acc.id;
                const isReconnecting = reconnectingId === acc.id;
                const isDirectApi = acc.connectionType === 'oauth_direct' || acc.connectionType === 'postiz_bridge';
                const isExpiredOAuth = acc.connectionType === 'oauth_direct' && (acc.status === 'expired' || acc.status === 'error');

                return (
                  <div
                    key={acc.id}
                    className={`cf-stagger-${Math.min(4, idx + 1)} rounded-2xl bg-[var(--cf-surface-2)] border ${
                      isExpiredOAuth ? 'border-[#b45309]' : 'border-[var(--cf-border)] hover:border-[var(--cf-border-strong)]'
                    } p-5 flex flex-col justify-between gap-4 transition-colors`}
                  >
                    <div className="space-y-3.5">
                      {/* Identity Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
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
                            <div className="flex items-center gap-1.5 mt-0.5 text-xs text-[var(--cf-text-muted)]">
                              <span className="truncate font-mono-code text-[11px]">{acc.handle}</span>
                              <span>•</span>
                              <span className="shrink-0 font-semibold text-[var(--cf-text-2)]">{summary.platformName}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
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
                            className="h-8 w-8 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] flex items-center justify-center text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] hover:border-[var(--cf-border-strong)] cursor-pointer transition-colors"
                            title="Refresh channel PFP, subscribers, views & uploaded videos"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#2563eb]' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDisconnect(acc)}
                            className="h-8 w-8 rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:border-[#dc2626] hover:text-white cursor-pointer transition-colors"
                            title="Disconnect account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Connection Status Strip */}
                      <div className="pt-3 border-t border-[var(--cf-border)] space-y-1.5">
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
                        {isExpiredOAuth && acc.platform === 'youtube' && (
                          <div className="rounded-xl bg-[#1c1408] border border-[#78350f] px-3 py-2 text-[11px] text-[#fde68a] leading-snug space-y-1">
                            <div>
                              Google expires tokens every <strong>7 days</strong> in Testing mode. Click <strong>Reconnect</strong> below (your saved keys are reused).
                            </div>
                            <button
                              type="button"
                              onClick={() => void window.cliforge.shell.openExternal('https://console.cloud.google.com/auth/audience')}
                              className="text-[11px] font-bold text-[#60a5fa] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Fix permanently: Google Auth Platform → Audience → Publish app</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* 4-Stat Live Metrics Bar */}
                      <div className="grid grid-cols-4 divide-x divide-[var(--cf-border)] rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] py-2.5 text-center">
                        <div>
                          <div className="font-mono-code text-xs font-bold text-[var(--cf-text)] tabular-nums">
                            {formatCompact(acc.followers)}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-[var(--cf-text-muted)] mt-0.5">
                            {acc.platform === 'youtube' ? 'Subs' : 'Fols'}
                          </div>
                        </div>
                        <div>
                          <div className="font-mono-code text-xs font-bold text-[var(--cf-text)] tabular-nums">
                            {formatCompact(acc.totalViews)}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-[var(--cf-text-muted)] mt-0.5">Views</div>
                        </div>
                        <div>
                          <div className="font-mono-code text-xs font-bold text-[var(--cf-text)] tabular-nums">
                            {formatCompact(videoCount)}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-[var(--cf-text-muted)] mt-0.5">Videos</div>
                        </div>
                        <div>
                          <div className="font-mono-code text-xs font-bold text-[#16a34a] tabular-nums">
                            {acc.engagementRate}%
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-[var(--cf-text-muted)] mt-0.5">Eng</div>
                        </div>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--cf-border)]">
                      {channelUrl ? (
                        <button
                          type="button"
                          onClick={() => void window.cliforge.shell.openExternal(channelUrl)}
                          className="cf-btn-secondary h-8 px-3 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Globe className="w-3 h-3" />
                          <span>Channel</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      {acc.platform !== 'postiz' && isExpiredOAuth ? (
                        <button
                          type="button"
                          disabled={isReconnecting}
                          onClick={async () => {
                            setReconnectingId(acc.id);
                            setPostizError(null);
                            try {
                              await onConnectOAuth(acc.platform as ConnectPlatform);
                            } catch (err) {
                              setPostizError(cleanErrorMessage(err));
                            } finally {
                              setReconnectingId(null);
                            }
                          }}
                          className="cf-btn-primary h-8 px-3.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                          title="Sign in again with saved OAuth keys"
                        >
                          {isReconnecting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="w-3 h-3" />
                          )}
                          <span>{isReconnecting ? 'Signing In...' : `Reconnect ${summary.platformName}`}</span>
                        </button>
                      ) : acc.platform !== 'postiz' && !isDirectApi ? (
                        <button
                          type="button"
                          onClick={() => openConnector(acc.platform as ConnectPlatform, 'direct_oauth')}
                          className="cf-btn-primary h-8 px-3.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Enable Auto-Upload</span>
                        </button>
                      ) : acc.platform !== 'postiz' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await onOpenStudioLogin(acc.platform as ConnectPlatform, acc.handle, acc.id);
                            } catch (err) {
                              setPostizError(cleanErrorMessage(err));
                            }
                          }}
                          className="cf-btn-secondary h-8 px-3 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Studio</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {/* Add Another Account Placeholder */}
              <div className="rounded-2xl bg-[var(--cf-surface-2)]/50 border border-dashed border-[var(--cf-border-strong)] p-5 flex flex-col items-center justify-center text-center gap-3.5 min-h-[220px]">
                <span className="w-11 h-11 rounded-xl bg-[#172554] border border-[#1d4ed8] text-white flex items-center justify-center">
                  <Plus className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[var(--cf-text)]">Add Another Channel</h3>
                  <p className="text-[11px] text-[var(--cf-text-muted)] mt-1 max-w-[210px] leading-relaxed">
                    Link multiple YouTube, TikTok, or X accounts to cross-post clips and track growth together.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {(['youtube', 'tiktok', 'x'] as ConnectPlatform[]).map((pf) => (
                    <button
                      key={pf}
                      type="button"
                      onClick={() => openConnector(pf)}
                      className="cf-btn-secondary h-8 px-3 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlatformIcon platform={pf} className="w-3.5 h-3.5" />
                      <span className="capitalize">{pf === 'x' ? 'X' : pf}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Unified Smooth 3-Platform Connector Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 border border-[var(--cf-border)] rounded-2xl bg-[var(--cf-surface)] divide-y md:divide-y-0 md:divide-x divide-[var(--cf-border)] overflow-hidden">
        {(['youtube', 'tiktok', 'x'] as ConnectPlatform[]).map((pf) => {
          const meta = PLATFORM_META[pf];
          const connectedCount = accounts.filter((a) => a.platform === pf).length;
          const oauthReady = isOAuthConfigured(pf);

          return (
            <div key={pf} className="p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(pf)}`}>
                    <PlatformIcon platform={pf} className="w-5 h-5" />
                  </span>
                  <StatusBadge
                    label={connectedCount > 0 ? `${connectedCount} Linked` : oauthReady ? 'OAuth Ready' : meta.oauthBadge}
                    tone={connectedCount > 0 ? 'success' : oauthReady ? 'royal' : 'neutral'}
                    pulse={connectedCount > 0}
                  />
                </div>
                <h2 className="font-display text-base font-bold text-[var(--cf-text)] mt-4">
                  {meta.name}
                </h2>
                <p className="text-xs text-[var(--cf-text-muted)] mt-1 leading-relaxed">
                  {meta.shortDesc}
                </p>
                <div className="mt-3 inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[10px] font-mono-code text-[var(--cf-text-2)]">
                  {meta.freeSummary}
                </div>
              </div>

              <button
                type="button"
                onClick={() => openConnector(pf, pf === 'youtube' ? 'direct_oauth' : 'quick_studio')}
                className="cf-btn-primary w-full h-10 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>Connect {meta.name}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Collapsible Connection Method Guides */}
      <div className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={BookOpen}
          title="Connection Methods & Setup Guide"
          subtitle="Expand any method below to compare free auto-upload, zero-key studio, and Postiz"
        />

        <div className="divide-y divide-[var(--cf-border)]">
          {METHOD_GUIDES.map((guide) => {
            const isOpen = openGuideId === guide.id;
            return (
              <div key={guide.id}>
                <button
                  type="button"
                  onClick={() => setOpenGuideId(isOpen ? null : guide.id)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[var(--cf-surface-hover)] transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <StatusBadge label={guide.badge} tone={guide.badgeTone} />
                    <span className="text-xs font-bold text-[var(--cf-text)]">{guide.title}</span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--cf-text-muted)] shrink-0 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-[#2563eb]' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="animate-cf-dropdown px-5 pb-4 pt-3 bg-[var(--cf-surface-2)] border-t border-[var(--cf-border)] space-y-3">
                    <p className="text-xs text-[var(--cf-text-2)] leading-relaxed">{guide.summary}</p>
                    <div className="space-y-2 pt-2 border-t border-[var(--cf-border)]">
                      <div className="cf-section-label">Quick Overview</div>
                      <ol className="space-y-2 text-xs text-[var(--cf-text-2)]">
                        {guide.steps.map((step, i) => (
                          <li key={step} className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-[#172554] text-white font-mono-code text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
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

      {/* Postiz Optional Bridge */}
      <form onSubmit={handlePostizConnect} className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={PlugZap}
          title="Postiz Bridge (Optional)"
          subtitle="Postiz Cloud requires a paid subscription (or free Docker self-hosting). For free YouTube auto-uploads, use Direct YouTube OAuth above."
          badge={settings?.hasPostizApiKey ? <StatusBadge label="API Key Saved" tone="success" /> : <StatusBadge label="Optional" tone="neutral" />}
        />

        <div className="p-5 space-y-3">
          {postizError && (
            <InlineErrorCard
              title="Postiz Bridge connection failed"
              message={postizError}
              onDismiss={() => setPostizError(null)}
            />
          )}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <input
              type="password"
              value={postizKey}
              onChange={(e) => setPostizKey(e.target.value)}
              placeholder="Paste Postiz Public API Key..."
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
        </div>
      </form>

      {/* GUIDED CONNECT MODAL — PORTAL CENTERED */}
      <ModalPortal open={Boolean(modalPlatform)} onClose={() => setModalPlatform(null)}>
        {modalPlatform && (
          <div className="animate-cf-modal cf-card rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-[var(--cf-border-strong)] overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--cf-border)] bg-black flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3">
                <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(modalPlatform)}`}>
                  <PlatformIcon platform={modalPlatform} className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-[10px] font-mono-code font-bold uppercase tracking-wider text-[#3b82f6]">
                    Connector Setup Wizard
                  </div>
                  <h2 className="font-display text-base font-bold text-white">
                    Connect {PLATFORM_META[modalPlatform].name}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalPlatform(null)}
                className="h-8 w-8 rounded-xl bg-[#121622] border border-[#232b40] flex items-center justify-center text-[#9ca3af] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Method Switcher */}
            <div className="px-6 py-3 border-b border-[var(--cf-border)] bg-[var(--cf-surface)] shrink-0">
              <div className="cf-seg-track w-full">
                {(
                  [
                    ['direct_oauth', 'OAuth Auto-Post', ShieldCheck],
                    ['quick_studio', 'Instant (No Keys)', Globe],
                    ['postiz', 'Postiz Bridge', PlugZap],
                  ] as Array<[ModalTab, string, React.FC<{ className?: string }>]>
                ).map(([tabId, label, Icon]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => {
                      setModalTab(tabId);
                      setModalError(null);
                      setOpenStepIdx(0);
                    }}
                    className={`flex-1 ${
                      modalTab === tabId ? 'cf-seg-item-active h-8 px-3 text-xs' : 'cf-seg-item h-8 px-3 text-xs'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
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

              {/* Collapsible Per-Step Accordion Guide */}
              <div className="rounded-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--cf-border)] bg-[var(--cf-surface-2)] flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--cf-text)]">
                    Exact Setup Walkthrough ({activeModalSteps.length} Steps) — Click Any Step
                  </span>
                  {modalTab === 'direct_oauth' && (
                    <StatusBadge label={PLATFORM_META[modalPlatform].oauthBadge} tone="royal" />
                  )}
                </div>

                <div className="divide-y divide-[var(--cf-border)]">
                  {activeModalSteps.map((step, idx) => {
                    const expanded = openStepIdx === idx;
                    return (
                      <div key={step.title}>
                        <button
                          type="button"
                          onClick={() => setOpenStepIdx(expanded ? null : idx)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--cf-surface-hover)] transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full font-mono-code text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                expanded ? 'bg-[#1d4ed8] text-white' : 'bg-[var(--cf-surface-2)] text-[var(--cf-text-muted)]'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="text-xs font-semibold text-[var(--cf-text)] truncate">{step.title}</span>
                            {step.badge && (
                              <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-[#172554] text-[#93c5fd] shrink-0">
                                {step.badge}
                              </span>
                            )}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-[var(--cf-text-muted)] shrink-0 transition-transform duration-150 ${
                              expanded ? 'rotate-180 text-[#2563eb]' : ''
                            }`}
                          />
                        </button>
                        {expanded && (
                          <div className="animate-cf-dropdown px-4 pb-3.5 pl-11 text-xs text-[var(--cf-text-2)] leading-relaxed">
                            {step.detail}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {modalTab === 'direct_oauth' && (() => {
                  const effectiveUri =
                    modalPlatform === 'tiktok' && relayUrl.trim()
                      ? `${relayUrl.trim().replace(/\/$/, '')}/api/oauth/callback/tiktok`
                      : redirects[modalPlatform];
                  return (
                    <div className="px-4 py-3.5 border-t border-[var(--cf-border)] bg-[var(--cf-surface-2)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2 font-mono-code text-[11px] bg-[var(--cf-input-bg)] border border-[var(--cf-border)] rounded-xl px-3.5 py-2">
                        <span className="truncate text-[var(--cf-text)]">{effectiveUri}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(effectiveUri);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1600);
                          }}
                          className="cf-btn-primary h-7 px-3 rounded-lg text-[11px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copied ? 'Copied' : 'Copy URI'}</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void window.cliforge.shell.openExternal(PLATFORM_META[modalPlatform].consoleUrl)}
                          className="text-xs text-[#3b82f6] hover:underline font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Open {PLATFORM_META[modalPlatform].consoleName}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-[var(--cf-text-muted)] leading-relaxed pt-1 border-t border-[var(--cf-border)]">
                        <strong className="text-[var(--cf-text-2)]">Good to know:</strong> {PLATFORM_META[modalPlatform].oauthNote}
                      </p>
                    </div>
                  );
                })()}
              </div>

              {/* TAB 1: Instant Zero-Key */}
              {modalTab === 'quick_studio' && (
                <form onSubmit={handleQuickChannelConnect} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[var(--cf-text)]">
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
                      Paste your <span className="font-mono-code">@handle</span> or share link — Cliforge automatically cleans the URL and pulls your channel name, profile picture, and stats.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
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

              {/* TAB 2: Direct OAuth Auto-Post */}
              {modalTab === 'direct_oauth' && (
                <form onSubmit={handleSaveAndConnectOAuth} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1.5">
                      <span className="text-[var(--cf-text)] font-semibold">
                        {modalPlatform === 'tiktok' ? 'Client Key' : 'Client ID'}
                      </span>
                      <input
                        value={clientIdInput}
                        onChange={(e) => setClientIdInput(e.target.value)}
                        placeholder={isOAuthConfigured(modalPlatform) ? '•••••••• (Saved)' : 'Paste Client ID'}
                        className="cf-input w-full h-10 px-3.5 rounded-xl"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-[var(--cf-text)] font-semibold">Client Secret</span>
                      <input
                        type="password"
                        value={clientSecretInput}
                        onChange={(e) => setClientSecretInput(e.target.value)}
                        placeholder={isOAuthConfigured(modalPlatform) ? '•••••••• (Saved)' : 'Paste Client Secret'}
                        className="cf-input w-full h-10 px-3.5 rounded-xl"
                      />
                    </label>
                  </div>

                  {modalPlatform === 'tiktok' && (
                    <label className="block space-y-1.5 text-xs">
                      <span className="text-[var(--cf-text)] font-semibold">
                        HTTPS Relay URL (Required by TikTok)
                      </span>
                      <input
                        value={relayUrl}
                        onChange={(e) => setRelayUrl(e.target.value)}
                        placeholder="https://your-relay.vercel.app"
                        className="cf-input w-full h-10 px-3.5 rounded-xl font-mono-code"
                      />
                    </label>
                  )}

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

              {/* TAB 3: Postiz Bridge */}
              {modalTab === 'postiz' && (
                <form onSubmit={handlePostizConnect} className="space-y-3">
                  <div className="space-y-2.5 text-xs">
                    <input
                      type="password"
                      value={postizKey}
                      onChange={(e) => setPostizKey(e.target.value)}
                      placeholder="Paste Postiz Public API Key..."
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
        )}
      </ModalPortal>

      {/* Confirm Disconnect Pop-Up — PORTAL CENTERED */}
      <ModalPortal open={Boolean(confirmDisconnect)} onClose={() => setConfirmDisconnect(null)}>
        {confirmDisconnect && (
          <div className="animate-cf-modal cf-card rounded-2xl w-full max-w-md border border-[var(--cf-border-strong)] overflow-hidden">
            <div className="px-6 py-4 bg-black border-b border-[var(--cf-border)] flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#dc2626] text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div>
                <h3 className="font-display text-sm font-bold text-white">Disconnect Account?</h3>
                <p className="text-[11px] text-[var(--cf-text-muted)]">
                  {confirmDisconnect.displayName} ({confirmDisconnect.handle})
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-[var(--cf-text-2)] leading-relaxed">
                This removes the account connection, local OAuth tokens, and queued posts for this channel from Cliforge. Your videos already uploaded to {confirmDisconnect.platform.toUpperCase()} are not affected.
              </p>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(null)}
                  className="cf-btn-secondary h-9 px-4 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const id = confirmDisconnect.id;
                    setConfirmDisconnect(null);
                    await onDeleteAccount(id);
                  }}
                  className="cf-btn-danger h-9 px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
