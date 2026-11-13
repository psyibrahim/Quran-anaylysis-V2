import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getOverlayRoot } from './overlayPortal';
import { useFloatingPosition, FloatingPlacement } from './useFloatingPosition';
import { useOverlayRegistration } from './OverlayContext';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  placement?: FloatingPlacement;
  delay?: number;
  offset?: number;
  className?: string;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  placement: explicitPlacement = 'top',
  delay = 150,
  offset = 6,
  className = ''
}: TooltipProps) => {
  const placement: FloatingPlacement = explicitPlacement;
  const [isOpen, setIsOpen] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const { coords } = useFloatingPosition(triggerRef, isOpen, {
    placement,
    offset,
    width: 240,
    estimatedHeight: 80,
    flip: true
  });

  const hideTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setIsOpen(false);
  };

  const showTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setIsOpen(true);
    }, delay);
  };

  useOverlayRegistration({
    type: 'tooltip',
    isOpen,
    onClose: hideTooltip,
    lockScroll: false
  });

  const overlayRoot = typeof document !== 'undefined' ? getOverlayRoot() : null;

  return (
    <>
      {React.cloneElement(children, {
        ref: (node: HTMLElement | null) => {
          triggerRef.current = node;
          const childRef = (children as any).ref;
          if (typeof childRef === 'function') childRef(node);
          else if (childRef) childRef.current = node;
        },
        onMouseEnter: (e: React.MouseEvent) => {
          showTooltip();
          children.props.onMouseEnter?.(e);
        },
        onMouseLeave: (e: React.MouseEvent) => {
          hideTooltip();
          children.props.onMouseLeave?.(e);
        },
        onFocus: (e: React.FocusEvent) => {
          showTooltip();
          children.props.onFocus?.(e);
        },
        onBlur: (e: React.FocusEvent) => {
          hideTooltip();
          children.props.onBlur?.(e);
        }
      })}

      {isOpen && coords && overlayRoot && createPortal(
        <div
          role="tooltip"
          dir="rtl"
          style={{
            position: 'fixed',
            ...(coords.placement === 'top' && coords.bottom !== undefined
              ? { bottom: `${coords.bottom}px` }
              : { top: `${coords.top}px` }),
            left: `${coords.left}px`,
            maxWidth: '280px'
          }}
          className={`z-overlay-tooltip pointer-events-none select-none px-2.5 py-1.5 rounded-[6px] text-xs font-sans-arabic bg-[#101817]/95 dark:bg-[#FAF8F2]/95 text-[#F4F0E7] dark:text-[#0F1419] shadow-lg border border-[#33433F] dark:border-[#DED8C9] animate-in fade-in zoom-in-95 duration-100 ${className}`}
        >
          {content}
        </div>,
        overlayRoot
      )}
    </>
  );
};
