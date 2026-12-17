import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  title: string;
  detail?: string;
  tone: 'info' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export const ToastStack: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-16 right-5 z-50 flex flex-col gap-2.5 w-[370px] max-w-[calc(100vw-2rem)]">
      {toasts.map((t) => {
        const stripe =
          t.tone === 'error'
            ? 'bg-[#dc2626]'
            : t.tone === 'success'
              ? 'bg-[#16a34a]'
              : 'bg-[#1d4ed8]';
        const Icon =
          t.tone === 'error' ? AlertCircle : t.tone === 'success' ? CheckCircle2 : Info;
        const iconColor =
          t.tone === 'error'
            ? 'text-[#ef4444]'
            : t.tone === 'success'
              ? 'text-[#22c55e]'
              : 'text-[#3b82f6]';

        return (
          <div
            key={t.id}
            className="animate-cf-toast flex overflow-hidden rounded-xl border border-[var(--cf-border-strong)] bg-[var(--cf-surface)] shadow-xl"
          >
            <div className={`w-1.5 shrink-0 ${stripe}`} />
            <div className="flex-1 p-3.5 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
                  <p className="text-xs font-semibold text-[var(--cf-text)] truncate">{t.title}</p>
                </div>
                <button
                  onClick={() => onDismiss(t.id)}
                  className="text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] p-0.5 rounded cursor-pointer"
                  aria-label="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {t.detail && (
                <p className="text-[11px] text-[var(--cf-text-2)] mt-1 leading-relaxed">
                  {t.detail}
                </p>
              )}
              {t.actionLabel && t.onAction && (
                <button
                  onClick={() => {
                    t.onAction?.();
                    onDismiss(t.id);
                  }}
                  className="mt-2.5 px-2.5 py-1 rounded-lg bg-[#1d4ed8] hover:bg-[#2563eb] text-white text-[11px] font-semibold cursor-pointer"
                >
                  {t.actionLabel}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const InlineErrorCard: React.FC<{
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}> = ({ title, message, actionLabel, onAction, onDismiss }) => (
  <div
    className="rounded-xl border p-4 flex items-start justify-between gap-3"
    style={{
      backgroundColor: 'var(--cf-danger-bg)',
      borderColor: 'var(--cf-danger-border)',
    }}
  >
    <div className="flex items-start gap-3 min-w-0">
      <div className="w-8 h-8 rounded-lg bg-[#dc2626] text-white flex items-center justify-center shrink-0">
        <AlertCircle className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <h4 className="text-xs font-bold text-[var(--cf-text)]">{title}</h4>
        <p className="text-xs text-[var(--cf-text-2)] mt-0.5 leading-relaxed">{message}</p>
        {actionLabel && onAction && (
          <button
            onClick={onAction}
            className="mt-2.5 px-3 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#2563eb] text-white text-xs font-semibold cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
    {onDismiss && (
      <button
        onClick={onDismiss}
        className="text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] p-1 rounded cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    )}
  </div>
);

export const EmptyPlaceholder: React.FC<{
  icon: React.FC<{ className?: string }>;
  title: string;
  description: string;
  steps?: string[];
  primaryLabel?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}> = ({
  icon: Icon,
  title,
  description,
  steps,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}) => (
  <div className="cf-card rounded-2xl p-10 flex flex-col items-center justify-center text-center">
    <div className="w-12 h-12 rounded-xl bg-[var(--cf-royal-deep)] border border-[var(--cf-royal)] text-white flex items-center justify-center mb-4">
      <Icon className="w-5 h-5" />
    </div>
    <h3 className="font-display text-base font-bold text-[var(--cf-text)]">{title}</h3>
    <p className="text-xs text-[var(--cf-text-muted)] max-w-md mt-1.5 leading-relaxed">
      {description}
    </p>
    {steps && steps.length > 0 && (
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {steps.map((s, idx) => (
          <span
            key={s}
            className="text-[11px] px-2.5 py-1 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text-2)]"
          >
            <strong className="font-mono-code text-[#3b82f6] mr-1">{idx + 1}.</strong>
            {s}
          </span>
        ))}
      </div>
    )}
    {(primaryLabel || secondaryLabel) && (
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        {primaryLabel && onPrimary && (
          <button
            onClick={onPrimary}
            className="cf-btn-primary px-4 py-2 rounded-xl text-xs cursor-pointer"
          >
            {primaryLabel}
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button
            onClick={onSecondary}
            className="cf-btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
    )}
  </div>
);
