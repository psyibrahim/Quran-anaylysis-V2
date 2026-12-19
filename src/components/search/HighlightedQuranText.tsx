import React, {
  useCallback,
  useEffect,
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
  buildWawVisualChunks,
  WawVisualSplitRange,
} from '../../utils/wawVisualSplit';
import {
  areHighlightRectsEqual,
  computeFallbackClientRects,
  createRangeFromUtf16Offsets,
  FallbackHighlightRect,
  isDarkThemeActive,
  NARROW_HIGHLIGHT_MAX_CSS_WIDTH,
  resolveHighlightBucket,
  resolveNarrowHighlightBg,
  subscribeHighlightLayoutChange,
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
  /** Deprecated optional override kept for backwards prop compatibility. */
  forceFallback?: boolean;
  /** Optional UTF-16 ranges of structurally detached initial Waw prefixes for CSS-only visual separation. */
  wawPrefixRanges?: WawVisualSplitRange[];
}

/**
 * Renders Quranic or Arabic text in a single unbroken TextNode so OpenType ligatures
 * (calt, liga, rlig, mark/mkmk) in Hafs and Warsh fonts remain 100% intact.
 *
 * Highlight engine: Separated Range.getClientRects() background overlay layer (z-index: -1)
 * behind the untouched foreground text run — never splits DOM (<mark>) and never uses CSS.highlights
 * (avoiding Blink's sub-cluster ligature paint clipping).
 */
export const HighlightedQuranText: React.FC<HighlightedQuranTextProps> = ({
  text,
  spans,
  markClassName,
  getMarkClassName,
  getMarkTitle,
  onMarkClick,
  wawPrefixRanges,
}) => {
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const textHostRef = useRef<HTMLSpanElement | null>(null);
  const probeRef = useRef<HTMLSpanElement | null>(null);

  const [hoverTitle, setHoverTitle] = useState<string | undefined>(undefined);
  const [highlightRects, setHighlightRects] = useState<FallbackHighlightRect[]>([]);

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

  const recomputeHighlightRects = useCallback(() => {
    if (!hasMatches || !textHostRef.current || !probeRef.current) {
      setHighlightRects(prev => (prev.length === 0 ? prev : []));
      return;
    }

    const dark = isDarkThemeActive();
    const nextRects = computeFallbackClientRects(
      textHostRef.current,
      probeRef.current,
      layeredSegments,
      (seg, cssWidth) => {
        const cls = resolveSegmentClass(seg);
        const bucket = resolveHighlightBucket(cls, seg.termIndex ?? 0);
        if (!bucket.uniform && typeof cssWidth === 'number' && cssWidth <= NARROW_HIGHLIGHT_MAX_CSS_WIDTH) {
          return resolveNarrowHighlightBg(bucket, dark);
        }
        return dark ? bucket.darkBg : bucket.lightBg;
      }
    );

    setHighlightRects(prev => (areHighlightRectsEqual(prev, nextRects) ? prev : nextRects));
  }, [hasMatches, layeredSegments, resolveSegmentClass]);

  const wawRangesKey = useMemo(() => {
    if (!wawPrefixRanges || wawPrefixRanges.length === 0) return '';
    return wawPrefixRanges.map(r => `${r.start}-${r.end}`).join(',');
  }, [wawPrefixRanges]);

  const visualChunks = useMemo(() => {
    if (!wawPrefixRanges || wawPrefixRanges.length === 0) return null;
    return buildWawVisualChunks(text, wawPrefixRanges);
  }, [text, wawPrefixRanges]);

  // Synchronously measure & update background rects before browser paint
  useLayoutEffect(() => {
    if (!hasMatches) {
      setHighlightRects(prev => (prev.length === 0 ? prev : []));
      return;
    }
    recomputeHighlightRects();
  }, [hasMatches, text, wawRangesKey, recomputeHighlightRects]);

  // Subscribe to shared multiplexed resize, font-scale, theme, riwaya & wrap observer hub
  useEffect(() => {
    if (!hasMatches) return;

    let blockAncestor: HTMLElement | null = hostRef.current?.parentElement ?? null;
    while (
      blockAncestor &&
      blockAncestor !== document.body &&
      window.getComputedStyle(blockAncestor).display === 'inline'
    ) {
      blockAncestor = blockAncestor.parentElement;
    }

    return subscribeHighlightLayoutChange(
      [hostRef.current, hostRef.current?.parentElement, blockAncestor],
      [hostRef.current?.parentElement, blockAncestor],
      recomputeHighlightRects
    );
  }, [hasMatches, recomputeHighlightRects]);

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
      data-highlight-engine={!hasMatches ? 'none' : 'client-rects'}
      data-match-count={hasMatches ? layeredSegments.length : undefined}
      data-match-spans={matchSpansSummary}
      style={hasMatches ? { position: 'relative', isolation: 'isolate' } : undefined}
      title={hoverTitle}
      onMouseMove={getMarkTitle && hasMatches ? handleMouseMove : undefined}
      onMouseLeave={getMarkTitle && hasMatches ? handleMouseLeave : undefined}
      onClick={onMarkClick && hasMatches ? handleClick : undefined}
    >
      {hasMatches && (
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
            {highlightRects.map((rect, idx) => (
              <span
                key={`${rect.start}-${rect.end}-${rect.termIndex}-${idx}`}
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
                  borderRadius: rect.width <= NARROW_HIGHLIGHT_MAX_CSS_WIDTH ? '0px' : '2px',
                  pointerEvents: 'none',
                }}
              />
            ))}
          </span>
        </>
      )}
      <span ref={textHostRef}>
        {visualChunks
          ? visualChunks.map((chunk) =>
              chunk.isWawPrefix ? (
                <span
                  key={`${chunk.start}-${chunk.end}`}
                  data-waw-prefix="true"
                  className="me-[0.18em] text-[#1A5C5C] dark:text-[#C5A16A]"
                >
                  {chunk.text}
                </span>
              ) : (
                <React.Fragment key={`${chunk.start}-${chunk.end}`}>
                  {chunk.text}
                </React.Fragment>
              )
            )
          : text}
      </span>
    </span>
  );
};

