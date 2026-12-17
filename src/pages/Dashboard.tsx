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
import { formatCompact, formatDuration, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { EmptyPlaceholder } from '../components/FeedbackUI';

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
  onSeedDemo: () => Promise<void>;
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
  onSeedDemo,
  installingYtDlp,
}) => {
  const scheduledCount = posts.filter((p) => p.status === 'scheduled').length;
  const renderedCount = clips.filter(
    (c) => c.status === 'rendered' || c.status === 'scheduled' || c.status === 'published',
  ).length;
  const topClips = [...clips].sort((a, b) => b.viralScore - a.viralScore).slice(0, 6);

  return (
    <div className="animate-cf-page flex flex-col cf-section-gap pb-8">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Studio Overview</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
            Automated yt-dlp ingest, viral clipping, 9:16 reframing, publishing, and multi-account analytics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {binaries && !binaries.ytDlpInstalled && (
            <button
              onClick={() => void onInstallYtDlp()}
              disabled={installingYtDlp}
              className="px-3.5 py-2 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {installingYtDlp ? 'Installing yt-dlp...' : 'Install yt-dlp'}
            </button>
          )}
          <button
            onClick={() => void onPickLocalVideo()}
            className="cf-btn-secondary px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Import MP4
          </button>
          <button
            onClick={() => onNavigate('accounts')}
            className="cf-btn-primary px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Connect Accounts
          </button>
        </div>
      </div>

      {/* Voxie-Inspired Dual Solid Featured Hero Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 cf-card-royal rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div>
            <span className="inline-block px-2.5 py-1 rounded-lg bg-[#1d4ed8] text-white text-[10px] font-mono-code font-bold uppercase tracking-wider">
              Automated Shorts Pipeline
            </span>
            <h2 className="font-display text-2xl font-bold text-white mt-3">
              Turn long streams into vertical clips in minutes.
            </h2>
            <p className="text-xs text-[#bfdbfe] mt-1.5 max-w-lg leading-relaxed">
              Paste any YouTube or Twitch link in the top bar, or configure Channel Watchlists to detect viral hooks, render 1080×1920 vertical videos with captions, and queue posts automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigate('ingest')}
              className="px-4 py-2 rounded-xl bg-white text-black hover:bg-[#e5e7eb] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Radio className="w-3.5 h-3.5" />
              Open Ingest & Watchlist
            </button>
            <button
              onClick={() => onNavigate('studio')}
              className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#2563eb] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Film className="w-3.5 h-3.5" />
              Clip Studio ({clips.length})
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 cf-card rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono-code uppercase tracking-wider font-bold px-2.5 py-1 rounded-lg bg-[var(--cf-surface-2)] text-[var(--cf-text-2)] border border-[var(--cf-border)]">
                Connected Channels ({accounts.length})
              </span>
              <button
                onClick={() => onNavigate('analytics')}
                className="text-xs font-semibold text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer"
              >
                Analytics <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="mt-4 flex items-baseline gap-3">
              <span className="font-display text-3xl font-bold text-[var(--cf-text)]">
                {formatCompact(overview?.totalViews ?? 0)}
              </span>
              <span className="text-xs text-[var(--cf-text-muted)]">total tracked views</span>
            </div>
            <p className="text-xs text-[var(--cf-text-muted)] mt-1">
              {formatCompact(overview?.totalFollowers ?? 0)} followers • {overview?.avgEngagementRate ?? 0}% avg engagement
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {accounts.length === 0 ? (
              <>
                <button
                  onClick={() => onNavigate('accounts')}
                  className="cf-btn-primary px-4 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Link YouTube / TikTok / X
                </button>
                <button
                  onClick={() => void onSeedDemo()}
                  className="cf-btn-secondary px-3.5 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Preview Demo Stats
                </button>
              </>
            ) : (
              <div className="flex flex-wrap gap-2">
                {accounts.slice(0, 3).map((acc) => (
                  <span
                    key={acc.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-xs font-medium text-[var(--cf-text)]"
                  >
                    <PlatformIcon platform={acc.platform} className="w-3.5 h-3.5" />
                    {acc.handle}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 Solid KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Views',
            value: formatCompact(overview?.totalViews ?? 0),
            sub: overview?.viewsDeltaPct ? `${overview.viewsDeltaPct > 0 ? '+' : ''}${overview.viewsDeltaPct}% vs start` : 'Across connected accounts',
            icon: Eye,
            tab: 'analytics' as NavTab,
          },
          {
            label: 'Total Followers',
            value: formatCompact(overview?.totalFollowers ?? 0),
            sub: `${overview?.avgEngagementRate ?? 0}% avg engagement`,
            icon: Users,
            tab: 'analytics' as NavTab,
          },
          {
            label: 'Clips Forged',
            value: String(clips.length),
            sub: `${renderedCount} rendered from ${sources.length} source(s)`,
            icon: Film,
            tab: 'studio' as NavTab,
          },
          {
            label: 'Scheduled Posts',
            value: String(scheduledCount),
            sub: `${posts.filter((p) => p.status === 'published').length} published`,
            icon: CalendarClock,
            tab: 'calendar' as NavTab,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={() => onNavigate(kpi.tab)}
              className="cf-card-interactive rounded-2xl p-4 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-[var(--cf-text-muted)]">
                <span className="font-medium">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[#2563eb]" />
              </div>
              <div className="font-display text-2xl font-bold text-[var(--cf-text)] mt-2">
                {kpi.value}
              </div>
              <div className="text-[11px] text-[var(--cf-text-muted)] mt-1 truncate">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Main Content Split: Learnify-style Crisp Table + Right Column */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Top Viral Clips List */}
        <div className="xl:col-span-8">
          {topClips.length === 0 ? (
            <EmptyPlaceholder
              icon={Film}
              title="No viral clips detected yet"
              description="Paste a YouTube or Twitch URL in the top Forge Bar or import a local MP4 file to extract high-retention viral moments."
              steps={['Ingest URL or MP4', 'Pick 9:16 framing & captions', 'Render & schedule']}
              primaryLabel="Import Local MP4"
              onPrimary={() => void onPickLocalVideo()}
              secondaryLabel="Go to Ingest & Watchlist"
              onSecondary={() => onNavigate('ingest')}
            />
          ) : (
            <div className="cf-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--cf-text)]">Top Viral Clips</h2>
                  <p className="text-xs text-[var(--cf-text-muted)]">Ranked by hook strength, audio energy spike, and pacing</p>
                </div>
                <button
                  onClick={() => onNavigate('studio')}
                  className="text-xs font-semibold text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  View all clips <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="divide-y divide-[var(--cf-border)]">
                {topClips.map((clip, i) => (
                  <div
                    key={clip.id}
                    onClick={() => onNavigate('studio')}
                    className="py-3 flex items-center justify-between gap-4 hover:bg-[var(--cf-surface-2)] -mx-2 px-2 rounded-xl cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-code text-xs font-bold text-[var(--cf-text-muted)] w-5">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--cf-text)] truncate">{clip.title}</div>
                        <div className="text-[11px] text-[var(--cf-text-muted)] truncate">{clip.reason}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-code text-xs text-[var(--cf-text-muted)] hidden sm:inline">
                        {formatDuration(clip.startSec)} – {formatDuration(clip.endSec)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#172554] text-white font-mono-code text-xs font-bold">
                        {clip.viralScore}
                      </span>
                      <span className="text-[11px] capitalize px-2.5 py-1 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]">
                        {clip.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Accounts Snapshot + Activity Log */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          <div className="cf-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-bold text-[var(--cf-text)] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#2563eb]" />
                Monitored Accounts
              </h2>
              <button
                onClick={() => onNavigate('accounts')}
                className="text-xs font-semibold text-[#2563eb] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>

            {accounts.length === 0 ? (
              <p className="text-xs text-[var(--cf-text-muted)] leading-relaxed">
                No accounts connected yet. You can monitor any public YouTube/TikTok handle or open built-in Studio login with zero API keys.
              </p>
            ) : (
              <div className="space-y-2">
                {accounts.slice(0, 4).map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${platformBadgeClass(acc.platform)}`}>
                        <PlatformIcon platform={acc.platform} className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--cf-text)] truncate">{acc.handle}</div>
                        <div className="text-[10px] text-[var(--cf-text-muted)]">
                          {formatCompact(acc.followers)} followers
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-code text-xs font-bold text-[var(--cf-text)]">
                        {formatCompact(acc.totalViews)}
                      </div>
                      <div className="text-[10px] text-[var(--cf-text-muted)]">views</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="cf-card rounded-2xl p-5 flex-1">
            <div className="flex items-center gap-2 mb-3">
              <Terminal className="w-4 h-4 text-[#2563eb]" />
              <h2 className="font-display text-sm font-bold text-[var(--cf-text)]">Activity Log</h2>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto font-mono-code text-[11px]">
              {logs.length === 0 ? (
                <div className="flex items-center gap-2 text-[var(--cf-text-muted)] py-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" />
                  Engine idle and ready.
                </div>
              ) : (
                logs.slice(0, 12).map((entry, idx) => (
                  <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-2">
                    <span className="text-[var(--cf-text-muted)] shrink-0">{entry.timestamp.slice(11, 19)}</span>
                    <span
                      className={
                        entry.level === 'error'
                          ? 'text-[#ef4444]'
                          : entry.level === 'success'
                            ? 'text-[#22c55e]'
                            : entry.level === 'warn'
                              ? 'text-[#f59e0b]'
                              : 'text-[var(--cf-text-2)]'
                      }
                    >
                      {entry.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
