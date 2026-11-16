import React, { useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { getOverlayRoot } from './overlayPortal';
import { useOverlayRegistration } from './OverlayContext';
import { useFloatingPosition, FloatingPlacement, FloatingTarget } from './useFloatingPosition';

export interface DropdownMenuProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: FloatingTarget;
  anchor?: FloatingTarget;
  children: React.ReactNode;
  id?: string;
  placement?: FloatingPlacement;
  offset?: number;
  width?: number | 'match-trigger';
  estimatedHeight?: number;
  className?: string;
  ariaLabel?: string;
}

export const DropdownMenu: React.FC<DropdownMenuProps> = ({
  isOpen,
  onClose,
  triggerRef,
  anchor,
  children,
  id,
  placement: explicitPlacement = 'bottom-start',
  offset = 6,
  width = 280,
  estimatedHeight = 360,
  className = '',
  ariaLabel
}: DropdownMenuProps) => {
  const target = triggerRef ?? anchor ?? null;
  const placement: FloatingPlacement = explicitPlacement;

  const panelRef = useRef<HTMLDivElement>(null);

  // Register in central overlay stack for Escape handling
  useOverlayRegistration({
    id,
    type: 'dropdown',
    isOpen,
    onClose,
    lockScroll: false
  });

  // Calculate dynamic anchored position
  const { coords } = useFloatingPosition(target, isOpen, {
    placement,
    offset,
    width,
    estimatedHeight,
    flip: true
  });

  // Focus management and keyboard navigation for menu items
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      if (panelRef.current) {
        const items = panelRef.current.querySelectorAll<HTMLElement>(
          '[role="menuitem"], button:not([disabled]), a[href], [tabindex="0"]'
        );
        if (items.length > 0) {
          items[0].focus();
        } else {
          panelRef.current.focus();
        }
      }
    }, 10);

    return () => clearTimeout(timer);
  }, [isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!panelRef.current) return;

    const items: HTMLElement[] = Array.from(
      panelRef.current.querySelectorAll(
        '[role="menuitem"]:not([disabled]), button:not([disabled]), a[href], [tabindex="0"]'
      )
    );

    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
      items[nextIndex]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
      items[prevIndex]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      onClose();
    }
  };

  // Handle outside click
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const eTarget = e.target as Node;
      const triggerNode = target && 'nodeType' in target 
        ? (target as unknown as Node) 
        : (target && 'current' in target ? target.current : null);

      if (
        panelRef.current &&
        !panelRef.current.contains(eTarget) &&
        (!triggerNode || !triggerNode.contains(eTarget))
      ) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isOpen, onClose, target]);

  if (!isOpen || !coords || typeof document === 'undefined') return null;

  const overlayRoot = getOverlayRoot();
  if (!overlayRoot) return null;

  return createPortal(
    <div
      ref={panelRef}
      role="menu"
      aria-label={ariaLabel}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      dir={typeof document !== 'undefined' && document.documentElement.dir ? document.documentElement.dir : 'rtl'}
      style={{
        position: 'fixed',
        left: `${coords.left}px`,
        right: 'auto',
        width: coords.width ? `${coords.width}px` : undefined,
        maxWidth: coords.maxWidth ? `${coords.maxWidth}px` : 'calc(100vw - 24px)',
        maxHeight: `${coords.maxHeight}px`,
        boxSizing: 'border-box',
        overscrollBehavior: 'contain',
        ...(coords.placement === 'top' && coords.bottom !== undefined
          ? { bottom: `${coords.bottom}px` }
          : { top: `${coords.top}px` }
        )
      }}
      className={`z-overlay-dropdown overflow-y-auto overflow-x-hidden overscroll-contain rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic shadow-2xl animate-in fade-in zoom-in-95 duration-100 outline-none ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    overlayRoot
  );
};
