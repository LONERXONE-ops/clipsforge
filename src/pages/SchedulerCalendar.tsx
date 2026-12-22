import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderOpen,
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
  onPublishNow: (id: string) => Promise<void>;
  onMarkPublished: (id: string) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onOpenStudio: () => void;
}

export const SchedulerCalendar: React.FC<SchedulerCalendarProps> = ({
  posts,
  autoSlots,
  onPublishNow,
  onMarkPublished,
  onDeletePost,
  onOpenStudio,
}) => {
  const [platformFilter, setPlatformFilter] = useState<'all' | SocialPlatform>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return posts.filter((p) => platformFilter === 'all' || p.platform === platformFilter);
  }, [posts, platformFilter]);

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
        eyebrow="Distribution Queue"
        icon={CalendarClock}
        title="Scheduler & Publishing Queue"
        subtitle="Manage scheduled upload slots, trigger instant publishing, and track Studio upload handoffs across YouTube Shorts, TikTok, and X."
        badge={<StatusBadge label={`${posts.length} Total`} tone={posts.length > 0 ? 'royal' : 'neutral'} />}
        actions={
          <div className="cf-seg-track">
            {(['all', 'youtube', 'tiktok', 'x'] as const).map((pf) => (
              <button
                key={pf}
                type="button"
                onClick={() => setPlatformFilter(pf)}
                className={
                  platformFilter === pf
                    ? 'cf-seg-item-active h-7 px-3.5 text-xs capitalize'
                    : 'cf-seg-item h-7 px-3.5 text-xs capitalize'
                }
              >
                {pf === 'all' ? 'All' : pf}
              </button>
            ))}
          </div>
        }
      />

      {/* Peak Time Slots Bar */}
      <div className="cf-card rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-xs font-bold text-[var(--cf-text)]">
            <Clock className="w-4 h-4 text-[#2563eb] shrink-0" />
            <span>Daily Peak Auto-Slots</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {autoSlots.map((slot) => (
              <span
                key={slot}
                className="font-mono-code text-xs font-bold px-2.5 py-1 rounded bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text)]"
              >
                {slot}
              </span>
            ))}
          </div>
        </div>
        <span className="text-[11px] text-[var(--cf-text-muted)]">
          Customize in <strong>Settings → Automation & Storage</strong>
        </span>
      </div>

      {grouped.length === 0 ? (
        <EmptyPlaceholder
          icon={CalendarClock}
          title="No posts in your publishing queue"
          description="Render a viral clip in Clip Studio and click Publish Now or Schedule — or enable Autopilot so new clips queue automatically."
          steps={[
            { title: 'Render Clip', detail: 'Export your 9:16 MP4 inside Clip Studio.' },
            { title: 'Pick Accounts', detail: 'Target YouTube Shorts, TikTok, or X.' },
            { title: 'Publish or Queue', detail: 'Publish immediately or queue for peak daily slots.' },
          ]}
          primaryLabel="Open Clip Studio"
          onPrimary={onOpenStudio}
        />
      ) : (
        <div className="space-y-5">
          {grouped.map(([dayLabel, dayPosts]) => (
            <div key={dayLabel} className="cf-card rounded-lg overflow-hidden">
              <PanelHeader
                icon={CalendarClock}
                title={dayLabel}
                badge={<StatusBadge label={`${dayPosts.length} ${dayPosts.length === 1 ? 'post' : 'posts'}`} tone="neutral" />}
              />

              <div className="divide-y divide-[var(--cf-border)]">
                {dayPosts.map((post) => {
                  const awaitingStudio = post.status === 'awaiting_upload';
                  const inDraftInbox = post.status === 'draft_inbox';
                  const statusLabel = awaitingStudio
                    ? 'Awaiting Studio Upload'
                    : inDraftInbox
                      ? 'In TikTok Drafts'
                      : post.status === 'published'
                        ? 'Published'
                        : post.status === 'publishing'
                          ? 'Publishing...'
                          : post.status;

                  return (
                    <div key={post.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          {post.clipThumbnailPath ? (
                            <div className="relative w-12 h-16 rounded-md overflow-hidden bg-black border border-[var(--cf-border-strong)] shrink-0">
                              <img
                                src={`cliforge-media://local?path=${encodeURIComponent(post.clipThumbnailPath)}`}
                                alt={post.title}
                                className="w-full h-full object-cover"
                              />
                              <span className={`absolute bottom-1 right-1 w-4 h-4 rounded border flex items-center justify-center ${platformBadgeClass(post.platform)}`}>
                                <PlatformIcon platform={post.platform} className="w-2.5 h-2.5" />
                              </span>
                            </div>
                          ) : (
                            <span className={`w-9 h-9 rounded-md border flex items-center justify-center shrink-0 ${platformBadgeClass(post.platform)}`}>
                              <PlatformIcon platform={post.platform} className="w-4 h-4" />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{post.title}</h3>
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
                              <span className="font-mono-code truncate max-w-sm">{post.hashtags}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <StatusBadge
                            label={statusLabel}
                            tone={
                              post.status === 'published'
                                ? 'success'
                                : awaitingStudio
                                  ? 'warn'
                                  : inDraftInbox
                                    ? 'royal'
                                    : post.status === 'failed'
                                      ? 'danger'
                                      : post.status === 'publishing'
                                        ? 'royal'
                                        : 'neutral'
                            }
                            pulse={post.status === 'publishing'}
                          />

                          {(post.status === 'scheduled' || post.status === 'failed') && (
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
                              className="cf-btn-primary h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5 shrink-0" />
                              <span>{post.status === 'failed' ? 'Retry' : 'Publish Now'}</span>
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
                                className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                                title="Re-open Studio Upload & highlight MP4"
                              >
                                <Upload className="w-3.5 h-3.5 shrink-0" />
                                <span>Open Upload</span>
                              </button>
                              <button
                                onClick={() => void onMarkPublished(post.id)}
                                className="h-8 px-3 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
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
                                className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                                title="Open TikTok Drafts to finish publishing"
                              >
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                <span>Open TikTok</span>
                              </button>
                              <button
                                onClick={() => void onMarkPublished(post.id)}
                                className="h-8 px-3 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Mark Published</span>
                              </button>
                            </>
                          )}

                          {post.clipOutputPath && awaitingStudio && (
                            <button
                              onClick={() => void window.cliforge.shell.openPath(post.clipOutputPath!)}
                              className="cf-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
                              title="Reveal rendered MP4 file"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {post.externalPostUrl && post.status === 'published' && (
                            <button
                              onClick={() => void window.cliforge.shell.openExternal(post.externalPostUrl!)}
                              className="cf-btn-secondary h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                              title="Open published post"
                            >
                              <span>View Live</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            onClick={() => void onDeletePost(post.id)}
                            className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                            title="Delete queue item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {awaitingStudio && (
                        <div className="rounded-md bg-[var(--cf-surface-2)] border border-[var(--cf-border)] px-3.5 py-2.5 text-[11px] text-[var(--cf-text-muted)] leading-relaxed">
                          <strong className="text-[var(--cf-text)]">Not uploaded yet:</strong> Studio Sign-In opens your upload screen with the MP4 ready to drop. Click <strong>Open Upload</strong> to drop the file in Studio, then click <strong>Mark Published</strong> — or connect <strong>Free YouTube OAuth</strong> in Social Accounts for hands-free background uploads.
                        </div>
                      )}

                      {inDraftInbox && (
                        <div className="rounded-md bg-[var(--cf-surface-2)] border border-[var(--cf-border)] px-3.5 py-2.5 text-[11px] text-[var(--cf-text-muted)] leading-relaxed">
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
