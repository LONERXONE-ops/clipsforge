import React, { useState } from 'react';
import type { SocialAccount } from '../types/cliforge';
import { PlatformIcon, platformBadgeClass } from './PlatformIcon';

interface AccountAvatarProps {
  account: Pick<SocialAccount, 'platform' | 'displayName' | 'handle' | 'avatarUrl'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  xs: { box: 'w-5 h-5 rounded-md', icon: 'w-3 h-3', badge: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5', badgeIcon: 'w-1.5 h-1.5' },
  sm: { box: 'w-8 h-8 rounded-lg', icon: 'w-4 h-4', badge: 'w-3.5 h-3.5 -bottom-1 -right-1', badgeIcon: 'w-2 h-2' },
  md: { box: 'w-10 h-10 rounded-xl', icon: 'w-5 h-5', badge: 'w-4 h-4 -bottom-1 -right-1', badgeIcon: 'w-2.5 h-2.5' },
  lg: { box: 'w-12 h-12 rounded-xl', icon: 'w-5 h-5', badge: 'w-5 h-5 -bottom-1 -right-1', badgeIcon: 'w-3 h-3' },
};

/**
 * Renders the real social channel profile picture (e.g. YouTube channel PFP) with a crisp
 * corner platform badge, falling back cleanly to the solid platform icon when no PFP exists.
 */
export const AccountAvatar: React.FC<AccountAvatarProps> = ({ account, size = 'md' }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const cfg = SIZE_MAP[size];
  const hasAvatar = Boolean(account.avatarUrl && failedUrl !== account.avatarUrl);

  if (!hasAvatar) {
    return (
      <span
        className={`${cfg.box} border flex items-center justify-center shrink-0 ${platformBadgeClass(account.platform)}`}
        title={account.displayName}
      >
        <PlatformIcon platform={account.platform} className={cfg.icon} />
      </span>
    );
  }

  return (
    <span className={`relative inline-flex shrink-0 ${cfg.box}`}>
      <img
        src={account.avatarUrl}
        alt={account.displayName}
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(account.avatarUrl)}
        className={`${cfg.box} object-cover border border-[var(--cf-border-strong)] bg-black`}
      />
      <span
        className={`absolute ${cfg.badge} rounded-md border flex items-center justify-center ${platformBadgeClass(account.platform)}`}
        title={account.platform.toUpperCase()}
      >
        <PlatformIcon platform={account.platform} className={cfg.badgeIcon} />
      </span>
    </span>
  );
};

export interface AccountConnectionSummary {
  badgeLabel: string;
  capabilityText: string;
  tone: 'success' | 'royal' | 'warn' | 'neutral';
  isVerified: boolean;
  platformName: string;
}

export function getAccountConnectionSummary(acc: SocialAccount): AccountConnectionSummary {
  const platformName =
    acc.platform === 'youtube'
      ? 'YouTube'
      : acc.platform === 'tiktok'
        ? 'TikTok'
        : acc.platform === 'x'
          ? 'X (Twitter)'
          : 'Postiz';

  const profileVerified = Boolean(acc.metadata?.profileVerified);
  const studioSignedIn = Boolean(acc.metadata?.studioSignedIn);

  if (acc.connectionType === 'oauth_direct') {
    if (acc.status === 'expired' || acc.status === 'error') {
      return {
        badgeLabel: 'Session Expired',
        capabilityText: 'Sign-in expired — click Reconnect below (saved keys reused)',
        tone: 'warn',
        isVerified: true,
        platformName,
      };
    }
    return {
      badgeLabel: 'OAuth Connected',
      capabilityText: 'Auto-upload & live API analytics enabled',
      tone: 'success',
      isVerified: true,
      platformName,
    };
  }

  if (acc.connectionType === 'postiz_bridge') {
    if (acc.status === 'expired' || acc.status === 'error') {
      return {
        badgeLabel: 'Postiz Reconnect Needed',
        capabilityText: 'Update your Postiz API key in Accounts to resume posting',
        tone: 'warn',
        isVerified: true,
        platformName,
      };
    }
    return {
      badgeLabel: 'Postiz Connected',
      capabilityText: 'Auto-scheduled posting via Postiz Bridge',
      tone: 'royal',
      isVerified: true,
      platformName,
    };
  }

  if (acc.connectionType === 'studio_session') {
    if (studioSignedIn) {
      return {
        badgeLabel: 'Studio Signed In',
        capabilityText: 'Verified login • Assisted upload & live stats',
        tone: 'success',
        isVerified: true,
        platformName,
      };
    }
    if (profileVerified) {
      return {
        badgeLabel: 'Channel Linked • Studio',
        capabilityText: 'Channel verified • Open Studio to sign in',
        tone: 'royal',
        isVerified: true,
        platformName,
      };
    }
    return {
      badgeLabel: 'Studio Pending Sign-In',
      capabilityText: 'Click Open Studio to finish signing into your account',
      tone: 'warn',
      isVerified: false,
      platformName,
    };
  }

  // public_channel
  if (profileVerified) {
    return {
      badgeLabel: 'Channel Verified',
      capabilityText: 'Live public analytics • Assisted Studio upload',
      tone: 'success',
      isVerified: true,
      platformName,
    };
  }

  return {
    badgeLabel: 'Handle Linked',
    capabilityText: 'Public channel tracking • Click Refresh to sync',
    tone: 'royal',
    isVerified: false,
    platformName,
  };
}

export function formatRelativeSyncTime(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Synced just now';
  if (mins < 60) return `Synced ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Synced ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `Synced ${days}d ago`;
}
