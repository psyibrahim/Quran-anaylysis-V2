/**
 * Central Highlight Span Sanitization, Merging & UTF-16 Segmentation
 * Single source of truth for exact substring highlighting across all UI views.
 * - Strictly consumes engine-produced [rawStart, rawEnd) offsets (zero secondary regex/text guessing)
 * - Keeps combining harakat attached to matched letters while excluding trailing waqf/control marks
 * - Merges overlapping spans cleanly and preserves Arabic cursive glyph joining
 */

import { isTrailingCombiningDiacritic } from './offsetMapping';
import { CONTROL_CHARS, STANDALONE_WAQF_CHARS } from './tokenizer';

export interface HighlightSpanInput {
  rawStart: number;
  rawEnd: number;
  term?: string;
  termIndex?: number;
}

export interface MergedHighlightSpan {
  rawStart: number;
  rawEnd: number;
  termIndex: number;
  termIndices: number[];
  terms: string[];
}

export interface TextHighlightSegment {
  text: string;
  start: number;
  end: number;
  isMatch: boolean;
  termIndex?: number;
  termIndices?: number[];
  terms?: string[];
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

/**
 * Normalizes a single [rawStart, rawEnd) span against rawText:
 * - Clamps to valid UTF-16 code-unit bounds without splitting surrogate pairs
 * - Trims leading/trailing whitespace, control characters, and standalone waqf marks
 * - Trims a trailing tatweel (\u0640) if it acts as a hamza carrier before \u0654/\u0655
 * - Never drops true combining harakat belonging to the matched base letters
 */
export function sanitizeHighlightSpan(
  rawText: string,
  rawStart: number,
  rawEnd: number
): { rawStart: number; rawEnd: number } | null {
  if (!rawText) return null;
  let start = Math.max(0, Math.min(Math.floor(rawStart), rawText.length));
  let end = Math.max(start, Math.min(Math.floor(rawEnd), rawText.length));

  // Protect UTF-16 surrogate pairs
  if (start > 0 && start < rawText.length && isLowSurrogate(rawText.charCodeAt(start)) && isHighSurrogate(rawText.charCodeAt(start - 1))) {
    start--;
  }
  if (end > 0 && end < rawText.length && isLowSurrogate(rawText.charCodeAt(end)) && isHighSurrogate(rawText.charCodeAt(end - 1))) {
    end++;
  }

  // Trim leading whitespace, control characters, or standalone waqf marks
  while (start < end) {
    const ch = rawText[start];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || CONTROL_CHARS.has(ch) || STANDALONE_WAQF_CHARS.has(ch)) {
      start++;
    } else {
      break;
    }
  }

  // Trim trailing whitespace, control characters, standalone waqf marks,
  // or tatweel preceding an unmatched combining hamza (\u0654/\u0655)
  while (end > start) {
    const ch = rawText[end - 1];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || CONTROL_CHARS.has(ch) || STANDALONE_WAQF_CHARS.has(ch)) {
      end--;
    } else if (
      ch === '\u0640' &&
      end < rawText.length &&
      (rawText[end] === '\u0654' || rawText[end] === '\u0655')
    ) {
      end--;
    } else {
      break;
    }
  }

  // Ensure we didn't stop in the middle of trailing combining harakat that belong to the last matched letter
  while (end < rawText.length && isTrailingCombiningDiacritic(rawText[end])) {
    end++;
  }

  if (end <= start) return null;
  return { rawStart: start, rawEnd: end };
}

/**
 * Sorts and merges overlapping highlight spans (as well as adjacent spans belonging to the same term).
 * Distinct adjacent non-overlapping spans from different query terms keep separate entries so each term retains its color.
 */
export function mergeHighlightSpans(
  rawText: string,
  spans: HighlightSpanInput[]
): MergedHighlightSpan[] {
  if (!rawText || !spans || spans.length === 0) return [];

  const normalized: MergedHighlightSpan[] = [];
  for (const sp of spans) {
    const clean = sanitizeHighlightSpan(rawText, sp.rawStart, sp.rawEnd);
    if (!clean) continue;
    const tIdx = typeof sp.termIndex === 'number' ? sp.termIndex : 0;
    const termList = sp.term ? [sp.term] : [];
    normalized.push({
      rawStart: clean.rawStart,
      rawEnd: clean.rawEnd,
      termIndex: tIdx,
      termIndices: [tIdx],
      terms: termList,
    });
  }

  if (normalized.length === 0) return [];

  normalized.sort(
    (a, b) => a.rawStart - b.rawStart || b.rawEnd - a.rawEnd || a.termIndex - b.termIndex
  );

  const merged: MergedHighlightSpan[] = [normalized[0]];
  for (let i = 1; i < normalized.length; i++) {
    const next = normalized[i];
    const curr = merged[merged.length - 1];
    const overlaps = next.rawStart < curr.rawEnd;
    const sameTermAdjacent = next.rawStart === curr.rawEnd && next.termIndex === curr.termIndex;

    if (overlaps || sameTermAdjacent) {
      if (next.rawEnd > curr.rawEnd) {
        curr.rawEnd = next.rawEnd;
      }
      for (const idx of next.termIndices) {
        if (!curr.termIndices.includes(idx)) {
          curr.termIndices.push(idx);
        }
      }
      for (const t of next.terms) {
        if (!curr.terms.includes(t)) {
          curr.terms.push(t);
        }
      }
    } else {
      merged.push(next);
    }
  }

  return merged;
}

/**
 * Splits rawText into an exact, contiguous, gap-free sequence of highlighted and unhighlighted segments.
 * Invariant: segments.map(s => s.text).join('') === rawText
 */
export function buildHighlightSegments(
  rawText: string,
  spans: HighlightSpanInput[]
): TextHighlightSegment[] {
  if (!rawText) return [];
  const merged = mergeHighlightSpans(rawText, spans);
  if (merged.length === 0) {
    return [{ text: rawText, start: 0, end: rawText.length, isMatch: false }];
  }

  const segments: TextHighlightSegment[] = [];
  let cursor = 0;

  for (const sp of merged) {
    if (sp.rawStart > cursor) {
      segments.push({
        text: rawText.slice(cursor, sp.rawStart),
        start: cursor,
        end: sp.rawStart,
        isMatch: false,
      });
    }
    segments.push({
      text: rawText.slice(sp.rawStart, sp.rawEnd),
      start: sp.rawStart,
      end: sp.rawEnd,
      isMatch: true,
      termIndex: sp.termIndex,
      termIndices: sp.termIndices,
      terms: sp.terms,
    });
    cursor = sp.rawEnd;
  }

  if (cursor < rawText.length) {
    segments.push({
      text: rawText.slice(cursor),
      start: cursor,
      end: rawText.length,
      isMatch: false,
    });
  }

  return segments;
}

/**
 * Inline-safe highlight classes (zero horizontal padding, zero margin, zero separating borders)
 * to preserve Arabic cursive letter joining across <mark> boundaries in Uthmanic fonts.
 */
export const INLINE_TERM_HIGHLIGHT_CLASSES = [
  'bg-[#B8935F]/32 dark:bg-[#C5A16A]/32 text-inherit',
  'bg-[#1A5C5C]/24 dark:bg-[#2B7470]/38 text-inherit',
  'bg-[#3A4A47]/22 dark:bg-[#6E8B85]/35 text-inherit',
  'bg-[#7A4A3A]/24 dark:bg-[#A06B5B]/36 text-inherit',
  'bg-[#134747]/24 dark:bg-[#3A8474]/36 text-inherit',
] as const;

export function getInlineHighlightClass(termIndex = 0): string {
  const safeIdx = Math.abs(termIndex) % INLINE_TERM_HIGHLIGHT_CLASSES.length;
  return INLINE_TERM_HIGHLIGHT_CLASSES[safeIdx];
}

/**
 * Resolves spans into non-overlapping UTF-16 highlight segments while preserving
 * separate term colors (even when terms from a "/" query overlap or nest).
 * Shorter/inner spans take precedence in overlapping sub-intervals so neither query erases the other.
 */
export function buildLayeredHighlightSpans(
  rawText: string,
  spans: HighlightSpanInput[]
): TextHighlightSegment[] {
  if (!rawText || !spans || spans.length === 0) return [];

  // 1. Group by termIndex and merge overlaps within each individual term
  const byTerm = new Map<number, HighlightSpanInput[]>();
  for (const sp of spans) {
    const tIdx = typeof sp.termIndex === 'number' ? sp.termIndex : 0;
    const arr = byTerm.get(tIdx);
    if (arr) arr.push(sp);
    else byTerm.set(tIdx, [sp]);
  }

  interface LayerSpan {
    start: number;
    end: number;
    termIndex: number;
    terms: string[];
  }

  const termMerged: LayerSpan[] = [];
  for (const [tIdx, list] of byTerm.entries()) {
    const merged = mergeHighlightSpans(rawText, list);
    for (const m of merged) {
      termMerged.push({
        start: m.rawStart,
        end: m.rawEnd,
        termIndex: tIdx,
        terms: m.terms,
      });
    }
  }

  if (termMerged.length === 0) return [];
  if (termMerged.length === 1) {
    const s = termMerged[0];
    return [
      {
        text: rawText.slice(s.start, s.end),
        start: s.start,
        end: s.end,
        isMatch: true,
        termIndex: s.termIndex,
        termIndices: [s.termIndex],
        terms: s.terms,
      },
    ];
  }

  // 2. Collect sorted unique boundary points (already surrogate-safe from sanitizeHighlightSpan)
  const boundarySet = new Set<number>();
  for (const sp of termMerged) {
    boundarySet.add(sp.start);
    boundarySet.add(sp.end);
  }
  const boundaries = Array.from(boundarySet).sort((a, b) => a - b);

  const pieces: TextHighlightSegment[] = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const segStart = boundaries[i];
    const segEnd = boundaries[i + 1];
    if (segEnd <= segStart) continue;

    const covering = termMerged.filter(sp => sp.start <= segStart && sp.end >= segEnd);
    if (covering.length === 0) continue;

    // Give narrower span highest priority so an outer term never erases an inner term;
    // break ties deterministically by later termIndex.
    covering.sort(
      (a, b) => (a.end - a.start) - (b.end - b.start) || b.termIndex - a.termIndex
    );
    const winner = covering[0];
    const allTermIndices = Array.from(new Set(covering.map(c => c.termIndex))).sort((a, b) => a - b);
    const allTerms = Array.from(new Set(covering.flatMap(c => c.terms)));

    const prev = pieces[pieces.length - 1];
    if (
      prev &&
      prev.end === segStart &&
      prev.termIndex === winner.termIndex &&
      prev.terms?.join('|') === allTerms.join('|')
    ) {
      prev.end = segEnd;
      prev.text = rawText.slice(prev.start, prev.end);
      prev.termIndices = Array.from(new Set([...(prev.termIndices ?? []), ...allTermIndices])).sort((a, b) => a - b);
    } else {
      pieces.push({
        text: rawText.slice(segStart, segEnd),
        start: segStart,
        end: segEnd,
        isMatch: true,
        termIndex: winner.termIndex,
        termIndices: allTermIndices,
        terms: allTerms,
      });
    }
  }

  return pieces;
}

