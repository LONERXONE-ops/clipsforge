import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Clock,
  ExternalLink,
  Send,
  Trash2,
} from 'lucide-react';
import type { ScheduledPost, SocialPlatform } from '../types/cliforge';
import { PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { EmptyPlaceholder } from '../components/FeedbackUI';
import { StatusBadge } from '../components/SelectDropdown';

interface SchedulerCalendarProps {
  posts: ScheduledPost[];
  autoSlots: string[];
  onPublishNow: (id: string) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onOpenStudio: () => void;
}

export const SchedulerCalendar: React.FC<SchedulerCalendarProps> = ({
  posts,
  autoSlots,
  onPublishNow,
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Scheduler & Queue</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-1">
            Automated publishing calendar across YouTube Shorts, TikTok, and X.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'youtube', 'tiktok', 'x'] as const).map((pf) => (
            <button
              key={pf}
              onClick={() => setPlatformFilter(pf)}
              className={`h-9 px-4 rounded-xl text-xs font-semibold capitalize border cursor-pointer transition-colors ${
                platformFilter === pf
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : 'cf-btn-secondary'
              }`}
            >
              {pf === 'all' ? 'All Platforms' : pf}
            </button>
          ))}
        </div>
      </div>

      {/* Peak Time Slots Strip */}
      <div className="cf-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="w-8 h-8 rounded-lg bg-[#172554] text-white flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </span>
          <span className="font-bold text-[var(--cf-text)]">Daily Peak Auto-Slots:</span>
          <div className="flex flex-wrap gap-2">
            {autoSlots.map((slot) => (
              <span
                key={slot}
                className="font-mono-code text-xs font-semibold px-3 py-1 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text)]"
              >
                {slot}
              </span>
            ))}
          </div>
        </div>
        <span className="text-xs text-[var(--cf-text-muted)]">Edit slots in Settings → Automation</span>
      </div>

      {grouped.length === 0 ? (
        <EmptyPlaceholder
          icon={CalendarClock}
          title="No posts in your publishing queue"
          description="Render a viral clip in Clip Studio and schedule it to your connected accounts — or enable Autopilot so new clips queue automatically."
          steps={[
            { title: 'Render Clip', detail: 'Export your 9:16 MP4 inside Clip Studio.' },
            { title: 'Pick Accounts', detail: 'Target YouTube Shorts, TikTok, or X.' },
            { title: 'Auto-Publish', detail: 'Cliforge publishes automatically at peak slots.' },
          ]}
          primaryLabel="Open Clip Studio"
          onPrimary={onOpenStudio}
        />
      ) : (
        <div className="space-y-6">
          {grouped.map(([dayLabel, dayPosts]) => (
            <div key={dayLabel} className="space-y-3">
              <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-wider text-[var(--cf-text-muted)]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1d4ed8]" />
                <span>{dayLabel}</span>
                <span className="font-mono-code">({dayPosts.length})</span>
              </div>

              <div className="space-y-3">
                {dayPosts.map((post) => (
                  <div
                    key={post.id}
                    className="cf-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(post.platform)}`}>
                        <PlatformIcon platform={post.platform} className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2.5">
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
                        {post.errorMessage && (
                          <p className="text-xs text-[#ef4444] mt-1.5 flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{post.errorMessage}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <StatusBadge
                        label={post.status.replace('_', ' ')}
                        tone={
                          post.status === 'published'
                            ? 'success'
                            : post.status === 'draft_inbox'
                              ? 'warn'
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

                      {post.externalPostUrl && (
                        <button
                          onClick={() => void window.cliforge.shell.openExternal(post.externalPostUrl!)}
                          className="cf-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
                          title="Open post"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        onClick={() => void onDeletePost(post.id)}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
