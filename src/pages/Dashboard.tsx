import React from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Eye,
  Film,
  Flame,
  FolderOpen,
  Radio,
  Sparkles,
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
  const renderedCount = clips.filter((c) => c.status === 'rendered' || c.status === 'scheduled' || c.status === 'published').length;
  const topClips = [...clips].sort((a, b) => b.viralScore - a.viralScore).slice(0, 4);

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Banner */}
      <div className="vixen-card rounded-2xl p-6 relative overflow-hidden">
        <div
          className="absolute -right-24 -top-24 w-72 h-72 rounded-full blur-3xl opacity-25 pointer-events-none"
          style={{ background: 'radial-gradient(circle, var(--vx-accent), var(--vx-accent-2))' }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--vx-accent-soft)] border border-[var(--vx-accent)]/30 text-[11px] font-medium text-white mb-3">
              <Flame className="w-3.5 h-3.5 text-[var(--vx-accent)]" />
              yt-dlp → Local Viral Clipper / ClipsAI → Built-in Social Hub & Analytics
            </div>
            <h1 className="font-display text-2xl font-bold text-white">
              Forge viral shorts on autopilot.
            </h1>
            <p className="text-sm text-zinc-400 mt-1.5 leading-relaxed">
              Paste any YouTube or Twitch link in the top bar, import a local video, or enable Channel Watchlists to automatically detect hooks, reframe 9:16 with animated captions, schedule posts, and monitor live account analytics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {binaries && !binaries.ytDlpInstalled && (
              <button
                onClick={() => void onInstallYtDlp()}
                disabled={installingYtDlp}
                className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                {installingYtDlp ? 'Installing yt-dlp...' : '1-Click Install yt-dlp'}
              </button>
            )}
            <button
              onClick={() => void onPickLocalVideo()}
              className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <FolderOpen className="w-4 h-4 text-[var(--vx-accent)]" />
              Import Local Video
            </button>
            {accounts.length === 0 && (
              <button
                onClick={() => void onSeedDemo()}
                className="vixen-btn-primary px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                <TrendingUp className="w-4 h-4" />
                Load Demo Accounts & Analytics
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="vixen-card vixen-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400 font-medium">Total Account Views</span>
            <Eye className="w-4 h-4 text-[var(--vx-accent)]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-white">
              {formatCompact(overview?.totalViews ?? 0)}
            </span>
            {overview && overview.viewsDeltaPct !== 0 && (
              <span className="text-xs font-mono-code text-emerald-400">
                {overview.viewsDeltaPct > 0 ? '+' : ''}
                {overview.viewsDeltaPct}%
              </span>
            )}
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">
            Across {accounts.length} connected social {accounts.length === 1 ? 'account' : 'accounts'}
          </p>
        </div>

        <div className="vixen-card vixen-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400 font-medium">Total Followers</span>
            <Users className="w-4 h-4 text-[#64DBE8]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-white">
              {formatCompact(overview?.totalFollowers ?? 0)}
            </span>
            {overview && overview.followersDeltaPct !== 0 && (
              <span className="text-xs font-mono-code text-emerald-400">
                {overview.followersDeltaPct > 0 ? '+' : ''}
                {overview.followersDeltaPct}%
              </span>
            )}
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">
            Avg engagement: <span className="text-zinc-300">{overview?.avgEngagementRate ?? 0}%</span>
          </p>
        </div>

        <div className="vixen-card vixen-card-hover rounded-2xl p-5 cursor-pointer" onClick={() => onNavigate('studio')}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400 font-medium">Clips Forged</span>
            <Film className="w-4 h-4 text-[#FF6D04]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-white">{clips.length}</span>
            <span className="text-xs text-zinc-400">{renderedCount} rendered</span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">
            From {sources.length} ingested source {sources.length === 1 ? 'video' : 'videos'}
          </p>
        </div>

        <div className="vixen-card vixen-card-hover rounded-2xl p-5 cursor-pointer" onClick={() => onNavigate('calendar')}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400 font-medium">Publishing Queue</span>
            <CalendarClock className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-white">{scheduledCount}</span>
            <span className="text-xs text-zinc-400">
              {posts.filter((p) => p.status === 'published').length} published
            </span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">Background scheduler checks every 25s</p>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Top Viral Clips */}
        <div className="xl:col-span-2 vixen-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-white">Top Detected Viral Clips</h2>
              <p className="text-xs text-zinc-400">Ranked by hook strength, audio energy spike, and pacing</p>
            </div>
            <button
              onClick={() => onNavigate('studio')}
              className="text-xs text-[var(--vx-accent)] hover:underline flex items-center gap-1 cursor-pointer"
            >
              Open Clip Studio <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {topClips.length === 0 ? (
            <div className="flex-1 min-h-[210px] rounded-xl border border-dashed border-white/10 flex flex-col items-center justify-center text-center p-6">
              <Radio className="w-8 h-8 text-zinc-600 mb-2" />
              <p className="text-sm font-medium text-zinc-300">No viral clips forged yet</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                Paste a YouTube or Twitch URL in the top Forge Bar or click Import Local Video to run Cliforge's automatic viral detector.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {topClips.map((clip) => (
                <div
                  key={clip.id}
                  onClick={() => onNavigate('studio')}
                  className="rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.07] p-3.5 cursor-pointer transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white line-clamp-2">{clip.title}</h3>
                    <span className="shrink-0 font-mono-code text-xs font-bold px-2 py-0.5 rounded-lg bg-[var(--vx-accent-soft)] text-[var(--vx-accent)] border border-[var(--vx-accent)]/30">
                      {clip.viralScore}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1.5 line-clamp-2">{clip.reason}</p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
                    <span className="font-mono-code">
                      {formatDuration(clip.startSec)} – {formatDuration(clip.endSec)} ({Math.round(clip.durationSec)}s)
                    </span>
                    <span className="capitalize px-2 py-0.5 rounded bg-white/[0.06] text-zinc-300">
                      {clip.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Connected Accounts & Live Engine Console */}
        <div className="space-y-5">
          {/* Connected Accounts Mini Monitor */}
          <div className="vixen-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="font-display font-semibold text-sm text-white">Monitored Accounts</h2>
              <button
                onClick={() => onNavigate('analytics')}
                className="text-xs text-[var(--vx-accent)] hover:underline cursor-pointer"
              >
                Full Analytics
              </button>
            </div>
            {accounts.length === 0 ? (
              <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-4 text-center">
                <p className="text-xs text-zinc-400">Connect YouTube, TikTok, or X to publish & track live metrics.</p>
                <button
                  onClick={() => onNavigate('accounts')}
                  className="mt-2.5 text-xs font-semibold text-[var(--vx-accent)] hover:underline cursor-pointer"
                >
                  Connect Accounts →
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {accounts.slice(0, 4).map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${platformBadgeClass(acc.platform)}`}>
                        <PlatformIcon platform={acc.platform} className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{acc.handle}</div>
                        <div className="text-[10px] text-zinc-400">
                          {formatCompact(acc.followers)} followers • {acc.engagementRate}% eng
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono-code font-semibold text-white">
                        {formatCompact(acc.totalViews)}
                      </div>
                      <div className="text-[10px] text-zinc-500">views</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Engine Log */}
          <div className="vixen-card rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Terminal className="w-4 h-4 text-[var(--vx-accent)]" />
              <h2 className="font-display font-semibold text-sm text-white">Live Pipeline Feed</h2>
            </div>
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1 font-mono-code text-[11px]">
              {logs.length === 0 ? (
                <div className="text-zinc-500 flex items-center gap-2 py-3">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  Cliforge engine standing by. Ready to ingest.
                </div>
              ) : (
                logs.slice(0, 12).map((entry, idx) => (
                  <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-2 text-zinc-300">
                    <span className="text-zinc-600 shrink-0">{entry.timestamp.slice(11, 19)}</span>
                    <span
                      className={
                        entry.level === 'error'
                          ? 'text-red-400'
                          : entry.level === 'success'
                            ? 'text-emerald-400'
                            : entry.level === 'warn'
                              ? 'text-amber-400'
                              : 'text-zinc-300'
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
