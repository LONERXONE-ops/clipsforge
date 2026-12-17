import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Eye, Heart, RefreshCw, TrendingUp, Users } from 'lucide-react';
import type { AnalyticsOverview, SocialAccount } from '../types/cliforge';
import { formatCompact, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { EmptyPlaceholder } from '../components/FeedbackUI';

interface AnalyticsMonitorProps {
  accounts: SocialAccount[];
  isLight: boolean;
  onSyncAll: () => Promise<void>;
  onSeedDemo: () => Promise<void>;
  onGoToAccounts: () => void;
  syncing: boolean;
  refreshToken: number;
}

export const AnalyticsMonitor: React.FC<AnalyticsMonitorProps> = ({
  accounts,
  isLight,
  onSyncAll,
  onSeedDemo,
  onGoToAccounts,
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

  const gridStroke = isLight ? '#e2e8f0' : '#1f2433';
  const axisStroke = isLight ? '#64748b' : '#7b849b';
  const tooltipBg = isLight ? '#ffffff' : '#0b0c10';
  const tooltipBorder = isLight ? '#cbd5e1' : '#2e364d';

  return (
    <div className="animate-cf-page flex flex-col cf-section-gap pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Analytics Monitor</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
            Track views, followers, engagement rate, posting windows, and clip performance per account.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-0.5 text-xs">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 rounded-lg font-mono-code font-semibold cursor-pointer transition-colors ${
                  days === d ? 'bg-[#1d4ed8] text-white' : 'text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
                }`}
              >
                {d}D
              </button>
            ))}
          </div>

          <button
            onClick={() => void onSyncAll()}
            disabled={syncing}
            className="cf-btn-primary px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Live Stats'}
          </button>
        </div>
      </div>

      {/* Account Drilldown Pills */}
      {accounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setSelectedAccountId('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
              selectedAccountId === 'all'
                ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                : 'cf-btn-secondary'
            }`}
          >
            All Accounts ({accounts.length})
          </button>
          {accounts.map((acc) => (
            <button
              key={acc.id}
              onClick={() => setSelectedAccountId(acc.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                selectedAccountId === acc.id
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : 'cf-btn-secondary'
              }`}
            >
              <PlatformIcon platform={acc.platform} className="w-3.5 h-3.5" />
              {acc.handle}
            </button>
          ))}
        </div>
      )}

      {accounts.length === 0 ? (
        <EmptyPlaceholder
          icon={BarChart3}
          title="No accounts being monitored yet"
          description="Link any YouTube, TikTok, or X handle in Social Accounts (no developer keys required for public channel tracking) or preview with demo data."
          primaryLabel="Connect Social Account"
          onPrimary={onGoToAccounts}
          secondaryLabel="Load Demo Analytics"
          onSecondary={() => void onSeedDemo()}
        />
      ) : (
        <>
          {/* 4 Solid KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              {
                label: 'Total Views',
                val: formatCompact(overview?.totalViews ?? 0),
                delta: `${overview && overview.viewsDeltaPct >= 0 ? '+' : ''}${overview?.viewsDeltaPct ?? 0}%`,
                sub: `Over last ${days} days`,
                icon: Eye,
              },
              {
                label: 'Followers / Subs',
                val: formatCompact(overview?.totalFollowers ?? 0),
                delta: `${overview && overview.followersDeltaPct >= 0 ? '+' : ''}${overview?.followersDeltaPct ?? 0}%`,
                sub: 'Tracked across accounts',
                icon: Users,
              },
              {
                label: 'Engagement Rate',
                val: `${overview?.avgEngagementRate ?? 0}%`,
                delta: null,
                sub: 'Likes + comments + shares / views',
                icon: TrendingUp,
              },
              {
                label: 'Total Likes',
                val: formatCompact(overview?.totalLikes ?? 0),
                delta: null,
                sub: `${formatCompact(overview?.totalComments ?? 0)} comments • ${formatCompact(overview?.totalShares ?? 0)} shares`,
                icon: Heart,
              },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="cf-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-[var(--cf-text-muted)]">
                    <span className="font-medium">{k.label}</span>
                    <Icon className="w-4 h-4 text-[#2563eb]" />
                  </div>
                  <div className="mt-2.5 flex items-baseline gap-2">
                    <span className="font-display text-3xl font-bold text-[var(--cf-text)]">{k.val}</span>
                    {k.delta && (
                      <span className="text-xs font-mono-code font-bold text-[#16a34a]">{k.delta}</span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--cf-text-muted)] mt-1">{k.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Crisp Solid Line & Bar Charts (ZERO glowing gradients) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-8 cf-card rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display font-bold text-base text-[var(--cf-text)]">
                    Cross-Platform Views Trajectory
                  </h2>
                  <p className="text-xs text-[var(--cf-text-muted)]">
                    Cumulative view progression by platform
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5 text-[var(--cf-text-2)]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#dc2626]" /> YouTube
                  </span>
                  <span className="flex items-center gap-1.5 text-[var(--cf-text-2)]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#1d4ed8]" /> TikTok
                  </span>
                  <span className="flex items-center gap-1.5 text-[var(--cf-text-2)]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#64748b]" /> X
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={overview?.timeSeries ?? []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="date" stroke={axisStroke} fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke={axisStroke}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => formatCompact(Number(v))}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        border: `1px solid ${tooltipBorder}`,
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Line type="monotone" dataKey="tiktok" name="TikTok" stroke="#1d4ed8" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="youtube" name="YouTube" stroke="#dc2626" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="x" name="X" stroke="#64748b" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-4 cf-card rounded-2xl p-5 flex flex-col">
              <div className="mb-4">
                <h2 className="font-display font-bold text-base text-[var(--cf-text)]">Best Posting Hours</h2>
                <p className="text-xs text-[var(--cf-text-muted)]">Average clip views per slot</p>
              </div>
              <div className="h-64 w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview?.hourlyPerformance ?? []}>
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="hour" stroke={axisStroke} fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke={axisStroke}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => formatCompact(Number(v))}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        border: `1px solid ${tooltipBorder}`,
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="avgViews" name="Avg Views" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Platform Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(overview?.byPlatform ?? []).map((p) => (
              <div key={p.platform} className="cf-card rounded-2xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center ${platformBadgeClass(p.platform)}`}>
                    <PlatformIcon platform={p.platform} className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[var(--cf-text)] uppercase">{p.platform}</div>
                    <div className="text-[11px] text-[var(--cf-text-muted)]">
                      {p.accounts} linked • {formatCompact(p.followers)} followers
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono-code text-sm font-bold text-[var(--cf-text)]">{formatCompact(p.views)}</div>
                  <div className="text-[11px] font-semibold text-[#16a34a]">{p.engagementRate}% eng</div>
                </div>
              </div>
            ))}
          </div>

          {/* Leaderboard Table */}
          <div className="cf-card rounded-2xl p-5">
            <h2 className="font-display font-bold text-base text-[var(--cf-text)] mb-3.5">
              Top Performing Clips
            </h2>
            {!overview || overview.topPosts.length === 0 ? (
              <p className="text-xs text-[var(--cf-text-muted)] py-6 text-center">
                Synced videos & published clips will appear here automatically.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)] uppercase text-[10px] tracking-wider">
                      <th className="py-2.5 pr-3">Platform</th>
                      <th className="py-2.5 pr-3">Title</th>
                      <th className="py-2.5 px-3 text-right">Views</th>
                      <th className="py-2.5 px-3 text-right">Likes</th>
                      <th className="py-2.5 px-3 text-right">Comments</th>
                      <th className="py-2.5 px-3 text-right">Shares</th>
                      <th className="py-2.5 pl-3 text-right">Eng Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--cf-border)]">
                    {overview.topPosts.map((post) => (
                      <tr key={post.id} className="hover:bg-[var(--cf-surface-2)]">
                        <td className="py-3 pr-3">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] uppercase font-mono-code font-bold ${platformBadgeClass(post.platform)}`}>
                            <PlatformIcon platform={post.platform} className="w-3 h-3" />
                            {post.platform}
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[var(--cf-text)] max-w-md truncate">{post.title}</td>
                        <td className="py-3 px-3 text-right font-mono-code font-bold text-[var(--cf-text)]">
                          {formatCompact(post.views)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-code text-[var(--cf-text-2)]">
                          {formatCompact(post.likes)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-code text-[var(--cf-text-muted)]">
                          {formatCompact(post.comments)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-code text-[var(--cf-text-muted)]">
                          {formatCompact(post.shares)}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono-code font-bold text-[#16a34a]">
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
