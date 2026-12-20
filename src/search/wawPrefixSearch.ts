/**
 * Logical Detached-Waw Search Layer
 *
 * Bridges the existing structural Waw analyzer (`analyzeWawToken` via `computeRawWawPrefixRanges`)
 * into the central Quranic search engine WITHOUT modifying Quranic text, inserting phantom spaces,
 * or duplicating structural Waw rules.
 *
 * Activation contract:
 * - Strictly activates ONLY when `boundaryMode === 'ends_at_word_boundary'` (trailing-space query)
 *   AND the query term consists of exactly one base Arabic waw (`و`, U+0648) plus optional diacritics.
 * - Bare `و` (without trailing space) keeps its existing substring/orthographic behavior unchanged.
 * - Multi-letter words, phrases, `ؤ`, and all other trailing-space queries remain 100% unchanged.
 */

import {
  computeRawWawPrefixRanges,
  WawVisualSplitRange,
} from '../utils/wawVisualSplit';
import { getDiacriticBitMask } from './orthographicNormalizer';
import { CONTROL_CHARS } from './tokenizer';
import { SearchBoundaryMode } from './types';

const IGNORED_WAW_QUERY_MARKS = new Set<string>([
  '\u0640', // tatweel
  '\u06D6', '\u06D7', '\u06D8', '\u06D9', '\u06DA', '\u06DB', '\u06DC',
  '\u06DE', '\u06DF', '\u06E0', '\u06E2', '\u06E3', '\u06E7', '\u06E8',
  '\u06E9', '\u06EA', '\u06EB', '\u06EC', '\u06ED',
  '\uFEFF', '\u200E', '\u200F',
]);

export const DETACHED_WAW_GROUP_LABEL = 'الواو المفصولة';

export const DEFAULT_DETACHED_WAW_SLICES: readonly string[] = ['وَ', 'وَّ'];

export interface DetachedWawBoundaryQuery {
  readonly requiredDiacriticMask: number;
}

/**
 * Returns query metadata if `(term, boundaryMode)` specifically requests a
 * structurally detached initial Waw logical unit (e.g. `'و '`, `'وَ '`, `'وَّ '`),
 * or `null` otherwise.
 */
export function parseDetachedWawBoundaryQuery(
  term: string,
  boundaryMode: SearchBoundaryMode
): DetachedWawBoundaryQuery | null {
  if (boundaryMode !== 'ends_at_word_boundary') return null;

  const trimmed = term.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let wawCount = 0;
  let requiredDiacriticMask = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (CONTROL_CHARS.has(ch) || IGNORED_WAW_QUERY_MARKS.has(ch)) continue;

    const diacriticBit = getDiacriticBitMask(ch);
    if (diacriticBit !== 0) {
      requiredDiacriticMask |= diacriticBit;
      continue;
    }

    if (ch === '\u0648') {
      wawCount++;
      if (wawCount > 1) return null;
      continue;
    }

    // Any other base letter (including ؤ, ا, etc.) -> normal search behavior
    return null;
  }

  if (wawCount !== 1) return null;
  return { requiredDiacriticMask };
}

/**
 * Computes the diacritic bitmask present inside a raw detached-waw prefix slice
 * (e.g. `'وَ'` -> fatha, `'وَّ'` -> shaddah | fatha).
 */
export function getRawSliceDiacriticMask(rawSlice: string): number {
  let mask = 0;
  for (let i = 0; i < rawSlice.length; i++) {
    mask |= getDiacriticBitMask(rawSlice[i]);
  }
  return mask;
}

/**
 * Filters precomputed (or freshly computed) raw detached-waw prefix ranges according to
 * an optional required diacritic mask.
 */
export function filterWawPrefixRanges(
  rawText: string,
  ranges: readonly WawVisualSplitRange[],
  query: DetachedWawBoundaryQuery,
  checkWrittenDiacritics: boolean
): WawVisualSplitRange[] {
  if (!checkWrittenDiacritics || query.requiredDiacriticMask === 0) {
    return ranges as WawVisualSplitRange[];
  }

  const req = query.requiredDiacriticMask;
  const matched: WawVisualSplitRange[] = [];
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    const mask = getRawSliceDiacriticMask(rawText.slice(r.start, r.end));
    if ((mask & req) === req) {
      matched.push(r);
    }
  }
  return matched;
}

/**
 * Finds all structurally detached initial Waw prefix matches inside `rawText`
 * using the single source of truth `computeRawWawPrefixRanges` (`analyzeWawToken`).
 * Returned UTF-16 ranges cover strictly the detached prefix slice (e.g. `وَ` / `وَّ`).
 */
export function findDetachedWawPrefixMatchesInText(
  rawText: string,
  query: DetachedWawBoundaryQuery,
  checkWrittenDiacritics: boolean
): Array<{ rawStart: number; rawEnd: number; matchedSlice: string }> {
  if (!rawText) return [];
  const rawRanges = computeRawWawPrefixRanges(rawText);
  if (rawRanges.length === 0) return [];
  const filtered = filterWawPrefixRanges(rawText, rawRanges, query, checkWrittenDiacritics);
  return filtered.map(r => ({
    rawStart: r.start,
    rawEnd: r.end,
    matchedSlice: rawText.slice(r.start, r.end),
  }));
}
