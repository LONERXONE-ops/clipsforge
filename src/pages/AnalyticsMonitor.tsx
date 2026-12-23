import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Heart,
  Layers,
  Lock,
  Play,
  RefreshCw,
  Scissors,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { AnalyticsOverview, PostPerformance, SocialAccount } from '../types/cliforge';
import { formatCompact, PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { AccountAvatar, formatRelativeSyncTime, getAccountConnectionSummary } from '../components/AccountAvatar';
import { EmptyPlaceholder } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { StatusBadge } from '../components/SelectDropdown';

interface AnalyticsMonitorProps {
  accounts: SocialAccount[];
  isLight: boolean;
  onSyncAll: () => Promise<void>;
  onRefreshAccount: (id: string) => Promise<void>;
  onIngestVideo: (url: string) => Promise<void>;
  onGoToAccounts: () => void;
  onGoToScheduler?: () => void;
  onNotify: (title: string, detail?: string, tone?: 'info' | 'success' | 'error') => void;
  syncing: boolean;
  refreshToken: number;
}

type HeroChartMode = 'uploads' | 'views' | 'followers';
type TimingTabMode = 'days' | 'hours' | 'format';
type SortKey = 'views' | 'likes' | 'comments' | 'engagementRate' | 'publishedAt';
type FormatFilter = 'all' | 'short' | 'video';

function formatDurationShort(sec?: number): string {
  if (!sec || sec <= 0) return '';
  const s = Math.round(sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export const AnalyticsMonitor: React.FC<AnalyticsMonitorProps> = ({
  accounts,
  isLight,
  onSyncAll,
  onRefreshAccount,
  onIngestVideo,
  onGoToAccounts,
  onGoToScheduler,
  onNotify,
  syncing,
  refreshToken,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState<string>('all');
  const [days, setDays] = useState<number>(14);
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [refreshingAccId, setRefreshingAccId] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Interactive chart modes
  const [heroMode, setHeroMode] = useState<HeroChartMode>('uploads');
  const [heroUserPicked, setHeroUserPicked] = useState(false);
  const [timingTab, setTimingTab] = useState<TimingTabMode>('days');
  const [timingUserPicked, setTimingUserPicked] = useState(false);

  // Interactive Video Explorer state
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('views');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);

  // Reset selectedAccountId if the selected account was disconnected
  useEffect(() => {
    if (selectedAccountId !== 'all' && !accounts.some((a) => a.id === selectedAccountId)) {
      setSelectedAccountId('all');
    }
  }, [accounts, selectedAccountId]);

  // Cancellation-safe overview fetch
  useEffect(() => {
    let cancelled = false;
    const accFilter = selectedAccountId === 'all' ? undefined : selectedAccountId;
    void window.cliforge.analytics.overview(accFilter, days).then((data) => {
      if (!cancelled) setOverview(data);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedAccountId, days, accounts, refreshToken]);

  // Smart Day-1 chart defaults so brand-new accounts always see meaningful data immediately
  useEffect(() => {
    if (!overview) return;
    if (!heroUserPicked) {
      if (overview.snapshotDaysCount >= 2) setHeroMode('views');
      else if (overview.recentPostSeries.length > 0) setHeroMode('uploads');
      else setHeroMode('views');
    }
    if (!timingUserPicked) {
      setTimingTab(overview.hasExactTimestamps ? 'hours' : 'days');
    }
  }, [overview, heroUserPicked, timingUserPicked]);

  const gridStroke = isLight ? '#e2e8f0' : '#1a2030';
  const axisStroke = isLight ? '#64748b' : '#7f8aa3';
  const mutedBarFill = isLight ? '#94a3b8' : '#1e3a8a';
  const peakBarFill = '#1d4ed8';
  const tooltipStyle = {
    backgroundColor: isLight ? '#ffffff' : '#08090d',
    border: `1px solid ${isLight ? '#cbd5e1' : '#2b354d'}`,
    borderRadius: '12px',
    fontSize: '12px',
    color: isLight ? '#000000' : '#ffffff',
  };

  const visibleAccounts =
    selectedAccountId === 'all' ? accounts : accounts.filter((a) => a.id === selectedAccountId);

  const accountById = useMemo(() => {
    const m = new Map<string, SocialAccount>();
    for (const a of accounts) m.set(a.id, a);
    return m;
  }, [accounts]);

  const filteredPosts = useMemo(() => {
    const base = overview?.topPosts ?? [];
    const q = searchQuery.trim().toLowerCase();
    const list = base.filter((p) => {
      if (q && !p.title.toLowerCase().includes(q) && !p.platform.toLowerCase().includes(q)) return false;
      const isShort = p.contentType === 'short' || (p.durationSec && p.durationSec > 0 && p.durationSec <= 65);
      if (formatFilter === 'short' && !isShort) return false;
      if (formatFilter === 'video' && isShort) return false;
      return true;
    });

    const mult = sortDir === 'desc' ? -1 : 1;
    return [...list].sort((a, b) => {
      if (sortKey === 'publishedAt') {
        return (new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime()) * mult;
      }
      return ((a[sortKey] ?? 0) - (b[sortKey] ?? 0)) * mult;
    });
  }, [overview, searchQuery, formatFilter, sortKey, sortDir]);

  const maxPostViews = useMemo(() => {
    return Math.max(1, ...(overview?.topPosts ?? []).map((p) => p.views));
  }, [overview]);

  const bestDayEntry = useMemo(() => {
    const list = overview?.dayOfWeekPerformance ?? [];
    return list.reduce((best, cur) => (cur.avgViews > best.avgViews ? cur : best), { day: '', avgViews: 0, posts: 0 });
  }, [overview]);

  const bestBlockEntry = useMemo(() => {
    const list = overview?.timeBlockPerformance ?? [];
    return list.reduce((best, cur) => (cur.avgViews > best.avgViews ? cur : best), {
      block: '',
      range: '',
      avgViews: 0,
      posts: 0,
    });
  }, [overview]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const handleExportCsv = async () => {
    if (!overview || filteredPosts.length === 0) {
      onNotify('Nothing to export yet', 'Sync at least one account with uploaded videos first.', 'info');
      return;
    }
    setExportingCsv(true);
    try {
      const headers = ['Title', 'Account', 'Platform', 'Format', 'Duration (s)', 'Views', 'Likes', 'Comments', 'Shares', 'Engagement (%)', 'Published', 'URL'];
      const rows = filteredPosts.map((p) => {
        const acc = accountById.get(p.accountId);
        const liveUrl =
          p.postUrl ||
          (p.platform === 'youtube' && p.externalPostId ? `https://www.youtube.com/watch?v=${p.externalPostId}` : '');
        return [
          p.title,
          acc ? `${acc.displayName} (${acc.handle})` : p.accountId,
          p.platform,
          p.contentType || 'short',
          p.durationSec ?? 0,
          p.views,
          p.likes,
          p.comments,
          p.shares,
          p.engagementRate,
          p.publishedAt,
          liveUrl,
        ]
          .map(escapeCsvCell)
          .join(',');
      });
      const csv = [headers.join(','), ...rows].join('\r\n');
      const stamp = new Date().toISOString().slice(0, 10);
      const saved = await window.cliforge.dialog.saveCsv(`cliforge-analytics-${stamp}.csv`, csv);
      if (saved) {
        onNotify('Analytics exported to CSV', saved, 'success');
      }
    } catch (err: any) {
      onNotify('CSV export failed', err?.message || 'Unable to write CSV file.', 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const renderDeltaBadge = (deltaPct: number, hasHistory: boolean) => {
    if (!hasHistory) {
      return <StatusBadge label="Day 1" tone="neutral" />;
    }
    if (deltaPct > 0) return <StatusBadge label={`+${deltaPct}%`} tone="success" />;
    if (deltaPct < 0) return <StatusBadge label={`${deltaPct}%`} tone="danger" />;
    return <StatusBadge label="0.0%" tone="neutral" />;
  };

  const hasMultiDayHistory = (overview?.snapshotDaysCount ?? 0) >= 2;
  const medianBaseline = overview?.medianViewsPerVideo ?? 0;
  const canShowOutliers = medianBaseline > 0 && (overview?.totalVideosTracked ?? 0) >= 3;

  const shortsStats = overview?.formatSplit.shorts ?? { count: 0, views: 0, avgViews: 0, avgEngagement: 0 };
  const videosStats = overview?.formatSplit.videos ?? { count: 0, views: 0, avgViews: 0, avgEngagement: 0 };
  const totalFormatViews = Math.max(1, shortsStats.views + videosStats.views);
  const shortsSharePct = Math.round((shortsStats.views / totalFormatViews) * 100);

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      {/* Page Header */}
      <PageHeader
        eyebrow="Performance Intelligence"
        icon={BarChart3}
        title="Analytics Monitor"
        subtitle="Multi-account views, subscribers, outlier detection, Shorts vs Long-Form benchmarks, and upload explorer."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="cf-seg-track">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={
                    days === d
                      ? 'cf-seg-item-active h-7 px-3 text-xs font-mono-code'
                      : 'cf-seg-item h-7 px-3 text-xs font-mono-code'
                  }
                >
                  {d}D
                </button>
              ))}
            </div>

            {accounts.length > 0 && (
              <button
                type="button"
                onClick={() => void handleExportCsv()}
                disabled={exportingCsv || filteredPosts.length === 0}
                className="cf-btn-secondary h-9 px-3.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                title="Export visible video metrics as CSV"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Export CSV</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void onSyncAll()}
              disabled={syncing}
              className="cf-btn-contrast h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Live Stats'}</span>
            </button>
          </div>
        }
      />

      {/* Account Scope Filter Strip */}
      {accounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--cf-border)] pb-3.5">
          <button
            type="button"
            onClick={() => setSelectedAccountId('all')}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              selectedAccountId === 'all'
                ? 'bg-[#172554] border-[#1d4ed8] text-white'
                : 'cf-btn-secondary'
            }`}
          >
            All Accounts ({accounts.length})
          </button>
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => setSelectedAccountId(acc.id)}
              className={`h-9 px-3 rounded-xl text-xs font-semibold border flex items-center gap-2 transition-colors cursor-pointer ${
                selectedAccountId === acc.id
                  ? 'bg-[#172554] border-[#1d4ed8] text-white'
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
          description="Connect any YouTube, TikTok, or X account in Social Accounts to start tracking real subscribers, views, Shorts vs Video splits, and viral outliers."
          steps={[
            { title: 'Link Account', detail: 'Connect YouTube via Free Direct OAuth or paste your handle.' },
            { title: 'Auto-Sync', detail: 'Cliforge pulls accurate subscribers, views, and uploaded video thumbnails.' },
            { title: 'Spot Outliers', detail: 'Identify which clips outperform your median and clip winners in 1 click.' },
          ]}
          primaryLabel="Connect Social Account"
          onPrimary={onGoToAccounts}
        />
      ) : (
        <>
          {/* Unified 5-Column Executive KPI Summary Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 border border-[var(--cf-border)] rounded-2xl bg-[var(--cf-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cf-border)] overflow-hidden">
            <div className="p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--cf-text-muted)]">Total Views</span>
                <Eye className="w-4 h-4 text-[#2563eb] shrink-0" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-2xl font-bold text-[var(--cf-text)] tabular-nums">
                  {formatCompact(overview?.totalViews ?? 0)}
                </span>
                {renderDeltaBadge(overview?.viewsDeltaPct ?? 0, hasMultiDayHistory)}
              </div>
              <p className="text-[11px] text-[var(--cf-text-muted)] mt-1.5">
                {hasMultiDayHistory ? `Change across ${days}D window` : 'Baseline captured today'}
              </p>
            </div>

            <div className="p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--cf-text-muted)]">Subscribers & Fols</span>
                <Users className="w-4 h-4 text-[#2563eb] shrink-0" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-2xl font-bold text-[var(--cf-text)] tabular-nums">
                  {formatCompact(overview?.totalFollowers ?? 0)}
                </span>
                {renderDeltaBadge(overview?.followersDeltaPct ?? 0, hasMultiDayHistory)}
              </div>
              <p className="text-[11px] text-[var(--cf-text-muted)] mt-1.5">
                Across {visibleAccounts.length} connected {visibleAccounts.length === 1 ? 'account' : 'accounts'}
              </p>
            </div>

            <div className="p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--cf-text-muted)]">Avg Views / Video</span>
                <Film className="w-4 h-4 text-[#2563eb] shrink-0" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-2xl font-bold text-[var(--cf-text)] tabular-nums">
                  {formatCompact(overview?.avgViewsPerVideo ?? 0)}
                </span>
                <StatusBadge label={`${overview?.totalVideosTracked ?? 0} tracked`} tone="royal" />
              </div>
              <p className="text-[11px] text-[var(--cf-text-muted)] mt-1.5">
                Median baseline: <strong className="text-[var(--cf-text-2)]">{formatCompact(medianBaseline)}</strong>
              </p>
            </div>

            <div className="p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--cf-text-muted)]">Engagement Rate</span>
                <TrendingUp className="w-4 h-4 text-[#2563eb] shrink-0" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-[var(--cf-text)] tabular-nums">
                  {overview?.avgEngagementRate ?? 0}%
                </span>
              </div>
              <p className="text-[11px] text-[var(--cf-text-muted)] mt-1.5">Views-weighted across uploads</p>
            </div>

            <div className="p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--cf-text-muted)]">Interactions</span>
                <Heart className="w-4 h-4 text-[#2563eb] shrink-0" />
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-[var(--cf-text)] tabular-nums">
                  {formatCompact((overview?.totalLikes ?? 0) + (overview?.totalComments ?? 0) + (overview?.totalShares ?? 0))}
                </span>
              </div>
              <p className="text-[11px] text-[var(--cf-text-muted)] mt-1.5">
                {formatCompact(overview?.totalLikes ?? 0)} likes • {formatCompact(overview?.totalComments ?? 0)} comments
              </p>
            </div>
          </div>

          {/* Factual Channel Intelligence & Sync Integrity Strip (Single Unified Smooth Card) */}
          {overview && overview.insights && overview.insights.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[var(--cf-border)] rounded-2xl bg-[var(--cf-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cf-border)] overflow-hidden">
              {overview.insights.map((ins) => (
                <div
                  key={ins.id}
                  onClick={ins.id === 'reconciliation' && onGoToScheduler ? onGoToScheduler : undefined}
                  className={`p-4 space-y-1.5 ${
                    ins.id === 'reconciliation' && onGoToScheduler ? 'hover:bg-[var(--cf-surface-hover)] cursor-pointer transition-colors' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--cf-text-muted)] uppercase tracking-wider">
                      {ins.label}
                    </span>
                    {ins.tone === 'warn' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                    ) : ins.tone === 'success' ? (
                      <BadgeCheck className="w-3.5 h-3.5 text-[#22c55e] shrink-0" />
                    ) : (
                      <TrendingUp className="w-3.5 h-3.5 text-[#3b82f6] shrink-0" />
                    )}
                  </div>
                  <div className="font-display text-lg font-bold text-[var(--cf-text)] tabular-nums truncate">
                    {ins.value}
                  </div>
                  <p className="text-[11px] text-[var(--cf-text-muted)] leading-snug line-clamp-2">{ins.detail}</p>
                </div>
              ))}
            </div>
          )}

          {/* Per-Account Breakdown Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 cf-grid-gap">
            {visibleAccounts.map((acc) => {
              const summary = getAccountConnectionSummary(acc);
              const videoCount = Number(acc.metadata?.videoCount ?? 0);
              const isRefreshing = refreshingAccId === acc.id;
              return (
                <div key={acc.id} className="cf-card rounded-2xl p-4 flex flex-col gap-3.5">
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
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge label={summary.badgeLabel} tone={summary.tone} />
                      <button
                        type="button"
                        disabled={isRefreshing || syncing}
                        onClick={async () => {
                          setRefreshingAccId(acc.id);
                          try {
                            await onRefreshAccount(acc.id);
                          } finally {
                            setRefreshingAccId(null);
                          }
                        }}
                        title="Refresh this account now"
                        className="cf-btn-secondary w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#2563eb]' : ''}`} />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 divide-x divide-[var(--cf-border)] rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] py-2.5 text-center">
                    <div>
                      <div className="font-mono-code text-xs font-bold text-[var(--cf-text)] tabular-nums">
                        {formatCompact(acc.followers)}
                      </div>
                      <div className="text-[9px] uppercase text-[var(--cf-text-muted)] mt-0.5">
                        {acc.platform === 'youtube' ? 'Subs' : 'Fols'}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono-code text-xs font-bold text-[var(--cf-text)] tabular-nums">
                        {formatCompact(acc.totalViews)}
                      </div>
                      <div className="text-[9px] uppercase text-[var(--cf-text-muted)] mt-0.5">Views</div>
                    </div>
                    <div>
                      <div className="font-mono-code text-xs font-bold text-[var(--cf-text)] tabular-nums">
                        {formatCompact(videoCount)}
                      </div>
                      <div className="text-[9px] uppercase text-[var(--cf-text-muted)] mt-0.5">Videos</div>
                    </div>
                    <div>
                      <div className="font-mono-code text-xs font-bold text-[var(--cf-success)] tabular-nums">
                        {acc.engagementRate}%
                      </div>
                      <div className="text-[9px] uppercase text-[var(--cf-text-muted)] mt-0.5">Eng</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Primary Analytics Visual Row (8-col Hero + 4-col Intelligence Card) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 cf-grid-gap">
            {/* Hero Performance Chart */}
            <div className="xl:col-span-8 cf-card rounded-2xl overflow-hidden flex flex-col">
              <PanelHeader
                icon={TrendingUp}
                title={
                  heroMode === 'uploads'
                    ? 'Recent Uploads Performance'
                    : heroMode === 'followers'
                      ? 'Subscriber & Follower Trajectory'
                      : 'Cross-Platform Views Trajectory'
                }
                subtitle={
                  heroMode === 'uploads'
                    ? 'Views per recent upload in chronological order — instant Day-1 visibility'
                    : heroMode === 'followers'
                      ? 'Total audience growth tracked across synced days'
                      : 'Daily cumulative views summed cleanly per platform'
                }
                actions={
                  <div className="cf-seg-track">
                    {(
                      [
                        { id: 'uploads', label: 'By Upload' },
                        { id: 'views', label: 'Views Trend' },
                        { id: 'followers', label: 'Followers' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setHeroUserPicked(true);
                          setHeroMode(m.id);
                        }}
                        className={heroMode === m.id ? 'cf-seg-item-active h-7 px-2.5 text-[11px]' : 'cf-seg-item h-7 px-2.5 text-[11px]'}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                }
              />

              <div className="p-6 flex-1 flex flex-col justify-center min-h-[290px]">
                {heroMode === 'uploads' ? (
                  (overview?.recentPostSeries.length ?? 0) === 0 ? (
                    <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] py-12 px-6 text-center space-y-2">
                      <p className="text-xs font-semibold text-[var(--cf-text)]">No uploaded videos synced yet</p>
                      <p className="text-[11px] text-[var(--cf-text-muted)]">
                        Publish a clip or click <strong>Sync Live Stats</strong> to chart each upload side-by-side.
                      </p>
                    </div>
                  ) : (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={overview?.recentPostSeries ?? []}
                          margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                        >
                          <CartesianGrid stroke={gridStroke} vertical={false} />
                          <XAxis
                            dataKey="label"
                            stroke={axisStroke}
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            interval={0}
                          />
                          <YAxis
                            stroke={axisStroke}
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => formatCompact(Number(v))}
                          />
                          <Tooltip
                            contentStyle={tooltipStyle}
                            cursor={{ fill: isLight ? 'rgba(29,78,216,0.08)' : 'rgba(29,78,216,0.14)' }}
                            formatter={(val: any, name: any) => [
                              Number(val).toLocaleString(),
                              name === 'views' ? 'Views' : 'Likes',
                            ]}
                            labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullTitle || ''}
                          />
                          <Bar dataKey="views" name="views" radius={[6, 6, 0, 0]} maxBarSize={42}>
                            {(overview?.recentPostSeries ?? []).map((entry, idx) => {
                              const isOutlier = canShowOutliers && entry.views >= medianBaseline * 1.5;
                              return (
                                <Cell
                                  key={`upload-${idx}`}
                                  fill={isOutlier ? peakBarFill : isLight ? '#334155' : '#2563eb'}
                                />
                              );
                            })}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )
                ) : !hasMultiDayHistory ? (
                  <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] py-10 px-6 text-center space-y-3">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[10px] font-mono-code font-bold uppercase text-[var(--cf-text-2)]">
                      Day 1 Baseline Recorded
                    </div>
                    <div className="font-display text-3xl font-bold text-[var(--cf-text)] tabular-nums">
                      {heroMode === 'followers'
                        ? `${formatCompact(overview?.totalFollowers ?? 0)} followers`
                        : `${formatCompact(overview?.totalViews ?? 0)} total views`}
                    </div>
                    <p className="text-[11px] text-[var(--cf-text-muted)] max-w-md mx-auto">
                      Cliforge saves daily snapshots automatically. After syncing on 2 or more days, your multi-day growth curve appears here. Switch to <strong>By Upload</strong> to compare individual videos right now.
                    </p>
                    {(overview?.recentPostSeries.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeroUserPicked(true);
                          setHeroMode('uploads');
                        }}
                        className="cf-btn-primary h-9 px-4 rounded-xl text-xs cursor-pointer"
                      >
                        View By Upload Chart
                      </button>
                    )}
                  </div>
                ) : heroMode === 'followers' ? (
                  <div className="h-64 w-full">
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
                        <Tooltip contentStyle={tooltipStyle} />
                        <Line
                          type="monotone"
                          dataKey="followers"
                          name="Followers / Subs"
                          stroke="#1d4ed8"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#1d4ed8' }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-end gap-4 text-[11px] font-semibold">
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
                    <div className="h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={overview?.timeSeries ?? []} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                          <CartesianGrid stroke={gridStroke} vertical={false} />
                          <XAxis dataKey="date" stroke={axisStroke} fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis
                            stroke={axisStroke}
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => formatCompact(Number(v))}
                          />
                          <Tooltip contentStyle={tooltipStyle} />
                          <Line type="monotone" dataKey="youtube" name="YouTube" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 3 }} />
                          <Line type="monotone" dataKey="tiktok" name="TikTok" stroke="#1d4ed8" strokeWidth={2.5} dot={{ r: 3 }} />
                          <Line type="monotone" dataKey="x" name="X" stroke="#64748b" strokeWidth={2} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right 4-Col Timing & Format Intelligence Card */}
            <div className="xl:col-span-4 cf-card rounded-2xl overflow-hidden flex flex-col">
              <PanelHeader
                icon={timingTab === 'format' ? Layers : Clock}
                title={
                  timingTab === 'days'
                    ? 'Best Posting Days'
                    : timingTab === 'hours'
                      ? '24h Time Blocks'
                      : 'Shorts vs Long-Form'
                }
                subtitle={
                  timingTab === 'days'
                    ? bestDayEntry.avgViews > 0
                      ? `Peak day: ${bestDayEntry.day} (${formatCompact(bestDayEntry.avgViews)} avg)`
                      : 'Avg views by publish weekday'
                    : timingTab === 'hours'
                      ? bestBlockEntry.avgViews > 0
                        ? `Peak slot: ${bestBlockEntry.range}`
                        : 'All 24 hours in 4-hour blocks'
                      : 'Performance split by video length'
                }
              />

              {/* Compact Segmented Tab Track */}
              <div className="px-5 pt-4">
                <div className="cf-seg-track w-full">
                  {(
                    [
                      { id: 'days', label: 'Best Days' },
                      { id: 'hours', label: 'Best Hours' },
                      { id: 'format', label: 'Shorts vs Video' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setTimingUserPicked(true);
                        setTimingTab(tab.id);
                      }}
                      className={`flex-1 ${
                        timingTab === tab.id ? 'cf-seg-item-active h-7 px-2 text-[11px]' : 'cf-seg-item h-7 px-2 text-[11px]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-center min-h-[240px]">
                {timingTab === 'days' && (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview?.dayOfWeekPerformance ?? []} margin={{ top: 8, right: 6, left: -10, bottom: 0 }}>
                        <CartesianGrid stroke={gridStroke} vertical={false} />
                        <XAxis dataKey="day" stroke={axisStroke} fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis
                          stroke={axisStroke}
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v) => formatCompact(Number(v))}
                        />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(val: any, _n: any, item: any) => [
                            `${Number(val).toLocaleString()} avg views (${item?.payload?.posts ?? 0} uploads)`,
                            'Performance',
                          ]}
                        />
                        <Bar dataKey="avgViews" radius={[6, 6, 0, 0]} maxBarSize={28}>
                          {(overview?.dayOfWeekPerformance ?? []).map((entry) => (
                            <Cell
                              key={entry.day}
                              fill={
                                bestDayEntry.avgViews > 0 && entry.day === bestDayEntry.day
                                  ? peakBarFill
                                  : mutedBarFill
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {timingTab === 'hours' && (
                  <div className="space-y-3">
                    {!overview?.hasExactTimestamps && (overview?.totalVideosTracked ?? 0) > 0 && (
                      <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] px-3.5 py-2.5 text-[11px] text-[var(--cf-text-muted)]">
                        Public channel scrapes only include upload dates (not exact hours). Connect via OAuth for exact hour-of-day precision.
                      </div>
                    )}
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview?.timeBlockPerformance ?? []} margin={{ top: 8, right: 6, left: -10, bottom: 0 }}>
                          <CartesianGrid stroke={gridStroke} vertical={false} />
                          <XAxis dataKey="block" stroke={axisStroke} fontSize={10} tickLine={false} axisLine={false} />
                          <YAxis
                            stroke={axisStroke}
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => formatCompact(Number(v))}
                          />
                          <Tooltip
                            contentStyle={tooltipStyle}
                            labelFormatter={(_l, payload) => payload?.[0]?.payload?.range || ''}
                            formatter={(val: any, _n: any, item: any) => [
                              `${Number(val).toLocaleString()} avg views (${item?.payload?.posts ?? 0} uploads)`,
                              'Time Window',
                            ]}
                          />
                          <Bar dataKey="avgViews" radius={[6, 6, 0, 0]} maxBarSize={30}>
                            {(overview?.timeBlockPerformance ?? []).map((entry) => (
                              <Cell
                                key={entry.block}
                                fill={
                                  bestBlockEntry.avgViews > 0 && entry.block === bestBlockEntry.block
                                    ? peakBarFill
                                    : mutedBarFill
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {timingTab === 'format' && (
                  <div className="space-y-4">
                    {/* Flat proportional views split bar */}
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-mono-code mb-1.5">
                        <span className="font-bold text-[#2563eb]">Shorts {shortsSharePct}%</span>
                        <span className="text-[var(--cf-text-muted)]">Long-Form {100 - shortsSharePct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--cf-surface-2)] border border-[var(--cf-border)] overflow-hidden flex">
                        <div className="h-full bg-[#1d4ed8]" style={{ width: `${shortsSharePct}%` }} />
                        <div className="h-full bg-[#475569]" style={{ width: `${100 - shortsSharePct}%` }} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 border border-[var(--cf-border)] rounded-xl bg-[var(--cf-surface-2)] divide-x divide-[var(--cf-border)] overflow-hidden">
                      <div className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[var(--cf-text)]">Shorts</span>
                          <StatusBadge label={`${shortsStats.count}`} tone="royal" />
                        </div>
                        <div className="font-mono-code text-lg font-bold text-[var(--cf-text)] tabular-nums">
                          {formatCompact(shortsStats.avgViews)}
                        </div>
                        <div className="text-[10px] text-[var(--cf-text-muted)]">
                          avg views • {shortsStats.avgEngagement}% eng
                        </div>
                      </div>

                      <div className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[var(--cf-text)]">Long-Form</span>
                          <StatusBadge label={`${videosStats.count}`} tone="neutral" />
                        </div>
                        <div className="font-mono-code text-lg font-bold text-[var(--cf-text)] tabular-nums">
                          {formatCompact(videosStats.avgViews)}
                        </div>
                        <div className="text-[10px] text-[var(--cf-text-muted)]">
                          avg views • {videosStats.avgEngagement}% eng
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Video Performance Explorer */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={Play}
              title="Uploaded Videos & Outlier Explorer"
              subtitle="Click any row for exact numbers & daily velocity, or click Clip to pull a YouTube video into Cliforge"
              badge={<StatusBadge label={`${filteredPosts.length} of ${overview?.totalVideosTracked ?? 0}`} tone="royal" />}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--cf-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter videos..."
                      className="cf-input h-8 w-44 pl-8 pr-3 rounded-xl text-xs"
                    />
                  </div>
                  <div className="cf-seg-track">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'short', label: 'Shorts' },
                        { id: 'video', label: 'Long-form' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFormatFilter(f.id)}
                        className={formatFilter === f.id ? 'cf-seg-item-active h-6 px-2.5 text-[11px]' : 'cf-seg-item h-6 px-2.5 text-[11px]'}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              }
            />

            <div className="p-5">
              {!overview || overview.topPosts.length === 0 ? (
                <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] py-10 px-6 text-center space-y-2">
                  <p className="text-xs font-semibold text-[var(--cf-text)]">No synced videos found yet</p>
                  <p className="text-[11px] text-[var(--cf-text-muted)]">
                    Click <strong>Sync Live Stats</strong> above after uploading your first video or Short to pull its thumbnail, views, and likes here.
                  </p>
                </div>
              ) : filteredPosts.length === 0 ? (
                <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] py-8 px-6 text-center text-xs text-[var(--cf-text-muted)]">
                  No videos match "{searchQuery}" under the selected format filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--cf-border)] text-[var(--cf-text-muted)] uppercase text-[10px] tracking-wider">
                        <th className="py-3 pr-4">Video</th>
                        <th className="py-3 px-3">Platform</th>
                        {(
                          [
                            { key: 'views', label: 'Views' },
                            { key: 'likes', label: 'Likes' },
                            { key: 'comments', label: 'Comments' },
                            { key: 'engagementRate', label: 'Eng %' },
                            { key: 'publishedAt', label: 'Date' },
                          ] as Array<{ key: SortKey; label: string }>
                        ).map((col) => (
                          <th key={col.key} className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => toggleSort(col.key)}
                              className="inline-flex items-center gap-1 uppercase font-semibold hover:text-[var(--cf-text)] transition-colors cursor-pointer"
                            >
                              <span>{col.label}</span>
                              {sortKey === col.key &&
                                (sortDir === 'desc' ? (
                                  <ArrowDown className="w-3 h-3 text-[#2563eb]" />
                                ) : (
                                  <ArrowUp className="w-3 h-3 text-[#2563eb]" />
                                ))}
                            </button>
                          </th>
                        ))}
                        <th className="py-3 pl-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cf-border)]">
                      {filteredPosts.map((post: PostPerformance) => {
                        const liveUrl =
                          post.postUrl ||
                          (post.platform === 'youtube' && post.externalPostId
                            ? `https://www.youtube.com/watch?v=${post.externalPostId}`
                            : '');
                        const isShort =
                          post.contentType === 'short' ||
                          (post.durationSec && post.durationSec > 0 && post.durationSec <= 65);
                        const outlierMult = canShowOutliers ? post.views / medianBaseline : 0;
                        const isOutlier = outlierMult >= 1.5;
                        const barWidthPct = Math.max(3, Math.round((post.views / maxPostViews) * 100));
                        const isExpanded = expandedPostId === post.id;
                        const ageDays = Math.max(
                          1,
                          Math.round((Date.now() - new Date(post.publishedAt).getTime()) / 86_400_000),
                        );
                        const viewsPerDay = Math.round(post.views / ageDays);
                        const durLabel = formatDurationShort(post.durationSec);

                        return (
                          <React.Fragment key={post.id}>
                            <tr
                              onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                              className="hover:bg-[var(--cf-surface-2)] transition-colors cursor-pointer"
                            >
                              <td className="py-3.5 pr-4">
                                <div className="flex items-center gap-3 min-w-[240px] max-w-md">
                                  <div className="relative shrink-0">
                                    {post.thumbnailUrl ? (
                                      <img
                                        src={post.thumbnailUrl}
                                        alt={post.title}
                                        referrerPolicy="no-referrer"
                                        className="w-16 h-10 rounded-lg object-cover bg-black border border-[var(--cf-border-strong)]"
                                      />
                                    ) : (
                                      <div className="w-16 h-10 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center">
                                        <Play className="w-3.5 h-3.5 text-[var(--cf-text-muted)]" />
                                      </div>
                                    )}
                                    {durLabel && (
                                      <span className="absolute bottom-1 right-1 px-1 py-px rounded bg-black text-white font-mono-code text-[9px] font-bold">
                                        {durLabel}
                                      </span>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-[var(--cf-text)] truncate">{post.title}</span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                      <span className="px-2 py-px rounded-full bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[9px] font-mono-code uppercase text-[var(--cf-text-muted)]">
                                        {post.platform === 'x' ? 'Post' : isShort ? 'Short' : 'Video'}
                                      </span>
                                      {post.privacyStatus === 'private' && (
                                        <span className="inline-flex items-center gap-0.5 px-2 py-px rounded-full bg-[#451a03] border border-[#b45309] text-[#fde68a] text-[9px] font-mono-code font-bold">
                                          <Lock className="w-2.5 h-2.5" />
                                          Private
                                        </span>
                                      )}
                                      {post.privacyStatus === 'unlisted' && (
                                        <span className="px-2 py-px rounded-full bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[9px] font-mono-code text-[var(--cf-text-2)]">
                                          Unlisted
                                        </span>
                                      )}
                                      {isOutlier && (
                                        <span className="inline-flex items-center gap-0.5 px-2 py-px rounded-full bg-[#1d4ed8] text-white text-[9px] font-mono-code font-bold">
                                          <Flame className="w-2.5 h-2.5" />
                                          {outlierMult.toFixed(1)}× avg
                                        </span>
                                      )}
                                      {isExpanded ? (
                                        <ChevronUp className="w-3 h-3 text-[var(--cf-text-muted)]" />
                                      ) : (
                                        <ChevronDown className="w-3 h-3 text-[var(--cf-text-muted)]" />
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] uppercase font-mono-code font-bold ${platformBadgeClass(
                                    post.platform,
                                  )}`}
                                >
                                  <PlatformIcon platform={post.platform} className="w-3 h-3" />
                                  {post.platform}
                                </span>
                              </td>

                              <td className="py-3.5 px-3 text-right">
                                <div className="font-mono-code font-bold text-[var(--cf-text)] tabular-nums">
                                  {formatCompact(post.views)}
                                </div>
                                <div className="h-[2px] w-16 ml-auto mt-1 rounded-full bg-[var(--cf-surface-2)] overflow-hidden">
                                  <div
                                    className="h-full bg-[#1d4ed8]"
                                    style={{ width: `${barWidthPct}%` }}
                                  />
                                </div>
                              </td>

                              <td className="py-3.5 px-3 text-right font-mono-code text-[var(--cf-text-2)] tabular-nums">
                                {formatCompact(post.likes)}
                              </td>

                              <td className="py-3.5 px-3 text-right font-mono-code text-[var(--cf-text-muted)] tabular-nums">
                                {formatCompact(post.comments)}
                              </td>

                              <td className="py-3.5 px-3 text-right font-mono-code font-bold text-[var(--cf-success)] tabular-nums">
                                {post.engagementRate}%
                              </td>

                              <td className="py-3.5 px-3 text-right font-mono-code text-[11px] text-[var(--cf-text-muted)] tabular-nums whitespace-nowrap">
                                {new Date(post.publishedAt).toLocaleDateString()}
                              </td>

                              <td className="py-3.5 pl-3 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="inline-flex items-center gap-1.5">
                                  {post.platform === 'youtube' && liveUrl && (
                                    <button
                                      type="button"
                                      onClick={() => void onIngestVideo(liveUrl)}
                                      className="cf-btn-secondary h-7 px-2.5 rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                                      title="Import this video into Cliforge to forge new clips"
                                    >
                                      <Scissors className="w-3 h-3" />
                                      <span>Clip</span>
                                    </button>
                                  )}
                                  {liveUrl ? (
                                    <button
                                      type="button"
                                      onClick={() => void window.cliforge.shell.openExternal(liveUrl)}
                                      className="cf-btn-secondary h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                                      title="Open live video in browser"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                    <span className="text-[var(--cf-text-muted)]">—</span>
                                  )}
                                </div>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-[var(--cf-surface-2)]">
                                <td colSpan={8} className="px-5 py-3">
                                  <div className="grid grid-cols-2 sm:grid-cols-5 border border-[var(--cf-border)] rounded-xl bg-[var(--cf-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cf-border)] text-[11px] overflow-hidden">
                                    <div className="p-2.5">
                                      <div className="text-[10px] uppercase text-[var(--cf-text-muted)]">Exact Views</div>
                                      <div className="font-mono-code font-bold text-sm text-[var(--cf-text)] mt-0.5">
                                        {post.views.toLocaleString()}
                                      </div>
                                    </div>
                                    <div className="p-2.5">
                                      <div className="text-[10px] uppercase text-[var(--cf-text-muted)]">Exact Likes</div>
                                      <div className="font-mono-code font-bold text-sm text-[var(--cf-text)] mt-0.5">
                                        {post.likes.toLocaleString()}
                                      </div>
                                    </div>
                                    <div className="p-2.5">
                                      <div className="text-[10px] uppercase text-[var(--cf-text-muted)]">Comments / Shares</div>
                                      <div className="font-mono-code font-bold text-sm text-[var(--cf-text)] mt-0.5">
                                        {post.comments.toLocaleString()} / {post.shares.toLocaleString()}
                                      </div>
                                    </div>
                                    <div className="p-2.5">
                                      <div className="text-[10px] uppercase text-[var(--cf-text-muted)]">Daily Velocity</div>
                                      <div className="font-mono-code font-bold text-sm text-[#2563eb] mt-0.5">
                                        {formatCompact(viewsPerDay)}/day
                                      </div>
                                    </div>
                                    <div className="p-2.5">
                                      <div className="text-[10px] uppercase text-[var(--cf-text-muted)]">Like-to-View</div>
                                      <div className="font-mono-code font-bold text-sm text-[var(--cf-success)] mt-0.5">
                                        {post.views > 0 ? `${((post.likes / post.views) * 100).toFixed(2)}%` : '0%'}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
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
