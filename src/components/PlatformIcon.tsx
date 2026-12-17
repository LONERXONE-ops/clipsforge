import React from 'react';
import type { SocialPlatform, SourcePlatform } from '../types/cliforge';

interface Props {
  platform: SocialPlatform | SourcePlatform;
  className?: string;
}

export const PlatformIcon: React.FC<Props> = ({ platform, className = 'w-4 h-4' }) => {
  if (platform === 'youtube') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor">
        <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4L15.8 12l-6.2 3.6Z" />
      </svg>
    );
  }
  if (platform === 'tiktok') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
      </svg>
    );
  }
  if (platform === 'x') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  if (platform === 'twitch') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor">
        <path d="M11.57 4.71h1.72v5.14h-1.72zm4.72 0H18v5.14h-1.71zM6 0L1.71 4.29v15.42h5.15V24l4.28-4.29h3.43L22.29 12V0zm14.57 11.14-3.43 3.43h-3.43l-3 3v-3H6.86V1.71h13.71z" />
      </svg>
    );
  }
  if (platform === 'postiz') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor">
        <path d="M5 3h9.5a5.5 5.5 0 0 1 0 11H9v7H5V3Zm4 4v3h5.5a1.5 1.5 0 0 0 0-3H9Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <polygon points="10,9 15,12 10,15" fill="currentColor" stroke="none" />
    </svg>
  );
};

export function platformBadgeClass(platform: SocialPlatform | SourcePlatform): string {
  switch (platform) {
    case 'youtube':
      return 'bg-red-500/15 text-red-400 border-red-500/30';
    case 'tiktok':
      return 'bg-cyan-400/15 text-cyan-300 border-cyan-400/30';
    case 'x':
      return 'bg-zinc-200/10 text-zinc-100 border-zinc-400/30';
    case 'twitch':
      return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
    case 'postiz':
      return 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30';
    default:
      return 'bg-white/10 text-zinc-300 border-white/15';
  }
}

export function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
