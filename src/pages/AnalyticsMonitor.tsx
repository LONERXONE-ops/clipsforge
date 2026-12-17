import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Eye,
  Heart,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { AnalyticsOverview, SocialAccount } from '../types/cliforge';
import { formatCompact, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';

interface AnalyticsMonitorProps {
  accounts: SocialAccount[];
  onSyncAll: () => Promise<void>;
  onSeedDemo: () => Promise<void>;
  syncing: boolean;
  refreshToken: number;
}

export const AnalyticsMonitor: React.FC<AnalyticsMonitorProps> = ({
  accounts,
  onSyncAll,
  onSeedDemo,
  syncing,
  refreshToken,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState<string>('all');
  const [days, setDays] = useState<number>(14);
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);

  useEffect(() => {
    const accFilter = selectedAccountId === 'all' ? undefined : selectedAccountId;
    void window.cliforge.analytics.overview(accFilter, days).then(setOverview);
  }, [selectedAccountId, days, accounts, refreshToken]);

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Social Account Analytics Monitor</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Real-time cross-platform views, follower velocity, engagement rate, best posting hours, and clip ROI leaderboard.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-white/[0.04] border border-white/10 p-0.5 text-xs">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 rounded-lg font-mono-code cursor-pointer transition-colors ${
                  days === d ? 'bg-[var(--vx-accent)] text-white font-semibold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {d}D
              </button>
            ))}
          </div>

          <button
            onClick={() => void onSyncAll()}
            disabled={syncing}
            className="vixen-btn-primary px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Live Stats'}
          </button>
        </div>
      </div>

      {/* Account Drilldown Pills */}
      {accounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedAccountId('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
              selectedAccountId === 'all'
                ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)] text-white'
                : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white'
            }`}
          >
            All Connected Accounts ({accounts.length})
          </button>
          {accounts.map((acc) => (
            <button
              key={acc.id}
              onClick={() => setSelectedAccountId(acc.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-2 cursor-pointer transition-colors ${
                selectedAccountId === acc.id
                  ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)] text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white'
              }`}
            >
              <PlatformIcon platform={acc.platform} className="w-3.5 h-3.5" />
              {acc.handle}
            </button>
          ))}
        </div>
      )}

      {accounts.length === 0 ? (
        <div className="vixen-card rounded-2xl p-12 text-center space-y-3">
          <BarChart3 className="w-10 h-10 text-zinc-600 mx-auto" />
          <h2 className="font-display text-lg font-semibold text-white">No Accounts Monitored Yet</h2>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Connect YouTube, TikTok, or X in the Social Connectors tab — or load Sandbox Demo Accounts to preview live cross-platform analytics charts right now.
          </p>
          <button
            onClick={() => void onSeedDemo()}
            className="vixen-btn-primary px-5 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Load Demo Accounts & Analytics
          </button>
        </div>
      ) : (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="vixen-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Views</span>
                <Eye className="w-4 h-4 text-[var(--vx-accent)]" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold text-white">
                  {formatCompact(overview?.totalViews ?? 0)}
                </span>
                <span className="text-xs font-mono-code text-emerald-400">
                  {overview && overview.viewsDeltaPct >= 0 ? '+' : ''}
                  {overview?.viewsDeltaPct ?? 0}%
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">Over last {days} days</p>
            </div>

            <div className="vixen-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Followers / Subs</span>
                <Users className="w-4 h-4 text-fuchsia-400" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold text-white">
                  {formatCompact(overview?.totalFollowers ?? 0)}
                </span>
                <span className="text-xs font-mono-code text-emerald-400">
                  {overview && overview.followersDeltaPct >= 0 ? '+' : ''}
                  {overview?.followersDeltaPct ?? 0}%
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">Audience growth tracked automatically</p>
            </div>

            <div className="vixen-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Avg Engagement Rate</span>
                <TrendingUp className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold text-white">
                  {overview?.avgEngagementRate ?? 0}%
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">Likes + Comments + Shares / Views</p>
            </div>

            <div className="vixen-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Interactions</span>
                <Heart className="w-4 h-4 text-rose-400" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold text-white">
                  {formatCompact(overview?.totalLikes ?? 0)}
                </span>
                <span className="text-xs text-zinc-400">likes</span>
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">
                {formatCompact(overview?.totalComments ?? 0)} comments • {formatCompact(overview?.totalShares ?? 0)} shares
              </p>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Multi-Platform Views Velocity Chart */}
            <div className="xl:col-span-8 vixen-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display font-semibold text-base text-white">Cross-Platform Views Trajectory</h2>
                  <p className="text-xs text-zinc-400">Daily cumulative snapshot comparison across YouTube, TikTok & X</p>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1.5 text-red-400">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> YouTube
                  </span>
                  <span className="flex items-center gap-1.5 text-[#64DBE8]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#64DBE8]" /> TikTok
                  </span>
                  <span className="flex items-center gap-1.5 text-[#FF6D04]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF6D04]" /> X
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={overview?.timeSeries ?? []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gYT" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gTT" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#64DBE8" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#64DBE8" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gX" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#FF6D04" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#FF6D04" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="date" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => formatCompact(Number(v))}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#04141E',
                        border: '1px solid rgba(100,219,232,0.35)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Area type="monotone" dataKey="tiktok" name="TikTok" stroke="#64DBE8" strokeWidth={2.5} fill="url(#gTT)" />
                    <Area type="monotone" dataKey="youtube" name="YouTube" stroke="#ef4444" strokeWidth={2} fill="url(#gYT)" />
                    <Area type="monotone" dataKey="x" name="X" stroke="#FF6D04" strokeWidth={2.5} fill="url(#gX)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Best Posting Hours */}
            <div className="xl:col-span-4 vixen-card rounded-2xl p-5 flex flex-col">
              <div className="mb-4">
                <h2 className="font-display font-semibold text-base text-white">Best Posting Hours</h2>
                <p className="text-xs text-zinc-400">Avg clip views by publish slot</p>
              </div>
              <div className="h-64 w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview?.hourlyPerformance ?? []}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="hour" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => formatCompact(Number(v))}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#04141E',
                        border: '1px solid rgba(255,109,4,0.45)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="avgViews" name="Avg Views" fill="#FF6D04" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Platform Breakdown Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(overview?.byPlatform ?? []).map((p) => (
              <div key={p.platform} className="vixen-card rounded-2xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center ${platformBadgeClass(p.platform)}`}>
                    <PlatformIcon platform={p.platform} className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-white uppercase">{p.platform}</div>
                    <div className="text-[11px] text-zinc-400">
                      {p.accounts} connected • {formatCompact(p.followers)} followers
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono-code text-sm font-bold text-white">{formatCompact(p.views)}</div>
                  <div className="text-[11px] text-emerald-400">{p.engagementRate}% eng</div>
                </div>
              </div>
            ))}
          </div>

          {/* Top Performing Clips Leaderboard */}
          <div className="vixen-card rounded-2xl p-5">
            <h2 className="font-display font-semibold text-base text-white mb-3.5">
              Top Performing Clips Leaderboard
            </h2>
            {(!overview || overview.topPosts.length === 0) ? (
              <p className="text-xs text-zinc-500 py-6 text-center">
                Published clip metrics will appear here automatically after your next analytics sync.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-zinc-400 uppercase text-[10px] tracking-wider">
                      <th className="py-2.5 pr-3">Platform</th>
                      <th className="py-2.5 pr-3">Clip / Post Title</th>
                      <th className="py-2.5 px-3 text-right">Views</th>
                      <th className="py-2.5 px-3 text-right">Likes</th>
                      <th className="py-2.5 px-3 text-right">Comments</th>
                      <th className="py-2.5 px-3 text-right">Shares</th>
                      <th className="py-2.5 pl-3 text-right">Eng Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {overview.topPosts.map((post) => (
                      <tr key={post.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 pr-3">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[10px] uppercase font-mono-code ${platformBadgeClass(post.platform)}`}>
                            <PlatformIcon platform={post.platform} className="w-3 h-3" />
                            {post.platform}
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-medium text-white max-w-md truncate">{post.title}</td>
                        <td className="py-3 px-3 text-right font-mono-code font-semibold text-white">
                          {formatCompact(post.views)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-code text-zinc-300">
                          {formatCompact(post.likes)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-code text-zinc-400">
                          {formatCompact(post.comments)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-code text-zinc-400">
                          {formatCompact(post.shares)}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono-code font-semibold text-emerald-400">
                          {post.engagementRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
