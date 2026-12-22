import React, { useMemo, useState } from 'react';
import { Check, Copy, Hash, Plus, Sparkles, X } from 'lucide-react';

interface HashtagEditorProps {
  value: string;
  clipTitle: string;
  sourceTitle?: string;
  onChange: (nextValue: string) => void;
}

const CORE_SUGGESTIONS = [
  '#shorts',
  '#viral',
  '#fyp',
  '#clips',
  '#trending',
  '#reactions',
  '#podcast',
  '#gaming',
  '#mustwatch',
  '#streamer',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'this', 'that', 'from', 'into', 'your', 'about',
  'what', 'when', 'where', 'have', 'been', 'will', 'just', 'they', 'them', 'their',
  'shows', 'show', 'video', 'real', 'life', 'part', 'full', 'live', 'best', 'most',
  'wait', 'till', 'nobody', 'expected', 'moment', 'viral', 'shorts', 'clips', 'watch',
  'peak', 'reaction', 'highlight', 'wildest',
]);

function normalizeTag(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#+/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
  if (cleaned.length < 2 || cleaned.length > 28) return null;
  return `#${cleaned}`;
}

export const HashtagEditor: React.FC<HashtagEditorProps> = ({
  value,
  clipTitle,
  sourceTitle,
  onChange,
}) => {
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);

  const tags = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const part of (value || '').split(/[\s,]+/)) {
      const norm = normalizeTag(part);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        out.push(norm);
      }
    }
    return out;
  }, [value]);

  const suggestedTags = useMemo(() => {
    const activeSet = new Set(tags);
    const dynamic: string[] = [];
    const text = `${sourceTitle || ''} ${clipTitle || ''}`
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/);
    for (const w of text) {
      const lower = w.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (lower.length >= 3 && lower.length <= 18 && !STOP_WORDS.has(lower) && !/^\d+$/.test(lower)) {
        const tag = `#${lower}`;
        if (!activeSet.has(tag) && !dynamic.includes(tag)) dynamic.push(tag);
      }
    }
    const merged = [...dynamic.slice(0, 4), ...CORE_SUGGESTIONS];
    return merged.filter((t, idx) => !activeSet.has(t) && merged.indexOf(t) === idx).slice(0, 8);
  }, [tags, clipTitle, sourceTitle]);

  const commitTags = (nextList: string[]) => {
    onChange(nextList.join(' '));
  };

  const addTag = (raw: string) => {
    const norm = normalizeTag(raw);
    if (!norm) return;
    if (!tags.includes(norm)) {
      commitTags([...tags, norm]);
    }
    setDraft('');
  };

  const removeTag = (tagToRemove: string) => {
    commitTags(tags.filter((t) => t !== tagToRemove));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === ',') {
      e.preventDefault();
      if (draft.trim()) addTag(draft);
    } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Hash className="w-3.5 h-3.5 text-[#3b82f6]" />
          <span className="text-xs font-bold text-[var(--cf-text)]">Hashtags</span>
          <span
            className={`text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full border ${
              tags.length >= 3 && tags.length <= 8
                ? 'bg-[#061d11] text-[#4ade80] border-[#16a34a]/50'
                : 'bg-[var(--cf-surface-2)] text-[var(--cf-text-muted)] border-[var(--cf-border)]'
            }`}
          >
            {tags.length} {tags.length === 1 ? 'tag' : 'tags'} {tags.length >= 3 && tags.length <= 8 ? '• Optimal' : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {tags.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(tags.join(' '));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                }}
                className="cf-bubble h-7 px-2.5 text-[10px]"
              >
                {copied ? <Check className="w-3 h-3 text-[#22c55e]" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => commitTags([])}
                className="cf-bubble h-7 px-2.5 text-[10px]"
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {/* Interactive Bubble Tag Input Box */}
      <div className="rounded-xl bg-[var(--cf-input-bg)] border border-[var(--cf-border)] focus-within:border-[#1d4ed8] p-2.5 flex flex-wrap items-center gap-1.5 min-h-[46px] transition-colors">
        {tags.map((tag) => (
          <span
            key={tag}
            className="animate-cf-pop inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-[#172554] border border-[#1d4ed8] text-white font-mono-code text-[11px] font-semibold"
          >
            <span>{tag}</span>
            <button
              type="button"
              onClick={() => removeTag(tag)}
              className="w-4 h-4 rounded-full hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
              aria-label={`Remove ${tag}`}
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        ))}

        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) addTag(draft);
          }}
          placeholder={tags.length === 0 ? 'Type a hashtag and press Enter...' : 'Add tag...'}
          className="flex-1 min-w-[120px] bg-transparent border-none outline-none text-xs font-mono-code text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)] px-1.5 py-0.5"
        />
      </div>

      {/* Suggested Quick-Add Hashtag Bubbles */}
      {suggestedTags.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-mono-code uppercase tracking-wider text-[var(--cf-text-muted)]">
            <Sparkles className="w-3 h-3 text-[#3b82f6]" />
            <span>Quick-Add Topic & Viral Bubbles</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {suggestedTags.map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => addTag(sug)}
                className="cf-bubble h-7 px-2.5 text-[11px] font-mono-code"
              >
                <Plus className="w-3 h-3 text-[#3b82f6]" />
                <span>{sug}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
