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
import { AccountAvatar } from '../components/AccountAvatar';
import { EmptyPlaceholder } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { StatusBadge } from '../components/SelectDropdown';

interface AnalyticsMonitorProps {
  accounts: SocialAccount[];
  isLight: boolean;
  onSyncAll: () => Promise<void>;
  onGoToAccounts: () => void;
  syncing: boolean;
  refreshToken: number;
}

export const AnalyticsMonitor: React.FC<AnalyticsMonitorProps> = ({
  accounts,
  isLight,
  onSyncAll,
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

  const gridStroke = isLight ? '#e2e8f0' : '#1e2332';
  const axisStroke = isLight ? '#64748b' : '#7c869e';
  const tooltipBg = isLight ? '#ffffff' : '#0a0b0f';
  const tooltipBorder = isLight ? '#cbd5e1' : '#2d354c';

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Performance Insights"
        icon={BarChart3}
        title="Analytics Monitor"
        subtitle="Track views, followers, engagement rate, peak hours, and clip ROI per connected account."
        actions={
          <div className="flex items-center gap-3">
            <div className="flex rounded-xl bg-[var(--cf-surface)] border border-[var(--cf-border)] p-1 text-xs">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`h-8 px-3.5 rounded-lg font-mono-code font-semibold cursor-pointer transition-colors ${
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
              className="cf-btn-primary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Live Stats'}</span>
            </button>
          </div>
        }
      />

      {/* Account Selector Strip */}
      {accounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedAccountId('all')}
            className={`h-9 px-4 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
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
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                selectedAccountId === acc.id
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : 'cf-btn-secondary'
              }`}
            >
              <AccountAvatar account={acc} size="xs" />
              <span className="truncate max-w-[140px]">{acc.displayName}</span>
              <span className="opacity-70 font-mono-code text-[10px]">{acc.handle}</span>
            </button>
          ))}
        </div>
      )}

      {accounts.length === 0 ? (
        <EmptyPlaceholder
          icon={BarChart3}
          title="No accounts being monitored yet"
          description="Connect any YouTube, TikTok, or X handle in Social Accounts (zero API keys needed for public channel view monitoring) to begin tracking live growth."
          steps={[
            { title: 'Link Account', detail: 'Add your YouTube, TikTok, or X handle in Social Accounts.' },
            { title: 'Auto-Sync', detail: 'Cliforge records periodic snapshots of views and engagement.' },
            { title: 'Track Winners', detail: 'See which hooks and posting slots drive the highest views.' },
          ]}
          primaryLabel="Connect Social Account"
          onPrimary={onGoToAccounts}
        />
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 cf-grid-gap">
            {[
              {
                label: 'Total Views',
                val: formatCompact(overview?.totalViews ?? 0),
                delta: `${overview && overview.viewsDeltaPct >= 0 ? '+' : ''}${overview?.viewsDeltaPct ?? 0}%`,
                sub: `Over last ${days} days`,
                icon: Eye,
              },
              {
                label: 'Followers & Subs',
                val: formatCompact(overview?.totalFollowers ?? 0),
                delta: `${overview && overview.followersDeltaPct >= 0 ? '+' : ''}${overview?.followersDeltaPct ?? 0}%`,
                sub: 'Tracked audience size',
                icon: Users,
              },
              {
                label: 'Engagement Rate',
                val: `${overview?.avgEngagementRate ?? 0}%`,
                delta: null,
                sub: 'Interactions divided by views',
                icon: TrendingUp,
              },
              {
                label: 'Total Likes',
                val: formatCompact(overview?.totalLikes ?? 0),
                delta: null,
                sub: `${formatCompact(overview?.totalComments ?? 0)} comments • ${formatCompact(overview?.totalShares ?? 0)} shares`,
                icon: Heart,
              },
            ].map((k, i) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className={`cf-card cf-stagger-${i + 1} rounded-2xl p-6`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--cf-text-muted)]">{k.label}</span>
                    <span className="w-8 h-8 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[#2563eb]" />
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2.5">
                    <span className="font-display text-3xl font-bold text-[var(--cf-text)] tabular-nums">
                      {k.val}
                    </span>
                    {k.delta && <StatusBadge label={k.delta} tone="success" />}
                  </div>
                  <p className="text-[11px] text-[var(--cf-text-muted)] mt-2">{k.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 cf-grid-gap">
            <div className="xl:col-span-8 cf-card rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="font-display font-bold text-base text-[var(--cf-text)]">
                    Cross-Platform Views Trajectory
                  </h2>
                  <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
                    Cumulative views by platform over time
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <span className="flex items-center gap-2 text-[var(--cf-text-2)]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#dc2626]" /> YouTube
                  </span>
                  <span className="flex items-center gap-2 text-[var(--cf-text-2)]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#1d4ed8]" /> TikTok
                  </span>
                  <span className="flex items-center gap-2 text-[var(--cf-text-2)]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#64748b]" /> X
                  </span>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={overview?.timeSeries ?? []} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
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

            <div className="xl:col-span-4 cf-card rounded-2xl p-6 flex flex-col">
              <div className="mb-5">
                <h2 className="font-display font-bold text-base text-[var(--cf-text)]">Best Posting Hours</h2>
                <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">Average views per publish slot</p>
              </div>
              <div className="h-72 w-full flex-1">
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
          <div className="grid grid-cols-1 md:grid-cols-3 cf-grid-gap">
            {(overview?.byPlatform ?? []).map((p) => (
              <div key={p.platform} className="cf-card rounded-2xl p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(p.platform)}`}>
                    <PlatformIcon platform={p.platform} className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[var(--cf-text)] uppercase">{p.platform}</div>
                    <div className="text-xs text-[var(--cf-text-muted)] mt-0.5">
                      {p.accounts} linked • {formatCompact(p.followers)} followers
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-code text-base font-bold text-[var(--cf-text)]">{formatCompact(p.views)}</div>
                  <div className="text-xs font-semibold text-[#16a34a] mt-0.5">{p.engagementRate}% eng</div>
                </div>
              </div>
            ))}
          </div>

          {/* Top Performing Clips Table */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={TrendingUp}
              title="Top Performing Clips"
              subtitle="Synced videos and published shorts ranked by views"
            />
            <div className="p-6">
            {!overview || overview.topPosts.length === 0 ? (
              <p className="text-xs text-[var(--cf-text-muted)] py-8 text-center">
                Synced videos and published clips will appear here automatically.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)] uppercase text-[10px] tracking-wider">
                      <th className="py-3 pr-4">Platform</th>
                      <th className="py-3 pr-4">Title</th>
                      <th className="py-3 px-4 text-right">Views</th>
                      <th className="py-3 px-4 text-right">Likes</th>
                      <th className="py-3 px-4 text-right">Comments</th>
                      <th className="py-3 px-4 text-right">Shares</th>
                      <th className="py-3 pl-4 text-right">Eng Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--cf-border)]">
                    {overview.topPosts.map((post) => (
                      <tr key={post.id} className="hover:bg-[var(--cf-surface-2)] transition-colors">
                        <td className="py-3.5 pr-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] uppercase font-mono-code font-bold ${platformBadgeClass(post.platform)}`}>
                            <PlatformIcon platform={post.platform} className="w-3 h-3" />
                            {post.platform}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4 font-semibold text-[var(--cf-text)] max-w-md truncate">{post.title}</td>
                        <td className="py-3.5 px-4 text-right font-mono-code font-bold text-[var(--cf-text)]">
                          {formatCompact(post.views)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-code text-[var(--cf-text-2)]">
                          {formatCompact(post.likes)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-code text-[var(--cf-text-muted)]">
                          {formatCompact(post.comments)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-code text-[var(--cf-text-muted)]">
                          {formatCompact(post.shares)}
                        </td>
                        <td className="py-3.5 pl-4 text-right font-mono-code font-bold text-[#16a34a]">
                          {post.engagementRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
