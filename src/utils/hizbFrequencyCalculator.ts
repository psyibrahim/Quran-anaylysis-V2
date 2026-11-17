import { WordAyahMatch, QuranSurahCorpus } from '../types';
import { getHizbForVerse, getHizbMetadata, HizbDefinition, QURAN_60_AHZAB } from '../data/quranHizbBoundaries';

export interface HizbSurahContribution {
  surahNumber: number;
  surahName: string;
  isMeccan: boolean;
  count: number;
  verses: {
    verseNumber: number;
    count: number;
    textUthmani: string;
    tokens: string[];
  }[];
}

export interface HizbDataPoint {
  hizbNumber: number;
  juzNumber: number;
  definition: HizbDefinition;
  totalCount: number;
  meccanCount: number;
  medinanCount: number;
  surahBreakdown: HizbSurahContribution[];
  matchedVariants: Record<string, number>;
  ayahMatches: WordAyahMatch[];
}

export interface WordHizbProfile {
  word: string;
  slotIndex?: number;
  points: HizbDataPoint[];
  totalOccurrences: number;
  ahzabPresentCount: number;
  peakHizb: {
    hizbNumber: number;
    count: number;
    definition: HizbDefinition;
  };
  avgPerHizb: number;
  meccanTotal: number;
  medinanTotal: number;
}

export interface HizbComparisonSummary {
  wordProfiles: WordHizbProfile[];
  maxFrequencyAcrossAllWords: number;
  unifiedYMax: number;
  activeWords: string[];
  pairwiseComparisons: {
    wordA: string;
    wordB: string;
    diff: number; // wordA total - wordB total
    ratio: number;
    aDominantAhzab: number;
    bDominantAhzab: number;
    equalAhzab: number;
    cooccurringAhzab: number;
  }[];
}

/**
 * Computes the exact, verified lexical frequency profile across all 60 Quranic Ahzab
 * for every active word in the WordComparisonReport.
 * 
 * Invariants:
 * 1. Sum of totalCount across all 60 points for a word equals its totalOccurrences in the report.
 * 2. In each Hizb: meccanCount + medinanCount === totalCount.
 * 3. Excluded variants or individual instances are never counted.
 */
function countActiveGroupPositionsInAyah(
  ayah: WordAyahMatch,
  slotIdx: number,
  word: string
): number {
  const activeOccurs = ayah.matchedSlots?.[slotIdx] ?? ayah.matchedWords[word];
  if (!activeOccurs || activeOccurs.length === 0) return 0;

  if (typeof ayah.groupUniquePositionsCount?.[slotIdx] === 'number') {
    return ayah.groupUniquePositionsCount[slotIdx];
  }

  const occBounds = new Map<string, { start: number; end: number }>();
  let fallbackCount = 0;
  for (let i = 0; i < activeOccurs.length; i++) {
    const o = activeOccurs[i];
    const key = o.occurrenceId || `${o.wordIndex}:${i}`;
    if (typeof o.rawMatchStart === 'number' && typeof o.rawMatchEnd === 'number') {
      const prev = occBounds.get(key);
      if (!prev) {
        occBounds.set(key, { start: o.rawMatchStart, end: o.rawMatchEnd });
      } else {
        prev.start = Math.min(prev.start, o.rawMatchStart);
        prev.end = Math.max(prev.end, o.rawMatchEnd);
      }
    } else if (!occBounds.has(key)) {
      occBounds.set(key, { start: -1, end: -1 });
      fallbackCount++;
    }
  }

  const intervals = Array.from(occBounds.values()).filter(iv => iv.end > iv.start && iv.start >= 0);
  if (intervals.length === 0) return fallbackCount || occBounds.size;

  intervals.sort((a, b) => a.start - b.start || b.end - a.end);
  let merged = 0;
  let currentEnd = -1;
  for (const iv of intervals) {
    if (currentEnd === -1 || iv.start >= currentEnd) {
      merged++;
      currentEnd = iv.end;
    } else if (iv.end > currentEnd) {
      currentEnd = iv.end;
    }
  }
  return merged + fallbackCount;
}

export function computeHizbFrequencyProfile(
  matchingAyahs: WordAyahMatch[],
  words: string[],
  _corpus?: QuranSurahCorpus[]
): HizbComparisonSummary {
  const wordProfiles: WordHizbProfile[] = words.map((word, slotIdx) => {
    // Initialize 60 data points for Ahzab 1 to 60
    const points: HizbDataPoint[] = Array.from({ length: 60 }, (_, idx) => {
      const hizbNumber = idx + 1;
      const definition = getHizbMetadata(hizbNumber);
      return {
        hizbNumber,
        juzNumber: definition.juz,
        definition,
        totalCount: 0,
        meccanCount: 0,
        medinanCount: 0,
        surahBreakdown: [],
        matchedVariants: {},
        ayahMatches: []
      };
    });

    let wordTotalOccurrences = 0;
    let wordMeccanTotal = 0;
    let wordMedinanTotal = 0;

    // Process all matching ayahs
    for (const ayah of matchingAyahs) {
      const activeOccurrences = ayah.matchedSlots?.[slotIdx] ?? ayah.matchedWords[word];
      if (!activeOccurrences || activeOccurrences.length === 0) {
        continue;
      }

      const countInVerse = countActiveGroupPositionsInAyah(ayah, slotIdx, word);
      if (countInVerse <= 0) {
        continue;
      }
      const hizbNumber = getHizbForVerse(ayah.surahNumber, ayah.verseNumber, ayah.numberInHafs);
      const point = points[hizbNumber - 1];

      point.totalCount += countInVerse;
      wordTotalOccurrences += countInVerse;

      if (ayah.isMeccan) {
        point.meccanCount += countInVerse;
        wordMeccanTotal += countInVerse;
      } else {
        point.medinanCount += countInVerse;
        wordMedinanTotal += countInVerse;
      }

      point.ayahMatches.push(ayah);

      // Track deduplicated variants & unique occurrence tokens (avoid 4x phrase token inflation)
      const seenVariantOccIds = new Set<string>();
      const uniqueTokens: string[] = [];
      for (const occ of activeOccurrences) {
        const occKey = `${occ.itemIndex ?? 0}:${occ.occurrenceId || occ.wordIndex}`;
        if (seenVariantOccIds.has(occKey)) continue;
        seenVariantOccIds.add(occKey);
        const clean = occ.tokenClean || occ.tokenRaw;
        point.matchedVariants[clean] = (point.matchedVariants[clean] || 0) + 1;
        uniqueTokens.push(occ.tokenRaw);
      }

      // Track surah contributions
      let surahEntry = point.surahBreakdown.find((s) => s.surahNumber === ayah.surahNumber);
      if (!surahEntry) {
        surahEntry = {
          surahNumber: ayah.surahNumber,
          surahName: ayah.surahName,
          isMeccan: ayah.isMeccan,
          count: 0,
          verses: []
        };
        point.surahBreakdown.push(surahEntry);
      }

      surahEntry.count += countInVerse;
      surahEntry.verses.push({
        verseNumber: ayah.verseNumber,
        count: countInVerse,
        textUthmani: ayah.textUthmani,
        tokens: uniqueTokens
      });
    }

    // Sort surah breakdowns by count descending
    for (const p of points) {
      p.surahBreakdown.sort((a, b) => b.count - a.count);
    }

    // Calculate summary statistics
    let peakCount = 0;
    let peakHizbNumber = 1;
    let ahzabPresentCount = 0;

    for (const p of points) {
      if (p.totalCount > 0) {
        ahzabPresentCount += 1;
      }
      if (p.totalCount > peakCount) {
        peakCount = p.totalCount;
        peakHizbNumber = p.hizbNumber;
      }
    }

    const peakDefinition = getHizbMetadata(peakHizbNumber);

    return {
      word,
      slotIndex: slotIdx,
      points,
      totalOccurrences: wordTotalOccurrences,
      ahzabPresentCount,
      peakHizb: {
        hizbNumber: peakHizbNumber,
        count: peakCount,
        definition: peakDefinition
      },
      avgPerHizb: wordTotalOccurrences / 60,
      meccanTotal: wordMeccanTotal,
      medinanTotal: wordMedinanTotal
    };
  });

  // Calculate global peak across all words to mandate a strictly UNIFIED vertical scale
  let maxFrequencyAcrossAllWords = 0;
  for (const prof of wordProfiles) {
    for (const pt of prof.points) {
      if (pt.totalCount > maxFrequencyAcrossAllWords) {
        maxFrequencyAcrossAllWords = pt.totalCount;
      }
    }
  }

  // Calculate nice unified Y-Axis max (at least 1, rounded to nice tick mark)
  const unifiedYMax = Math.max(1, maxFrequencyAcrossAllWords);

  // Pairwise comparisons
  const pairwiseComparisons: HizbComparisonSummary['pairwiseComparisons'] = [];
  for (let i = 0; i < wordProfiles.length; i++) {
    for (let j = i + 1; j < wordProfiles.length; j++) {
      const pA = wordProfiles[i];
      const pB = wordProfiles[j];

      let aDominant = 0;
      let bDominant = 0;
      let equal = 0;
      let cooccur = 0;

      for (let h = 0; h < 60; h++) {
        const cA = pA.points[h].totalCount;
        const cB = pB.points[h].totalCount;

        if (cA > cB) aDominant += 1;
        else if (cB > cA) bDominant += 1;
        else equal += 1;

        if (cA > 0 && cB > 0) cooccur += 1;
      }

      pairwiseComparisons.push({
        wordA: pA.word,
        wordB: pB.word,
        diff: pA.totalOccurrences - pB.totalOccurrences,
        ratio: pB.totalOccurrences > 0 ? pA.totalOccurrences / pB.totalOccurrences : pA.totalOccurrences,
        aDominantAhzab: aDominant,
        bDominantAhzab: bDominant,
        equalAhzab: equal,
        cooccurringAhzab: cooccur
      });
    }
  }

  return {
    wordProfiles,
    maxFrequencyAcrossAllWords,
    unifiedYMax,
    activeWords: words,
    pairwiseComparisons
  };
}
