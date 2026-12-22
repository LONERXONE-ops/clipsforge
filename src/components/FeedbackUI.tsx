import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Info, Lightbulb, RefreshCw, X } from 'lucide-react';
import { parseStructuredError } from '../utils/errors';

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
    <div className="fixed bottom-16 right-6 z-50 flex flex-col gap-3 w-[380px] max-w-[calc(100vw-2rem)]">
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
            className="animate-cf-toast flex overflow-hidden rounded-lg border border-[var(--cf-border-strong)] bg-[var(--cf-surface)] shadow-2xl"
          >
            <div className={`w-1.5 shrink-0 ${stripe}`} />
            <div className="flex-1 p-4 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
                  <p className="text-xs font-bold text-[var(--cf-text)] truncate">{t.title}</p>
                </div>
                <button
                  onClick={() => onDismiss(t.id)}
                  className="text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] p-0.5 rounded cursor-pointer shrink-0"
                  aria-label="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {t.detail && (
                <p className="text-xs text-[var(--cf-text-2)] mt-1.5 leading-relaxed">
                  {t.detail}
                </p>
              )}
              {t.actionLabel && t.onAction && (
                <button
                  onClick={() => {
                    t.onAction?.();
                    onDismiss(t.id);
                  }}
                  className="mt-3 px-3 py-1.5 rounded-md bg-[#1d4ed8] hover:bg-[#2563eb] text-white text-xs font-semibold cursor-pointer"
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
    className="animate-cf-modal rounded-lg border p-4 flex items-start justify-between gap-4"
    style={{
      backgroundColor: 'var(--cf-danger-bg)',
      borderColor: 'var(--cf-danger-border)',
    }}
  >
    <div className="flex items-start gap-3.5 min-w-0">
      <div className="w-8 h-8 rounded-md bg-[#dc2626] text-white flex items-center justify-center shrink-0">
        <AlertCircle className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <h4 className="text-xs font-bold text-[var(--cf-text)]">{title}</h4>
        <p className="text-xs text-[var(--cf-text-2)] mt-1 leading-relaxed">{message}</p>
        {actionLabel && onAction && (
          <button
            onClick={onAction}
            className="mt-3 px-3.5 py-1.5 rounded-md bg-[#1d4ed8] hover:bg-[#2563eb] text-white text-xs font-semibold cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
    {onDismiss && (
      <button
        onClick={onDismiss}
        className="text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] p-1 rounded cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    )}
  </div>
);

/**
 * Translates raw technical errors (like yt-dlp stderr or HTTP 429) into a plain-English
 * explanation + actionable fix hint + collapsible raw technical log.
 */
export const StructuredErrorBox: React.FC<{
  rawError: string;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
}> = ({ rawError, onRetry, retryLabel = 'Retry', retrying = false }) => {
  const [showRaw, setShowRaw] = useState(false);
  const info = parseStructuredError(rawError);

  return (
    <div
      className="mt-3 rounded-lg border p-3.5 space-y-2"
      style={{
        backgroundColor: 'var(--cf-danger-bg)',
        borderColor: 'var(--cf-danger-border)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <AlertCircle className="w-4 h-4 text-[#ef4444] shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-bold text-[var(--cf-text)]">{info.title}</div>
            <p className="text-xs text-[var(--cf-text-2)] leading-relaxed">{info.summary}</p>
            <div className="flex items-start gap-1.5 text-[11px] text-[var(--cf-text-muted)] pt-0.5">
              <Lightbulb className="w-3.5 h-3.5 text-[#3b82f6] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{info.fixHint}</span>
            </div>
          </div>
        </div>

        {onRetry && (
          <button
            type="button"
            disabled={retrying}
            onClick={onRetry}
            className="cf-btn-primary h-8 px-3 rounded-md text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${retrying ? 'animate-spin' : ''}`} />
            <span>{retrying ? 'Retrying...' : retryLabel}</span>
          </button>
        )}
      </div>

      {info.rawDetail && info.rawDetail !== info.summary && (
        <div className="pt-1 border-t border-[var(--cf-border)]">
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="text-[11px] font-mono-code text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] flex items-center gap-1 cursor-pointer"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showRaw ? 'rotate-180' : ''}`} />
            <span>{showRaw ? 'Hide technical details' : 'Show technical details'}</span>
          </button>
          {showRaw && (
            <pre className="mt-2 p-2.5 rounded-lg bg-black/50 border border-[var(--cf-border)] font-mono-code text-[10px] text-[var(--cf-text-muted)] whitespace-pre-wrap break-all max-h-32 overflow-y-auto">
              {info.rawDetail}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Stable, generously spaced placeholder state with fixed minimum height to prevent layout jump.
 */
export const EmptyPlaceholder: React.FC<{
  icon: React.FC<{ className?: string }>;
  title: string;
  description: string;
  steps?: Array<{ title: string; detail?: string }>;
  primaryLabel?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  compact?: boolean;
}> = ({
  icon: Icon,
  title,
  description,
  steps,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  compact = false,
}) => (
  <div
    className={`cf-card rounded-lg flex flex-col items-center justify-center text-center ${
      compact ? 'px-6 py-10 min-h-[200px]' : 'px-8 py-12 min-h-[270px]'
    }`}
  >
    <div className="w-11 h-11 rounded-lg bg-[#172554] border border-[#1d4ed8] text-white flex items-center justify-center mb-4 shrink-0">
      <Icon className="w-5 h-5" />
    </div>
    <h3 className="font-display text-lg font-bold text-[var(--cf-text)]">{title}</h3>
    <p className="text-xs text-[var(--cf-text-muted)] max-w-lg mt-2 leading-relaxed">
      {description}
    </p>

    {steps && steps.length > 0 && (
      <div className="mt-6 w-full max-w-2xl grid grid-cols-1 sm:grid-cols-3 border border-[var(--cf-border)] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[var(--cf-border)] bg-[var(--cf-surface-2)] text-left overflow-hidden">
        {steps.map((s, idx) => (
          <div
            key={s.title}
            className="p-4 flex flex-col gap-1.5"
          >
            <span className="inline-flex w-6 h-6 rounded bg-[#172554] text-white font-mono-code text-[11px] font-bold items-center justify-center">
              {String(idx + 1).padStart(2, '0')}
            </span>
            <div className="text-xs font-bold text-[var(--cf-text)] mt-1">{s.title}</div>
            {s.detail && (
              <div className="text-[11px] text-[var(--cf-text-muted)] leading-relaxed">{s.detail}</div>
            )}
          </div>
        ))}
      </div>
    )}

    {(primaryLabel || secondaryLabel) && (
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        {primaryLabel && onPrimary && (
          <button
            onClick={onPrimary}
            className="cf-btn-primary h-9 px-4 rounded-md text-xs cursor-pointer"
          >
            {primaryLabel}
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button
            onClick={onSecondary}
            className="cf-btn-secondary h-9 px-4 rounded-md text-xs cursor-pointer"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
    )}
  </div>
);
