import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getOverlayRoot } from './overlayPortal';
import { useOverlayRegistration } from './OverlayContext';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  id?: string;
  side?: 'left' | 'right' | 'start' | 'end';
  dir?: 'rtl' | 'ltr' | 'auto';
  widthClassName?: string;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  className?: string;
  backdropClassName?: string;
  isNested?: boolean;
}

/**
 * Drawer Component — Central Overlay Architecture
 * Standardized scholarly side-drawer conforming to the project's design system tokens.
 * Features automated registration in the overlay stack, Escape key dismissal,
 * body scroll lock reference-counting, click-outside dismissal, focus trapping, and focus restoration.
 */
export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  children,
  id,
  side = 'left',
  dir,
  widthClassName = 'w-full sm:w-[560px] md:w-[650px] max-w-full',
  closeOnBackdropClick = true,
  closeOnEscape = true,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  className = '',
  backdropClassName = '',
  isNested = false,
}) => {
  const drawerRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

  // Register in central overlay stack for Escape handling and body scroll locking
  useOverlayRegistration({
    id,
    type: 'drawer',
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
      requestAnimationFrame(() => {
        if (drawerRef.current) {
          const focusable = drawerRef.current.querySelector<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          );
          if (focusable) {
            focusable.focus();
          } else {
            drawerRef.current.focus();
          }
        }
      });
    } else if (previouslyFocusedElementRef.current) {
      previouslyFocusedElementRef.current.focus();
      previouslyFocusedElementRef.current = null;
    }
  }, [isOpen]);

  // Focus trapping: trap Tab navigation strictly inside the drawer while open
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab' && drawerRef.current) {
      const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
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

  // Resolve logical direction and side placement
  const docDir = (typeof document !== 'undefined' ? (document.documentElement.dir as 'rtl' | 'ltr') : 'rtl') || 'rtl';
  const resolvedDir = dir && dir !== 'auto' ? dir : docDir;
  const isRtl = resolvedDir === 'rtl';

  let resolvedSide: 'left' | 'right' = 'left';
  if (side === 'start') {
    resolvedSide = isRtl ? 'right' : 'left';
  } else if (side === 'end') {
    resolvedSide = isRtl ? 'left' : 'right';
  } else if (side === 'right') {
    resolvedSide = 'right';
  } else {
    resolvedSide = 'left';
  }

  const isLeft = resolvedSide === 'left';
  const sidePositionClass = isLeft ? 'top-0 bottom-0 left-0' : 'top-0 bottom-0 right-0';
  const slideAnimationClass = isLeft 
    ? 'animate-in slide-in-from-left duration-300' 
    : 'animate-in slide-in-from-right duration-300';

  const zBackdropClass = isNested ? 'z-overlay-drawer-nested-backdrop' : 'z-overlay-drawer-backdrop';
  const zDrawerClass = isNested ? 'z-overlay-drawer-nested' : 'z-overlay-drawer';

  return createPortal(
    <div
      className={`fixed inset-0 ${zBackdropClass} isolate animate-in fade-in duration-200 ${backdropClassName}`}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (closeOnBackdropClick && e.target === e.currentTarget) {
          onClose();
        }
      }}
      onKeyDown={(e) => e.stopPropagation()}
      dir={resolvedDir}
    >
      {/* Backdrop dark blur layer */}
      <div 
        className="fixed inset-0 bg-black/65 backdrop-blur-xs transition-opacity cursor-pointer" 
        aria-hidden="true" 
        onClick={(e) => {
          e.stopPropagation();
          if (closeOnBackdropClick) onClose();
        }}
      />

      {/* Drawer Panel */}
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className={`fixed ${sidePositionClass} ${zDrawerClass} h-full h-[100dvh] max-h-screen ${widthClassName} flex flex-col border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic shadow-2xl focus:outline-hidden ${slideAnimationClass} ease-out ${className}`}
      >
        {children}
      </aside>
    </div>,
    overlayRoot
  );
};
