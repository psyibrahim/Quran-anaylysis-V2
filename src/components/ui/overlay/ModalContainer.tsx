/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Standardized Unified Modal Container Component
 * Features:
 * 1. Automatic mounting into `<OverlayPortal>` (outside any parent overflow or stacking contexts).
 * 2. Semantic `var(--z-modal)` layering.
 * 3. Unified accessible backdrop with click-outside and Escape key handling via `overlayStack`.
 * 4. Responsive viewport padding, centering, and max-height scrolling (`max-h-[calc(100dvh-2rem)]`).
 * 5. Complete ARIA semantics (`role="dialog"`, `aria-modal="true"`).
 */

import React, { useRef } from 'react';
import { OverlayPortal } from './OverlayPortal';
import { useOverlayDismiss } from './useOverlayDismiss';

export interface ModalContainerProps {
  isOpen: boolean;
  onClose: () => void;
  id: string;
  titleId?: string;
  descriptionId?: string;
  children: React.ReactNode;
  maxWidthClassName?: string;
  backdropClassName?: string;
  dialogClassName?: string;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  lockScroll?: boolean;
}

export const ModalContainer: React.FC<ModalContainerProps> = ({
  isOpen,
  onClose,
  id,
  titleId,
  descriptionId,
  children,
  maxWidthClassName = 'max-w-4xl',
  backdropClassName = 'bg-black/65 backdrop-blur-xs',
  dialogClassName = '',
  closeOnBackdropClick = true,
  closeOnEscape = true,
  lockScroll = true,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);

  useOverlayDismiss({
    isOpen,
    onDismiss: onClose,
    overlayRef: dialogRef,
    overlayId: id,
    closeOnEscape,
    closeOnOutsideClick: closeOnBackdropClick,
    lockScroll,
    restoreFocus: true,
  });

  if (!isOpen) return null;

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 z-overlay-modal flex flex-col items-center justify-start p-2.5 sm:p-4 md:p-6 overflow-y-auto overscroll-contain animate-in fade-in duration-150 select-none ${closeOnBackdropClick ? 'cursor-pointer' : ''} ${backdropClassName}`}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (closeOnBackdropClick && e.target === e.currentTarget) {
            onClose();
          }
        }}
        onKeyDown={(e) => e.stopPropagation()}
        dir="rtl"
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className={`relative w-full ${maxWidthClassName} my-auto shrink-0 flex flex-col rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic shadow-2xl overflow-hidden cursor-auto transition-all duration-150 max-h-[calc(100vh-2rem)] max-h-[calc(100dvh-2rem)] ${dialogClassName}`}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </OverlayPortal>
  );
};
