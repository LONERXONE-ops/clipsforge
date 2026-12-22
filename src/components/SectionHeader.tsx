import React from 'react';

interface PageHeaderProps {
  eyebrow: string;
  icon: React.FC<{ className?: string }>;
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Consistent, architectural top header for every primary workspace page.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  icon: Icon,
  title,
  subtitle,
  badge,
  actions,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[var(--cf-border)]">
    <div className="flex items-start gap-3.5 min-w-0">
      <span className="w-11 h-11 rounded-2xl bg-[#172554] border border-[#1d4ed8] text-white flex items-center justify-center shrink-0 mt-0.5">
        <Icon className="w-5 h-5" />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[10px] font-mono-code font-bold uppercase tracking-[0.14em] text-[#3b82f6]">
            {eyebrow}
          </span>
          {badge}
        </div>
        <h1 className="font-display text-2xl font-bold text-[var(--cf-text)] tracking-tight leading-tight mt-0.5">
          {title}
        </h1>
        <p className="text-xs text-[var(--cf-text-muted)] mt-1 leading-relaxed max-w-2xl">
          {subtitle}
        </p>
      </div>
    </div>

    {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);

interface PanelHeaderProps {
  icon?: React.FC<{ className?: string }>;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Clean framed header strip for internal workspace panels and cards.
 */
export const PanelHeader: React.FC<PanelHeaderProps> = ({
  icon: Icon,
  title,
  subtitle,
  badge,
  actions,
  className = '',
}) => (
  <div
    className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--cf-border)] bg-[var(--cf-surface-2)]/60 ${className}`}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {Icon && (
        <span className="w-7 h-7 rounded-lg bg-[#172554] border border-[#1d4ed8]/60 text-white flex items-center justify-center shrink-0">
          <Icon className="w-3.5 h-3.5" />
        </span>
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-display text-sm font-bold text-[var(--cf-text)] tracking-tight truncate">
            {title}
          </h2>
          {badge}
        </div>
        {subtitle && (
          <p className="text-[11px] text-[var(--cf-text-muted)] truncate mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>

    {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
  </div>
);
