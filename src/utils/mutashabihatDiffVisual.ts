import {
  DiffToken,
  DiffTokenStatus,
  QuranLocation,
  UnifiedHighlightRole,
} from '../types/mutashabihat';
import { comparePairLocations } from './mutashabihatDiff';
import { formatSurahName } from './arabic';

export type VisualDiffRole = UnifiedHighlightRole;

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

    let role: VisualDiffRole | null = null;
    let title = '';

    if (tok.status === 'shared') {
      role = 'shared';
      title = 'لفظ مشترك مطابق';
    } else if (tok.status === 'deleted') {
      role = 'deleted';
      title = partnerLabel
        ? `موجود في الآية المرجعية ومحذوف من ${partnerLabel}`
        : 'موجود في الآية المرجعية ومحذوف من الآية المقارنة';
    } else if (tok.status === 'added' || tok.status === 'substituted') {
      if (isReference) {
        // Word in reference verse that is absent from compared verse (omitted or replaced) => deleted
        role = 'deleted';
        if (tok.status === 'substituted' && tok.partnerWord) {
          title = partnerLabel
            ? `موجود في الآية المرجعية وغائب عن ${partnerLabel} (ورد بدله: «${tok.partnerWord}»)`
            : `موجود في الآية المرجعية وغائب عن الآية المقارنة (ورد بدله: «${tok.partnerWord}»)`;
        } else {
          title = partnerLabel
            ? `موجود في الآية المرجعية ومحذوف من ${partnerLabel}`
            : 'موجود في الآية المرجعية ومحذوف من الآية المقارنة';
        }
      } else {
        // Word in compared verse that is absent from reference verse (extra or replacing) => added
        role = 'added';
        if (tok.status === 'substituted' && tok.partnerWord) {
          title = partnerLabel
            ? `زائد في الآية المقارنة وغائب عن ${partnerLabel} (ورد بدل: «${tok.partnerWord}»)`
            : `زائد في الآية المقارنة وغائب عن الآية المرجعية (ورد بدل: «${tok.partnerWord}»)`;
        } else {
          title = partnerLabel
            ? `زائد عن الآية المرجعية (${partnerLabel})`
            : 'زائد عن الآية المرجعية';
        }
      }
    }

    if (!role) continue;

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
 * Parallel visual diff mapping anchored to a configurable reference verse (default: occurrences[0]):
 * - Every other verse (idx !== safeRefIndex) is compared pairwise against occurrences[safeRefIndex].
 * - For the reference verse, per-word statuses across all pairwise comparisons are merged
 *   deterministically into a SINGLE non-overlapping role within the 3 unified criteria:
 *     1) 'deleted' if absent from at least one compared verse (omitted or replaced)
 *     2) else 'shared' if matched across all compared verses
 */
export function buildAnchoredParallelVisualDiff(
  occurrences: QuranLocation[],
  referenceIndex = 0
): VisualDiffWord[][] {
  if (!occurrences || occurrences.length < 2) {
    return [];
  }

  const safeRefIndex =
    Number.isInteger(referenceIndex) && referenceIndex >= 0 && referenceIndex < occurrences.length
      ? referenceIndex
      : 0;

  const refLoc = occurrences[safeRefIndex];
  const refRanges = mapUthmaniTokensToUtf16Ranges(refLoc.textUthmani);
  const refLabel = formatLocationLabel(refLoc);

  // Track per-word statuses for the reference verse across all comparisons with non-reference verses
  interface RefWordAccumulator {
    deletedIn: string[];
    replacedIn: Array<{ partnerWord: string; verseLabel: string }>;
    statuses: DiffTokenStatus[];
  }

  const refAccumulators: RefWordAccumulator[] = refRanges.map(() => ({
    deletedIn: [],
    replacedIn: [],
    statuses: [],
  }));

  const perLocationWords: VisualDiffWord[][] = new Array(occurrences.length);

  for (let idx = 0; idx < occurrences.length; idx++) {
    if (idx === safeRefIndex) continue;

    const targetLoc = occurrences[idx];
    const targetLabel = formatLocationLabel(targetLoc);
    const pair = comparePairLocations(refLoc, targetLoc);

    // Compared verse visual words come directly from pair.tokensB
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
      if (tokA.status === 'added' || tokA.status === 'deleted') {
        // Unmatched token in reference verse => omitted in targetLoc
        acc.deletedIn.push(targetLabel);
      } else if (tokA.status === 'substituted') {
        // Reference word absent from targetLoc (replaced by partnerWord)
        acc.replacedIn.push({
          partnerWord: tokA.partnerWord || '',
          verseLabel: targetLabel,
        });
      }
    }
  }

  // Deterministically resolve each word of the reference verse to exactly ONE role ('deleted' or 'shared')
  perLocationWords[safeRefIndex] = refRanges.map((range, wIdx) => {
    const acc = refAccumulators[wIdx];

    if (acc.deletedIn.length > 0 || acc.replacedIn.length > 0) {
      const parts: string[] = [];
      if (acc.deletedIn.length > 0) {
        parts.push(`محذوف من: ${acc.deletedIn.join('، ')}`);
      }
      if (acc.replacedIn.length > 0) {
        parts.push(
          `غائب عن: ${acc.replacedIn
            .map((s) => (s.partnerWord ? `${s.verseLabel} (ورد بدله: «${s.partnerWord}»)` : s.verseLabel))
            .join('، ')}`
        );
      }
      return {
        tokenIndex: range.tokenIndex,
        text: range.text,
        role: 'deleted',
        start: range.start,
        end: range.end,
        title: parts.join(' · '),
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
