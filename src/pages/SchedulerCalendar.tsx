import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Send,
  Trash2,
} from 'lucide-react';
import type { ScheduledPost, SocialPlatform } from '../types/cliforge';
import { PlatformIcon, platformBadgeClass } from '../components/PlatformIcon';
import { EmptyPlaceholder } from '../components/FeedbackUI';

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
    <div className="animate-cf-page flex flex-col cf-section-gap pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Scheduler & Queue</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
            Automated publishing calendar across YouTube Shorts, TikTok, and X.
          </p>
        </div>

        {/* Solid Pill Filter Chips (Learnify / Voxie Style) */}
        <div className="flex items-center gap-1.5">
          {(['all', 'youtube', 'tiktok', 'x'] as const).map((pf) => (
            <button
              key={pf}
              onClick={() => setPlatformFilter(pf)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize border cursor-pointer transition-colors ${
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

      {/* Peak Time Slots Bar */}
      <div className="cf-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <Clock className="w-4 h-4 text-[#2563eb]" />
          <span className="font-bold text-[var(--cf-text)]">Daily Auto-Schedule Slots:</span>
          <div className="flex flex-wrap gap-1.5">
            {autoSlots.map((slot) => (
              <span
                key={slot}
                className="font-mono-code text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-[#172554] text-white"
              >
                {slot}
              </span>
            ))}
          </div>
        </div>
        <span className="text-[11px] text-[var(--cf-text-muted)]">Configurable in Settings</span>
      </div>

      {grouped.length === 0 ? (
        <EmptyPlaceholder
          icon={CalendarClock}
          title="No posts in your publishing queue"
          description="Render a viral clip in Clip Studio and click Schedule / Publish — or turn on Autopilot so new clips queue automatically."
          primaryLabel="Open Clip Studio"
          onPrimary={onOpenStudio}
        />
      ) : (
        <div className="space-y-5">
          {grouped.map(([dayLabel, dayPosts]) => (
            <div key={dayLabel} className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--cf-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#1d4ed8]" />
                {dayLabel}
                <span className="font-mono-code">({dayPosts.length})</span>
              </div>

              <div className="space-y-2.5">
                {dayPosts.map((post) => (
                  <div
                    key={post.id}
                    className="cf-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(post.platform)}`}>
                        <PlatformIcon platform={post.platform} className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-[var(--cf-text)] truncate">{post.title}</h3>
                          <span className="text-[11px] font-mono-code text-[var(--cf-text-muted)]">
                            {post.accountHandle || post.platform}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--cf-text-muted)] mt-1">
                          <span className="font-mono-code font-semibold text-[var(--cf-text-2)]">
                            {new Date(post.scheduledFor).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span className="font-mono-code truncate max-w-xs">{post.hashtags}</span>
                        </div>
                        {post.errorMessage && (
                          <p className="text-[11px] text-[#ef4444] mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {post.errorMessage}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 capitalize ${
                          post.status === 'published'
                            ? 'bg-[#16a34a] text-white'
                            : post.status === 'draft_inbox'
                              ? 'bg-[#d97706] text-white'
                              : post.status === 'failed'
                                ? 'bg-[#dc2626] text-white'
                                : post.status === 'publishing'
                                  ? 'bg-[#1d4ed8] text-white'
                                  : 'bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]'
                        }`}
                      >
                        {post.status === 'published' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {post.status === 'publishing' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {post.status.replace('_', ' ')}
                      </span>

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
                          className="cf-btn-primary px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {post.status === 'failed' ? 'Retry' : 'Publish Now'}
                        </button>
                      )}

                      {post.externalPostUrl && (
                        <button
                          onClick={() => void window.cliforge.shell.openExternal(post.externalPostUrl!)}
                          className="cf-btn-secondary p-1.5 rounded-lg cursor-pointer"
                          title="Open post"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        onClick={() => void onDeletePost(post.id)}
                        className="p-1.5 rounded-lg text-[var(--cf-text-muted)] hover:bg-[#dc2626] hover:text-white cursor-pointer"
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
