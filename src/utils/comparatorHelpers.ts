import type { SurahData } from '../types';

export const MAX_COMPARATOR_SURAHS = 7;

export interface ComparatorPaletteEntry {
  id: string;
  name: string;
  border: string;
  borderLight: string;
  bgBadge: string;
  bgBadgeLight: string;
  text: string;
  textLight: string;
  textSub: string;
  dot: string;
  bar: string;
  hex: string;
  hexLight: string;
  hexDark: string;
}

// 7 distinct, accessible scholarly manuscript palettes for comparing up to 7 Surahs
export const COMPARATOR_PALETTE: ComparatorPaletteEntry[] = [
  {
    id: 'teal',
    name: 'زيتي عميق',
    border: 'border-[#1A5C5C]/50',
    borderLight: 'border-[#1A5C5C]/40',
    bgBadge: 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#79A9A0] border-[#1A5C5C]/30 dark:border-[#2B7470]/50',
    bgBadgeLight: 'bg-[#E8F1EF] text-[#1A5C5C] border border-[#1A5C5C]/30',
    text: 'text-[#1A5C5C] dark:text-[#79A9A0]',
    textLight: 'text-[#1A5C5C]',
    textSub: 'text-[#1A5C5C] dark:text-[#79A9A0]',
    dot: 'bg-[#1A5C5C] dark:bg-[#2B7470]',
    bar: 'bg-[#1A5C5C] dark:bg-[#2B7470]',
    hex: '#1A5C5C',
    hexLight: '#1A5C5C',
    hexDark: '#2B7470',
  },
  {
    id: 'gold',
    name: 'ذهبي مذهب',
    border: 'border-[#B8935F]/50',
    borderLight: 'border-[#B8935F]/40',
    bgBadge: 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/35 dark:border-[#C5A16A]/45',
    bgBadgeLight: 'bg-[#F7F2E8] text-[#8C6B37] border border-[#B8935F]/30',
    text: 'text-[#8C6B37] dark:text-[#C5A16A]',
    textLight: 'text-[#8C6B37]',
    textSub: 'text-[#8C6B37] dark:text-[#C5A16A]',
    dot: 'bg-[#B8935F] dark:bg-[#C5A16A]',
    bar: 'bg-[#B8935F] dark:bg-[#C5A16A]',
    hex: '#B8935F',
    hexLight: '#B8935F',
    hexDark: '#C5A16A',
  },
  {
    id: 'sage',
    name: 'أخضر عتيق',
    border: 'border-[#5B7B6B]/50',
    borderLight: 'border-[#5B7B6B]/40',
    bgBadge: 'bg-[#5B7B6B]/15 text-[#426152] dark:text-[#7EA08F] border-[#5B7B6B]/35 dark:border-[#7EA08F]/45',
    bgBadgeLight: 'bg-[#EFF5F1] text-[#426152] border border-[#5B7B6B]/30',
    text: 'text-[#426152] dark:text-[#7EA08F]',
    textLight: 'text-[#426152]',
    textSub: 'text-[#426152] dark:text-[#7EA08F]',
    dot: 'bg-[#5B7B6B] dark:bg-[#7EA08F]',
    bar: 'bg-[#5B7B6B] dark:bg-[#7EA08F]',
    hex: '#5B7B6B',
    hexLight: '#5B7B6B',
    hexDark: '#7EA08F',
  },
  {
    id: 'terracotta',
    name: 'قرميدي أندلسي',
    border: 'border-[#9E5D4E]/50',
    borderLight: 'border-[#9E5D4E]/40',
    bgBadge: 'bg-[#9E5D4E]/15 text-[#824436] dark:text-[#C48475] border-[#9E5D4E]/35 dark:border-[#C48475]/45',
    bgBadgeLight: 'bg-[#FAF1EF] text-[#824436] border border-[#9E5D4E]/30',
    text: 'text-[#824436] dark:text-[#C48475]',
    textLight: 'text-[#824436]',
    textSub: 'text-[#824436] dark:text-[#C48475]',
    dot: 'bg-[#9E5D4E] dark:bg-[#C48475]',
    bar: 'bg-[#9E5D4E] dark:bg-[#C48475]',
    hex: '#9E5D4E',
    hexLight: '#9E5D4E',
    hexDark: '#C48475',
  },
  {
    id: 'slate',
    name: 'أردوازي سماوي',
    border: 'border-[#3B5B70]/50',
    borderLight: 'border-[#3B5B70]/40',
    bgBadge: 'bg-[#3B5B70]/15 text-[#284254] dark:text-[#85ACC4] border-[#3B5B70]/35 dark:border-[#85ACC4]/45',
    bgBadgeLight: 'bg-[#EDF3F7] text-[#284254] border border-[#3B5B70]/30',
    text: 'text-[#284254] dark:text-[#85ACC4]',
    textLight: 'text-[#284254]',
    textSub: 'text-[#284254] dark:text-[#85ACC4]',
    dot: 'bg-[#3B5B70] dark:bg-[#85ACC4]',
    bar: 'bg-[#3B5B70] dark:bg-[#85ACC4]',
    hex: '#3B5B70',
    hexLight: '#3B5B70',
    hexDark: '#85ACC4',
  },
  {
    id: 'umber',
    name: 'خشبي ترابي',
    border: 'border-[#826245]/50',
    borderLight: 'border-[#826245]/40',
    bgBadge: 'bg-[#826245]/15 text-[#664B32] dark:text-[#B59579] border-[#826245]/35 dark:border-[#B59579]/45',
    bgBadgeLight: 'bg-[#F7F3EE] text-[#664B32] border border-[#826245]/30',
    text: 'text-[#664B32] dark:text-[#B59579]',
    textLight: 'text-[#664B32]',
    textSub: 'text-[#664B32] dark:text-[#B59579]',
    dot: 'bg-[#826245] dark:bg-[#B59579]',
    bar: 'bg-[#826245] dark:bg-[#B59579]',
    hex: '#826245',
    hexLight: '#826245',
    hexDark: '#B59579',
  },
  {
    id: 'plum',
    name: 'أرجواني مخطوطي',
    border: 'border-[#734B6D]/50',
    borderLight: 'border-[#734B6D]/40',
    bgBadge: 'bg-[#734B6D]/15 text-[#5C3857] dark:text-[#C697BF] border-[#734B6D]/35 dark:border-[#C697BF]/45',
    bgBadgeLight: 'bg-[#F6EFF5] text-[#5C3857] border border-[#734B6D]/30',
    text: 'text-[#5C3857] dark:text-[#C697BF]',
    textLight: 'text-[#5C3857]',
    textSub: 'text-[#5C3857] dark:text-[#C697BF]',
    dot: 'bg-[#734B6D] dark:bg-[#C697BF]',
    bar: 'bg-[#734B6D] dark:bg-[#C697BF]',
    hex: '#734B6D',
    hexLight: '#734B6D',
    hexDark: '#C697BF',
  },
];

export type SurahColorMap = Record<number, number>;

/**
 * Assigns and preserves palette indices keyed by Surah number (identity),
 * keeping remaining Surahs' colors stable when other Surahs are removed or reordered,
 * while guaranteeing no duplicate palette colors among up to 7 active Surahs.
 */
export function syncSurahColorMap(
  surahIds: number[],
  prevMap: SurahColorMap = {}
): SurahColorMap {
  const nextMap: SurahColorMap = {};
  const usedIndices = new Set<number>();

  // First pass: retain existing color assignment for every Surah still present
  for (const id of surahIds) {
    if (nextMap[id] !== undefined) continue;
    const existingIdx = prevMap[id];
    if (
      typeof existingIdx === 'number' &&
      existingIdx >= 0 &&
      existingIdx < COMPARATOR_PALETTE.length &&
      !usedIndices.has(existingIdx)
    ) {
      nextMap[id] = existingIdx;
      usedIndices.add(existingIdx);
    }
  }

  // Second pass: allocate the first free palette slot for newly added Surahs
  for (let i = 0; i < surahIds.length; i++) {
    const id = surahIds[i];
    if (nextMap[id] !== undefined) continue;

    let assigned = -1;
    for (let p = 0; p < COMPARATOR_PALETTE.length; p++) {
      if (!usedIndices.has(p)) {
        assigned = p;
        break;
      }
    }
    if (assigned === -1) {
      assigned = i % COMPARATOR_PALETTE.length;
    }
    nextMap[id] = assigned;
    usedIndices.add(assigned);
  }

  return nextMap;
}

export function getSurahPalette(
  surahNumber: number,
  colorMap: SurahColorMap,
  fallbackIndex = 0
): ComparatorPaletteEntry {
  const idx = colorMap[surahNumber];
  if (typeof idx === 'number' && idx >= 0 && idx < COMPARATOR_PALETTE.length) {
    return COMPARATOR_PALETTE[idx];
  }
  return COMPARATOR_PALETTE[Math.abs(fallbackIndex) % COMPARATOR_PALETTE.length];
}

export function swapComparatorPair(
  prevIds: number[],
  idxA: number,
  idxB: number
): number[] {
  if (
    idxA < 0 ||
    idxB < 0 ||
    idxA >= prevIds.length ||
    idxB >= prevIds.length ||
    idxA === idxB
  ) {
    return prevIds;
  }
  const next = [...prevIds];
  const tmp = next[idxA];
  next[idxA] = next[idxB];
  next[idxB] = tmp;
  return next;
}

/**
 * Atomically sets the pair at (idxA, idxB) to (newA, newB) without stale closures
 * and without introducing duplicate Surah IDs across comparator slots.
 */
export function applyBarPairUpdate(
  prevIds: number[],
  idxA: number,
  idxB: number,
  newA: number,
  newB: number
): number[] {
  if (
    newA === newB ||
    idxA < 0 ||
    idxB < 0 ||
    idxA >= prevIds.length ||
    idxB >= prevIds.length ||
    idxA === idxB
  ) {
    return prevIds;
  }

  const next = [...prevIds];

  // Place newA at idxA; if already in another slot, swap so no duplicate is introduced
  const existingAIdx = next.indexOf(newA);
  if (existingAIdx !== -1 && existingAIdx !== idxA) {
    const tmp = next[idxA];
    next[idxA] = newA;
    next[existingAIdx] = tmp;
  } else {
    next[idxA] = newA;
  }

  // Place newB at idxB; if already in another slot, swap so no duplicate is introduced
  const existingBIdx = next.indexOf(newB);
  if (existingBIdx !== -1 && existingBIdx !== idxB) {
    const tmp = next[idxB];
    next[idxB] = newB;
    next[existingBIdx] = tmp;
  } else {
    next[idxB] = newB;
  }

  return next;
}

/**
 * Updates a single slot at `index` to `newNumber`, swapping if `newNumber`
 * is already selected in another slot to prevent duplicate Surahs.
 */
export function changeComparatorSurahAt(
  prevIds: number[],
  index: number,
  newNumber: number
): number[] {
  if (index < 0 || index >= prevIds.length) return prevIds;
  if (prevIds[index] === newNumber) return prevIds;

  const next = [...prevIds];
  const existingIdx = next.indexOf(newNumber);
  if (existingIdx !== -1 && existingIdx !== index) {
    const tmp = next[index];
    next[index] = newNumber;
    next[existingIdx] = tmp;
    return next;
  }

  next[index] = newNumber;
  return next;
}

export function adjustBarPairOnRemove(
  pair: [number, number],
  removedIndex: number,
  nextLength: number
): [number, number] {
  if (nextLength < 2) return [0, 1];
  const shift = (idx: number) => {
    if (idx === removedIndex) return -1;
    return idx > removedIndex ? idx - 1 : idx;
  };

  let a = shift(pair[0]);
  let b = shift(pair[1]);

  if (a < 0 || a >= nextLength) {
    a = b === 0 ? 1 : 0;
  }
  if (b < 0 || b >= nextLength || b === a) {
    b = a === 0 ? 1 : 0;
  }
  return [a, b];
}

export function resolveInitialSurahIds(
  initialSurahIds?: number[],
  initialSurahA = 1,
  initialSurahB = 2
): number[] {
  if (initialSurahIds && initialSurahIds.length >= 2) {
    return initialSurahIds.slice(0, MAX_COMPARATOR_SURAHS);
  }
  return [initialSurahA, initialSurahB];
}

export interface LetterComparisonRow {
  letter: string;
  values: number[];
  counts: number[];
  maxVal: number;
  minVal: number;
  variance: number;
  avg: number;
  dominantSurah: SurahData | null;
  dominantIndex: number;
}

export function buildLettersComparisonData(params: {
  activeLetters: string[];
  selectedSurahs: SurahData[];
  sortOption: 'variance' | 'frequency' | 'alphabet';
  letterSearch: string;
}): LetterComparisonRow[] {
  const { activeLetters, selectedSurahs, sortOption, letterSearch } = params;
  if (selectedSurahs.length === 0) return [];

  const raw: LetterComparisonRow[] = activeLetters.map(letter => {
    const values = selectedSurahs.map(s => s.letters.plainPercentages[letter] || 0);
    const counts = selectedSurahs.map(s => s.letters.plainCounts[letter] || 0);

    const maxVal = Math.max(...values);
    const minVal = Math.min(...values);
    const variance = Number((maxVal - minVal).toFixed(2));
    const avg = Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));

    const maxIndex = values.indexOf(maxVal);
    const dominantSurah = variance < 0.25 ? null : selectedSurahs[maxIndex];
    const dominantIndex = variance < 0.25 ? -1 : maxIndex;

    return {
      letter,
      values,
      counts,
      maxVal,
      minVal,
      variance,
      avg,
      dominantSurah,
      dominantIndex,
    };
  });

  let filtered = raw;
  const trimmedLetterSearch = letterSearch.trim();
  if (trimmedLetterSearch) {
    const segments = letterSearch.includes('/')
      ? letterSearch
          .split('/')
          .map(seg => ({ term: seg.trim(), endsAtBoundary: /\s$/.test(seg) }))
          .filter(s => s.term.length > 0)
      : [{ term: trimmedLetterSearch, endsAtBoundary: /\s$/.test(letterSearch) }];
    filtered = filtered.filter(r =>
      segments.some(seg =>
        seg.endsAtBoundary ? r.letter.endsWith(seg.term) : r.letter.includes(seg.term)
      )
    );
  }

  if (sortOption === 'variance') {
    return [...filtered].sort((a, b) => b.variance - a.variance);
  }
  if (sortOption === 'frequency') {
    return [...filtered].sort((a, b) => b.avg - a.avg);
  }
  return filtered;
}
