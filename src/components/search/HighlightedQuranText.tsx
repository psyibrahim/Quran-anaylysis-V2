import React, { useMemo } from 'react';
import {
  buildHighlightSegments,
  getInlineHighlightClass,
  HighlightSpanInput,
  TextHighlightSegment,
} from '../../search/highlightSpans';

interface HighlightedQuranTextProps {
  text: string;
  spans: HighlightSpanInput[];
  /** Custom class for all <mark> elements. Defaults to inline zero-padding theme highlight. */
  markClassName?: string;
  /** Optional per-segment class resolver (e.g. per-term color palette). */
  getMarkClassName?: (segment: TextHighlightSegment) => string;
  /** Optional title resolver for <mark> elements. */
  getMarkTitle?: (segment: TextHighlightSegment) => string | undefined;
  /** Optional click handler on <mark> elements. */
  onMarkClick?: (e: React.MouseEvent<HTMLElement>, segment: TextHighlightSegment) => void;
}

/**
 * Renders Quranic or Arabic text with exact character-range highlighting.
 * Uses inline <mark> with zero horizontal padding, zero margin, and zero separating borders
 * so Arabic cursive letter joining and Uthmanic ligatures stay intact across boundaries.
 */
export const HighlightedQuranText: React.FC<HighlightedQuranTextProps> = ({
  text,
  spans,
  markClassName,
  getMarkClassName,
  getMarkTitle,
  onMarkClick,
}) => {
  const segments = useMemo(
    () => buildHighlightSegments(text, spans),
    [text, spans]
  );

  if (!text) return null;

  return (
    <>
      {segments.map((seg, idx) => {
        if (!seg.isMatch) {
          return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
        }

        const cls = getMarkClassName
          ? getMarkClassName(seg)
          : markClassName ?? getInlineHighlightClass(seg.termIndex ?? 0);

        return (
          <mark
            key={idx}
            data-testid="exact-search-highlight"
            data-match-start={seg.start}
            data-match-end={seg.end}
            data-term-index={seg.termIndex ?? 0}
            className={cls}
            title={getMarkTitle ? getMarkTitle(seg) : undefined}
            onClick={onMarkClick ? e => onMarkClick(e, seg) : undefined}
          >
            {seg.text}
          </mark>
        );
      })}
    </>
  );
};
