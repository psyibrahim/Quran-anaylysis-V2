import React, { useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { getOverlayRoot } from './overlayPortal';
import { useOverlayRegistration } from './OverlayContext';
import { useFloatingPosition, FloatingPlacement, FloatingTarget } from './useFloatingPosition';

export interface PopoverProps {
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
  showArrow?: boolean;
}

export const Popover: React.FC<PopoverProps> = ({
  isOpen,
  onClose,
  triggerRef,
  anchor,
  children,
  id,
  placement: explicitPlacement = 'bottom',
  offset = 8,
  width = 320,
  estimatedHeight = 340,
  className = '',
  ariaLabel,
  showArrow = false
}: PopoverProps) => {
  const target = triggerRef ?? anchor ?? null;
  const placement: FloatingPlacement = explicitPlacement;
  const panelRef = useRef<HTMLDivElement>(null);

  useOverlayRegistration({
    id,
    type: 'popover',
    isOpen,
    onClose,
    lockScroll: false
  });

  const { coords } = useFloatingPosition(target, isOpen, {
    placement,
    offset,
    width,
    estimatedHeight,
    flip: true
  });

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
      role="dialog"
      aria-label={ariaLabel}
      dir={typeof document !== 'undefined' && document.documentElement.dir ? document.documentElement.dir : 'rtl'}
      style={{
        position: 'fixed',
        left: `${coords.left}px`,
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
      className={`z-overlay-popover overflow-y-auto overflow-x-hidden overscroll-contain rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic shadow-2xl animate-in fade-in zoom-in-95 duration-100 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {showArrow && (
        <div
          className={`absolute ${coords.placement === 'top' ? '-bottom-1.5 border-b border-l' : '-top-1.5 border-t border-r'} right-6 w-3 h-3 bg-inherit rotate-45 pointer-events-none -z-10`}
          aria-hidden="true"
        />
      )}
      {children}
    </div>,
    overlayRoot
  );
};
