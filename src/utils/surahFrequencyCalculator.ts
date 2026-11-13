import { WordAyahMatch, QuranSurahCorpus } from '../types';
import { formatSurahName } from './arabic';
import surahsFallback from '../data/surahs.json';

export interface SurahDataPoint {
  surahNumber: number; // 1 to 114
  surahName: string;
  englishName: string;
  isMeccan: boolean;
  totalAyahs: number;
  totalCount: number;
  ayahMatches: WordAyahMatch[];
  otherWordsCounts: Record<string, number>;
}

export interface WordSurahProfile {
  word: string;
  points: SurahDataPoint[]; // Exactly 114 points (Surahs 1 to 114)
  totalOccurrences: number;
  surahsPresentCount: number;
  peakSurahs: {
    surahNumber: number;
    surahName: string;
    count: number;
  }[];
  minNonZeroSurahs: {
    surahNumber: number;
    surahName: string;
    count: number;
  }[];
  avgPerSurah: number;
  meccanTotal: number;
  medinanTotal: number;
}

export interface SurahComparisonSummary {
  wordProfiles: WordSurahProfile[];
  maxFrequencyAcrossAllWords: number;
  unifiedYMax: number;
  activeWords: string[];
  firstHalfRange: { start: number; end: number };
  secondHalfRange: { start: number; end: number };
  pairwiseComparisons: {
    wordA: string;
    wordB: string;
    diff: number; // wordA total - wordB total
    ratio: number;
    aDominantSurahs: number;
    bDominantSurahs: number;
    equalSurahs: number;
    cooccurringSurahs: number;
  }[];
}

interface SurahMeta {
  number: number;
  name: string;
  englishName: string;
  isMeccan: boolean;
  totalAyahs: number;
}

function cleanSurahDisplayName(name: string): string {
  if (!name) return '';
  const withoutPrefix = name.replace(/^سُ?و?رَ?ةُ?\s+/i, '')
    .replace(/^س[\u064B-\u065F]*و[\u064B-\u065F\u0670]*ر[\u064B-\u065F]*[ةه][\u064B-\u065F]*\s+/, '');
  return withoutPrefix
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/\u0671/g, 'ا')
    .trim();
}

/**
 * Build deterministic map of all 114 Surahs from active corpus or canonical fallback.
 */
function getSurahsMetadata(corpus?: QuranSurahCorpus[]): SurahMeta[] {
  if (corpus && corpus.length >= 114) {
    return corpus.slice(0, 114).map((s) => ({
      number: s.number,
      name: cleanSurahDisplayName(s.name) || formatSurahName(s.name),
      englishName: s.englishName || `Surah ${s.number}`,
      isMeccan: s.isMeccan ?? (s.revelationType === 'Meccan'),
      totalAyahs: s.totalAyahs ?? s.ayahs?.length ?? 0
    }));
  }

  // Fallback to static surahs.json
  return (surahsFallback as any[]).slice(0, 114).map((s) => ({
    number: s.number,
    name: cleanSurahDisplayName(s.name) || formatSurahName(s.name),
    englishName: s.englishName || `Surah ${s.number}`,
    isMeccan: s.isMeccan ?? (s.revelationType === 'Meccan'),
    totalAyahs: s.totalAyahs || 0
  }));
}

/**
 * Computes exact lexical frequency profile across all 114 Quranic Surahs
 * for each word under analysis.
 * 
 * Strict Mathematical Invariants:
 * 1. Exactly 114 points per word profile, ordered 1 (Al-Fatiha) to 114 (An-Nas).
 * 2. Sum of totalCount across all 114 points strictly equals totalOccurrences of that word in matchingAyahs.
 * 3. Surahs with zero occurrences are represented as points with totalCount = 0 (never omitted or reduced).
 * 4. All words share the same unified Y scale ceiling (unifiedYMax).
 */
export function computeSurahFrequencyProfile(
  matchingAyahs: WordAyahMatch[],
  words: string[],
  corpus?: QuranSurahCorpus[]
): SurahComparisonSummary {
  const surahsMeta = getSurahsMetadata(corpus);

  // Pre-index occurrences per word and surah
  // map: word -> surahNumber -> { count: number, ayahs: WordAyahMatch[] }
  const wordSurahMap = new Map<string, Map<number, { count: number; ayahs: WordAyahMatch[] }>>();

  for (const word of words) {
    wordSurahMap.set(word, new Map());
  }

  for (const ayah of matchingAyahs) {
    for (const word of words) {
      const activeOccurs = ayah.matchedWords[word];
      if (activeOccurs && activeOccurs.length > 0) {
        const wordMap = wordSurahMap.get(word)!;
        const entry = wordMap.get(ayah.surahNumber) || { count: 0, ayahs: [] };
        entry.count += activeOccurs.length;
        entry.ayahs.push(ayah);
        wordMap.set(ayah.surahNumber, entry);
      }
    }
  }

  // Build 114 points for each word
  const wordProfiles: WordSurahProfile[] = words.map((word) => {
    const wordMap = wordSurahMap.get(word)!;

    const points: SurahDataPoint[] = surahsMeta.map((meta) => {
      const entry = wordMap.get(meta.number);
      const totalCount = entry ? entry.count : 0;
      const ayahMatches = entry ? entry.ayahs : [];

      // Collect counts of other active words in this surah
      const otherWordsCounts: Record<string, number> = {};
      for (const otherWord of words) {
        if (otherWord !== word) {
          const otherEntry = wordSurahMap.get(otherWord)?.get(meta.number);
          otherWordsCounts[otherWord] = otherEntry ? otherEntry.count : 0;
        }
      }

      return {
        surahNumber: meta.number,
        surahName: meta.name,
        englishName: meta.englishName,
        isMeccan: meta.isMeccan,
        totalAyahs: meta.totalAyahs,
        totalCount,
        ayahMatches,
        otherWordsCounts
      };
    });

    let totalOccurrences = 0;
    let surahsPresentCount = 0;
    let meccanTotal = 0;
    let medinanTotal = 0;
    let maxCount = 0;
    let minNonZeroCount = Infinity;

    for (const pt of points) {
      totalOccurrences += pt.totalCount;
      if (pt.totalCount > 0) {
        surahsPresentCount++;
        if (pt.isMeccan) {
          meccanTotal += pt.totalCount;
        } else {
          medinanTotal += pt.totalCount;
        }
        if (pt.totalCount > maxCount) {
          maxCount = pt.totalCount;
        }
        if (pt.totalCount < minNonZeroCount) {
          minNonZeroCount = pt.totalCount;
        }
      }
    }

    if (minNonZeroCount === Infinity) {
      minNonZeroCount = 0;
    }

    // Peak surahs (all surahs having the max count, if maxCount > 0)
    const peakSurahs = maxCount > 0
      ? points
          .filter((p) => p.totalCount === maxCount)
          .map((p) => ({
            surahNumber: p.surahNumber,
            surahName: p.surahName,
            count: p.totalCount
          }))
      : [];

    // Min non-zero surahs (surahs with lowest count > 0)
    const minNonZeroSurahs = minNonZeroCount > 0
      ? points
          .filter((p) => p.totalCount === minNonZeroCount)
          .map((p) => ({
            surahNumber: p.surahNumber,
            surahName: p.surahName,
            count: p.totalCount
          }))
      : [];

    const avgPerSurah = 114 > 0 ? totalOccurrences / 114 : 0;

    return {
      word,
      points,
      totalOccurrences,
      surahsPresentCount,
      peakSurahs,
      minNonZeroSurahs,
      avgPerSurah,
      meccanTotal,
      medinanTotal
    };
  });

  // Calculate max frequency across all words in any surah
  let maxFrequencyAcrossAllWords = 0;
  for (const prof of wordProfiles) {
    for (const pt of prof.points) {
      if (pt.totalCount > maxFrequencyAcrossAllWords) {
        maxFrequencyAcrossAllWords = pt.totalCount;
      }
    }
  }

  // Unified Y Max calculation with clean, nice bounds
  let unifiedYMax = 2;
  if (maxFrequencyAcrossAllWords <= 2) {
    unifiedYMax = 2;
  } else if (maxFrequencyAcrossAllWords <= 5) {
    unifiedYMax = 5;
  } else if (maxFrequencyAcrossAllWords <= 10) {
    unifiedYMax = 10;
  } else if (maxFrequencyAcrossAllWords <= 25) {
    unifiedYMax = Math.ceil(maxFrequencyAcrossAllWords / 5) * 5;
  } else if (maxFrequencyAcrossAllWords <= 50) {
    unifiedYMax = Math.ceil(maxFrequencyAcrossAllWords / 10) * 10;
  } else if (maxFrequencyAcrossAllWords <= 100) {
    unifiedYMax = Math.ceil(maxFrequencyAcrossAllWords / 20) * 20;
  } else {
    unifiedYMax = Math.ceil(maxFrequencyAcrossAllWords / 50) * 50;
  }

  // Pairwise comparisons across Surahs
  const pairwiseComparisons: SurahComparisonSummary['pairwiseComparisons'] = [];
  for (let i = 0; i < wordProfiles.length; i++) {
    for (let j = i + 1; j < wordProfiles.length; j++) {
      const profA = wordProfiles[i];
      const profB = wordProfiles[j];

      let aDominantSurahs = 0;
      let bDominantSurahs = 0;
      let equalSurahs = 0;
      let cooccurringSurahs = 0;

      for (let s = 0; s < 114; s++) {
        const countA = profA.points[s].totalCount;
        const countB = profB.points[s].totalCount;

        if (countA > 0 && countB > 0) {
          cooccurringSurahs++;
        }

        if (countA > countB) {
          aDominantSurahs++;
        } else if (countB > countA) {
          bDominantSurahs++;
        } else if (countA > 0 && countA === countB) {
          equalSurahs++;
        }
      }

      const diff = profA.totalOccurrences - profB.totalOccurrences;
      const ratio = profB.totalOccurrences > 0
        ? Number((profA.totalOccurrences / profB.totalOccurrences).toFixed(2))
        : profA.totalOccurrences;

      pairwiseComparisons.push({
        wordA: profA.word,
        wordB: profB.word,
        diff,
        ratio,
        aDominantSurahs,
        bDominantSurahs,
        equalSurahs,
        cooccurringSurahs
      });
    }
  }

  return {
    wordProfiles,
    maxFrequencyAcrossAllWords,
    unifiedYMax,
    activeWords: words,
    firstHalfRange: { start: 1, end: 57 },
    secondHalfRange: { start: 58, end: 114 },
    pairwiseComparisons
  };
}
