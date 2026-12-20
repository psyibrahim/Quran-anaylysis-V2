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
import { DiffLogicalUnitKind } from '../../types/mutashabihat';
import { VisualDiffRole, VisualDiffWord } from '../../utils/mutashabihatDiffVisual';
import { getUnifiedHighlightStyle } from '../../utils/mutashabihatColorEngine';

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
  unitIndex?: number;
  kind?: DiffLogicalUnitKind;
  start: number;
  end: number;
  isDark: boolean;
}

/**
 * Shared single source of truth for the three unified diff visual styles
 * in both light and dark modes:
 * - shared: light transparent green background
 * - deleted: thin transparent red 45° diagonal hatching (no solid fill)
 * - added: thin transparent blue 45° diagonal hatching (same angle & spacing as deleted)
 */
export function getDiffRoleVisualStyle(
  role: VisualDiffRole,
  dark: boolean
): React.CSSProperties {
  return getUnifiedHighlightStyle(role, dark);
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
      r1.unitIndex !== r2.unitIndex ||
      r1.kind !== r2.kind ||
      r1.start !== r2.start ||
      r1.end !== r2.end ||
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
          unitIndex: word.unitIndex,
          kind: word.kind,
          start: word.start,
          end: word.end,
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
            key={`${rect.tokenIndex}-${rect.unitIndex ?? idx}-${rect.kind ?? 'word'}-${rect.role}-${idx}`}
            data-testid={`diff-bg-${rect.role}`}
            data-diff-role={rect.role}
            data-diff-kind={rect.kind ?? 'word'}
            data-utf16-start={rect.start}
            data-utf16-end={rect.end}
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
