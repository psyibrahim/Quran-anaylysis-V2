import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  createRangeFromUtf16Offsets,
  isDarkThemeActive,
  subscribeHighlightLayoutChange,
} from '../../search/cssHighlightRegistry';
import { VisualDiffRole, VisualDiffWord } from '../../utils/mutashabihatDiffVisual';

interface DiffHighlightedQuranTextProps {
  textUthmani: string;
  words: VisualDiffWord[];
  fontSize: number;
}

interface DiffVisualRect {
  left: number;
  top: number;
  width: number;
  height: number;
  role: VisualDiffRole;
  tokenIndex: number;
  isDark: boolean;
}

const HATCH_ANGLE = '45deg';
const HATCH_STROKE_PX = '1.35px';
const HATCH_PERIOD_PX = '7.5px';

/**
 * Shared single source of truth for the four diff visual styles
 * in both light and dark modes.
 * - shared: light transparent green background
 * - deleted: thin transparent red 45° diagonal hatching (no solid fill)
 * - added: thin transparent blue 45° diagonal hatching (same angle & spacing as deleted)
 * - substituted: light transparent amber background
 */
export function getDiffRoleVisualStyle(
  role: VisualDiffRole,
  dark: boolean
): React.CSSProperties {
  if (role === 'shared') {
    return {
      backgroundColor: dark ? 'rgba(74, 222, 128, 0.14)' : 'rgba(22, 163, 74, 0.11)',
    };
  }
  if (role === 'deleted') {
    const stroke = dark ? 'rgba(248, 113, 113, 0.34)' : 'rgba(220, 38, 38, 0.30)';
    return {
      backgroundImage: `repeating-linear-gradient(${HATCH_ANGLE}, ${stroke} 0px, ${stroke} ${HATCH_STROKE_PX}, transparent ${HATCH_STROKE_PX}, transparent ${HATCH_PERIOD_PX})`,
    };
  }
  if (role === 'added') {
    const stroke = dark ? 'rgba(96, 165, 250, 0.34)' : 'rgba(37, 99, 235, 0.30)';
    return {
      backgroundImage: `repeating-linear-gradient(${HATCH_ANGLE}, ${stroke} 0px, ${stroke} ${HATCH_STROKE_PX}, transparent ${HATCH_STROKE_PX}, transparent ${HATCH_PERIOD_PX})`,
    };
  }
  return {
    backgroundColor: dark ? 'rgba(245, 158, 11, 0.17)' : 'rgba(217, 119, 6, 0.14)',
  };
}

function areDiffRectsEqual(a: DiffVisualRect[], b: DiffVisualRect[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const r1 = a[i];
    const r2 = b[i];
    if (
      r1.role !== r2.role ||
      r1.tokenIndex !== r2.tokenIndex ||
      r1.isDark !== r2.isDark ||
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

function mergeSameLineWordRects(
  boxes: Array<{ left: number; top: number; right: number; bottom: number }>
): Array<{ left: number; top: number; width: number; height: number }> {
  if (boxes.length === 0) return [];
  const sorted = [...boxes].sort((a, b) => a.top - b.top || a.left - b.left);
  const merged: Array<{ left: number; top: number; right: number; bottom: number }> = [];

  for (const box of sorted) {
    const last = merged[merged.length - 1];
    if (
      last &&
      Math.abs(last.top - box.top) < 6 &&
      Math.abs(last.bottom - box.bottom) < 6 &&
      box.left <= last.right + 2.5
    ) {
      last.left = Math.min(last.left, box.left);
      last.top = Math.min(last.top, box.top);
      last.right = Math.max(last.right, box.right);
      last.bottom = Math.max(last.bottom, box.bottom);
    } else {
      merged.push({ ...box });
    }
  }

  return merged.map((b) => ({
    left: b.left,
    top: b.top,
    width: b.right - b.left,
    height: b.bottom - b.top,
  }));
}

/**
 * Renders Quranic text inside ONE unbroken TextNode so Arabic OpenType shaping
 * (calt, liga, mkmk, mark) in Hafs & Warsh fonts remains 100% intact.
 * Diff highlights and diagonal hatching are painted on an independent z-index: -1
 * layer measured via Range.getClientRects().
 */
export const DiffHighlightedQuranText: React.FC<DiffHighlightedQuranTextProps> = ({
  textUthmani,
  words,
  fontSize,
}) => {
  const hostRef = useRef<HTMLParagraphElement | null>(null);
  const textHostRef = useRef<HTMLSpanElement | null>(null);
  const probeRef = useRef<HTMLSpanElement | null>(null);

  const [diffRects, setDiffRects] = useState<DiffVisualRect[]>([]);
  const [hoverTitle, setHoverTitle] = useState<string | undefined>(undefined);

  const recomputeDiffRects = useCallback(() => {
    const textHost = textHostRef.current;
    const probeEl = probeRef.current;
    if (!textHost || !probeEl || words.length === 0) {
      setDiffRects((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const probeRect = probeEl.getBoundingClientRect();
    if (probeRect.width <= 0 || probeRect.height <= 0) {
      return;
    }

    const scaleX = probeRect.width / 10;
    const scaleY = probeRect.height / 10;
    if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY) || scaleX <= 0 || scaleY <= 0) {
      return;
    }

    const dark = isDarkThemeActive();
    const nextRects: DiffVisualRect[] = [];

    for (const word of words) {
      const range = createRangeFromUtf16Offsets(textHost, word.start, word.end);
      if (!range) continue;

      const rawRects = range.getClientRects();
      const boxes: Array<{ left: number; top: number; right: number; bottom: number }> = [];

      for (let i = 0; i < rawRects.length; i++) {
        const r = rawRects[i];
        if (r.width <= 0 || r.height <= 0) continue;
        const relLeft = (r.left - probeRect.left) / scaleX;
        const relTop = (r.top - probeRect.top) / scaleY;
        const relWidth = r.width / scaleX;
        const relHeight = r.height / scaleY;
        if (relWidth <= 0.1 || relHeight <= 0.25) continue;

        boxes.push({
          left: relLeft,
          top: relTop,
          right: relLeft + relWidth,
          bottom: relTop + relHeight,
        });
      }

      const merged = mergeSameLineWordRects(boxes);
      for (const rect of merged) {
        const vInset = Math.min(5, rect.height * 0.08);
        nextRects.push({
          left: rect.left,
          top: rect.top + vInset,
          width: rect.width,
          height: Math.max(1, rect.height - vInset * 2),
          role: word.role,
          tokenIndex: word.tokenIndex,
          isDark: dark,
        });
      }
    }

    setDiffRects((prev) => (areDiffRectsEqual(prev, nextRects) ? prev : nextRects));
  }, [words]);

  useLayoutEffect(() => {
    recomputeDiffRects();
  }, [textUthmani, words, fontSize, recomputeDiffRects]);

  useEffect(() => {
    if (!hostRef.current) return;
    return subscribeHighlightLayoutChange(
      [hostRef.current, hostRef.current.parentElement],
      [hostRef.current.parentElement],
      recomputeDiffRects
    );
  }, [recomputeDiffRects]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLParagraphElement>) => {
      if (!textHostRef.current || words.length === 0) return;
      for (const word of words) {
        const range = createRangeFromUtf16Offsets(textHostRef.current, word.start, word.end);
        if (!range) continue;
        const rects = range.getClientRects();
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (
            e.clientX >= r.left - 1 &&
            e.clientX <= r.right + 1 &&
            e.clientY >= r.top - 1 &&
            e.clientY <= r.bottom + 1
          ) {
            setHoverTitle((prev) => (prev === word.title ? prev : word.title));
            return;
          }
        }
      }
      setHoverTitle(undefined);
    },
    [words]
  );

  const handleMouseLeave = useCallback(() => {
    setHoverTitle(undefined);
  }, []);

  return (
    <p
      ref={hostRef}
      data-testid="diff-highlighted-quran-text"
      className="font-quran text-[#0F1419] dark:text-[#F4F0E7] text-right leading-[2.2] select-text relative isolate"
      style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
      dir="rtl"
      title={hoverTitle}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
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
        {diffRects.map((rect, idx) => (
          <span
            key={`${rect.tokenIndex}-${rect.role}-${idx}`}
            data-testid={`diff-bg-${rect.role}`}
            data-diff-role={rect.role}
            style={{
              position: 'absolute',
              zIndex: -1,
              left: `${rect.left}px`,
              top: `${rect.top}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`,
              borderRadius: '3px',
              pointerEvents: 'none',
              ...getDiffRoleVisualStyle(rect.role, rect.isDark),
            }}
          />
        ))}
      </span>
      <span ref={textHostRef}>{textUthmani}</span>
    </p>
  );
};
