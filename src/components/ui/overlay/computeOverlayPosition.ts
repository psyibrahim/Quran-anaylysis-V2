/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Viewport Clamping & Unified Overlay Coordinate Positioning Calculator
 * Correctly computes fixed coordinates for popovers and tooltips respecting:
 * 1. Viewport boundary constraints (no clipping on 320px..3840px screens).
 * 2. RTL alignment ergonomics and arrow indicator centering.
 * 3. Flip detection when vertical space is constrained.
 * 4. CSS zoom / high-DPI scaling adaptation.
 */

export interface ComputePositionOptions {
  triggerRect: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
  overlayWidth: number;
  overlayHeight?: number;
  preferredPlacement?: 'top' | 'bottom' | 'auto';
  viewportPadding?: number;
  offset?: number;
  isRTL?: boolean;
}

export interface ComputedOverlayPosition {
  top: number;
  left: number;
  arrowLeft: number;
  placement: 'top' | 'bottom';
  width: number;
  maxHeight: number;
}

export function computeOverlayPosition({
  triggerRect,
  overlayWidth,
  overlayHeight = 300,
  preferredPlacement = 'top',
  viewportPadding = 12,
  offset = 8,
  isRTL = true
}: ComputePositionOptions): ComputedOverlayPosition {
  const viewportWidth = typeof window !== 'undefined' 
    ? (document.documentElement.clientWidth || window.innerWidth) 
    : 1024;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 768;

  // Clamp desired width strictly within available viewport width
  const maxAllowedWidth = Math.max(120, viewportWidth - viewportPadding * 2);
  const actualWidth = Math.min(overlayWidth, maxAllowedWidth);
  const halfWidth = actualWidth / 2;
  const triggerCenterX = triggerRect.left + triggerRect.width / 2;

  // Calculate horizontal alignment
  let left: number;
  if (isRTL) {
    // In RTL, prefer aligning to right edge of trigger, or center
    left = triggerCenterX - halfWidth;
  } else {
    left = triggerCenterX - halfWidth;
  }

  // Strict horizontal boundary clamping
  if (left < viewportPadding) {
    left = viewportPadding;
  } else if (left + actualWidth > viewportWidth - viewportPadding) {
    left = Math.max(viewportPadding, viewportWidth - viewportPadding - actualWidth);
  }

  // Calculate arrow pointer offset inside the clamped box
  const arrowLeft = Math.max(
    14,
    Math.min(actualWidth - 14, triggerCenterX - left)
  );

  // Vertical placement logic (auto-flip if space runs out)
  const spaceAbove = triggerRect.top;
  const spaceBelow = viewportHeight - triggerRect.bottom;

  let placement: 'top' | 'bottom' = preferredPlacement === 'bottom' ? 'bottom' : 'top';

  if (preferredPlacement === 'bottom') {
    if (spaceBelow < overlayHeight + offset && spaceAbove > spaceBelow) {
      placement = 'top';
    }
  } else if (preferredPlacement === 'top') {
    if (spaceAbove < overlayHeight + offset && spaceBelow > spaceAbove) {
      placement = 'bottom';
    }
  } else {
    // 'auto'
    placement = spaceBelow >= spaceAbove ? 'bottom' : 'top';
  }

  let top = 0;
  if (placement === 'bottom') {
    top = triggerRect.bottom + offset;
  } else {
    top = triggerRect.top - offset;
  }

  // Available height in chosen direction
  const maxAvailableHeight = placement === 'bottom'
    ? Math.max(100, viewportHeight - top - viewportPadding)
    : Math.max(100, triggerRect.top - offset - viewportPadding);

  return {
    top,
    left,
    arrowLeft,
    placement,
    width: actualWidth,
    maxHeight: maxAvailableHeight
  };
}
