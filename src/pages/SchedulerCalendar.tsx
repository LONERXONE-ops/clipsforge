import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderOpen,
  Lock,
  RefreshCw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ScheduledPost, SocialPlatform } from '../types/cliforge';
import { PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { EmptyPlaceholder, StructuredErrorBox } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { StatusBadge } from '../components/SelectDropdown';

interface SchedulerCalendarProps {
  posts: ScheduledPost[];
  autoSlots: string[];
  syncing: boolean;
  onPublishNow: (id: string) => Promise<void>;
  onMarkPublished: (id: string) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onVerifyWithAccounts: () => Promise<void>;
  onClearFailedPosts: () => Promise<void>;
  onOpenStudio: () => void;
}

type StatusTab = 'all' | 'queued' | 'live' | 'attention';

export const SchedulerCalendar: React.FC<SchedulerCalendarProps> = ({
  posts,
  autoSlots,
  syncing,
  onPublishNow,
  onMarkPublished,
  onDeletePost,
  onVerifyWithAccounts,
  onClearFailedPosts,
  onOpenStudio,
}) => {
  const [platformFilter, setPlatformFilter] = useState<'all' | SocialPlatform>('all');
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const counts = useMemo(() => {
    const queued = posts.filter(
      (p) => p.status === 'scheduled' || p.status === 'publishing' || p.status === 'awaiting_upload' || p.status === 'draft_inbox',
    ).length;
    const live = posts.filter((p) => p.status === 'published').length;
    const attention = posts.filter((p) => p.status === 'failed' || p.status === 'not_found').length;
    return { all: posts.length, queued, live, attention };
  }, [posts]);

  const filtered = useMemo(() => {
    return posts.filter((p) => {
      if (platformFilter !== 'all' && p.platform !== platformFilter) return false;
      if (statusTab === 'queued') {
        return p.status === 'scheduled' || p.status === 'publishing' || p.status === 'awaiting_upload' || p.status === 'draft_inbox';
      }
      if (statusTab === 'live') return p.status === 'published';
      if (statusTab === 'attention') return p.status === 'failed' || p.status === 'not_found';
      return true;
    });
  }, [posts, platformFilter, statusTab]);

  const grouped = useMemo(() => {
    const map = new Map<string, ScheduledPost[]>();
    for (const p of filtered) {
      const day = new Date(p.scheduledFor).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const list = map.get(day) ?? [];
      list.push(p);
      map.set(day, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap">
      <PageHeader
        eyebrow="Distribution & Live Verification"
        icon={CalendarClock}
        title="Scheduler & Publishing History"
        subtitle="Queue daily auto-slots, publish immediately, and verify every published record factually against your live social channels."
        badge={<StatusBadge label={`${counts.live} Live • ${counts.queued} Queued`} tone={counts.live > 0 ? 'success' : 'neutral'} />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {counts.attention > 0 && (
              <button
                type="button"
                disabled={clearing}
                onClick={async () => {
                  setClearing(true);
                  try {
                    await onClearFailedPosts();
                  } finally {
                    setClearing(false);
                  }
                }}
                className="cf-btn-secondary h-9 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                title="Remove failed and not-found entries from history"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#ef4444]" />
                <span>Clear Unverified ({counts.attention})</span>
              </button>
            )}
            <button
              type="button"
              disabled={syncing}
              onClick={() => void onVerifyWithAccounts()}
              className="cf-btn-contrast h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              title="Reconcile publishing history directly against live YouTube, TikTok & X uploads"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Verifying...' : 'Verify with Live Accounts'}</span>
            </button>
          </div>
        }
      />

      {/* Unified Queue Controls & Daily Auto-Slots Card */}
      <div className="cf-card rounded-2xl overflow-hidden">
        <PanelHeader
          icon={Clock}
          title="Publishing Filter & Daily Peak Auto-Slots"
          subtitle="Filter by status or platform • Customize auto-slots in Settings → Automation & Storage"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {autoSlots.map((slot) => (
                <span
                  key={slot}
                  className="font-mono-code text-[11px] font-bold px-3 py-1 rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text)]"
                >
                  {slot}
                </span>
              ))}
            </div>
          }
        />
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="cf-seg-track">
            {(
              [
                ['all', `All (${counts.all})`],
                ['queued', `Queued (${counts.queued})`],
                ['live', `Published (${counts.live})`],
                ['attention', `Needs Attention (${counts.attention})`],
              ] as Array<[StatusTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStatusTab(id)}
                className={statusTab === id ? 'cf-seg-item-active h-7 px-3 text-xs' : 'cf-seg-item h-7 px-3 text-xs'}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="cf-seg-track">
            {(['all', 'youtube', 'tiktok', 'x'] as const).map((pf) => (
              <button
                key={pf}
                type="button"
                onClick={() => setPlatformFilter(pf)}
                className={
                  platformFilter === pf
                    ? 'cf-seg-item-active h-7 px-3 text-xs capitalize'
                    : 'cf-seg-item h-7 px-3 text-xs capitalize'
                }
              >
                {pf === 'all' ? 'All Platforms' : pf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Warning banner when unverified/not_found posts were caught by live sync */}
      {counts.attention > 0 && statusTab !== 'live' && (
        <div className="rounded-2xl border border-[#78350f] bg-[#1c1408] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0" />
            <span className="text-[#fde68a]">
              <strong>{counts.attention} history {counts.attention === 1 ? 'record was' : 'records were'}</strong> flagged as failed or not found on your live channel. You can retry uploading them or click <strong>Clear Unverified</strong> to keep history 100% factual.
            </span>
          </div>
        </div>
      )}

      {grouped.length === 0 ? (
        <EmptyPlaceholder
          icon={CalendarClock}
          title={posts.length === 0 ? 'No posts in your publishing queue' : 'No posts match this filter'}
          description={
            posts.length === 0
              ? 'Render a viral clip in Clip Studio and click Publish Now or Schedule — or enable Autopilot so new clips queue automatically.'
              : 'Switch the status or platform filter above to view your other queued or published clips.'
          }
          steps={
            posts.length === 0
              ? [
                  { title: 'Render Clip', detail: 'Export your 9:16 MP4 inside Clip Studio.' },
                  { title: 'Pick Accounts', detail: 'Target YouTube Shorts, TikTok, or X.' },
                  { title: 'Publish & Verify', detail: 'Publish live and auto-verify status directly against your channel.' },
                ]
              : undefined
          }
          primaryLabel={posts.length === 0 ? 'Open Clip Studio' : 'Show All Posts'}
          onPrimary={
            posts.length === 0
              ? onOpenStudio
              : () => {
                  setStatusTab('all');
                  setPlatformFilter('all');
                }
          }
        />
      ) : (
        <div className="space-y-5">
          {grouped.map(([dayLabel, dayPosts]) => (
            <div key={dayLabel} className="cf-card rounded-2xl overflow-hidden">
              <PanelHeader
                icon={CalendarClock}
                title={dayLabel}
                badge={<StatusBadge label={`${dayPosts.length} ${dayPosts.length === 1 ? 'post' : 'posts'}`} tone="neutral" />}
              />

              <div className="divide-y divide-[var(--cf-border)]">
                {dayPosts.map((post) => {
                  const awaitingStudio = post.status === 'awaiting_upload';
                  const inDraftInbox = post.status === 'draft_inbox';
                  const isNotFound = post.status === 'not_found';
                  const isPublished = post.status === 'published';
                  const isPrivateLive = isPublished && post.privacyLevel === 'PRIVATE';

                  const statusLabel = awaitingStudio
                    ? 'Awaiting Studio Upload'
                    : inDraftInbox
                      ? 'In TikTok Drafts'
                      : isNotFound
                        ? 'Not Found on Channel'
                        : isPublished
                          ? post.verifiedOnPlatform
                            ? isPrivateLive
                              ? 'Verified (Private)'
                              : 'Verified Live'
                            : 'Published (Unchecked)'
                          : post.status === 'publishing'
                            ? 'Publishing...'
                            : post.status;

                  return (
                    <div key={post.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          {post.clipThumbnailPath ? (
                            <div className="relative w-12 h-16 rounded-xl overflow-hidden bg-black border border-[var(--cf-border-strong)] shrink-0">
                              <img
                                src={`cliforge-media://local?path=${encodeURIComponent(post.clipThumbnailPath)}`}
                                alt={post.title}
                                className="w-full h-full object-cover"
                              />
                              <span className={`absolute bottom-1 right-1 w-4 h-4 rounded-md border flex items-center justify-center ${platformBadgeClass(post.platform)}`}>
                                <PlatformIcon platform={post.platform} className="w-2.5 h-2.5" />
                              </span>
                            </div>
                          ) : (
                            <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(post.platform)}`}>
                              <PlatformIcon platform={post.platform} className="w-5 h-5" />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{post.title}</h3>
                              {isPublished && post.verifiedOnPlatform && (
                                <span title={post.verificationNote || 'Verified live on channel'}>
                                  {isPrivateLive ? (
                                    <Lock className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                                  ) : (
                                    <BadgeCheck className="w-4 h-4 text-[#22c55e] shrink-0" />
                                  )}
                                </span>
                              )}
                              <span className="text-xs font-mono-code text-[var(--cf-text-muted)] shrink-0">
                                {post.accountHandle || post.platform}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--cf-text-muted)] mt-1">
                              <span className="font-mono-code font-semibold text-[var(--cf-text-2)]">
                                {new Date(post.scheduledFor).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {post.verificationNote ? (
                                <span className="text-[11px] text-[var(--cf-text-2)] truncate max-w-md">
                                  {post.verificationNote}
                                </span>
                              ) : (
                                <span className="font-mono-code truncate max-w-sm">{post.hashtags}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <StatusBadge
                            label={statusLabel}
                            tone={
                              isPublished
                                ? isPrivateLive
                                  ? 'warn'
                                  : post.verifiedOnPlatform
                                    ? 'success'
                                    : 'neutral'
                                : awaitingStudio
                                  ? 'warn'
                                  : inDraftInbox
                                    ? 'royal'
                                    : post.status === 'failed' || isNotFound
                                      ? 'danger'
                                      : post.status === 'publishing'
                                        ? 'royal'
                                        : 'neutral'
                            }
                            pulse={post.status === 'publishing'}
                          />

                          {(post.status === 'scheduled' || post.status === 'failed' || isNotFound) && (
                            <button
                              disabled={busyId === post.id}
                              onClick={async () => {
                                setBusyId(post.id);
                                try {
                                  await onPublishNow(post.id);
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="cf-btn-primary h-8 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5 shrink-0" />
                              <span>{post.status === 'failed' || isNotFound ? 'Retry Upload' : 'Publish Now'}</span>
                            </button>
                          )}

                          {awaitingStudio && (
                            <>
                              <button
                                disabled={busyId === post.id}
                                onClick={async () => {
                                  setBusyId(post.id);
                                  try {
                                    await onPublishNow(post.id);
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                                title="Re-open Studio Upload & highlight MP4"
                              >
                                <Upload className="w-3.5 h-3.5 shrink-0" />
                                <span>Open Upload</span>
                              </button>
                              <button
                                onClick={() => void onMarkPublished(post.id)}
                                className="h-8 px-3 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Mark Published</span>
                              </button>
                            </>
                          )}

                          {inDraftInbox && (
                            <>
                              <button
                                onClick={() =>
                                  void window.cliforge.shell.openExternal(post.externalPostUrl || 'https://www.tiktok.com')
                                }
                                className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                                title="Open TikTok Drafts to finish publishing"
                              >
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                <span>Open TikTok</span>
                              </button>
                              <button
                                onClick={() => void onMarkPublished(post.id)}
                                className="h-8 px-3 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Mark Published</span>
                              </button>
                            </>
                          )}

                          {post.clipOutputPath && awaitingStudio && (
                            <button
                              onClick={() => void window.cliforge.shell.openPath(post.clipOutputPath!)}
                              className="cf-btn-secondary h-8 w-8 rounded-xl flex items-center justify-center cursor-pointer"
                              title="Reveal rendered MP4 file"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {post.externalPostUrl && isPublished && (
                            <button
                              onClick={() => void window.cliforge.shell.openExternal(post.externalPostUrl!)}
                              className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                              title="Open live video"
                            >
                              <span>View Live</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            onClick={() => void onDeletePost(post.id)}
                            className="h-8 w-8 rounded-xl flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                            title="Remove from history"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {awaitingStudio && (
                        <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] px-3.5 py-2.5 text-[11px] text-[var(--cf-text-muted)] leading-relaxed">
                          <strong className="text-[var(--cf-text)]">Not uploaded yet:</strong> Studio Sign-In opens your upload screen with the MP4 ready to drop. Click <strong>Open Upload</strong> to drop the file in Studio, then click <strong>Mark Published</strong> — or connect <strong>Free YouTube OAuth</strong> in Social Accounts for hands-free background uploads.
                        </div>
                      )}

                      {inDraftInbox && (
                        <div className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] px-3.5 py-2.5 text-[11px] text-[var(--cf-text-muted)] leading-relaxed">
                          <strong className="text-[var(--cf-text)]">Uploaded to TikTok Drafts Inbox:</strong> Your rendered MP4 was already uploaded via TikTok API. Open TikTok notifications/drafts to finish posting, then click <strong>Mark Published</strong>.
                        </div>
                      )}

                      {post.errorMessage && <StructuredErrorBox rawError={post.errorMessage} />}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
