import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildHighlightSegments,
  buildLayeredHighlightSpans,
  HighlightSpanInput,
  TextHighlightSegment,
} from '../../search/highlightSpans';
import {
  computeFallbackClientRects,
  createRangeFromUtf16Offsets,
  cssHighlightRegistry,
  FallbackHighlightRect,
  isDarkThemeActive,
  RegisteredRangeEntry,
  resolveHighlightBucket,
  supportsCssCustomHighlightApi,
} from '../../search/cssHighlightRegistry';

interface HighlightedQuranTextProps {
  text: string;
  spans: HighlightSpanInput[];
  /** Custom class for highlight color mapping (e.g. bg-[#...]/NN). */
  markClassName?: string;
  /** Optional per-segment class resolver (e.g. per-term color palette). */
  getMarkClassName?: (segment: TextHighlightSegment) => string;
  /** Optional title resolver for matched segments. */
  getMarkTitle?: (segment: TextHighlightSegment) => string | undefined;
  /** Optional click handler on matched segments. */
  onMarkClick?: (e: React.MouseEvent<HTMLElement>, segment: TextHighlightSegment) => void;
  /** Optional override to force Range.getClientRects() fallback mode (primarily for testing). */
  forceFallback?: boolean;
}

/**
 * Renders Quranic or Arabic text in a single unbroken TextNode so OpenType ligatures
 * (calt, liga, rlig, mark/mkmk) in Hafs and Warsh fonts remain 100% intact.
 *
 * Primary engine: CSS Custom Highlight API (CSS.highlights + ::highlight()).
 * Fallback engine: Range.getClientRects() background overlay layer (never <mark>).
 */
export const HighlightedQuranText: React.FC<HighlightedQuranTextProps> = ({
  text,
  spans,
  markClassName,
  getMarkClassName,
  getMarkTitle,
  onMarkClick,
  forceFallback,
}) => {
  const instanceId = useId();
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const textHostRef = useRef<HTMLSpanElement | null>(null);
  const probeRef = useRef<HTMLSpanElement | null>(null);

  const [hoverTitle, setHoverTitle] = useState<string | undefined>(undefined);
  const [fallbackRects, setFallbackRects] = useState<FallbackHighlightRect[]>([]);

  // Keep buildHighlightSegments computed for contiguous invariant compatibility
  const segments = useMemo(
    () => buildHighlightSegments(text, spans),
    [text, spans]
  );

  // Layered non-overlapping UTF-16 match spans preserving distinct "/" query colors
  const layeredSegments = useMemo(
    () => buildLayeredHighlightSpans(text, spans),
    [text, spans]
  );

  const hasMatches = layeredSegments.length > 0 && segments.some(s => s.isMatch);
  const useFallback = Boolean(forceFallback) || !supportsCssCustomHighlightApi();

  const resolveSegmentClass = useCallback(
    (seg: TextHighlightSegment): string | undefined => {
      if (getMarkClassName) return getMarkClassName(seg);
      return markClassName;
    },
    [getMarkClassName, markClassName]
  );

  const matchSpansSummary = useMemo(() => {
    if (!hasMatches) return undefined;
    return layeredSegments
      .map(s => `${s.start}-${s.end}:${s.termIndex ?? 0}`)
      .join(',');
  }, [hasMatches, layeredSegments]);

  // Primary Path: Register live DOM Ranges into CSS.highlights
  useLayoutEffect(() => {
    if (useFallback || !hasMatches || !textHostRef.current) {
      cssHighlightRegistry.clearInstance(instanceId);
      return;
    }

    const entries: RegisteredRangeEntry[] = [];
    for (const seg of layeredSegments) {
      const range = createRangeFromUtf16Offsets(textHostRef.current, seg.start, seg.end);
      if (!range) continue;
      const cls = resolveSegmentClass(seg);
      const bucket = resolveHighlightBucket(cls, seg.termIndex ?? 0);
      entries.push({
        bucketName: bucket.bucketName,
        range,
        priority: bucket.priority,
      });
    }

    cssHighlightRegistry.setInstanceHighlights(instanceId, entries);

    return () => {
      cssHighlightRegistry.clearInstance(instanceId);
    };
  }, [instanceId, useFallback, hasMatches, text, layeredSegments, resolveSegmentClass]);

  // Fallback Path: Range.getClientRects() measurement & reactive recalculation
  const recomputeFallback = useCallback(() => {
    if (!useFallback || !hasMatches || !textHostRef.current || !probeRef.current) {
      setFallbackRects(prev => (prev.length === 0 ? prev : []));
      return;
    }

    const dark = isDarkThemeActive();
    const nextRects = computeFallbackClientRects(
      textHostRef.current,
      probeRef.current,
      layeredSegments,
      seg => {
        const cls = resolveSegmentClass(seg);
        const bucket = resolveHighlightBucket(cls, seg.termIndex ?? 0);
        return dark ? bucket.darkBg : bucket.lightBg;
      }
    );

    setFallbackRects(nextRects);
  }, [useFallback, hasMatches, layeredSegments, resolveSegmentClass]);

  useLayoutEffect(() => {
    if (!useFallback || !hasMatches) {
      setFallbackRects(prev => (prev.length === 0 ? prev : []));
      return;
    }
    recomputeFallback();
  }, [useFallback, hasMatches, text, recomputeFallback]);

  useEffect(() => {
    if (!useFallback || !hasMatches) return;

    let cancelled = false;
    let rafId: number | null = null;

    const scheduleRecompute = () => {
      if (cancelled) return;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (!cancelled) recomputeFallback();
      });
    };

    // Recalculate once custom Quranic fonts finish loading
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) recomputeFallback();
      }).catch(() => {});
    }

    // Find nearest non-inline ancestor so ResizeObserver fires even when host/parent are inline spans
    let blockAncestor: HTMLElement | null = hostRef.current?.parentElement ?? null;
    while (
      blockAncestor &&
      blockAncestor !== document.body &&
      window.getComputedStyle(blockAncestor).display === 'inline'
    ) {
      blockAncestor = blockAncestor.parentElement;
    }

    // Recalculate on container / parent / block ancestor resize (sidebar resizing, text wrapping, responsive layout)
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleRecompute);
      if (hostRef.current) ro.observe(hostRef.current);
      if (hostRef.current?.parentElement) ro.observe(hostRef.current.parentElement);
      if (blockAncestor && blockAncestor !== hostRef.current?.parentElement) {
        ro.observe(blockAncestor);
      }
    }

    // Recalculate on root theme / riwaya / font-scale / UI-zoom or container fontSize style changes
    let mo: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      mo = new MutationObserver(scheduleRecompute);
      mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['style', 'class', 'data-theme', 'data-riwaya'],
      });
      if (hostRef.current?.parentElement) {
        mo.observe(hostRef.current.parentElement, {
          attributes: true,
          attributeFilter: ['style', 'class'],
        });
      }
      if (blockAncestor && blockAncestor !== hostRef.current?.parentElement) {
        mo.observe(blockAncestor, {
          attributes: true,
          attributeFilter: ['style', 'class'],
        });
      }
    }

    window.addEventListener('resize', scheduleRecompute, { passive: true });

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro?.disconnect();
      mo?.disconnect();
      window.removeEventListener('resize', scheduleRecompute);
    };
  }, [useFallback, hasMatches, recomputeFallback]);

  // Pointer hit-testing for optional getMarkTitle / onMarkClick without splitting TextNode
  const findSegmentAtPoint = useCallback(
    (clientX: number, clientY: number): TextHighlightSegment | null => {
      if (!textHostRef.current || layeredSegments.length === 0) return null;
      for (const seg of layeredSegments) {
        const range = createRangeFromUtf16Offsets(textHostRef.current, seg.start, seg.end);
        if (!range) continue;
        const rects = range.getClientRects();
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (
            clientX >= r.left - 1 &&
            clientX <= r.right + 1 &&
            clientY >= r.top - 1 &&
            clientY <= r.bottom + 1
          ) {
            return seg;
          }
        }
      }
      return null;
    },
    [layeredSegments]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (!getMarkTitle) return;
      const seg = findSegmentAtPoint(e.clientX, e.clientY);
      const nextTitle = seg ? getMarkTitle(seg) : undefined;
      setHoverTitle(prev => (prev === nextTitle ? prev : nextTitle));
    },
    [getMarkTitle, findSegmentAtPoint]
  );

  const handleMouseLeave = useCallback(() => {
    setHoverTitle(undefined);
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (!onMarkClick) return;
      const seg = findSegmentAtPoint(e.clientX, e.clientY);
      if (seg) {
        onMarkClick(e, seg);
      }
    },
    [onMarkClick, findSegmentAtPoint]
  );

  if (!text) return null;

  return (
    <span
      ref={hostRef}
      data-testid={hasMatches ? 'exact-search-highlight' : undefined}
      data-highlight-engine={
        !hasMatches ? 'none' : useFallback ? 'client-rects-fallback' : 'css-highlight'
      }
      data-match-count={hasMatches ? layeredSegments.length : undefined}
      data-match-spans={matchSpansSummary}
      style={useFallback && hasMatches ? { position: 'relative', isolation: 'isolate' } : undefined}
      title={hoverTitle}
      onMouseMove={getMarkTitle && hasMatches ? handleMouseMove : undefined}
      onMouseLeave={getMarkTitle && hasMatches ? handleMouseLeave : undefined}
      onClick={onMarkClick && hasMatches ? handleClick : undefined}
    >
      {useFallback && hasMatches && (
        <>
          <span
            ref={probeRef}
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: '10px',
              height: '10px',
              visibility: 'hidden',
              pointerEvents: 'none',
            }}
          />
          <span aria-hidden="true" style={{ pointerEvents: 'none' }}>
            {fallbackRects.map((rect, idx) => (
              <span
                key={idx}
                data-testid="exact-search-highlight-rect"
                data-match-start={rect.start}
                data-match-end={rect.end}
                data-term-index={rect.termIndex}
                style={{
                  position: 'absolute',
                  zIndex: -1,
                  left: `${rect.left}px`,
                  top: `${rect.top}px`,
                  width: `${rect.width}px`,
                  height: `${rect.height}px`,
                  backgroundColor: rect.backgroundColor,
                  borderRadius: '2px',
                  pointerEvents: 'none',
                }}
              />
            ))}
          </span>
        </>
      )}
      <span ref={textHostRef}>{text}</span>
    </span>
  );
};
