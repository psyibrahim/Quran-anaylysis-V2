/**
 * Central Range.getClientRects() Highlight Layer Utilities & Shared Layout Observer Hub
 *
 * Keeps Quranic text in a single unbroken TextNode rendered purely by the browser's
 * native OpenType shaper (calt, liga, rlig, mark/mkmk) without CSS.highlights paint clipping
 * and without DOM splitting (<mark>).
 */

import { TextHighlightSegment } from './highlightSpans';

export interface HighlightBucketStyle {
  bucketName: string;
  lightBg: string;
  darkBg: string;
  priority: number;
}

export interface RegisteredRangeEntry {
  bucketName: string;
  range: Range;
  priority: number;
}

export interface FallbackHighlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
  backgroundColor: string;
  start: number;
  end: number;
  termIndex: number;
  segment: TextHighlightSegment;
}

export const STATIC_HIGHLIGHT_BUCKETS: readonly HighlightBucketStyle[] = [
  {
    bucketName: 'quran-hl-0',
    lightBg: 'rgba(184, 147, 95, 0.32)',
    darkBg: 'rgba(197, 161, 106, 0.32)',
    priority: 10,
  },
  {
    bucketName: 'quran-hl-1',
    lightBg: 'rgba(26, 92, 92, 0.24)',
    darkBg: 'rgba(43, 116, 112, 0.38)',
    priority: 11,
  },
  {
    bucketName: 'quran-hl-2',
    lightBg: 'rgba(58, 74, 71, 0.22)',
    darkBg: 'rgba(110, 139, 133, 0.35)',
    priority: 12,
  },
  {
    bucketName: 'quran-hl-3',
    lightBg: 'rgba(122, 74, 58, 0.24)',
    darkBg: 'rgba(160, 107, 91, 0.36)',
    priority: 13,
  },
  {
    bucketName: 'quran-hl-4',
    lightBg: 'rgba(19, 71, 71, 0.24)',
    darkBg: 'rgba(58, 132, 116, 0.36)',
    priority: 14,
  },
  {
    bucketName: 'quran-hl-muted',
    lightBg: 'rgba(184, 147, 95, 0.15)',
    darkBg: 'rgba(184, 147, 95, 0.15)',
    priority: 5,
  },
  {
    bucketName: 'quran-hl-emerald',
    lightBg: 'rgba(157, 195, 188, 0.70)',
    darkBg: 'rgba(43, 116, 112, 0.45)',
    priority: 20,
  },
];

const BUCKET_BY_NAME = new Map<string, HighlightBucketStyle>(
  STATIC_HIGHLIGHT_BUCKETS.map(b => [b.bucketName, b])
);

function hexToRgba(hex: string, alphaPercent: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const a = Math.max(0, Math.min(1, alphaPercent / 100));
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

/**
 * Maps an inline highlight Tailwind class string (or termIndex) to a stable highlight bucket.
 */
export function resolveHighlightBucket(
  className?: string,
  termIndex = 0
): HighlightBucketStyle {
  if (className) {
    if (className.includes('#B8935F]/15')) return BUCKET_BY_NAME.get('quran-hl-muted')!;
    if (className.includes('bg-emerald-300/70') || className.includes('bg-emerald-500/45')) {
      return BUCKET_BY_NAME.get('quran-hl-emerald')!;
    }
    if (className.includes('#B8935F]/32')) return BUCKET_BY_NAME.get('quran-hl-0')!;
    if (className.includes('#1A5C5C]/24')) return BUCKET_BY_NAME.get('quran-hl-1')!;
    if (className.includes('#3A4A47]/22')) return BUCKET_BY_NAME.get('quran-hl-2')!;
    if (className.includes('#7A4A3A]/24')) return BUCKET_BY_NAME.get('quran-hl-3')!;
    if (className.includes('#134747]/24')) return BUCKET_BY_NAME.get('quran-hl-4')!;

    // Parse arbitrary Tailwind bg-[#HEX]/OPACITY classes cleanly
    const lightMatch = className.match(/(?:^|\s)bg-\[(#[0-9a-fA-F]{3,6})\]\/(\d+)/);
    const darkMatch = className.match(/dark:bg-\[(#[0-9a-fA-F]{3,6})\]\/(\d+)/);
    if (lightMatch) {
      const lightBg = hexToRgba(lightMatch[1], Number(lightMatch[2]));
      const darkBg = darkMatch ? hexToRgba(darkMatch[1], Number(darkMatch[2])) : lightBg;
      const key = `quran-hl-custom-${lightMatch[1].slice(1)}-${lightMatch[2]}-${darkMatch ? darkMatch[1].slice(1) + '-' + darkMatch[2] : 'same'}`.toLowerCase();
      return {
        bucketName: key,
        lightBg,
        darkBg,
        priority: 15 + (Math.abs(termIndex) % 10),
      };
    }
  }

  const safeIdx = Math.abs(termIndex) % 5;
  return BUCKET_BY_NAME.get(`quran-hl-${safeIdx}`)!;
}

/**
 * Threshold in un-zoomed CSS pixels below/at which sub-glyph ligature rects
 * need stronger fill contrast and square corners (0px radius) for visibility.
 */
export const NARROW_HIGHLIGHT_MAX_CSS_WIDTH = 4;

const NARROW_HIGHLIGHT_BUCKET_OVERRIDES: Record<string, { lightBg: string; darkBg: string }> = {
  'quran-hl-0': {
    lightBg: 'rgba(184, 134, 59, 0.66)',
    darkBg: 'rgba(176, 134, 68, 0.64)',
  },
  'quran-hl-1': {
    lightBg: 'rgba(26, 92, 92, 0.60)',
    darkBg: 'rgba(43, 116, 112, 0.66)',
  },
  'quran-hl-2': {
    lightBg: 'rgba(58, 74, 71, 0.60)',
    darkBg: 'rgba(92, 122, 116, 0.64)',
  },
  'quran-hl-3': {
    lightBg: 'rgba(122, 74, 58, 0.60)',
    darkBg: 'rgba(154, 100, 84, 0.64)',
  },
  'quran-hl-4': {
    lightBg: 'rgba(19, 71, 71, 0.60)',
    darkBg: 'rgba(58, 132, 116, 0.64)',
  },
  'quran-hl-muted': {
    lightBg: 'rgba(184, 147, 95, 0.35)',
    darkBg: 'rgba(184, 147, 95, 0.35)',
  },
  'quran-hl-emerald': {
    lightBg: 'rgba(116, 184, 172, 0.68)',
    darkBg: 'rgba(43, 116, 112, 0.66)',
  },
};

/**
 * Resolves a higher-contrast background fill for narrow (<= 4 CSS px) highlight rects
 * without expanding geometry or obscuring foreground Quranic text.
 */
export function resolveNarrowHighlightBg(
  bucket: HighlightBucketStyle,
  dark: boolean
): string {
  const override = NARROW_HIGHLIGHT_BUCKET_OVERRIDES[bucket.bucketName];
  if (override) {
    return dark ? override.darkBg : override.lightBg;
  }

  const base = dark ? bucket.darkBg : bucket.lightBg;
  const match = base.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/i);
  if (match) {
    const alpha = Number(match[4]);
    const boosted = Number.isFinite(alpha)
      ? Math.min(0.7, Math.max(0.62, alpha))
      : 0.65;
    return `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${Number(boosted.toFixed(3))})`;
  }

  return base;
}

export function isDarkThemeActive(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  return root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark';
}

/**
 * CSS.highlights causes Chromium Blink to horizontally clip OpenType ligatures at sub-cluster Range boundaries.
 * Disabled for Quranic text so the separated Range.getClientRects() background layer always handles rendering.
 */
export function supportsCssCustomHighlightApi(): boolean {
  return false;
}

/**
 * Locates exact UTF-16 [start, end) offsets across one or more TextNodes inside root
 * without mutating or splitting the DOM text.
 */
export function createRangeFromUtf16Offsets(
  root: Node,
  start: number,
  end: number
): Range | null {
  if (typeof document === 'undefined' || end <= start) return null;

  // Fast path: single direct text node child
  if (root.nodeType === Node.TEXT_NODE) {
    const len = root.textContent?.length ?? 0;
    const s = Math.max(0, Math.min(start, len));
    const e = Math.max(s, Math.min(end, len));
    if (e <= s) return null;
    const range = document.createRange();
    range.setStart(root, s);
    range.setEnd(root, e);
    return range;
  }

  if (root.childNodes.length === 1 && root.firstChild?.nodeType === Node.TEXT_NODE) {
    const tn = root.firstChild;
    const len = tn.textContent?.length ?? 0;
    const s = Math.max(0, Math.min(start, len));
    const e = Math.max(s, Math.min(end, len));
    if (e <= s) return null;
    const range = document.createRange();
    range.setStart(tn, s);
    range.setEnd(tn, e);
    return range;
  }

  // General path: walk multiple TextNodes without splitting them
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;

  let current = walker.nextNode() as Text | null;
  while (current) {
    const len = current.textContent?.length ?? 0;
    const nodeStart = pos;
    const nodeEnd = pos + len;

    if (!startNode && start >= nodeStart && start <= nodeEnd) {
      startNode = current;
      startOffset = start - nodeStart;
    }
    if (startNode && end >= nodeStart && end <= nodeEnd) {
      endNode = current;
      endOffset = end - nodeStart;
      break;
    }

    pos = nodeEnd;
    current = walker.nextNode() as Text | null;
  }

  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

/**
 * Inert compatibility stub so no external consumer accidentally registers Quranic Ranges into CSS.highlights.
 */
class CssHighlightManager {
  public setInstanceHighlights(_instanceId: string, _entries: RegisteredRangeEntry[]): void {
    // Intentionally disabled: Quranic highlighting uses the separated Range.getClientRects() background layer.
  }

  public clearInstance(_instanceId: string): void {
    // No-op
  }

  public getDebugStats(): {
    instanceCount: number;
    bucketCount: number;
    totalRanges: number;
  } {
    return {
      instanceCount: 0,
      bucketCount: 0,
      totalRanges: 0,
    };
  }
}

export const cssHighlightRegistry = new CssHighlightManager();

/**
 * Finds the nearest horizontal clipping ancestor (e.g. truncate / overflow-hidden)
 * so highlight rects never paint outside clipped containers.
 */
function findHorizontalClipRect(el: Element): DOMRect | null {
  let cur: Element | null = el.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const ox = style.overflowX;
    if (ox === 'hidden' || ox === 'clip') {
      return cur.getBoundingClientRect();
    }
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Measures client rects for Range.getClientRects() background highlights relative to probeEl,
 * compensating accurately for CSS zoom and horizontal clipping containers.
 */
export function computeFallbackClientRects(
  textHost: HTMLElement,
  probeEl: HTMLElement,
  segments: TextHighlightSegment[],
  resolveBg: (seg: TextHighlightSegment, cssWidth?: number) => string
): FallbackHighlightRect[] {
  const probeRect = probeEl.getBoundingClientRect();
  if (probeRect.width <= 0 || probeRect.height <= 0) {
    return [];
  }

  const scaleX = probeRect.width / 10;
  const scaleY = probeRect.height / 10;
  if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY) || scaleX <= 0 || scaleY <= 0) {
    return [];
  }

  const clipRect = findHorizontalClipRect(textHost);
  const results: FallbackHighlightRect[] = [];
  const seenKeys = new Set<string>();

  for (const seg of segments) {
    if (!seg.isMatch) continue;
    const range = createRangeFromUtf16Offsets(textHost, seg.start, seg.end);
    if (!range) continue;

    const rawRects = range.getClientRects();
    for (let i = 0; i < rawRects.length; i++) {
      const rect = rawRects[i];
      if (rect.width <= 0 || rect.height <= 0) continue;

      let left = rect.left;
      let right = rect.right;
      if (clipRect) {
        left = Math.max(left, clipRect.left);
        right = Math.min(right, clipRect.right);
        if (right <= left) continue;
      }

      const relLeft = (left - probeRect.left) / scaleX;
      const relTop = (rect.top - probeRect.top) / scaleY;
      const relWidth = (right - left) / scaleX;
      const relHeight = rect.height / scaleY;

      if (relWidth <= 0.1 || relHeight <= 0.25) continue;

      const dedupeKey = `${Math.round(relLeft * 2)}:${Math.round(relTop * 2)}:${Math.round(relWidth * 2)}:${Math.round(relHeight * 2)}:${seg.termIndex ?? 0}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const bg = resolveBg(seg, relWidth);

      results.push({
        left: relLeft,
        top: relTop,
        width: relWidth,
        height: relHeight,
        backgroundColor: bg,
        start: seg.start,
        end: seg.end,
        termIndex: seg.termIndex ?? 0,
        segment: seg,
      });
    }
  }

  return results;
}

export function areHighlightRectsEqual(
  a: FallbackHighlightRect[],
  b: FallbackHighlightRect[]
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const r1 = a[i];
    const r2 = b[i];
    if (
      r1.start !== r2.start ||
      r1.end !== r2.end ||
      r1.termIndex !== r2.termIndex ||
      r1.backgroundColor !== r2.backgroundColor ||
      Math.abs(r1.left - r2.left) > 0.05 ||
      Math.abs(r1.top - r2.top) > 0.05 ||
      Math.abs(r1.width - r2.width) > 0.05 ||
      Math.abs(r1.height - r2.height) > 0.05
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Shared singleton coordinator that multiplexes ResizeObserver, MutationObserver,
 * window resize, and font-loading updates across all active HighlightedQuranText instances.
 * Prevents creating hundreds of redundant observers when rendering full-surah results.
 */
class HighlightLayoutCoordinator {
  private allCallbacks = new Set<() => void>();
  private resizeCallbacksByTarget = new Map<Element, Set<() => void>>();
  private mutationCallbacksByTarget = new Map<Element, Set<() => void>>();
  private pendingCallbacks = new Set<() => void>();

  private resizeObserver: ResizeObserver | null = null;
  private rootMutationObserver: MutationObserver | null = null;
  private targetMutationObserver: MutationObserver | null = null;
  private windowResizeBound = false;
  private fontsBound = false;
  private rafId: number | null = null;

  private scheduleCallbacks(callbacks: Iterable<() => void>): void {
    for (const cb of callbacks) {
      this.pendingCallbacks.add(cb);
    }
    if (this.pendingCallbacks.size === 0 || this.rafId !== null) return;

    const scheduleFrame =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (fn: () => void) => setTimeout(fn, 0) as unknown as number;

    this.rafId = scheduleFrame(() => {
      this.rafId = null;
      const batch = Array.from(this.pendingCallbacks);
      this.pendingCallbacks.clear();
      for (const cb of batch) {
        if (this.allCallbacks.has(cb)) {
          cb();
        }
      }
    });
  }

  private handleWindowResize = (): void => {
    this.scheduleCallbacks(this.allCallbacks);
  };

  private handleFontsDone = (): void => {
    this.scheduleCallbacks(this.allCallbacks);
  };

  private ensureGlobalListeners(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    if (!this.windowResizeBound) {
      window.addEventListener('resize', this.handleWindowResize, { passive: true });
      this.windowResizeBound = true;
    }

    if (!this.rootMutationObserver && typeof MutationObserver !== 'undefined') {
      this.rootMutationObserver = new MutationObserver(() => {
        this.scheduleCallbacks(this.allCallbacks);
      });
      this.rootMutationObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['style', 'class', 'data-theme', 'data-riwaya'],
      });
    }

    if (!this.fontsBound && document.fonts) {
      this.fontsBound = true;
      document.fonts.ready?.then(this.handleFontsDone).catch(() => {});
      if (typeof document.fonts.addEventListener === 'function') {
        document.fonts.addEventListener('loadingdone', this.handleFontsDone);
      }
    }
  }

  private teardownGlobalListenersIfIdle(): void {
    if (this.allCallbacks.size > 0) return;

    if (this.rafId !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.rafId);
      } else {
        clearTimeout(this.rafId);
      }
      this.rafId = null;
    }
    this.pendingCallbacks.clear();

    if (this.windowResizeBound && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleWindowResize);
      this.windowResizeBound = false;
    }

    if (this.rootMutationObserver) {
      this.rootMutationObserver.disconnect();
      this.rootMutationObserver = null;
    }

    if (this.targetMutationObserver) {
      this.targetMutationObserver.disconnect();
      this.targetMutationObserver = null;
    }

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.fontsBound && typeof document !== 'undefined' && document.fonts) {
      if (typeof document.fonts.removeEventListener === 'function') {
        document.fonts.removeEventListener('loadingdone', this.handleFontsDone);
      }
      this.fontsBound = false;
    }
  }

  private ensureResizeObserver(): ResizeObserver | null {
    if (typeof ResizeObserver === 'undefined') return null;
    if (!this.resizeObserver) {
      this.resizeObserver = new ResizeObserver(entries => {
        for (const entry of entries) {
          const cbs = this.resizeCallbacksByTarget.get(entry.target);
          if (cbs) {
            this.scheduleCallbacks(cbs);
          }
        }
      });
    }
    return this.resizeObserver;
  }

  private ensureTargetMutationObserver(): MutationObserver | null {
    if (typeof MutationObserver === 'undefined') return null;
    if (!this.targetMutationObserver) {
      this.targetMutationObserver = new MutationObserver(records => {
        for (const rec of records) {
          if (rec.target instanceof Element) {
            const cbs = this.mutationCallbacksByTarget.get(rec.target);
            if (cbs) {
              this.scheduleCallbacks(cbs);
            }
          }
        }
      });
    }
    return this.targetMutationObserver;
  }

  public subscribe(
    resizeTargets: Array<Element | null | undefined>,
    mutationTargets: Array<Element | null | undefined>,
    callback: () => void
  ): () => void {
    this.allCallbacks.add(callback);
    this.ensureGlobalListeners();

    const uniqueResize = Array.from(new Set(resizeTargets.filter((el): el is Element => Boolean(el))));
    const ro = uniqueResize.length > 0 ? this.ensureResizeObserver() : null;
    for (const target of uniqueResize) {
      let set = this.resizeCallbacksByTarget.get(target);
      if (!set) {
        set = new Set();
        this.resizeCallbacksByTarget.set(target, set);
        ro?.observe(target);
      }
      set.add(callback);
    }

    const uniqueMutation = Array.from(new Set(mutationTargets.filter((el): el is Element => Boolean(el))));
    const mo = uniqueMutation.length > 0 ? this.ensureTargetMutationObserver() : null;
    for (const target of uniqueMutation) {
      let set = this.mutationCallbacksByTarget.get(target);
      if (!set) {
        set = new Set();
        this.mutationCallbacksByTarget.set(target, set);
        mo?.observe(target, { attributes: true, attributeFilter: ['style', 'class'] });
      }
      set.add(callback);
    }

    return () => {
      this.allCallbacks.delete(callback);
      this.pendingCallbacks.delete(callback);

      for (const target of uniqueResize) {
        const set = this.resizeCallbacksByTarget.get(target);
        if (set) {
          set.delete(callback);
          if (set.size === 0) {
            this.resizeCallbacksByTarget.delete(target);
            this.resizeObserver?.unobserve(target);
          }
        }
      }

      for (const target of uniqueMutation) {
        const set = this.mutationCallbacksByTarget.get(target);
        if (set) {
          set.delete(callback);
          if (set.size === 0) {
            this.mutationCallbacksByTarget.delete(target);
          }
        }
      }

      // If any mutation targets were removed while others remain, refresh targetMutationObserver cleanly
      if (uniqueMutation.length > 0 && this.targetMutationObserver) {
        this.targetMutationObserver.disconnect();
        for (const target of this.mutationCallbacksByTarget.keys()) {
          this.targetMutationObserver.observe(target, { attributes: true, attributeFilter: ['style', 'class'] });
        }
      }

      this.teardownGlobalListenersIfIdle();
    };
  }
}

const layoutCoordinator = new HighlightLayoutCoordinator();

export function subscribeHighlightLayoutChange(
  resizeTargets: Array<Element | null | undefined>,
  mutationTargets: Array<Element | null | undefined>,
  callback: () => void
): () => void {
  return layoutCoordinator.subscribe(resizeTargets, mutationTargets, callback);
}

