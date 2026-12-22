import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  open: boolean;
  onClose: () => void;
  align?: 'center' | 'top';
  children: React.ReactNode;
}

/**
 * Renders modals directly into document.body via React Portal so scroll position,
 * overflow-hidden panels, or ancestor CSS animations NEVER shift or trap pop-ups.
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({
  open,
  onClose,
  align = 'center',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[9000] cf-modal-backdrop flex justify-center p-4 ${
        align === 'top' ? 'items-start pt-[11vh]' : 'items-center'
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>,
    document.body,
  );
};
