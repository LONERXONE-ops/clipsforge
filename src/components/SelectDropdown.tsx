import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
}

interface SelectDropdownProps<T extends string = string> {
  value: T;
  options: Array<DropdownOption<T>>;
  onChange: (value: T) => void;
  placeholder?: string;
  label?: string;
  className?: string;
  disabled?: boolean;
}

interface MenuPos {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function SelectDropdown<T extends string = string>({
  value,
  options,
  onChange,
  placeholder = 'Select option...',
  label,
  className = '',
  disabled = false,
}: SelectDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  const computePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const minWidth = Math.max(rect.width, 210);
    const width = Math.min(minWidth, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const estimatedHeight = Math.min(264, options.length * 52 + 16);
    const shouldOpenUp = spaceBelow < Math.min(estimatedHeight, 180) && spaceAbove > spaceBelow;

    if (shouldOpenUp) {
      setPos({
        bottom: window.innerHeight - rect.top + 6,
        left,
        width,
        maxHeight: Math.max(120, Math.min(264, spaceAbove)),
      });
    } else {
      setPos({
        top: rect.bottom + 6,
        left,
        width,
        maxHeight: Math.max(120, Math.min(264, spaceBelow)),
      });
    }
  }, [options.length]);

  useLayoutEffect(() => {
    if (open) computePosition();
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;

    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = (e: Event) => {
      // Allow scrolling inside the dropdown list itself without closing it
      if (e.type === 'scroll' && menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      computePosition();
    };

    window.addEventListener('mousedown', onDocMouseDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('mousedown', onDocMouseDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, computePosition]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open) computePosition();
    setOpen((v) => !v);
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {label && (
        <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">{label}</div>
      )}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`cf-input w-full h-10 px-3.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2.5 text-left cursor-pointer transition-colors ${
          open ? 'border-[#1d4ed8]' : 'hover:border-[var(--cf-border-strong)]'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <span className={`truncate ${selected ? 'text-[var(--cf-text)]' : 'text-[var(--cf-text-muted)]'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-[var(--cf-text-muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#2563eb]' : ''
          }`}
        />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
              zIndex: 9999,
            }}
            className="animate-cf-dropdown rounded-xl border border-[var(--cf-border-strong)] bg-[var(--cf-surface)] p-1.5 shadow-2xl overflow-y-auto"
          >
            {options.map((opt) => {
              const isActive = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-lg text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#172554] text-white'
                      : 'text-[var(--cf-text)] hover:bg-[var(--cf-surface-hover)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-snug">{opt.label}</div>
                    {opt.description && (
                      <div
                        className={`text-[11px] mt-0.5 leading-snug ${
                          isActive ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'
                        }`}
                      >
                        {opt.description}
                      </div>
                    )}
                  </div>
                  {isActive && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-white" />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => !disabled && onChange(!checked)}
    className={`w-full flex items-center justify-between gap-4 text-left cursor-pointer ${
      disabled ? 'opacity-50 cursor-not-allowed' : ''
    }`}
  >
    {(label || description) && (
      <div className="min-w-0">
        {label && <div className="text-xs font-semibold text-[var(--cf-text)]">{label}</div>}
        {description && (
          <div className="text-[11px] text-[var(--cf-text-muted)] mt-0.5 leading-relaxed">
            {description}
          </div>
        )}
      </div>
    )}
    <span
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 ${
        checked
          ? 'bg-[#1d4ed8] border-[#1d4ed8]'
          : 'bg-[var(--cf-surface-2)] border-[var(--cf-border-strong)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-200 ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);

export type StatusTone = 'royal' | 'success' | 'warn' | 'danger' | 'neutral';

export const StatusBadge: React.FC<{
  label: string;
  tone?: StatusTone;
  pulse?: boolean;
  className?: string;
}> = ({ label, tone = 'neutral', pulse = false, className = '' }) => {
  const styles: Record<StatusTone, { wrap: string; dot: string }> = {
    royal: { wrap: 'bg-[#172554] text-white border-[#1d4ed8]', dot: 'bg-[#60a5fa]' },
    success: { wrap: 'bg-[#0b2919] text-[#4ade80] border-[#166534]', dot: 'bg-[#22c55e]' },
    warn: { wrap: 'bg-[#2c1a06] text-[#fbbf24] border-[#92400e]', dot: 'bg-[#f59e0b]' },
    danger: { wrap: 'bg-[#2e0c0e] text-[#f87171] border-[#991b1b]', dot: 'bg-[#ef4444]' },
    neutral: {
      wrap: 'bg-[var(--cf-surface-2)] text-[var(--cf-text-2)] border-[var(--cf-border)]',
      dot: 'bg-[var(--cf-text-muted)]',
    },
  };

  const s = styles[tone];
  return (
    <span
      className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border text-[11px] font-semibold leading-none whitespace-nowrap ${s.wrap} ${className}`}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0">
        {pulse && <span className={`cf-live-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${s.dot}`} />}
        <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${s.dot}`} />
      </span>
      <span>{label}</span>
    </span>
  );
};
