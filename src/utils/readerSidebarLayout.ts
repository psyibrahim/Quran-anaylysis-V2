/**
 * Pure space-driven layout calculation for the QuranReader right sidebar.
 *
 * Visibility is decided solely from the actual measured container width in CSS
 * layout pixels (via ResizeObserver), never from a hardcoded viewport breakpoint
 * or zoom percentage alone. This behaves consistently under:
 * - Browser native zoom
 * - CSS root zoom (document.documentElement.style.zoom)
 * - Electron setZoomFactor
 * - Arbitrary window resizing and split-screen panes
 */

export const READER_SIDEBAR_MIN_WIDTH = 280;
export const READER_SIDEBAR_DEFAULT_WIDTH = 300;
export const READER_SIDEBAR_SEARCH_DEFAULT_WIDTH = 360;
export const READER_SIDEBAR_MAX_WIDTH = 560;
export const READER_SIDEBAR_LAYOUT_GAP = 20;
export const READER_MIN_CANVAS_WIDTH = 460;
export const READER_SIDEBAR_MAX_WIDTH_RATIO = 0.44;

/**
 * Minimum actual container width (CSS px) required to display the expanded
 * right sidebar alongside the Quran reading canvas without overlap, clipping,
 * or cramped lines: 280 + 20 + 460 = 760px.
 */
export const READER_SIDEBAR_INLINE_MIN_CONTAINER_WIDTH =
  READER_SIDEBAR_MIN_WIDTH + READER_SIDEBAR_LAYOUT_GAP + READER_MIN_CANVAS_WIDTH;

export interface ReaderSidebarLayoutInput {
  containerWidth: number;
  preferredSidebarWidth: number;
}

export interface ReaderSidebarLayoutResult {
  canShowInlineSidebar: boolean;
  effectiveSidebarWidth: number;
  maxInlineSidebarWidth: number;
  availableCanvasWidth: number;
}

/**
 * Estimates initial available container width before ResizeObserver fires.
 * Accounts for inline CSS zoom on <html> and App.tsx max-w-[1600px] paddings.
 */
export function estimateInitialReaderContainerWidth(): number {
  if (typeof window === 'undefined') return 1280;
  const zoomStr =
    typeof document !== 'undefined' ? document.documentElement.style.zoom : '';
  const zoomNum = parseFloat(zoomStr);
  const zoom = Number.isFinite(zoomNum) && zoomNum > 0 ? zoomNum : 1;
  const effectiveViewport = window.innerWidth / zoom;
  const horizontalPadding =
    effectiveViewport >= 1024 ? 48 : effectiveViewport >= 640 ? 40 : 24;
  return Math.max(0, Math.floor(Math.min(1600, effectiveViewport) - horizontalPadding));
}

export function computeReaderSidebarLayout(
  input: ReaderSidebarLayoutInput
): ReaderSidebarLayoutResult {
  const safeContainerWidth =
    Number.isFinite(input.containerWidth) && input.containerWidth > 0
      ? input.containerWidth
      : 0;
  const clampedPreferred = Math.min(
    READER_SIDEBAR_MAX_WIDTH,
    Math.max(READER_SIDEBAR_MIN_WIDTH, input.preferredSidebarWidth)
  );

  const canShowInlineSidebar =
    safeContainerWidth >= READER_SIDEBAR_INLINE_MIN_CONTAINER_WIDTH;

  if (!canShowInlineSidebar) {
    return {
      canShowInlineSidebar: false,
      effectiveSidebarWidth: clampedPreferred,
      maxInlineSidebarWidth: 0,
      availableCanvasWidth: safeContainerWidth,
    };
  }

  const maxByCanvas = Math.floor(
    safeContainerWidth - READER_SIDEBAR_LAYOUT_GAP - READER_MIN_CANVAS_WIDTH
  );
  const maxByRatio = Math.floor(safeContainerWidth * READER_SIDEBAR_MAX_WIDTH_RATIO);
  const maxInlineSidebarWidth = Math.max(
    READER_SIDEBAR_MIN_WIDTH,
    Math.min(READER_SIDEBAR_MAX_WIDTH, maxByCanvas, maxByRatio)
  );
  const effectiveSidebarWidth = Math.min(maxInlineSidebarWidth, clampedPreferred);
  const availableCanvasWidth = Math.max(
    READER_MIN_CANVAS_WIDTH,
    Math.floor(safeContainerWidth - READER_SIDEBAR_LAYOUT_GAP - effectiveSidebarWidth)
  );

  return {
    canShowInlineSidebar: true,
    effectiveSidebarWidth,
    maxInlineSidebarWidth,
    availableCanvasWidth,
  };
}
