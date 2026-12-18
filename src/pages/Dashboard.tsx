import React from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  Film,
  FolderOpen,
  Link2,
  Radio,
  Terminal,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  AnalyticsOverview,
  BinaryStatus,
  ClipItem,
  PipelineEvent,
  ScheduledPost,
  SocialAccount,
  SourceVideo,
} from '../types/cliforge';
import type { NavTab } from '../components/Sidebar';
import { formatCompact, formatDuration } from '../components/PlatformIcon';
import { AccountAvatar, getAccountConnectionSummary } from '../components/AccountAvatar';
import { EmptyPlaceholder } from '../components/FeedbackUI';
import { StatusBadge } from '../components/SelectDropdown';
import { parseStructuredError } from '../utils/errors';

interface DashboardProps {
  sources: SourceVideo[];
  clips: ClipItem[];
  posts: ScheduledPost[];
  accounts: SocialAccount[];
  overview: AnalyticsOverview | null;
  logs: PipelineEvent[];
  binaries: BinaryStatus | null;
  onNavigate: (tab: NavTab) => void;
  onPickLocalVideo: () => Promise<void>;
  onInstallYtDlp: () => Promise<void>;
  installingYtDlp: boolean;
}

export const Dashboard: React.FC<DashboardProps> = ({
  sources,
  clips,
  posts,
  accounts,
  overview,
  logs,
  binaries,
  onNavigate,
  onPickLocalVideo,
  onInstallYtDlp,
  installingYtDlp,
}) => {
  const scheduledCount = posts.filter((p) => p.status === 'scheduled').length;
  const renderedCount = clips.filter(
    (c) => c.status === 'rendered' || c.status === 'scheduled' || c.status === 'published',
  ).length;
  const topClips = [...clips].sort((a, b) => b.viralScore - a.viralScore).slice(0, 6);

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Studio Overview</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-1">
            Automated clipping workflow for YouTube Shorts, TikTok, and X.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {binaries && !binaries.ytDlpInstalled && (
            <button
              onClick={() => void onInstallYtDlp()}
              disabled={installingYtDlp}
              className="h-9 px-4 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{installingYtDlp ? 'Installing yt-dlp...' : 'Install yt-dlp'}</span>
            </button>
          )}
          <button
            onClick={() => void onPickLocalVideo()}
            className="cf-btn-secondary h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 shrink-0" />
            <span>Import MP4</span>
          </button>
          <button
            onClick={() => onNavigate('accounts')}
            className="cf-btn-primary h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
          >
            <Link2 className="w-4 h-4 shrink-0" />
            <span>Connect Accounts</span>
          </button>
        </div>
      </div>

      {/* Hero Split Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 cf-grid-gap">
        <div className="lg:col-span-7 cf-card-royal cf-stagger-1 rounded-2xl p-7 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <StatusBadge label="Automated Pipeline" tone="royal" pulse />
              <span className="text-[11px] font-mono-code text-[#93c5fd]">
                yt-dlp → ClipsAI / Local → FFmpeg
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-white mt-4 leading-snug">
              Turn long streams and videos into ready-to-post vertical shorts.
            </h2>
            <p className="text-xs text-[#bfdbfe] mt-2 max-w-xl leading-relaxed">
              Paste any YouTube or Twitch link in the top bar or configure Watchlists. Cliforge detects viral moments, reframes to 9:16 with captions, and schedules across your channels.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={() => onNavigate('ingest')}
              className="h-10 px-5 rounded-xl bg-white text-black hover:bg-[#e5e7eb] text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Radio className="w-4 h-4 shrink-0" />
              <span>Ingest & Watchlist</span>
            </button>
            <button
              onClick={() => onNavigate('studio')}
              className="h-10 px-5 rounded-xl bg-[#1d4ed8] hover:bg-[#2563eb] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Film className="w-4 h-4 shrink-0" />
              <span>Open Clip Studio ({clips.length})</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 cf-card cf-stagger-2 rounded-2xl p-7 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <StatusBadge
                label={`${accounts.length} Connected ${accounts.length === 1 ? 'Account' : 'Accounts'}`}
                tone={accounts.length > 0 ? 'success' : 'neutral'}
                pulse={accounts.length > 0}
              />
              <button
                onClick={() => onNavigate('analytics')}
                className="text-xs font-semibold text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Analytics</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-5 flex items-baseline gap-3">
              <span className="font-display text-4xl font-bold text-[var(--cf-text)] tabular-nums">
                {formatCompact(overview?.totalViews ?? 0)}
              </span>
              <span className="text-xs text-[var(--cf-text-muted)]">tracked views</span>
            </div>
            <p className="text-xs text-[var(--cf-text-muted)] mt-2">
              {formatCompact(overview?.totalFollowers ?? 0)} followers • {overview?.avgEngagementRate ?? 0}% avg engagement
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {accounts.length === 0 ? (
              <button
                onClick={() => onNavigate('accounts')}
                className="cf-btn-primary h-10 px-5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                <Link2 className="w-4 h-4 shrink-0" />
                <span>Connect YouTube, TikTok or X</span>
              </button>
            ) : (
              <div className="flex flex-wrap gap-2">
                {accounts.slice(0, 3).map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => onNavigate('accounts')}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] hover:border-[var(--cf-border-strong)] text-xs font-medium text-[var(--cf-text)] cursor-pointer transition-colors"
                  >
                    <AccountAvatar account={acc} size="xs" />
                    <span className="truncate max-w-[130px] font-semibold">{acc.displayName}</span>
                    <span className="text-[10px] font-mono-code text-[var(--cf-text-muted)] truncate max-w-[90px]">
                      {acc.handle}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 Spacious KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 cf-grid-gap">
        {[
          {
            label: 'Total Views',
            value: formatCompact(overview?.totalViews ?? 0),
            sub: overview?.viewsDeltaPct ? `${overview.viewsDeltaPct > 0 ? '+' : ''}${overview.viewsDeltaPct}% period change` : 'Across connected accounts',
            icon: Eye,
            tab: 'analytics' as NavTab,
            stagger: 'cf-stagger-1',
          },
          {
            label: 'Followers & Subs',
            value: formatCompact(overview?.totalFollowers ?? 0),
            sub: `${overview?.avgEngagementRate ?? 0}% avg engagement`,
            icon: Users,
            tab: 'analytics' as NavTab,
            stagger: 'cf-stagger-2',
          },
          {
            label: 'Clips Forged',
            value: String(clips.length),
            sub: `${renderedCount} rendered from ${sources.length} source(s)`,
            icon: Film,
            tab: 'studio' as NavTab,
            stagger: 'cf-stagger-3',
          },
          {
            label: 'Publishing Queue',
            value: String(scheduledCount),
            sub: `${posts.filter((p) => p.status === 'published').length} published posts`,
            icon: CalendarClock,
            tab: 'calendar' as NavTab,
            stagger: 'cf-stagger-4',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={() => onNavigate(kpi.tab)}
              className={`cf-card-interactive ${kpi.stagger} rounded-2xl p-5 text-left cursor-pointer`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--cf-text-muted)]">{kpi.label}</span>
                <span className="w-8 h-8 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#2563eb]" />
                </span>
              </div>
              <div className="font-display text-3xl font-bold text-[var(--cf-text)] mt-3 tabular-nums">
                {kpi.value}
              </div>
              <div className="text-[11px] text-[var(--cf-text-muted)] mt-1.5 truncate">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 cf-grid-gap">
        <div className="xl:col-span-8">
          {topClips.length === 0 ? (
            <EmptyPlaceholder
              icon={Film}
              title="No viral clips detected yet"
              description="Ingest a YouTube URL, Twitch VOD, or local MP4 file to extract high-retention moments with automatic viral scoring."
              steps={[
                { title: 'Ingest Video', detail: 'Paste any YouTube/Twitch URL in the top bar or drop a local MP4.' },
                { title: 'Customize Studio', detail: 'Choose 9:16 Smart Crop, Split-Screen Cam, and burned-in captions.' },
                { title: 'Schedule & Track', detail: 'Publish to YouTube Shorts, TikTok, or X and watch views grow.' },
              ]}
              primaryLabel="Import Local MP4"
              onPrimary={() => void onPickLocalVideo()}
              secondaryLabel="Open Ingest & Watchlist"
              onSecondary={() => onNavigate('ingest')}
            />
          ) : (
            <div className="cf-card rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--cf-text)]">Top Detected Viral Clips</h2>
                  <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
                    Ranked by hook strength, audio energy spike, and pacing
                  </p>
                </div>
                <button
                  onClick={() => onNavigate('studio')}
                  className="text-xs font-semibold text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <span>All Clips</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="divide-y divide-[var(--cf-border)]">
                {topClips.map((clip, i) => (
                  <div
                    key={clip.id}
                    onClick={() => onNavigate('studio')}
                    className="py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--cf-surface-2)] -mx-3 px-3 rounded-xl cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="font-mono-code text-xs font-bold text-[var(--cf-text-muted)] w-6 shrink-0">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--cf-text)] truncate">{clip.title}</div>
                        <div className="text-xs text-[var(--cf-text-muted)] truncate mt-0.5">{clip.reason}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-code text-xs text-[var(--cf-text-muted)] hidden sm:inline">
                        {formatDuration(clip.startSec)} – {formatDuration(clip.endSec)}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#172554] text-white font-mono-code text-xs font-bold">
                        {clip.viralScore}
                      </span>
                      <StatusBadge
                        label={clip.status}
                        tone={
                          clip.status === 'rendered' || clip.status === 'published'
                            ? 'success'
                            : clip.status === 'scheduled'
                              ? 'royal'
                              : 'neutral'
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Side Column */}
        <div className="xl:col-span-4 flex flex-col cf-grid-gap">
          <div className="cf-card rounded-2xl p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-sm font-bold text-[var(--cf-text)] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#2563eb] shrink-0" />
                <span>Monitored Accounts</span>
              </h2>
              <button
                onClick={() => onNavigate('accounts')}
                className="text-xs font-semibold text-[#2563eb] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>

            {accounts.length === 0 ? (
              <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 text-xs text-[var(--cf-text-muted)] leading-relaxed">
                No accounts linked yet. Connect any YouTube, TikTok, or X handle in <strong>Social Accounts</strong> without needing API keys.
              </div>
            ) : (
              <div className="space-y-2.5">
                {accounts.slice(0, 4).map((acc) => {
                  const summary = getAccountConnectionSummary(acc);
                  return (
                    <div
                      key={acc.id}
                      onClick={() => onNavigate('accounts')}
                      className="flex items-center justify-between p-3 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] hover:border-[var(--cf-border-strong)] gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AccountAvatar account={acc} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--cf-text)] truncate">{acc.displayName}</div>
                          <div className="text-[11px] text-[var(--cf-text-muted)] truncate mt-0.5">
                            {acc.handle} • {summary.badgeLabel}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-code text-xs font-bold text-[var(--cf-text)]">
                          {formatCompact(acc.totalViews)}
                        </div>
                        <div className="text-[10px] text-[var(--cf-text-muted)]">
                          {formatCompact(acc.followers)} {acc.platform === 'youtube' ? 'subs' : 'fol'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="cf-card rounded-2xl p-6 flex-1">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-sm font-bold text-[var(--cf-text)] flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#2563eb] shrink-0" />
                <span>Engine Activity</span>
              </h2>
              <span className="text-[11px] font-mono-code text-[var(--cf-text-muted)]">{logs.length} events</span>
            </div>
            <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1 font-mono-code text-[11px]">
              {logs.length === 0 ? (
                <div className="flex items-center gap-2 text-[var(--cf-text-muted)] py-3">
                  <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                  <span>Pipeline ready and standing by.</span>
                </div>
              ) : (
                logs.slice(0, 12).map((entry, idx) => {
                  const errParsed = entry.level === 'error' ? parseStructuredError(entry.message) : null;
                  return (
                    <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-2.5 leading-relaxed">
                      <span className="text-[var(--cf-text-muted)] shrink-0">{entry.timestamp.slice(11, 19)}</span>
                      {errParsed ? (
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[#ef4444] font-semibold">{errParsed.title}</div>
                          <div className="text-[10px] text-[var(--cf-text-muted)] font-sans leading-snug">
                            {errParsed.fixHint}
                          </div>
                        </div>
                      ) : (
                        <span
                          className={
                            entry.level === 'success'
                              ? 'text-[#22c55e]'
                              : entry.level === 'warn'
                                ? 'text-[#f59e0b]'
                                : 'text-[var(--cf-text-2)]'
                          }
                        >
                          {entry.message}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
