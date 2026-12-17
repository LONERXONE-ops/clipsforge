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

interface SchedulerCalendarProps {
  posts: ScheduledPost[];
  autoSlots: string[];
  onPublishNow: (id: string) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
}

export const SchedulerCalendar: React.FC<SchedulerCalendarProps> = ({
  posts,
  autoSlots,
  onPublishNow,
  onDeletePost,
}) => {
  const [platformFilter, setPlatformFilter] = useState<'all' | SocialPlatform>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return posts.filter((p) => platformFilter === 'all' || p.platform === platformFilter);
  }, [posts, platformFilter]);

  // Group by date for clean calendar view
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
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Scheduler & Content Calendar</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Postiz-style multi-platform publishing queue built directly into Cliforge.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'youtube', 'tiktok', 'x'] as const).map((pf) => (
            <button
              key={pf}
              onClick={() => setPlatformFilter(pf)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize border cursor-pointer transition-colors ${
                platformFilter === pf
                  ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)] text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white'
              }`}
            >
              {pf === 'all' ? 'All Platforms' : pf}
            </button>
          ))}
        </div>
      </div>

      {/* Auto-Slot Peak Hours Strip */}
      <div className="vixen-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-zinc-300">
          <Clock className="w-4 h-4 text-[var(--vx-accent)]" />
          <span className="font-semibold text-white">Daily Auto-Schedule Peak Slots:</span>
          <div className="flex flex-wrap gap-1.5">
            {autoSlots.map((slot) => (
              <span
                key={slot}
                className="font-mono-code text-[11px] px-2.5 py-0.5 rounded-lg bg-[var(--vx-accent-soft)] border border-[var(--vx-accent)]/30 text-white"
              >
                {slot}
              </span>
            ))}
          </div>
        </div>
        <span className="text-[11px] text-zinc-500">Editable in Engine & Settings</span>
      </div>

      {/* Calendar Groups */}
      {grouped.length === 0 ? (
        <div className="vixen-card rounded-2xl p-12 text-center">
          <CalendarClock className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-white">Your Publishing Queue is Empty</h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-md mx-auto">
            Render a viral clip in Clip Studio and click <strong>Schedule / Publish</strong> (or turn on Autopilot) to fill your calendar automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([dayLabel, dayPosts]) => (
            <div key={dayLabel} className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <span className="w-2 h-2 rounded-full bg-[var(--vx-accent)]" />
                {dayLabel}
                <span className="text-zinc-600 font-mono-code">({dayPosts.length})</span>
              </div>

              <div className="space-y-2.5">
                {dayPosts.map((post) => (
                  <div
                    key={post.id}
                    className="vixen-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <span
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${platformBadgeClass(post.platform)}`}
                      >
                        <PlatformIcon platform={post.platform} className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-white truncate">{post.title}</h3>
                          <span className="text-[10px] font-mono-code text-zinc-400">
                            {post.accountHandle || post.platform}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 mt-1">
                          <span className="font-mono-code">
                            {new Date(post.scheduledFor).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span className="text-cyan-300/80 font-mono-code truncate max-w-xs">
                            {post.hashtags}
                          </span>
                        </div>
                        {post.errorMessage && (
                          <p className="text-[11px] text-red-400 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {post.errorMessage}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] px-2.5 py-1 rounded-lg font-medium flex items-center gap-1.5 capitalize ${
                          post.status === 'published'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : post.status === 'draft_inbox'
                              ? 'bg-amber-500/15 text-amber-300'
                              : post.status === 'failed'
                                ? 'bg-red-500/15 text-red-400'
                                : post.status === 'publishing'
                                  ? 'bg-fuchsia-500/20 text-fuchsia-300'
                                  : 'bg-white/[0.06] text-zinc-300'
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
                          className="vixen-btn-primary px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {post.status === 'failed' ? 'Retry' : 'Publish Now'}
                        </button>
                      )}

                      {post.externalPostUrl && (
                        <button
                          onClick={() => void window.cliforge.shell.openExternal(post.externalPostUrl!)}
                          className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 cursor-pointer"
                          title="Open live post"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        onClick={() => void onDeletePost(post.id)}
                        className="p-1.5 rounded-lg hover:bg-red-500/20 text-zinc-500 hover:text-red-400 cursor-pointer"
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
