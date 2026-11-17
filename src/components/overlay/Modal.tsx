import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getOverlayRoot } from './overlayPortal';
import { useOverlayRegistration } from './OverlayContext';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  id?: string;
  isNested?: boolean;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  className?: string;
  backdropClassName?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl' | 'full';
}

const MAX_WIDTH_CLASSES: Record<NonNullable<ModalProps['maxWidth']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl',
  full: 'max-w-full'
};

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  children,
  id,
  isNested = false,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  ariaLabel,
  ariaDescribedBy,
  className = '',
  backdropClassName = '',
  maxWidth = '4xl'
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const mouseDownOnBackdropRef = useRef(false);

  // Register in central overlay stack for Escape handling and body scroll locking
  useOverlayRegistration({
    id,
    type: 'modal',
    isOpen,
    onClose: closeOnEscape ? onClose : undefined,
    lockScroll: true
  });

  // Focus management: save focus on open and restore on close
  useEffect(() => {
    if (isOpen) {
      if (typeof document !== 'undefined') {
        previouslyFocusedElementRef.current = document.activeElement as HTMLElement;
      }
      // Auto-focus container or first focusable child
      requestAnimationFrame(() => {
        if (modalRef.current) {
          const focusable = modalRef.current.querySelector<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          if (focusable) {
            focusable.focus();
          } else {
            modalRef.current.focus();
          }
        }
      });
    } else if (previouslyFocusedElementRef.current) {
      previouslyFocusedElementRef.current.focus();
      previouslyFocusedElementRef.current = null;
    }
  }, [isOpen]);

  // Focus trapping: trap Tab navigation strictly inside the modal dialog while open
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab' && modalRef.current) {
      const focusables = modalRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const overlayRoot = getOverlayRoot();
  if (!overlayRoot) return null;

  const zBackdropClass = isNested ? 'z-overlay-modal-nested-backdrop' : 'z-overlay-modal-backdrop';
  const zModalClass = isNested ? 'z-overlay-modal-nested' : 'z-overlay-modal';
  const widthClass = MAX_WIDTH_CLASSES[maxWidth] || 'max-w-4xl';

  return createPortal(
    <div
      className={`fixed inset-0 ${zBackdropClass} isolate flex flex-col items-center justify-start p-2.5 sm:p-4 md:p-5 overflow-y-auto overscroll-contain animate-in fade-in duration-150 ${closeOnBackdropClick ? 'cursor-pointer' : ''} ${backdropClassName}`}
      onMouseDown={(e) => {
        e.stopPropagation();
        mouseDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (
          closeOnBackdropClick &&
          mouseDownOnBackdropRef.current &&
          e.target === e.currentTarget
        ) {
          onClose();
        }
        mouseDownOnBackdropRef.current = false;
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
      }}
      dir="rtl"
    >
      {/* Unified dimmed backdrop */}
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-xs -z-10 transition-opacity pointer-events-none"
        aria-hidden="true"
      />

      {/* Unified Modal Dialog Card */}
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        tabIndex={-1}
        onMouseDown={(e) => {
          mouseDownOnBackdropRef.current = false;
          e.stopPropagation();
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className={`relative ${zModalClass} w-full ${widthClass} max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] my-auto flex flex-col rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic shadow-2xl overflow-hidden focus:outline-hidden cursor-auto transition-all ${className}`}
      >
        {children}
      </div>
    </div>,
    overlayRoot
  );
};
