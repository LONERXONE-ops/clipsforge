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
import {
  BarChart3,
  ExternalLink,
  Eye,
  Heart,
  Play,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { AnalyticsOverview, SocialAccount } from '../types/cliforge';
import { formatCompact, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { AccountAvatar, formatRelativeSyncTime, getAccountConnectionSummary } from '../components/AccountAvatar';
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

  const gridStroke = isLight ? '#e2e8f0' : '#1a2030';
  const axisStroke = isLight ? '#64748b' : '#7f8aa3';
  const tooltipBg = isLight ? '#ffffff' : '#000000';
  const tooltipBorder = isLight ? '#cbd5e1' : '#2b354d';

  const visibleAccounts =
    selectedAccountId === 'all' ? accounts : accounts.filter((a) => a.id === selectedAccountId);

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Performance Insights"
        icon={BarChart3}
        title="Analytics Monitor"
        subtitle="Real-time subscribers, views, uploaded video thumbnails, engagement rate, and peak hours per connected account."
        actions={
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={days === d ? 'cf-bubble-active h-9 px-3.5 text-xs font-mono-code' : 'cf-bubble h-9 px-3.5 text-xs font-mono-code'}
                >
                  {d}D
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void onSyncAll()}
              disabled={syncing}
              className="cf-bubble-contrast h-9 px-4 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Live Stats'}</span>
            </button>
          </div>
        }
      />

      {/* Account Selector Bubble Strip */}
      {accounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedAccountId('all')}
            className={selectedAccountId === 'all' ? 'cf-bubble-active h-9 px-4 text-xs' : 'cf-bubble h-9 px-4 text-xs'}
          >
            All Accounts ({accounts.length})
          </button>
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => setSelectedAccountId(acc.id)}
              className={selectedAccountId === acc.id ? 'cf-bubble-active h-9 px-3.5 text-xs' : 'cf-bubble h-9 px-3.5 text-xs'}
            >
              <AccountAvatar account={acc} size="xs" />
              <span className="truncate max-w-[140px]">{acc.displayName}</span>
              <span className="opacity-75 font-mono-code text-[10px]">{acc.handle}</span>
            </button>
          ))}
        </div>
      )}

      {accounts.length === 0 ? (
        <EmptyPlaceholder
          icon={BarChart3}
          title="No accounts being monitored yet"
          description="Connect any YouTube, TikTok, or X account in Social Accounts to start tracking real subscribers, views, and uploaded video performance."
          steps={[
            { title: 'Link Account', detail: 'Connect YouTube via Free Direct OAuth or paste your handle.' },
            { title: 'Auto-Sync', detail: 'Cliforge pulls accurate subscribers, views, and video thumbnails.' },
            { title: 'Track Winners', detail: 'See which clips and posting slots drive the highest views.' },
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
                label: 'Subscribers & Followers',
                val: formatCompact(overview?.totalFollowers ?? 0),
                delta: `${overview && overview.followersDeltaPct >= 0 ? '+' : ''}${overview?.followersDeltaPct ?? 0}%`,
                sub: `Exact count across ${visibleAccounts.length} account(s)`,
                icon: Users,
              },
              {
                label: 'Engagement Rate',
                val: `${overview?.avgEngagementRate ?? 0}%`,
                delta: null,
                sub: 'Likes & comments divided by views',
                icon: TrendingUp,
              },
              {
                label: 'Total Interactions',
                val: formatCompact((overview?.totalLikes ?? 0) + (overview?.totalComments ?? 0) + (overview?.totalShares ?? 0)),
                delta: null,
                sub: `${formatCompact(overview?.totalLikes ?? 0)} likes • ${formatCompact(overview?.totalComments ?? 0)} comments`,
                icon: Heart,
              },
            ].map((k, i) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className={`cf-card cf-stagger-${i + 1} rounded-2xl p-6`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--cf-text-muted)]">{k.label}</span>
                    <span className="w-8 h-8 rounded-xl bg-black border border-[var(--cf-border)] flex items-center justify-center shrink-0">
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

          {/* Per-Account Accurate Breakdown Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 cf-grid-gap">
            {visibleAccounts.map((acc) => {
              const summary = getAccountConnectionSummary(acc);
              const videoCount = Number(acc.metadata?.videoCount ?? 0);
              return (
                <div key={acc.id} className="cf-card rounded-2xl p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AccountAvatar account={acc} size="md" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[var(--cf-text)] truncate">{acc.displayName}</div>
                        <div className="text-[11px] font-mono-code text-[var(--cf-text-muted)] truncate">
                          {acc.handle} • {formatRelativeSyncTime(acc.lastSyncedAt)}
                        </div>
                      </div>
                    </div>
                    <StatusBadge label={summary.badgeLabel} tone={summary.tone} />
                  </div>

                  <div className="grid grid-cols-4 gap-2 rounded-xl bg-black border border-[var(--cf-border)] p-3 text-center">
                    <div>
                      <div className="font-mono-code text-xs font-bold text-white tabular-nums">{formatCompact(acc.followers)}</div>
                      <div className="text-[9px] uppercase text-[var(--cf-text-muted)] mt-0.5">
                        {acc.platform === 'youtube' ? 'Subs' : 'Fols'}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono-code text-xs font-bold text-white tabular-nums">{formatCompact(acc.totalViews)}</div>
                      <div className="text-[9px] uppercase text-[var(--cf-text-muted)] mt-0.5">Views</div>
                    </div>
                    <div>
                      <div className="font-mono-code text-xs font-bold text-white tabular-nums">{formatCompact(videoCount)}</div>
                      <div className="text-[9px] uppercase text-[var(--cf-text-muted)] mt-0.5">Videos</div>
                    </div>
                    <div>
                      <div className="font-mono-code text-xs font-bold text-[#16a34a] tabular-nums">{acc.engagementRate}%</div>
                      <div className="text-[9px] uppercase text-[var(--cf-text-muted)] mt-0.5">Eng</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 cf-grid-gap">
            <div className="xl:col-span-8 cf-card rounded-2xl overflow-hidden">
              <PanelHeader
                icon={TrendingUp}
                title="Cross-Platform Views Trajectory"
                subtitle="Cumulative views tracked over time"
                actions={
                  <div className="flex items-center gap-3 text-[11px] font-semibold">
                    <span className="flex items-center gap-1.5 text-[var(--cf-text-2)]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#dc2626]" /> YouTube
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--cf-text-2)]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1d4ed8]" /> TikTok
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--cf-text-2)]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#64748b]" /> X
                    </span>
                  </div>
                }
              />

              <div className="p-6 h-72 w-full">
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
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Line type="monotone" dataKey="tiktok" name="TikTok" stroke="#1d4ed8" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="youtube" name="YouTube" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="x" name="X" stroke="#64748b" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-4 cf-card rounded-2xl overflow-hidden flex flex-col">
              <PanelHeader
                icon={BarChart3}
                title="Best Posting Hours"
                subtitle="Average views per publish time slot"
              />
              <div className="p-6 h-72 w-full flex-1">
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
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="avgViews" name="Avg Views" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Uploaded Videos & Top Performing Clips Table WITH REAL THUMBNAILS */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={Play}
              title="Uploaded Videos & Top Performing Clips"
              subtitle="Synced videos and published shorts with live thumbnails, views, and engagement"
              badge={<StatusBadge label={`${overview?.topPosts.length ?? 0} videos`} tone="royal" />}
            />
            <div className="p-6">
              {!overview || overview.topPosts.length === 0 ? (
                <div className="rounded-xl bg-black border border-[var(--cf-border)] py-10 px-6 text-center space-y-2">
                  <p className="text-xs font-semibold text-[var(--cf-text)]">No synced videos found yet</p>
                  <p className="text-[11px] text-[var(--cf-text-muted)]">
                    Click <strong>Sync Live Stats</strong> above after uploading your first video or Short to pull its thumbnail, views, and likes here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)] uppercase text-[10px] tracking-wider">
                        <th className="py-3 pr-4">Video</th>
                        <th className="py-3 px-3">Platform</th>
                        <th className="py-3 px-4 text-right">Views</th>
                        <th className="py-3 px-4 text-right">Likes</th>
                        <th className="py-3 px-4 text-right">Comments</th>
                        <th className="py-3 px-4 text-right">Eng Rate</th>
                        <th className="py-3 pl-3 text-right">Open</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cf-border)]">
                      {overview.topPosts.map((post) => {
                        const liveUrl =
                          post.postUrl ||
                          (post.platform === 'youtube' && post.externalPostId
                            ? `https://www.youtube.com/watch?v=${post.externalPostId}`
                            : '');
                        return (
                          <tr key={post.id} className="hover:bg-[var(--cf-surface-2)] transition-colors">
                            <td className="py-3.5 pr-4">
                              <div className="flex items-center gap-3 min-w-[220px] max-w-md">
                                {post.thumbnailUrl ? (
                                  <img
                                    src={post.thumbnailUrl}
                                    alt={post.title}
                                    referrerPolicy="no-referrer"
                                    className="w-16 h-10 rounded-lg object-cover bg-black border border-[var(--cf-border-strong)] shrink-0"
                                  />
                                ) : (
                                  <div className="w-16 h-10 rounded-lg bg-black border border-[var(--cf-border)] flex items-center justify-center shrink-0">
                                    <Play className="w-3.5 h-3.5 text-[var(--cf-text-muted)]" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-[var(--cf-text)] truncate">{post.title}</div>
                                  <div className="text-[10px] font-mono-code text-[var(--cf-text-muted)] mt-0.5">
                                    {new Date(post.publishedAt).toLocaleDateString()}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-3">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] uppercase font-mono-code font-bold ${platformBadgeClass(post.platform)}`}>
                                <PlatformIcon platform={post.platform} className="w-3 h-3" />
                                {post.platform}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-code font-bold text-[var(--cf-text)] tabular-nums">
                              {formatCompact(post.views)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-code text-[var(--cf-text-2)] tabular-nums">
                              {formatCompact(post.likes)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-code text-[var(--cf-text-muted)] tabular-nums">
                              {formatCompact(post.comments)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-code font-bold text-[#16a34a] tabular-nums">
                              {post.engagementRate}%
                            </td>
                            <td className="py-3.5 pl-3 text-right">
                              {liveUrl ? (
                                <button
                                  type="button"
                                  onClick={() => void window.cliforge.shell.openExternal(liveUrl)}
                                  className="cf-bubble h-7 w-7 p-0"
                                  title="Watch uploaded video"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <span className="text-[var(--cf-text-muted)]">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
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
