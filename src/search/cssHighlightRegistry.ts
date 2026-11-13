/**
 * Central CSS Custom Highlight API Registry & Range.getClientRects() Fallback Utilities
 * Keeps Quranic text in a single unbroken TextNode so OpenType ligatures & calt/liga shaping
 * remain 100% intact across Hafs and Warsh fonts.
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

const dynamicStyleBuckets = new Set<string>();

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

function ensureDynamicHighlightCssRule(bucket: HighlightBucketStyle): void {
  if (typeof document === 'undefined') return;
  if (BUCKET_BY_NAME.has(bucket.bucketName) || dynamicStyleBuckets.has(bucket.bucketName)) return;

  dynamicStyleBuckets.add(bucket.bucketName);
  let styleEl = document.getElementById('quran-dynamic-highlights') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'quran-dynamic-highlights';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent +=
    `\n::highlight(${bucket.bucketName}) { background-color: ${bucket.lightBg}; color: inherit; }` +
    `\nhtml.dark ::highlight(${bucket.bucketName}), html[data-theme="dark"] ::highlight(${bucket.bucketName}) { background-color: ${bucket.darkBg}; color: inherit; }`;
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
      const customBucket: HighlightBucketStyle = {
        bucketName: key,
        lightBg,
        darkBg,
        priority: 15 + (Math.abs(termIndex) % 10),
      };
      ensureDynamicHighlightCssRule(customBucket);
      return customBucket;
    }
  }

  const safeIdx = Math.abs(termIndex) % 5;
  return BUCKET_BY_NAME.get(`quran-hl-${safeIdx}`)!;
}

export function isDarkThemeActive(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  return root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark';
}

export function supportsCssCustomHighlightApi(): boolean {
  if (typeof window === 'undefined') return false;
  if ((window as { __QURAN_HIGHLIGHT_FORCE_FALLBACK__?: boolean }).__QURAN_HIGHLIGHT_FORCE_FALLBACK__) {
    return false;
  }
  return (
    typeof CSS !== 'undefined' &&
    'highlights' in CSS &&
    typeof (globalThis as { Highlight?: unknown }).Highlight === 'function'
  );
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

class CssHighlightManager {
  private instanceRanges = new Map<string, RegisteredRangeEntry[]>();
  private bucketHighlights = new Map<string, Set<Range>>();
  private bucketPriorities = new Map<string, number>();

  public setInstanceHighlights(
    instanceId: string,
    entries: RegisteredRangeEntry[]
  ): void {
    this.clearInstance(instanceId);
    if (!entries || entries.length === 0 || !supportsCssCustomHighlightApi()) return;

    const registry = (CSS as unknown as { highlights: Map<string, Set<Range> & { priority?: number }> }).highlights;
    const HighlightCtor = (globalThis as unknown as {
      Highlight: new (...ranges: Range[]) => Set<Range> & { priority?: number };
    }).Highlight;

    this.instanceRanges.set(instanceId, entries);

    for (const entry of entries) {
      let hl = this.bucketHighlights.get(entry.bucketName);
      if (!hl) {
        const created = new HighlightCtor();
        created.priority = entry.priority;
        hl = created;
        this.bucketHighlights.set(entry.bucketName, hl);
        this.bucketPriorities.set(entry.bucketName, entry.priority);
        registry.set(entry.bucketName, created);
      }
      hl.add(entry.range);
    }
  }

  public clearInstance(instanceId: string): void {
    const prev = this.instanceRanges.get(instanceId);
    if (!prev) return;
    this.instanceRanges.delete(instanceId);

    const registry =
      typeof CSS !== 'undefined' && 'highlights' in CSS
        ? (CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights
        : null;

    const touchedBuckets = new Set<string>();
    for (const entry of prev) {
      const hl = this.bucketHighlights.get(entry.bucketName);
      if (hl) {
        hl.delete(entry.range);
        touchedBuckets.add(entry.bucketName);
      }
    }

    for (const bucketName of touchedBuckets) {
      const hl = this.bucketHighlights.get(bucketName);
      if (hl && hl.size === 0) {
        this.bucketHighlights.delete(bucketName);
        this.bucketPriorities.delete(bucketName);
        registry?.delete(bucketName);
      }
    }
  }

  public getDebugStats(): {
    instanceCount: number;
    bucketCount: number;
    totalRanges: number;
  } {
    let totalRanges = 0;
    for (const hl of this.bucketHighlights.values()) {
      totalRanges += hl.size;
    }
    return {
      instanceCount: this.instanceRanges.size,
      bucketCount: this.bucketHighlights.size,
      totalRanges,
    };
  }
}

export const cssHighlightRegistry = new CssHighlightManager();

/**
 * Finds the nearest horizontal clipping ancestor (e.g. truncate / overflow-hidden)
 * so fallback rects never paint outside clipped containers.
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
 * Measures client rects for Range.getClientRects() fallback relative to probeEl,
 * compensating accurately for CSS zoom and horizontal clipping containers.
 */
export function computeFallbackClientRects(
  textHost: HTMLElement,
  probeEl: HTMLElement,
  segments: TextHighlightSegment[],
  resolveBg: (seg: TextHighlightSegment) => string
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

    const bg = resolveBg(seg);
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

      if (relWidth <= 0.25 || relHeight <= 0.25) continue;

      const dedupeKey = `${Math.round(relLeft * 2)}:${Math.round(relTop * 2)}:${Math.round(relWidth * 2)}:${Math.round(relHeight * 2)}:${seg.termIndex ?? 0}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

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
