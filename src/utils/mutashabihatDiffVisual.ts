import { DiffToken, DiffTokenStatus, QuranLocation } from '../types/mutashabihat';
import { comparePairLocations } from './mutashabihatDiff';
import { formatSurahName } from './arabic';

export type VisualDiffRole = 'shared' | 'deleted' | 'added' | 'substituted';

export interface VisualDiffWord {
  tokenIndex: number;
  text: string;
  role: VisualDiffRole;
  /** Exact UTF-16 [start, end) range inside the unmodified textUthmani string */
  start: number;
  end: number;
  /** Informative hover title explaining the relationship */
  title: string;
}

export interface Utf16WordRange {
  tokenIndex: number;
  text: string;
  start: number;
  end: number;
}

export interface PairVisualDiffResult {
  wordsA: VisualDiffWord[];
  wordsB: VisualDiffWord[];
  pairDiff: ReturnType<typeof comparePairLocations>;
}

/**
 * Maps every whitespace-delimited token in textUthmani to its exact UTF-16 [start, end)
 * offsets without modifying, splitting, or re-encoding the authentic Quranic text.
 * Matches tokenizeQuranText(text) 1-to-1.
 */
export function mapUthmaniTokensToUtf16Ranges(textUthmani: string): Utf16WordRange[] {
  if (!textUthmani) return [];
  const ranges: Utf16WordRange[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(textUthmani)) !== null) {
    ranges.push({
      tokenIndex: idx++,
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  return ranges;
}

function formatLocationLabel(loc: QuranLocation): string {
  return `${formatSurahName(loc.surahName)} ${loc.verseNumber}`;
}

function mapComparedTokensToVisualWords(
  textUthmani: string,
  tokens: DiffToken[],
  isReference: boolean,
  partnerLabel?: string
): VisualDiffWord[] {
  const utf16Ranges = mapUthmaniTokensToUtf16Ranges(textUthmani);
  const results: VisualDiffWord[] = [];

  for (const tok of tokens) {
    const range = utf16Ranges[tok.tokenIndex];
    if (!range) continue;

    let role: VisualDiffRole;
    let title: string;

    if (tok.status === 'shared') {
      role = 'shared';
      title = 'لفظ مشترك مطابق';
    } else if (tok.status === 'substituted') {
      role = 'substituted';
      title = tok.partnerWord
        ? `لفظ مستبدل مقابل: «${tok.partnerWord}»${partnerLabel ? ` (${partnerLabel})` : ''}`
        : 'لفظ مستبدل بين الموضعين';
    } else if (isReference) {
      // Unmatched token in the reference verse => deleted/omitted in the compared verse
      role = 'deleted';
      title = partnerLabel
        ? `موجود في الآية المرجعية ومحذوف من ${partnerLabel}`
        : 'موجود في الآية المرجعية ومحذوف من الموضع المقابِل';
    } else {
      // Unmatched token in the compared verse => added relative to the reference verse
      role = 'added';
      title = partnerLabel
        ? `لفظ زائد عن الآية المرجعية (${partnerLabel})`
        : 'لفظ زائد عن الآية المرجعية';
    }

    results.push({
      tokenIndex: tok.tokenIndex,
      text: range.text,
      role,
      start: range.start,
      end: range.end,
      title,
    });
  }

  return results;
}

/**
 * Pairwise visual diff mapping (Option A):
 * locA is treated as the reference verse; locB is compared against locA.
 * Does NOT alter mutashabihatDiff.ts output.
 */
export function buildPairVisualDiff(
  locA: QuranLocation,
  locB: QuranLocation
): PairVisualDiffResult {
  const pairDiff = comparePairLocations(locA, locB);
  const labelA = formatLocationLabel(locA);
  const labelB = formatLocationLabel(locB);

  return {
    wordsA: mapComparedTokensToVisualWords(locA.textUthmani, pairDiff.tokensA, true, labelB),
    wordsB: mapComparedTokensToVisualWords(locB.textUthmani, pairDiff.tokensB, false, labelA),
    pairDiff,
  };
}

/**
 * Parallel visual diff mapping anchored to Verse 1 (occurrences[0]) — Path 2:
 * - Each subsequent verse (idx >= 1) is compared pairwise against occurrences[0].
 * - For occurrences[0], per-word statuses across all pairwise comparisons are merged
 *   deterministically into a SINGLE non-overlapping role per word (no duplicate or stacked hatching):
 *     1) 'deleted' if omitted in at least one subsequent verse
 *     2) else 'substituted' if substituted in at least one subsequent verse
 *     3) else 'shared' if matched across all subsequent verses
 */
export function buildAnchoredParallelVisualDiff(
  occurrences: QuranLocation[]
): VisualDiffWord[][] {
  if (!occurrences || occurrences.length < 2) {
    return [];
  }

  const refLoc = occurrences[0];
  const refRanges = mapUthmaniTokensToUtf16Ranges(refLoc.textUthmani);
  const refLabel = formatLocationLabel(refLoc);

  // Track per-word statuses for the reference verse across comparisons 1..n-1
  interface RefWordAccumulator {
    deletedIn: string[];
    substitutions: Array<{ partnerWord: string; verseLabel: string }>;
    statuses: DiffTokenStatus[];
  }

  const refAccumulators: RefWordAccumulator[] = refRanges.map(() => ({
    deletedIn: [],
    substitutions: [],
    statuses: [],
  }));

  const perLocationWords: VisualDiffWord[][] = new Array(occurrences.length);

  for (let idx = 1; idx < occurrences.length; idx++) {
    const targetLoc = occurrences[idx];
    const targetLabel = formatLocationLabel(targetLoc);
    const pair = comparePairLocations(refLoc, targetLoc);

    // Subsequent verse visual words come directly from pair.tokensB
    perLocationWords[idx] = mapComparedTokensToVisualWords(
      targetLoc.textUthmani,
      pair.tokensB,
      false,
      refLabel
    );

    // Accumulate reference verse word statuses deterministically
    for (const tokA of pair.tokensA) {
      const acc = refAccumulators[tokA.tokenIndex];
      if (!acc) continue;
      acc.statuses.push(tokA.status);
      if (tokA.status === 'added') {
        // 'added' on tokensA from comparePairLocations means omitted in targetLoc
        acc.deletedIn.push(targetLabel);
      } else if (tokA.status === 'substituted') {
        acc.substitutions.push({
          partnerWord: tokA.partnerWord || '',
          verseLabel: targetLabel,
        });
      }
    }
  }

  // Deterministically resolve each word of occurrences[0] to exactly ONE role
  perLocationWords[0] = refRanges.map((range, wIdx) => {
    const acc = refAccumulators[wIdx];

    if (acc.deletedIn.length > 0) {
      const deletedPart = `محذوف من: ${acc.deletedIn.join('، ')}`;
      const subPart =
        acc.substitutions.length > 0
          ? ` · مستبدل في: ${acc.substitutions
              .map((s) => `${s.verseLabel} («${s.partnerWord}»)`)
              .join('، ')}`
          : '';
      return {
        tokenIndex: range.tokenIndex,
        text: range.text,
        role: 'deleted',
        start: range.start,
        end: range.end,
        title: `${deletedPart}${subPart}`,
      };
    }

    if (acc.substitutions.length > 0) {
      const uniquePairs = acc.substitutions
        .map((s) => (s.partnerWord ? `«${s.partnerWord}» (${s.verseLabel})` : s.verseLabel))
        .join('، ');
      return {
        tokenIndex: range.tokenIndex,
        text: range.text,
        role: 'substituted',
        start: range.start,
        end: range.end,
        title: `لفظ مستبدل مقابل: ${uniquePairs}`,
      };
    }

    return {
      tokenIndex: range.tokenIndex,
      text: range.text,
      role: 'shared',
      start: range.start,
      end: range.end,
      title: 'لفظ مشترك مطابق في جميع المواضع',
    };
  });

  return perLocationWords;
}
