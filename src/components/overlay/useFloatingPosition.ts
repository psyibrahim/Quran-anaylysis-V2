import { useState, useEffect, useCallback, RefObject } from 'react';

export type FloatingPlacement = 
  | 'bottom-start' 
  | 'bottom-end' 
  | 'bottom' 
  | 'top-start' 
  | 'top-end' 
  | 'top';

export interface FloatingPositionOptions {
  placement?: FloatingPlacement;
  offset?: number;
  viewportMargin?: number;
  estimatedHeight?: number;
  width?: number | 'match-trigger';
  flip?: boolean;
}

export interface FloatingCoordinates {
  top: number;
  left: number;
  bottom?: number;
  placement: 'bottom' | 'top';
  actualPlacement: FloatingPlacement;
  maxHeight: number;
  width: number;
  maxWidth: number;
  arrowLeft: number;
}

/**
 * Pure calculation function for floating coordinates.
 * Exported so unit tests can exhaustively test edge cases, RTL alignments, and flips without DOM mocks.
 */
export function calculateFloatingPosition({
  triggerRect,
  viewportWidth,
  viewportHeight,
  desiredWidth,
  placement = 'bottom-start',
  offset = 6,
  viewportMargin = 12,
  estimatedHeight = 320,
  flip = true,
  isRtl = true
}: {
  triggerRect: { top: number; bottom: number; left: number; right: number; width: number; height: number };
  viewportWidth: number;
  viewportHeight: number;
  desiredWidth: number;
  placement?: FloatingPlacement;
  offset?: number;
  viewportMargin?: number;
  estimatedHeight?: number;
  flip?: boolean;
  isRtl?: boolean;
}): FloatingCoordinates {
  // Clamp width to maximum allowed within viewport margins
  const maxWidth = Math.max(20, viewportWidth - viewportMargin * 2);
  const width = Math.min(desiredWidth, maxWidth);

  // 1. Determine vertical placement (top / bottom) with flipping
  const spaceBelow = Math.max(0, viewportHeight - triggerRect.bottom - offset - viewportMargin);
  const spaceAbove = Math.max(0, triggerRect.top - offset - viewportMargin);

  const preferredVertical: 'bottom' | 'top' = placement.startsWith('top') ? 'top' : 'bottom';
  let chosenVertical: 'bottom' | 'top' = preferredVertical;

  if (flip) {
    if (preferredVertical === 'bottom') {
      if (spaceBelow < Math.min(estimatedHeight, 220) && spaceAbove > spaceBelow) {
        chosenVertical = 'top';
      }
    } else {
      if (spaceAbove < Math.min(estimatedHeight, 220) && spaceBelow > spaceAbove) {
        chosenVertical = 'bottom';
      }
    }
  }

  const availableHeight = chosenVertical === 'bottom' ? spaceBelow : spaceAbove;
  const maxHeight = Math.max(40, Math.min(availableHeight, estimatedHeight));

  const top = chosenVertical === 'bottom' 
    ? triggerRect.bottom + offset 
    : Math.max(viewportMargin, triggerRect.top - offset - maxHeight);

  const bottom = chosenVertical === 'top'
    ? Math.max(viewportMargin, viewportHeight - triggerRect.top + offset)
    : undefined;

  // 2. Determine horizontal alignment and intelligent flipping
  const isStart = placement.endsWith('-start');
  const isEnd = placement.endsWith('-end');
  let chosenHorizontal: 'start' | 'end' | 'center' = isStart ? 'start' : isEnd ? 'end' : 'center';

  if (flip && (isStart || isEnd)) {
    if (isRtl) {
      if (chosenHorizontal === 'start') {
        // In RTL 'start', menu wants to align with trigger right edge and extend LEFT
        const spaceLeft = triggerRect.right - viewportMargin;
        const spaceRight = viewportWidth - triggerRect.left - viewportMargin;
        // Only flip to 'end' (extending right) if there is NOT enough space on left AND there IS full space on right
        if (spaceLeft < width && spaceRight >= width) {
          chosenHorizontal = 'end';
        }
      } else if (chosenHorizontal === 'end') {
        // In RTL 'end', menu wants to align with trigger left edge and extend RIGHT
        const spaceRight = viewportWidth - triggerRect.left - viewportMargin;
        const spaceLeft = triggerRect.right - viewportMargin;
        // Only flip to 'start' (extending left) if there is NOT enough space on right AND there IS full space on left
        if (spaceRight < width && spaceLeft >= width) {
          chosenHorizontal = 'start';
        }
      }
    } else {
      // In LTR
      if (chosenHorizontal === 'start') {
        const spaceRight = viewportWidth - triggerRect.left - viewportMargin;
        const spaceLeft = triggerRect.right - viewportMargin;
        if (spaceRight < width && spaceLeft >= width) {
          chosenHorizontal = 'end';
        }
      } else if (chosenHorizontal === 'end') {
        const spaceLeft = triggerRect.right - viewportMargin;
        const spaceRight = viewportWidth - triggerRect.left - viewportMargin;
        if (spaceLeft < width && spaceRight >= width) {
          chosenHorizontal = 'start';
        }
      }
    }
  }

  let left = 0;
  if (chosenHorizontal === 'start') {
    left = isRtl ? (triggerRect.right - width) : triggerRect.left;
  } else if (chosenHorizontal === 'end') {
    left = isRtl ? triggerRect.left : (triggerRect.right - width);
  } else {
    // Center aligned
    left = triggerRect.left + (triggerRect.width - width) / 2;
  }

  // 3. Strict horizontal clamping: ensures overlay NEVER bleeds past viewport margins:
  // left + width <= viewportWidth - viewportMargin
  // left >= viewportMargin
  const minLeft = viewportMargin;
  const maxLeft = Math.max(viewportMargin, viewportWidth - viewportMargin - width);
  left = Math.max(minLeft, Math.min(left, maxLeft));

  const actualPlacement: FloatingPlacement = (chosenVertical === 'top' 
    ? (chosenHorizontal === 'start' ? 'top-start' : chosenHorizontal === 'end' ? 'top-end' : 'top')
    : (chosenHorizontal === 'start' ? 'bottom-start' : chosenHorizontal === 'end' ? 'bottom-end' : 'bottom')
  );

  const targetCenterX = triggerRect.left + triggerRect.width / 2;
  const arrowLeft = Math.max(16, Math.min(width - 16, targetCenterX - left));

  return {
    top,
    left,
    bottom,
    placement: chosenVertical,
    actualPlacement,
    maxHeight,
    width,
    maxWidth,
    arrowLeft
  };
}

export type FloatingTarget = 
  | RefObject<HTMLElement | null> 
  | HTMLElement 
  | { getBoundingClientRect: () => { top: number; bottom: number; left: number; right: number; width: number; height: number } }
  | null;

/**
 * Hook to dynamically anchor an overlay element (Dropdown, Popover, Tooltip) to a trigger element.
 */
export function useFloatingPosition(
  target: FloatingTarget,
  isOpen: boolean,
  options: FloatingPositionOptions = {}
) {
  const {
    placement = 'bottom-start',
    offset = 6,
    viewportMargin = 12,
    estimatedHeight = 360,
    width: widthOption = 280,
    flip = true
  } = options;

  const [coords, setCoords] = useState<FloatingCoordinates | null>(null);

  const updatePosition = useCallback(() => {
    if (!target || typeof window === 'undefined') return;

    let triggerRect: { top: number; bottom: number; left: number; right: number; width: number; height: number } | null = null;

    if ('current' in target) {
      if (!target.current) return;
      triggerRect = target.current.getBoundingClientRect();
    } else if (typeof (target as any).getBoundingClientRect === 'function') {
      triggerRect = (target as any).getBoundingClientRect();
    }

    if (!triggerRect) return;

    let viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1024;
    let viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 768;

    if (typeof document !== 'undefined' && document.documentElement) {
      const clientW = document.documentElement.clientWidth;
      const clientH = document.documentElement.clientHeight;
      if (clientW > 0) viewportWidth = Math.min(viewportWidth, clientW);
      if (clientH > 0) viewportHeight = Math.min(viewportHeight, clientH);
    }

    if (typeof window !== 'undefined' && window.visualViewport) {
      const vv = window.visualViewport;
      if (vv.width > 0) viewportWidth = Math.min(viewportWidth, vv.width);
      if (vv.height > 0) viewportHeight = Math.min(viewportHeight, vv.height);
    }

    let cssZoom = 1;
    if (typeof document !== 'undefined' && document.documentElement) {
      const zoomVal =
        (document.documentElement.style as any).zoom ||
        (typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement).zoom : '');
      if (zoomVal) {
        const parsed = parseFloat(zoomVal);
        if (!isNaN(parsed) && parsed > 0) cssZoom = parsed;
      }
    }

    const effectiveTriggerRect = cssZoom === 1 ? triggerRect : {
      top: triggerRect.top / cssZoom,
      bottom: triggerRect.bottom / cssZoom,
      left: triggerRect.left / cssZoom,
      right: triggerRect.right / cssZoom,
      width: triggerRect.width / cssZoom,
      height: triggerRect.height / cssZoom
    };

    let effectiveViewportWidth = viewportWidth;
    let effectiveViewportHeight = viewportHeight;
    if (cssZoom !== 1) {
      const rawViewportW = typeof window !== 'undefined'
        ? Math.min(window.innerWidth, window.visualViewport?.width || window.innerWidth)
        : viewportWidth;
      const rawViewportH = typeof window !== 'undefined'
        ? Math.min(window.innerHeight, window.visualViewport?.height || window.innerHeight)
        : viewportHeight;
      const clientW = typeof document !== 'undefined' && document.documentElement ? document.documentElement.clientWidth : 0;
      const clientH = typeof document !== 'undefined' && document.documentElement ? document.documentElement.clientHeight : 0;

      // Legacy Chromium reports clientWidth already divided by cssZoom; standardized CSS Zoom reports clientWidth unscaled (~rawViewportW).
      const expectedZoomedW = rawViewportW / cssZoom;
      const clientIsAlreadyScaled =
        clientW > 0 &&
        Math.abs(clientW - expectedZoomedW) < Math.abs(clientW - rawViewportW);

      if (clientIsAlreadyScaled) {
        effectiveViewportWidth = clientW;
        effectiveViewportHeight = clientH > 0 ? clientH : rawViewportH / cssZoom;
      } else {
        effectiveViewportWidth = (clientW > 0 ? Math.min(rawViewportW, clientW) : rawViewportW) / cssZoom;
        effectiveViewportHeight = (clientH > 0 ? Math.min(rawViewportH, clientH) : rawViewportH) / cssZoom;
      }
    }

    const isRtl = (typeof document !== 'undefined' && document.documentElement.dir === 'rtl') || 
      (typeof document !== 'undefined' && document.body && document.body.dir === 'rtl') ||
      (typeof window !== 'undefined' && typeof getComputedStyle === 'function' && getComputedStyle(document.documentElement).direction === 'rtl') ||
      true;

    const desiredWidth = widthOption === 'match-trigger' ? effectiveTriggerRect.width : widthOption;

    const calculated = calculateFloatingPosition({
      triggerRect: effectiveTriggerRect,
      viewportWidth: effectiveViewportWidth,
      viewportHeight: effectiveViewportHeight,
      desiredWidth,
      placement,
      offset,
      viewportMargin,
      estimatedHeight,
      flip,
      isRtl
    });

    setCoords(prev => {
      if (
        prev &&
        Math.abs(prev.left - calculated.left) < 0.5 &&
        Math.abs(prev.top - calculated.top) < 0.5 &&
        prev.bottom === calculated.bottom &&
        prev.placement === calculated.placement &&
        prev.actualPlacement === calculated.actualPlacement &&
        prev.maxHeight === calculated.maxHeight &&
        prev.width === calculated.width &&
        prev.maxWidth === calculated.maxWidth
      ) {
        return prev;
      }
      return calculated;
    });
  }, [target, placement, offset, viewportMargin, estimatedHeight, widthOption, flip]);

  useEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }

    updatePosition();

    let rAF = 0;
    const handleScrollOrResize = () => {
      if (rAF) cancelAnimationFrame(rAF);
      rAF = requestAnimationFrame(() => {
        updatePosition();
      });
    };

    window.addEventListener('resize', handleScrollOrResize, { passive: true });
    window.addEventListener('scroll', handleScrollOrResize, { capture: true, passive: true });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleScrollOrResize);
      window.visualViewport.addEventListener('scroll', handleScrollOrResize);
    }

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.documentElement) {
      observer = new MutationObserver(() => {
        handleScrollOrResize();
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['style', 'class', 'dir']
      });
    }

    return () => {
      if (rAF) cancelAnimationFrame(rAF);
      observer?.disconnect();
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, { capture: true });
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleScrollOrResize);
        window.visualViewport.removeEventListener('scroll', handleScrollOrResize);
      }
    };
  }, [isOpen, updatePosition]);

  return { coords, updatePosition };
}
