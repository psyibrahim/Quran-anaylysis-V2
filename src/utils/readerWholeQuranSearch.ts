import type { QuranAyah, QuranSurahCorpus } from '../types';

export const WHOLE_QURAN_RESULTS_PAGE_SIZE = 30;

export function makeAyahKey(surahNumber: number, ayahNumber: number): string {
  return `${surahNumber}:${ayahNumber}`;
}

export interface WholeQuranSurahResultGroup {
  surah: QuranSurahCorpus;
  totalMatchingAyahs: number;
  totalMatchingOccurrences: number;
  ayahs: QuranAyah[];
}

export interface WholeQuranVisibleSurahGroup extends WholeQuranSurahResultGroup {
  visibleAyahs: QuranAyah[];
  isTruncated: boolean;
}

export interface WholeQuranGroupedResults {
  groups: WholeQuranSurahResultGroup[];
  visibleGroups: WholeQuranVisibleSurahGroup[];
  totalAyahs: number;
  totalSurahs: number;
  totalOccurrences: number;
  shownAyahs: number;
  remainingAyahs: number;
}

/**
 * Groups matching ayahs across all surahs in strict Mushaf order (surah -> ayah)
 * using a composite `${surahNumber}:${ayahNumber}` key to avoid cross-surah collisions,
 * and slices the first `visibleLimit` ayahs for progressive rendering.
 */
export function buildWholeQuranSurahResultGroups<TSpan>(
  corpus: readonly QuranSurahCorpus[],
  spansByKey: ReadonlyMap<string, readonly TSpan[]>,
  visibleLimit: number = WHOLE_QURAN_RESULTS_PAGE_SIZE
): WholeQuranGroupedResults {
  const safeLimit = Math.max(0, Math.floor(visibleLimit));
  const groups: WholeQuranSurahResultGroup[] = [];
  let totalAyahs = 0;
  let totalOccurrences = 0;

  if (spansByKey.size === 0 || corpus.length === 0) {
    return {
      groups,
      visibleGroups: [],
      totalAyahs: 0,
      totalSurahs: 0,
      totalOccurrences: 0,
      shownAyahs: 0,
      remainingAyahs: 0,
    };
  }

  for (const surah of corpus) {
    let matchingAyahs: QuranAyah[] | null = null;
    let surahOccurrences = 0;

    for (const ayah of surah.ayahs) {
      const spans = spansByKey.get(makeAyahKey(surah.number, ayah.numberInSurah));
      if (!spans || spans.length === 0) continue;
      if (!matchingAyahs) matchingAyahs = [];
      matchingAyahs.push(ayah);
      surahOccurrences += spans.length;
    }

    if (matchingAyahs && matchingAyahs.length > 0) {
      groups.push({
        surah,
        totalMatchingAyahs: matchingAyahs.length,
        totalMatchingOccurrences: surahOccurrences,
        ayahs: matchingAyahs,
      });
      totalAyahs += matchingAyahs.length;
      totalOccurrences += surahOccurrences;
    }
  }

  const visibleGroups: WholeQuranVisibleSurahGroup[] = [];
  let shownAyahs = 0;

  for (const group of groups) {
    if (shownAyahs >= safeLimit) break;
    const budget = safeLimit - shownAyahs;
    const visibleAyahs = group.ayahs.slice(0, budget);
    if (visibleAyahs.length === 0) continue;
    shownAyahs += visibleAyahs.length;
    visibleGroups.push({
      ...group,
      visibleAyahs,
      isTruncated: visibleAyahs.length < group.totalMatchingAyahs,
    });
  }

  return {
    groups,
    visibleGroups,
    totalAyahs,
    totalSurahs: groups.length,
    totalOccurrences,
    shownAyahs,
    remainingAyahs: Math.max(0, totalAyahs - shownAyahs),
  };
}
