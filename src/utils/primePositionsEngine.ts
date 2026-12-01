/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Prime Positions Engine — Built directly on top of QuranicPositionIndex.
 * Never duplicates corpus tokenization or creates a parallel index.
 */

import {
  QuranicPositionIndex,
  IndexedSurahBounds,
  IndexedVerse,
  IndexedWord,
  LetterUnit,
} from './quranicPositionIndex';
import {
  isPrime,
  getPrimeMaskUpTo,
  warmPrimeSieveUpTo,
  generatePrimesInRange,
  countPrimesInRange,
} from './primeNumbers';
import { formatSurahName } from './arabic';

export type PrimeCoordinateMode = 'local' | 'global';
export type PrimeScope = 'quran' | 'surah';
export type PrimeElementKind = 'surah' | 'verse' | 'word' | 'letter';

export interface PrimeSurahItem {
  bounds: IndexedSurahBounds;
  surahNumber: number;
  reasonText: string;
}

export interface PrimeVerseItem {
  verse: IndexedVerse;
  localPosition: number;
  globalPosition: number;
  matchedPosition: number;
  coordinateMode: PrimeCoordinateMode;
  reasonText: string;
}

export interface PrimeWordItem {
  word: IndexedWord;
  verse: IndexedVerse;
  localPosition: number;
  globalPosition: number;
  matchedPosition: number;
  coordinateMode: PrimeCoordinateMode;
  reasonText: string;
}

export interface PrimeLetterItem {
  letter: LetterUnit;
  word: IndexedWord;
  verse: IndexedVerse;
  localPosition: number;
  globalPosition: number;
  matchedPosition: number;
  coordinateMode: PrimeCoordinateMode;
  reasonText: string;
}

export interface SurahDistributionRow {
  surahNumber: number;
  surahName: string;
  isMeccan: boolean;
  isSurahNumberPrime: boolean;
  totalInSurah: number;
  primeCount: number;
  percentage: number;
  bounds: IndexedSurahBounds;
}

export interface PrimeDistributionSummary {
  elementKind: Exclude<PrimeElementKind, 'surah'>;
  coordinateMode: PrimeCoordinateMode;
  totalElements: number;
  totalPrimes: number;
  overallPercentage: number;
  surahsWithPrimes: number;
  maxByCount: SurahDistributionRow | null;
  maxByPercentage: SurahDistributionRow | null;
  minNonZeroByPercentage: SurahDistributionRow | null;
  rows: SurahDistributionRow[];
}

// Per-index extraction memoization cache so switching views/filters does not recompute
const extractionCache = new WeakMap<QuranicPositionIndex, Map<string, unknown>>();

function getOrComputeCached<T>(
  index: QuranicPositionIndex,
  cacheKey: string,
  compute: () => T
): T {
  let map = extractionCache.get(index);
  if (!map) {
    map = new Map<string, unknown>();
    extractionCache.set(index, map);
  }
  if (map.has(cacheKey)) {
    return map.get(cacheKey) as T;
  }
  const value = compute();
  // Keep cache per index bounded
  if (map.size > 40) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  map.set(cacheKey, value);
  return value;
}

// =========================================================================
// 1. CORE EXTRACTION FUNCTIONS (Strictly via QuranicPositionIndex)
// =========================================================================

export function extractPrimeSurahs(index: QuranicPositionIndex): PrimeSurahItem[] {
  const cached = getOrComputeCached<readonly PrimeSurahItem[]>(index, 'surahs', () => {
    const primeNumbers = generatePrimesInRange(1, index.surahBounds.length || 114);
    const items: PrimeSurahItem[] = [];
    for (const num of primeNumbers) {
      const bounds = index.getSurahBounds(num);
      if (bounds) {
        items.push(
          Object.freeze({
            bounds,
            surahNumber: bounds.surahNumber,
            reasonText: `ترتيب السورة (${bounds.surahNumber}) عدد أولي`,
          })
        );
      }
    }
    return Object.freeze(items);
  });
  return cached.slice();
}

export function extractPrimeVerses(
  index: QuranicPositionIndex,
  scope: PrimeScope,
  coordinateMode: PrimeCoordinateMode,
  surahNumber?: number
): PrimeVerseItem[] {
  const key = `verses:${scope}:${coordinateMode}:${scope === 'surah' ? surahNumber ?? 1 : 'all'}`;
  const cached = getOrComputeCached<readonly PrimeVerseItem[]>(index, key, () => {
    const items: PrimeVerseItem[] = [];

    if (scope === 'surah') {
      const targetSurah = surahNumber ?? 1;
      const bounds = index.getSurahBounds(targetSurah);
      if (!bounds) return Object.freeze(items);

      if (coordinateMode === 'local') {
        const primes = generatePrimesInRange(1, bounds.totalVerses);
        for (const p of primes) {
          const res = index.getVersePositionInSurah(targetSurah, p);
          if (res) {
            items.push(
              Object.freeze({
                verse: res.verse,
                localPosition: res.localVerseIndex,
                globalPosition: res.globalVerseIndex,
                matchedPosition: res.localVerseIndex,
                coordinateMode: 'local',
                reasonText: `رقم الآية المحلي داخل ${formatSurahName(res.verse.surahName)} (${res.localVerseIndex}) عدد أولي`,
              })
            );
          }
        }
      } else {
        const primes = generatePrimesInRange(bounds.startVerse, bounds.endVerse);
        for (const p of primes) {
          const res = index.getVersePosition(p);
          if (res) {
            items.push(
              Object.freeze({
                verse: res.verse,
                localPosition: res.localVerseIndex,
                globalPosition: res.globalVerseIndex,
                matchedPosition: res.globalVerseIndex,
                coordinateMode: 'global',
                reasonText: `الموضع العام للآية في المصحف (#${res.globalVerseIndex}) عدد أولي`,
              })
            );
          }
        }
      }
      return Object.freeze(items);
    }

    // Whole Quran
    if (coordinateMode === 'global') {
      const primes = generatePrimesInRange(1, index.totalVerses);
      for (const p of primes) {
        const res = index.getVersePosition(p);
        if (res) {
          items.push(
            Object.freeze({
              verse: res.verse,
              localPosition: res.localVerseIndex,
              globalPosition: res.globalVerseIndex,
              matchedPosition: res.globalVerseIndex,
              coordinateMode: 'global',
              reasonText: `الموضع العام للآية في المصحف (#${res.globalVerseIndex}) عدد أولي`,
            })
          );
        }
      }
    } else {
      for (const bounds of index.surahBounds) {
        const primes = generatePrimesInRange(1, bounds.totalVerses);
        for (const p of primes) {
          const res = index.getVersePositionInSurah(bounds.surahNumber, p);
          if (res) {
            items.push(
              Object.freeze({
                verse: res.verse,
                localPosition: res.localVerseIndex,
                globalPosition: res.globalVerseIndex,
                matchedPosition: res.localVerseIndex,
                coordinateMode: 'local',
                reasonText: `رقم الآية المحلي داخل ${formatSurahName(res.verse.surahName)} (${res.localVerseIndex}) عدد أولي`,
              })
            );
          }
        }
      }
    }

    return Object.freeze(items);
  });
  return cached.slice();
}

export function extractPrimeWords(
  index: QuranicPositionIndex,
  scope: PrimeScope,
  coordinateMode: PrimeCoordinateMode,
  surahNumber?: number
): PrimeWordItem[] {
  const key = `words:${scope}:${coordinateMode}:${scope === 'surah' ? surahNumber ?? 1 : 'all'}`;
  const cached = getOrComputeCached<readonly PrimeWordItem[]>(index, key, () => {
    const items: PrimeWordItem[] = [];

    if (scope === 'surah') {
      const targetSurah = surahNumber ?? 1;
      const bounds = index.getSurahBounds(targetSurah);
      if (!bounds) return Object.freeze(items);

      if (coordinateMode === 'local') {
        const primes = generatePrimesInRange(1, bounds.totalWords);
        for (const p of primes) {
          const res = index.getWordPositionInSurah(targetSurah, p);
          if (res) {
            items.push(
              Object.freeze({
                word: res.word,
                verse: res.verse,
                localPosition: res.localWordIndex,
                globalPosition: res.globalWordIndex,
                matchedPosition: res.localWordIndex,
                coordinateMode: 'local',
                reasonText: `موضع الكلمة المحلي داخل ${formatSurahName(res.verse.surahName)} (#${res.localWordIndex}) عدد أولي`,
              })
            );
          }
        }
      } else {
        const primes = generatePrimesInRange(bounds.startWord, bounds.endWord);
        for (const p of primes) {
          const res = index.getWordPosition(p);
          if (res) {
            items.push(
              Object.freeze({
                word: res.word,
                verse: res.verse,
                localPosition: res.localWordIndex,
                globalPosition: res.globalWordIndex,
                matchedPosition: res.globalWordIndex,
                coordinateMode: 'global',
                reasonText: `الموضع العام للكلمة في المصحف (#${res.globalWordIndex}) عدد أولي`,
              })
            );
          }
        }
      }
      return Object.freeze(items);
    }

    // Whole Quran
    if (coordinateMode === 'global') {
      const primes = generatePrimesInRange(1, index.totalWords);
      for (const p of primes) {
        const res = index.getWordPosition(p);
        if (res) {
          items.push(
            Object.freeze({
              word: res.word,
              verse: res.verse,
              localPosition: res.localWordIndex,
              globalPosition: res.globalWordIndex,
              matchedPosition: res.globalWordIndex,
              coordinateMode: 'global',
              reasonText: `الموضع العام للكلمة في المصحف (#${res.globalWordIndex}) عدد أولي`,
            })
          );
        }
      }
    } else {
      for (const bounds of index.surahBounds) {
        const primes = generatePrimesInRange(1, bounds.totalWords);
        for (const p of primes) {
          const res = index.getWordPositionInSurah(bounds.surahNumber, p);
          if (res) {
            items.push(
              Object.freeze({
                word: res.word,
                verse: res.verse,
                localPosition: res.localWordIndex,
                globalPosition: res.globalWordIndex,
                matchedPosition: res.localWordIndex,
                coordinateMode: 'local',
                reasonText: `موضع الكلمة المحلي داخل ${formatSurahName(res.verse.surahName)} (#${res.localWordIndex}) عدد أولي`,
              })
            );
          }
        }
      }
    }

    return Object.freeze(items);
  });
  return cached.slice();
}

export function extractPrimeLetters(
  index: QuranicPositionIndex,
  scope: PrimeScope,
  coordinateMode: PrimeCoordinateMode,
  surahNumber?: number
): PrimeLetterItem[] {
  const key = `letters:${scope}:${coordinateMode}:${scope === 'surah' ? surahNumber ?? 1 : 'all'}`;
  const cached = getOrComputeCached<readonly PrimeLetterItem[]>(index, key, () => {
    const items: PrimeLetterItem[] = [];

    if (scope === 'surah') {
      const targetSurah = surahNumber ?? 1;
      const bounds = index.getSurahBounds(targetSurah);
      if (!bounds) return Object.freeze(items);

      const maxLimit = coordinateMode === 'local' ? bounds.totalChars : bounds.endChar;
      const mask = getPrimeMaskUpTo(maxLimit);
      const verses = index.getVersesInSurah(targetSurah);

      for (let vIdx = 0; vIdx < verses.length; vIdx++) {
        const verse = verses[vIdx];
        for (let wIdx = 0; wIdx < verse.words.length; wIdx++) {
          const word = verse.words[wIdx];
          for (let lIdx = 0; lIdx < word.letters.length; lIdx++) {
            const letter = word.letters[lIdx];
            const pos = coordinateMode === 'local' ? letter.charIndexInSurah : letter.globalCharIndex;
            if (mask[pos] === 1) {
              items.push(
                Object.freeze({
                  letter,
                  word,
                  verse,
                  localPosition: letter.charIndexInSurah,
                  globalPosition: letter.globalCharIndex,
                  matchedPosition: pos,
                  coordinateMode,
                  reasonText:
                    coordinateMode === 'local'
                      ? `موضع الوحدة الحرفية المحلي داخل ${formatSurahName(verse.surahName)} (#${letter.charIndexInSurah}) عدد أولي`
                      : `الموضع العام للوحدة الحرفية في المصحف (#${letter.globalCharIndex}) عدد أولي`,
                })
              );
            }
          }
        }
      }
      return Object.freeze(items);
    }

    // Whole Quran: linear scan over indexed verses -> words -> LetterUnit (zero allocation / zero re-tokenization)
    const maxLimit = index.totalChars;
    const mask = getPrimeMaskUpTo(maxLimit);

    for (let vIdx = 0; vIdx < index.verses.length; vIdx++) {
      const verse = index.verses[vIdx];
      const surahLabel = formatSurahName(verse.surahName);
      for (let wIdx = 0; wIdx < verse.words.length; wIdx++) {
        const word = verse.words[wIdx];
        for (let lIdx = 0; lIdx < word.letters.length; lIdx++) {
          const letter = word.letters[lIdx];
          const pos = coordinateMode === 'local' ? letter.charIndexInSurah : letter.globalCharIndex;
          if (mask[pos] === 1) {
            items.push(
              Object.freeze({
                letter,
                word,
                verse,
                localPosition: letter.charIndexInSurah,
                globalPosition: letter.globalCharIndex,
                matchedPosition: pos,
                coordinateMode,
                reasonText:
                  coordinateMode === 'local'
                    ? `موضع الوحدة الحرفية المحلي داخل ${surahLabel} (#${letter.charIndexInSurah}) عدد أولي`
                    : `الموضع العام للوحدة الحرفية في المصحف (#${letter.globalCharIndex}) عدد أولي`,
              })
            );
          }
        }
      }
    }

    return Object.freeze(items);
  });
  return cached.slice();
}

// =========================================================================
// 2. TOOL A: PRIME DISTRIBUTION MAP ACROSS SURAHS
// =========================================================================

export function computePrimeDistribution(
  index: QuranicPositionIndex,
  elementKind: Exclude<PrimeElementKind, 'surah'>,
  coordinateMode: PrimeCoordinateMode
): PrimeDistributionSummary {
  const key = `dist:${elementKind}:${coordinateMode}`;
  const cached = getOrComputeCached<PrimeDistributionSummary>(index, key, () => {
    // Ensure sieve covers the global max once without allocating a caller copy
    const maxNeeded =
      elementKind === 'verse'
        ? index.totalVerses
        : elementKind === 'word'
          ? index.totalWords
          : index.totalChars;
    warmPrimeSieveUpTo(maxNeeded);

    let totalElements = 0;
    let totalPrimes = 0;
    let surahsWithPrimes = 0;
    let maxByCount: SurahDistributionRow | null = null;
    let maxByPercentage: SurahDistributionRow | null = null;
    let minNonZeroByPercentage: SurahDistributionRow | null = null;

    const rows: SurahDistributionRow[] = index.surahBounds.map((b) => {
      const totalInSurah =
        elementKind === 'verse'
          ? b.totalVerses
          : elementKind === 'word'
            ? b.totalWords
            : b.totalChars;

      const startGlobal =
        elementKind === 'verse'
          ? b.startVerse
          : elementKind === 'word'
            ? b.startWord
            : b.startChar;

      const endGlobal =
        elementKind === 'verse'
          ? b.endVerse
          : elementKind === 'word'
            ? b.endWord
            : b.endChar;

      const primeCount =
        coordinateMode === 'local'
          ? countPrimesInRange(1, totalInSurah)
          : countPrimesInRange(startGlobal, endGlobal);

      const percentage = totalInSurah > 0 ? (primeCount / totalInSurah) * 100 : 0;

      totalElements += totalInSurah;
      totalPrimes += primeCount;
      if (primeCount > 0) surahsWithPrimes++;

      const row: SurahDistributionRow = Object.freeze({
        surahNumber: b.surahNumber,
        surahName: b.surahName,
        isMeccan: b.isMeccan,
        isSurahNumberPrime: isPrime(b.surahNumber),
        totalInSurah,
        primeCount,
        percentage,
        bounds: b,
      });

      if (!maxByCount || row.primeCount > maxByCount.primeCount) {
        maxByCount = row;
      }
      if (!maxByPercentage || row.percentage > maxByPercentage.percentage) {
        maxByPercentage = row;
      }
      if (
        row.primeCount > 0 &&
        (!minNonZeroByPercentage || row.percentage < minNonZeroByPercentage.percentage)
      ) {
        minNonZeroByPercentage = row;
      }

      return row;
    });

    const overallPercentage = totalElements > 0 ? (totalPrimes / totalElements) * 100 : 0;

    return Object.freeze({
      elementKind,
      coordinateMode,
      totalElements,
      totalPrimes,
      overallPercentage,
      surahsWithPrimes,
      maxByCount,
      maxByPercentage,
      minNonZeroByPercentage,
      rows: Object.freeze(rows) as unknown as SurahDistributionRow[],
    });
  });

  return {
    ...cached,
    rows: cached.rows.slice(),
  };
}

// =========================================================================
// 3. UNIFIED NUMERIC PROPERTY SCHEMA (Shared by Relations & Hypotheses)
// =========================================================================

export type NumericPropertyKey =
  | 'surah_number'
  | 'surah_total_verses'
  | 'surah_total_words'
  | 'surah_total_chars'
  | 'verse_local_pos'
  | 'verse_global_pos'
  | 'verse_word_count'
  | 'verse_char_count'
  | 'word_local_pos'
  | 'word_global_pos'
  | 'word_index_in_verse'
  | 'word_char_count'
  | 'letter_local_pos'
  | 'letter_global_pos'
  | 'letter_index_in_verse'
  | 'letter_index_in_word';

export interface NumericPropertyDescriptor {
  key: NumericPropertyKey;
  label: string;
  entityLabel: string;
  shortLabel: string;
  supportedKinds: PrimeElementKind[];
}

export const NUMERIC_PROPERTIES: NumericPropertyDescriptor[] = [
  // Surah-level
  {
    key: 'surah_number',
    label: 'السورة: رقم السورة في المصحف',
    entityLabel: 'السورة',
    shortLabel: 'رقم السورة',
    supportedKinds: ['surah', 'verse', 'word', 'letter'],
  },
  {
    key: 'surah_total_verses',
    label: 'السورة: إجمالي عدد الآيات',
    entityLabel: 'السورة',
    shortLabel: 'آيات السورة',
    supportedKinds: ['surah', 'verse', 'word', 'letter'],
  },
  {
    key: 'surah_total_words',
    label: 'السورة: إجمالي عدد الكلمات',
    entityLabel: 'السورة',
    shortLabel: 'كلمات السورة',
    supportedKinds: ['surah', 'verse', 'word', 'letter'],
  },
  {
    key: 'surah_total_chars',
    label: 'السورة: إجمالي عدد الحروف',
    entityLabel: 'السورة',
    shortLabel: 'حروف السورة',
    supportedKinds: ['surah', 'verse', 'word', 'letter'],
  },
  // Verse-level
  {
    key: 'verse_local_pos',
    label: 'الآية: رقم الآية داخل السورة (محلي)',
    entityLabel: 'الآية',
    shortLabel: 'موضع الآية المحلي',
    supportedKinds: ['verse', 'word', 'letter'],
  },
  {
    key: 'verse_global_pos',
    label: 'الآية: رقم الآية في المصحف (عام)',
    entityLabel: 'الآية',
    shortLabel: 'موضع الآية العام',
    supportedKinds: ['verse', 'word', 'letter'],
  },
  {
    key: 'verse_word_count',
    label: 'الآية: عدد كلمات الآية',
    entityLabel: 'الآية',
    shortLabel: 'كلمات الآية',
    supportedKinds: ['verse', 'word', 'letter'],
  },
  {
    key: 'verse_char_count',
    label: 'الآية: عدد حروف الآية',
    entityLabel: 'الآية',
    shortLabel: 'حروف الآية',
    supportedKinds: ['verse', 'word', 'letter'],
  },
  // Word-level
  {
    key: 'word_local_pos',
    label: 'الكلمة: الموضع داخل السورة (محلي)',
    entityLabel: 'الكلمة',
    shortLabel: 'موضع الكلمة المحلي',
    supportedKinds: ['word', 'letter'],
  },
  {
    key: 'word_global_pos',
    label: 'الكلمة: الموضع في المصحف (عام)',
    entityLabel: 'الكلمة',
    shortLabel: 'موضع الكلمة العام',
    supportedKinds: ['word', 'letter'],
  },
  {
    key: 'word_index_in_verse',
    label: 'الكلمة: ترتيبها داخل الآية',
    entityLabel: 'الكلمة',
    shortLabel: 'ترتيب الكلمة بالآية',
    supportedKinds: ['word', 'letter'],
  },
  {
    key: 'word_char_count',
    label: 'الكلمة: عدد حروف الكلمة',
    entityLabel: 'الكلمة',
    shortLabel: 'عدد حروف الكلمة',
    supportedKinds: ['word', 'letter'],
  },
  // Letter-level
  {
    key: 'letter_local_pos',
    label: 'الحرف: الموضع داخل السورة (محلي)',
    entityLabel: 'الحرف',
    shortLabel: 'موضع الحرف المحلي',
    supportedKinds: ['letter'],
  },
  {
    key: 'letter_global_pos',
    label: 'الحرف: الموضع في المصحف (عام)',
    entityLabel: 'الحرف',
    shortLabel: 'موضع الحرف العام',
    supportedKinds: ['letter'],
  },
  {
    key: 'letter_index_in_verse',
    label: 'الحرف: ترتيبه داخل الآية',
    entityLabel: 'الحرف',
    shortLabel: 'ترتيب الحرف بالآية',
    supportedKinds: ['letter'],
  },
  {
    key: 'letter_index_in_word',
    label: 'الحرف: ترتيبه داخل الكلمة',
    entityLabel: 'الحرف',
    shortLabel: 'ترتيب الحرف بالكلمة',
    supportedKinds: ['letter'],
  },
];

export function getPropertiesForElementKind(kind: PrimeElementKind): NumericPropertyDescriptor[] {
  return NUMERIC_PROPERTIES.filter((p) => p.supportedKinds.includes(kind));
}

export function getPropertyDescriptor(key: NumericPropertyKey): NumericPropertyDescriptor {
  return NUMERIC_PROPERTIES.find((p) => p.key === key) || NUMERIC_PROPERTIES[0];
}

export function getPropertyHierarchyLevel(key: NumericPropertyKey): PrimeElementKind {
  if (key.startsWith('surah_')) return 'surah';
  if (key.startsWith('verse_')) return 'verse';
  if (key.startsWith('word_')) return 'word';
  return 'letter';
}

function readDirectPropertyValue(
  prop: NumericPropertyKey,
  surah: IndexedSurahBounds,
  verse?: IndexedVerse,
  word?: IndexedWord,
  letter?: LetterUnit
): number {
  switch (prop) {
    case 'surah_number':
      return surah.surahNumber;
    case 'surah_total_verses':
      return surah.totalVerses;
    case 'surah_total_words':
      return surah.totalWords;
    case 'surah_total_chars':
      return surah.totalChars;
    case 'verse_local_pos':
      return verse?.verseNumberInSurah ?? 0;
    case 'verse_global_pos':
      return verse?.globalIndex ?? 0;
    case 'verse_word_count':
      return verse?.wordCount ?? 0;
    case 'verse_char_count':
      return verse?.charCount ?? 0;
    case 'word_local_pos':
      return word?.indexInSurah ?? 0;
    case 'word_global_pos':
      return word?.globalIndex ?? 0;
    case 'word_index_in_verse':
      return word?.indexInVerse ?? 0;
    case 'word_char_count':
      return word?.charCount ?? 0;
    case 'letter_local_pos':
      return letter?.charIndexInSurah ?? 0;
    case 'letter_global_pos':
      return letter?.globalCharIndex ?? 0;
    case 'letter_index_in_verse':
      return letter?.charIndexInVerse ?? 0;
    case 'letter_index_in_word':
      return letter?.indexInWord ?? 0;
  }
}

function buildElementDisplayText(
  kind: PrimeElementKind,
  formattedSurahName: string,
  verse?: IndexedVerse,
  word?: IndexedWord,
  letter?: LetterUnit
): string {
  switch (kind) {
    case 'surah':
      return formattedSurahName;
    case 'verse':
      return `${formattedSurahName} : ${verse?.verseNumberInSurah ?? 0}`;
    case 'word':
      return word?.token ?? '';
    case 'letter':
      return letter && word ? `${letter.grapheme} (${letter.letterName}) في [${word.token}]` : '';
  }
}

function buildElementContextSnippet(
  kind: PrimeElementKind,
  surah: IndexedSurahBounds,
  verse?: IndexedVerse
): string {
  if (kind === 'surah') {
    return `${surah.totalVerses} آية · ${surah.totalWords.toLocaleString()} كلمة · ${surah.totalChars.toLocaleString()} حرفاً`;
  }
  return verse?.textUthmani ?? '';
}

function scanElementsFromIndex(
  index: QuranicPositionIndex,
  elementKind: PrimeElementKind,
  scope: PrimeScope,
  coordinateMode: PrimeCoordinateMode,
  onlyPrimePositioned: boolean,
  surahNumber: number | undefined,
  visitor: (
    surah: IndexedSurahBounds,
    localPosition: number,
    globalPosition: number,
    verse?: IndexedVerse,
    word?: IndexedWord,
    letter?: LetterUnit,
    isPrimePosition?: boolean
  ) => void,
  includeNonPrimeForBaseline = false
): void {
  const needMask = onlyPrimePositioned || includeNonPrimeForBaseline;
  const maxSurahNum = index.surahBounds.reduce(
    (max, b) => Math.max(max, b.surahNumber),
    114
  );
  const mask = needMask
    ? getPrimeMaskUpTo(
        elementKind === 'surah'
          ? maxSurahNum
          : elementKind === 'verse'
            ? index.totalVerses
            : elementKind === 'word'
              ? index.totalWords
              : index.totalChars
      )
    : null;

  if (elementKind === 'surah') {
    const list =
      scope === 'surah'
        ? [index.getSurahBounds(surahNumber ?? 1)].filter(
            (b): b is IndexedSurahBounds => Boolean(b)
          )
        : index.surahBounds;

    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const isPrimePos = mask ? mask[s.surahNumber] === 1 : true;
      if (onlyPrimePositioned && !includeNonPrimeForBaseline && !isPrimePos) continue;
      visitor(s, s.surahNumber, s.surahNumber, undefined, undefined, undefined, isPrimePos);
    }
    return;
  }

  const targetSurah = scope === 'surah' ? surahNumber ?? 1 : null;
  const verses = targetSurah !== null ? index.getVersesInSurah(targetSurah) : index.verses;
  let cachedSurahNum = -1;
  let cachedSurahBounds: IndexedSurahBounds | undefined;

  if (elementKind === 'verse') {
    for (let i = 0; i < verses.length; i++) {
      const v = verses[i];
      const pos = coordinateMode === 'local' ? v.verseNumberInSurah : v.globalIndex;
      const isPrimePos = mask ? mask[pos] === 1 : true;
      if (onlyPrimePositioned && !includeNonPrimeForBaseline && !isPrimePos) continue;
      if (v.surahNumber !== cachedSurahNum) {
        cachedSurahNum = v.surahNumber;
        cachedSurahBounds = index.getSurahBounds(v.surahNumber);
      }
      if (cachedSurahBounds) {
        visitor(cachedSurahBounds, v.verseNumberInSurah, v.globalIndex, v, undefined, undefined, isPrimePos);
      }
    }
    return;
  }

  if (elementKind === 'word') {
    for (let vIdx = 0; vIdx < verses.length; vIdx++) {
      const v = verses[vIdx];
      if (v.surahNumber !== cachedSurahNum) {
        cachedSurahNum = v.surahNumber;
        cachedSurahBounds = index.getSurahBounds(v.surahNumber);
      }
      const surah = cachedSurahBounds;
      if (!surah) continue;
      const words = v.words;
      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        const w = words[wIdx];
        const pos = coordinateMode === 'local' ? w.indexInSurah : w.globalIndex;
        const isPrimePos = mask ? mask[pos] === 1 : true;
        if (onlyPrimePositioned && !includeNonPrimeForBaseline && !isPrimePos) continue;
        visitor(surah, w.indexInSurah, w.globalIndex, v, w, undefined, isPrimePos);
      }
    }
    return;
  }

  // Letter
  for (let vIdx = 0; vIdx < verses.length; vIdx++) {
    const v = verses[vIdx];
    if (v.surahNumber !== cachedSurahNum) {
      cachedSurahNum = v.surahNumber;
      cachedSurahBounds = index.getSurahBounds(v.surahNumber);
    }
    const surah = cachedSurahBounds;
    if (!surah) continue;
    const words = v.words;
    for (let wIdx = 0; wIdx < words.length; wIdx++) {
      const w = words[wIdx];
      const letters = w.letters;
      for (let lIdx = 0; lIdx < letters.length; lIdx++) {
        const l = letters[lIdx];
        const pos = coordinateMode === 'local' ? l.charIndexInSurah : l.globalCharIndex;
        const isPrimePos = mask ? mask[pos] === 1 : true;
        if (onlyPrimePositioned && !includeNonPrimeForBaseline && !isPrimePos) continue;
        visitor(surah, l.charIndexInSurah, l.globalCharIndex, v, w, l, isPrimePos);
      }
    }
  }
}

// =========================================================================
// 4. TOOL B: NUMERICAL RELATION DETECTOR
// =========================================================================

export type RelationOperator =
  | 'eq'
  | 'gt'
  | 'lt'
  | 'multiple_of'
  | 'divides'
  | 'both_prime'
  | 'second_is_prime'
  | 'sum_is_prime'
  | 'diff_is_prime';

export const RELATION_OPERATORS: Array<{
  value: RelationOperator;
  label: string;
  shortSymbol: string;
}> = [
  { value: 'eq', label: 'تساوي (الخاصية ١ = الخاصية ٢)', shortSymbol: '=' },
  { value: 'gt', label: 'أكبر من (الخاصية ١ > الخاصية ٢)', shortSymbol: '>' },
  { value: 'lt', label: 'أصغر من (الخاصية ١ < الخاصية ٢)', shortSymbol: '<' },
  { value: 'multiple_of', label: 'الخاصية ١ مضاعف للخاصية ٢', shortSymbol: 'مضاعف' },
  { value: 'divides', label: 'الخاصية ١ قاسم للخاصية ٢', shortSymbol: 'قاسم' },
  { value: 'both_prime', label: 'كلا القيمتين عدد أولي', shortSymbol: 'أولي ∧ أولي' },
  { value: 'second_is_prime', label: 'الخاصية ٢ عدد أولي', shortSymbol: '٢ أولي' },
  { value: 'sum_is_prime', label: 'مجموع القيمتين عدد أولي', shortSymbol: 'أ + ب أولي' },
  { value: 'diff_is_prime', label: 'الفرق المطلق بينهما عدد أولي', shortSymbol: '|أ − ب| أولي' },
];

export interface RelationQueryConfig {
  elementKind: PrimeElementKind;
  scope: PrimeScope;
  surahNumber?: number;
  coordinateMode: PrimeCoordinateMode;
  onlyPrimePositioned: boolean;
  propertyA: NumericPropertyKey;
  propertyB: NumericPropertyKey;
  operator: RelationOperator;
}

export interface RelationCaseItem {
  surahNumber: number;
  surahName: string;
  verseNumber?: number;
  localPosition: number;
  globalPosition: number;
  displayText: string;
  contextSnippet: string;
  valueA: number;
  valueB: number;
  matched: boolean;
  detailText: string;
}

export interface BaselineGroupStats {
  totalCount: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number | null;
  hasEnoughElements: boolean;
  unavailableReason?: string;
}

export type BaselineComparisonStatus =
  | 'comparable'
  | 'insufficient_prime_elements'
  | 'insufficient_non_prime_elements'
  | 'insufficient_both_elements'
  | 'invalid_definition'
  | 'circular_definition'
  | 'tautological_definition';

export interface BaselineComparisonResult {
  status: BaselineComparisonStatus;
  isComparable: boolean;
  unavailableReason?: string;
  fullPopulation: BaselineGroupStats;
  primeGroup: BaselineGroupStats;
  nonPrimeGroup: BaselineGroupStats;
  differencePercentagePoints: number | null;
  methodologyNote: string;
}

export const BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE = 'لا توجد عناصر كافية للحساب';
export const BASELINE_METHODOLOGY_NOTE =
  'ملاحظة منهجية: هذه المقارنة خط أساس وصفي بين المجموعتين وليست اختباراً للدلالة الإحصائية، ولا تثبت وجود نمط أو علاقة سببية؛ كما أن العناصر داخل القرآن قد تكون مترابطة بنيوياً.';

// =========================================================================
// 4B. INTERPRETIVE SAFEGUARDS (Denominators, Small Samples, Hierarchy)
// =========================================================================

export interface SmallSampleThresholdConfig {
  threshold: number;
  minThreshold: number;
  maxThreshold: number;
  rationale: string;
}

export const DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG: SmallSampleThresholdConfig = {
  threshold: 20,
  minThreshold: 2,
  maxThreshold: 500,
  rationale:
    'إعداد تفسيري عملي قابل للمراجعة — وليس معياراً إحصائياً علمياً — اختير عند (20) لأن تغيّر عنصر واحد فقط في مجموعة من 20 عنصراً أو أقل يُحدث فرقاً لا يقل عن 5 نقاط مئوية (1 ÷ 20 = 5%)، وتشتد هذه الحساسية كلما صغر المقام.',
};

export function normalizeSmallSampleThreshold(rawThreshold?: number): number {
  if (
    typeof rawThreshold === 'number' &&
    Number.isFinite(rawThreshold) &&
    Number.isInteger(rawThreshold) &&
    rawThreshold >= DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.minThreshold &&
    rawThreshold <= DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.maxThreshold
  ) {
    return rawThreshold;
  }
  return DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.threshold;
}

export interface SmallSampleSensitivityAssessment {
  isSmallSample: boolean;
  sampleSize: number;
  threshold: number;
  singleItemShiftPercentagePoints: number | null;
  rationale: string;
  warningMessage: string | null;
}

export function assessSmallSampleSensitivity(
  sampleSize: number,
  threshold?: number,
  groupLabel?: string
): SmallSampleSensitivityAssessment {
  const safeThreshold = normalizeSmallSampleThreshold(threshold);
  if (!Number.isFinite(sampleSize) || sampleSize <= 0) {
    return {
      isSmallSample: false,
      sampleSize: Math.max(0, Math.floor(sampleSize || 0)),
      threshold: safeThreshold,
      singleItemShiftPercentagePoints: null,
      rationale: DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale,
      warningMessage: null,
    };
  }

  const singleItemShift = 100 / sampleSize;
  const isSmallSample = sampleSize <= safeThreshold;
  const groupSuffix = groupLabel ? ` في «${groupLabel}»` : '';

  return {
    isSmallSample,
    sampleSize,
    threshold: safeThreshold,
    singleItemShiftPercentagePoints: singleItemShift,
    rationale: DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale,
    warningMessage: isSmallSample
      ? `تنبيه عينة صغيرة${groupSuffix}: عدد العناصر المفحوصة (${sampleSize.toLocaleString()}) يقع ضمن الحد التفسيري (≤ ${safeThreshold.toLocaleString()})، لذا فإن تغيّر عنصر واحد فقط يبدّل النسبة بمقدار ${singleItemShift.toFixed(2)} نقطة مئوية. تُعرض جميع النتائج كاملةً دون حجب مع التوصية بالحذر في التفسير.`
      : null,
  };
}

const ELEMENT_LEVEL_RANK: Record<PrimeElementKind, number> = {
  surah: 0,
  verse: 1,
  word: 2,
  letter: 3,
};

const ELEMENT_LEVEL_ARABIC_LABEL: Record<PrimeElementKind, string> = {
  surah: 'السورة',
  verse: 'الآية',
  word: 'الكلمة',
  letter: 'الحرف (الوحدة الحرفية)',
};

export interface InheritedPropertyDetail {
  key: NumericPropertyKey;
  shortLabel: string;
  sourceLevel: PrimeElementKind;
  sourceLevelLabel: string;
}

export interface HierarchicalRepetitionAssessment {
  hasInheritedProperties: boolean;
  evaluationLevel: PrimeElementKind;
  evaluationLevelLabel: string;
  inheritedProperties: InheritedPropertyDetail[];
  allPropertiesInherited: boolean;
  warningTitle: string | null;
  warningMessage: string | null;
}

export function assessHierarchicalRepetition(
  elementKind: PrimeElementKind,
  propertyKeys: NumericPropertyKey[]
): HierarchicalRepetitionAssessment {
  const evalRank = ELEMENT_LEVEL_RANK[elementKind];
  const evaluationLevelLabel = ELEMENT_LEVEL_ARABIC_LABEL[elementKind];
  const uniqueKeys = Array.from(new Set(propertyKeys));
  const inheritedProperties: InheritedPropertyDetail[] = [];

  for (const key of uniqueKeys) {
    const sourceLevel = getPropertyHierarchyLevel(key);
    if (ELEMENT_LEVEL_RANK[sourceLevel] < evalRank) {
      const desc = getPropertyDescriptor(key);
      inheritedProperties.push({
        key,
        shortLabel: desc.shortLabel,
        sourceLevel,
        sourceLevelLabel: ELEMENT_LEVEL_ARABIC_LABEL[sourceLevel],
      });
    }
  }

  const hasInheritedProperties = inheritedProperties.length > 0;
  const allPropertiesInherited =
    uniqueKeys.length > 0 && inheritedProperties.length === uniqueKeys.length;

  if (!hasInheritedProperties) {
    return {
      hasInheritedProperties: false,
      evaluationLevel: elementKind,
      evaluationLevelLabel,
      inheritedProperties: [],
      allPropertiesInherited: false,
      warningTitle: null,
      warningMessage: null,
    };
  }

  const propNames = inheritedProperties.map((p) => `«${p.shortLabel}»`).join(' و');
  const sourceLevels = Array.from(
    new Set(inheritedProperties.map((p) => p.sourceLevelLabel))
  ).join(' / ');

  return {
    hasInheritedProperties: true,
    evaluationLevel: elementKind,
    evaluationLevelLabel,
    inheritedProperties,
    allPropertiesInherited,
    warningTitle: `تنبيه التجميع الهرمي — الحساب على مستوى «${evaluationLevelLabel}»`,
    warningMessage: allPropertiesInherited
      ? `مستوى العنصر الذي أُجري عليه الحساب هو «${evaluationLevelLabel}»، بينما جميع الخصائص المختارة (${propNames}) تنتمي أصلاً إلى مستوى أعلى (${sourceLevels}) وتُورَّث أو تتكرر بنيوياً لجميع عناصر «${evaluationLevelLabel}» التابعة لها. لذلك لا يمثل كل صف أو تكرار ملاحظة مستقلة، بل يعكس وزن الوحدات التابعة داخل الوحدة الأم دون تصحيح هرمي في هذه الدفعة.`
      : `مستوى العنصر الذي أُجري عليه الحساب هو «${evaluationLevelLabel}»، غير أن الخاصية (${propNames}) تنتمي إلى مستوى أعلى (${sourceLevels}) وتتكرر قيمتها بنيوياً عبر جميع عناصر «${evaluationLevelLabel}» التابعة للوحدة الأم نفسه. لذلك لا يُعد تكرار قيمتها بين العناصر التابعة ملاحظات مستقلة إحصائياً.`,
  };
}

export interface EvaluationDenominatorContext {
  hasElements: boolean;
  denominatorKind: 'prime_subset' | 'full_scope';
  denominatorLabel: string;
  denominatorShortLabel: string;
  ratioText: string;
  percentageText: string;
}

export function describeEvaluationDenominator(params: {
  onlyPrimePositioned: boolean;
  totalCount: number;
  matchedCount: number;
  rate: number;
}): EvaluationDenominatorContext {
  const { onlyPrimePositioned, totalCount, matchedCount, rate } = params;
  const denominatorKind = onlyPrimePositioned ? 'prime_subset' : 'full_scope';
  const denominatorLabel = onlyPrimePositioned
    ? 'المجموعة الأولية داخل النطاق المحدد'
    : 'المجتمع الكامل داخل النطاق المحدد';
  const denominatorShortLabel = onlyPrimePositioned
    ? 'من المجموعة الأولية'
    : 'من كامل النطاق';
  const hasElements = totalCount > 0;
  return {
    hasElements,
    denominatorKind,
    denominatorLabel,
    denominatorShortLabel,
    ratioText: `${matchedCount.toLocaleString()} / ${totalCount.toLocaleString()}`,
    percentageText: hasElements
      ? `${rate.toFixed(2)}%`
      : 'غير متاحة (المقام = 0)',
  };
}

function buildBaselineGroupStats(totalCount: number, matchedCount: number): BaselineGroupStats {
  if (totalCount <= 0) {
    return {
      totalCount: 0,
      matchedCount: 0,
      unmatchedCount: 0,
      matchRate: null,
      hasEnoughElements: false,
      unavailableReason: BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE,
    };
  }
  const safeMatched = Math.max(0, Math.min(totalCount, matchedCount));
  return {
    totalCount,
    matchedCount: safeMatched,
    unmatchedCount: totalCount - safeMatched,
    matchRate: (safeMatched / totalCount) * 100,
    hasEnoughElements: true,
  };
}

function buildUnavailableBaselineComparison(
  status: 'invalid_definition' | 'circular_definition' | 'tautological_definition',
  reason: string
): BaselineComparisonResult {
  const unavailableGroup = (): BaselineGroupStats => ({
    totalCount: 0,
    matchedCount: 0,
    unmatchedCount: 0,
    matchRate: null,
    hasEnoughElements: false,
    unavailableReason: reason,
  });
  return {
    status,
    isComparable: false,
    unavailableReason: reason,
    fullPopulation: unavailableGroup(),
    primeGroup: unavailableGroup(),
    nonPrimeGroup: unavailableGroup(),
    differencePercentagePoints: null,
    methodologyNote: BASELINE_METHODOLOGY_NOTE,
  };
}

function buildBaselineComparisonResult(params: {
  primeTotal: number;
  primeMatched: number;
  nonPrimeTotal: number;
  nonPrimeMatched: number;
}): BaselineComparisonResult {
  const { primeTotal, primeMatched, nonPrimeTotal, nonPrimeMatched } = params;
  const primeGroup = buildBaselineGroupStats(primeTotal, primeMatched);
  const nonPrimeGroup = buildBaselineGroupStats(nonPrimeTotal, nonPrimeMatched);
  const fullPopulation = buildBaselineGroupStats(
    primeTotal + nonPrimeTotal,
    primeMatched + nonPrimeMatched
  );

  if (!primeGroup.hasEnoughElements && !nonPrimeGroup.hasEnoughElements) {
    return {
      status: 'insufficient_both_elements',
      isComparable: false,
      unavailableReason: BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE,
      fullPopulation,
      primeGroup,
      nonPrimeGroup,
      differencePercentagePoints: null,
      methodologyNote: BASELINE_METHODOLOGY_NOTE,
    };
  }

  if (!primeGroup.hasEnoughElements) {
    return {
      status: 'insufficient_prime_elements',
      isComparable: false,
      unavailableReason: `${BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE} في مجموعة المواضع الأولية.`,
      fullPopulation,
      primeGroup,
      nonPrimeGroup,
      differencePercentagePoints: null,
      methodologyNote: BASELINE_METHODOLOGY_NOTE,
    };
  }

  if (!nonPrimeGroup.hasEnoughElements) {
    return {
      status: 'insufficient_non_prime_elements',
      isComparable: false,
      unavailableReason: `${BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE} في مجموعة المواضع غير الأولية.`,
      fullPopulation,
      primeGroup,
      nonPrimeGroup,
      differencePercentagePoints: null,
      methodologyNote: BASELINE_METHODOLOGY_NOTE,
    };
  }

  const diff = (primeGroup.matchRate as number) - (nonPrimeGroup.matchRate as number);

  return {
    status: 'comparable',
    isComparable: true,
    fullPopulation,
    primeGroup,
    nonPrimeGroup,
    differencePercentagePoints: diff,
    methodologyNote: BASELINE_METHODOLOGY_NOTE,
  };
}

export interface RelationEvaluationOptions {
  collectBucket?: 'all' | 'matched' | 'unmatched' | 'none';
  offset?: number;
  limit?: number;
  includeContextSnippet?: boolean;
  includeBaselineComparison?: boolean;
}

export type RelationIntegrityStatus =
  | 'independent'
  | 'prefilter_circular'
  | 'tautological'
  | 'invalid_input';

export type RelationIntegrityIssueCode =
  | 'invalid_scope_surah'
  | 'unsupported_property_for_kind'
  | 'self_property_comparison'
  | 'unary_operator_ignores_property_a'
  | 'prefilter_one_side_already_prime'
  | 'prefilter_second_already_prime'
  | 'prefilter_prime_divisor_constraint'
  | 'prefilter_sum_even_composite'
  | 'deterministic_first_surah_local_global'
  | 'impossible_surah_offset_local_global'
  | 'deterministic_hierarchical_relation'
  | 'impossible_hierarchical_relation'
  | 'surah_constant_pair_in_single_surah';

export interface RelationIntegrityIssue {
  code: RelationIntegrityIssueCode;
  message: string;
}

export interface RelationIntegrityAssessment {
  status: RelationIntegrityStatus;
  isIndependentDiscovery: boolean;
  label: string;
  summary: string;
  issues: RelationIntegrityIssue[];
}

export interface RelationEvaluationResult {
  config: RelationQueryConfig;
  totalCount: number;
  matchedCount: number;
  unmatchedCount: number;
  matchPercentage: number;
  matchedItems: RelationCaseItem[];
  unmatchedItems: RelationCaseItem[];
  integrity: RelationIntegrityAssessment;
  baselineComparison?: BaselineComparisonResult;
}

function isPropertyAlwaysLessOrEqual(
  a: NumericPropertyKey,
  b: NumericPropertyKey
): boolean {
  if (a === b) return true;
  if (isSameUnitLocalGlobalPair(a, b)) {
    return a.endsWith('_local_pos') && b.endsWith('_global_pos');
  }
  const pairs = new Set<string>([
    'surah_total_verses<=surah_total_words',
    'surah_total_verses<=surah_total_chars',
    'surah_total_words<=surah_total_chars',
    'verse_local_pos<=surah_total_verses',
    'verse_local_pos<=surah_total_words',
    'verse_local_pos<=surah_total_chars',
    'verse_local_pos<=verse_global_pos',
    'verse_word_count<=surah_total_words',
    'verse_word_count<=verse_char_count',
    'verse_word_count<=surah_total_chars',
    'verse_char_count<=surah_total_chars',
    'word_index_in_verse<=verse_word_count',
    'word_index_in_verse<=verse_char_count',
    'word_index_in_verse<=word_local_pos',
    'word_index_in_verse<=word_global_pos',
    'word_index_in_verse<=surah_total_words',
    'word_index_in_verse<=surah_total_chars',
    'word_local_pos<=surah_total_words',
    'word_local_pos<=surah_total_chars',
    'word_local_pos<=word_global_pos',
    'word_char_count<=verse_char_count',
    'word_char_count<=surah_total_chars',
    'letter_index_in_word<=word_char_count',
    'letter_index_in_word<=verse_char_count',
    'letter_index_in_word<=surah_total_chars',
    'letter_index_in_word<=letter_index_in_verse',
    'letter_index_in_word<=letter_local_pos',
    'letter_index_in_word<=letter_global_pos',
    'letter_index_in_verse<=verse_char_count',
    'letter_index_in_verse<=surah_total_chars',
    'letter_index_in_verse<=letter_local_pos',
    'letter_index_in_verse<=letter_global_pos',
    'letter_local_pos<=surah_total_chars',
    'letter_local_pos<=letter_global_pos',
  ]);
  return pairs.has(`${a}<=${b}`);
}

export function assessRelationIntegrity(
  config: RelationQueryConfig
): RelationIntegrityAssessment {
  const issues: RelationIntegrityIssue[] = [];
  const supportedProps = new Set(
    getPropertiesForElementKind(config.elementKind).map((p) => p.key)
  );
  const descA = getPropertyDescriptor(config.propertyA);
  const descB = getPropertyDescriptor(config.propertyB);
  const labelA = descA.shortLabel;
  const labelB = descB.shortLabel;

  // 1. Input validity checks
  if (
    config.scope === 'surah' &&
    config.surahNumber !== undefined &&
    (!Number.isInteger(config.surahNumber) ||
      config.surahNumber < 1 ||
      config.surahNumber > 114)
  ) {
    issues.push({
      code: 'invalid_scope_surah',
      message: 'رقم السورة المحدد غير صالح؛ يجب أن يكون عدداً صحيحاً بين 1 و 114.',
    });
  }

  if (!supportedProps.has(config.propertyA)) {
    issues.push({
      code: 'unsupported_property_for_kind',
      message: `الخاصية «${labelA}» غير متاحة لمستوى التحليل المختار.`,
    });
  }
  if (!supportedProps.has(config.propertyB)) {
    issues.push({
      code: 'unsupported_property_for_kind',
      message: `الخاصية «${labelB}» غير متاحة لمستوى التحليل المختار.`,
    });
  }

  if (issues.length > 0) {
    return {
      status: 'invalid_input',
      isIndependentDiscovery: false,
      label: 'مدخلات غير صالحة للاستكشاف',
      summary: issues[0].message,
      issues,
    };
  }

  const isFirstSurahScope =
    config.scope === 'surah' && (config.surahNumber ?? 1) === 1;
  const isLaterSurahScope =
    config.scope === 'surah' && (config.surahNumber ?? 1) > 1;
  const filteredProp = getFilteredPositionPropertyKey(
    config.elementKind,
    config.coordinateMode
  );
  const isAFiltered =
    config.propertyA === filteredProp ||
    (isFirstSurahScope && isSameUnitLocalGlobalPair(config.propertyA, filteredProp));
  const isBFiltered =
    config.propertyB === filteredProp ||
    (isFirstSurahScope && isSameUnitLocalGlobalPair(config.propertyB, filteredProp));

  // 2. Identical property comparison
  if (config.propertyA === config.propertyB) {
    let detail = `الخاصيتان متطابقتان («${labelA}»)، لذا لا تمثلان مقارنة بين خاصيتين مختلفتين.`;
    if (
      config.operator === 'eq' ||
      config.operator === 'multiple_of' ||
      config.operator === 'divides'
    ) {
      detail = `مقارنة «${labelA}» بنفسها بعامل التطابق أو القابلية تتحقق بنسبة 100% حتمياً بالتعريف.`;
    } else if (
      config.operator === 'gt' ||
      config.operator === 'lt' ||
      config.operator === 'diff_is_prime'
    ) {
      detail = `مقارنة «${labelA}» بنفسها بهذا العامل نتيجتها 0% حتمياً بالتعريف.`;
    } else if (config.operator === 'sum_is_prime') {
      detail = `جمع «${labelA}» مع نفسها يعطي 2×القيمة، ولا يكون أولياً إلا إذا كانت القيمة تساوي 1 فقط.`;
    }
    issues.push({
      code: 'self_property_comparison',
      message: detail,
    });
  }

  // 3. Pre-filter circularity / prime-divisor restrictions
  if (config.onlyPrimePositioned) {
    if (config.operator === 'second_is_prime' && isBFiltered) {
      issues.push({
        code: 'prefilter_second_already_prime',
        message: `العامل يختبر أولية «${labelB}» على عناصر مفلترة مسبقاً بأولية الموضع نفسه، ما يجعل النتيجة (100%) تحصيل حاصل للتصفية المسبقة.`,
      });
    } else if (config.operator === 'both_prime' && (isAFiltered || isBFiltered)) {
      const filteredSide = isAFiltered ? labelA : labelB;
      issues.push({
        code: 'prefilter_one_side_already_prime',
        message: `أحد طرفي العلاقة («${filteredSide}») مضمون الأولية مسبقاً بسبب خيار «المواضع الأولية فقط»، لذا تتحول العلاقة إلى فحص الطرف الآخر فقط ولا تمثل اقتراناً مستقلاً لعددين أوليين.`,
      });
    } else if (config.operator === 'multiple_of' && isAFiltered) {
      issues.push({
        code: 'prefilter_prime_divisor_constraint',
        message: `لأن «${labelA}» مفلتر ليكون عدداً أولياً، فإنه لا يقبل القسمة إلا على 1 أو على نفسه؛ لذا تنحصر المطابقات الممكنة رياضياً في تساوي «${labelB}» مع 1 أو مع قيمة الموضع الأولي نفسه (متى سمح مجال الخاصية بذلك).`,
      });
    } else if (config.operator === 'divides' && isBFiltered) {
      issues.push({
        code: 'prefilter_prime_divisor_constraint',
        message: `لأن «${labelB}» مفلتر ليكون عدداً أولياً، فإن قواسمه الممكنة تنحصر رياضياً في 1 أو في قيمة الموضع الأولي نفسه؛ لذا تقيد التصفية المسبقة نتيجة العلاقة بحكم تعريف العدد الأولي.`,
      });
    } else if (
      config.operator === 'sum_is_prime' &&
      isSameUnitLocalGlobalPair(config.propertyA, config.propertyB) &&
      getPropertyHierarchyLevel(config.propertyA) === config.elementKind &&
      (isAFiltered || isBFiltered) &&
      isFirstSurahScope
    ) {
      issues.push({
        code: 'prefilter_sum_even_composite',
        message: `في سورة الفاتحة يتساوى الموضع المحلي والعام، ومجموعهما عدد زوجي يساوي 2×الموضع، وبسبب التصفية الأولية (≥ 2) يكون المجموع دائماً غير أولي (0% حتمياً).`,
      });
    }
  }

  // 4. Unary operator ignoring propertyA
  if (
    config.operator === 'second_is_prime' &&
    !(config.onlyPrimePositioned && isBFiltered) &&
    config.propertyA !== config.propertyB
  ) {
    issues.push({
      code: 'unary_operator_ignores_property_a',
      message: `العلاقة «الخاصية ٢ عدد أولي» تتجاهل الخاصية الأولى («${labelA}») تماماً ولا تختبر علاقة ثنائية بين الخاصيتين؛ لاختبار أولية «${labelB}» منفردة استخدم مختبر الفرضيات.`,
    });
  }

  // 5. Surah-level constant pair inside a single surah on sub-surah units
  if (
    config.scope === 'surah' &&
    config.elementKind !== 'surah' &&
    config.propertyA.startsWith('surah_') &&
    config.propertyB.startsWith('surah_')
  ) {
    issues.push({
      code: 'surah_constant_pair_in_single_surah',
      message: `كلتا الخاصيتين («${labelA}» و«${labelB}») قيمتان ثابتتان على مستوى السورة نفسها، فتتكرر نفس النتيجة (100% أو 0%) عبر جميع عناصر السورة لعينة فعلية مقدارها سورة واحدة فقط.`,
    });
  }

  // 6. Local vs Global coordinate determinism within single surah
  if (
    config.propertyA !== config.propertyB &&
    isSameUnitLocalGlobalPair(config.propertyA, config.propertyB)
  ) {
    if (isFirstSurahScope) {
      if (
        config.operator === 'eq' ||
        config.operator === 'multiple_of' ||
        config.operator === 'divides'
      ) {
        issues.push({
          code: 'deterministic_first_surah_local_global',
          message: `في سورة الفاتحة يتطابق «${labelA}» مع «${labelB}» بحكم بداية الترقيم، لذا تتحقق هذه العلاقة بنسبة 100% بالتعريف.`,
        });
      } else if (
        config.operator === 'gt' ||
        config.operator === 'lt' ||
        config.operator === 'diff_is_prime'
      ) {
        issues.push({
          code: 'deterministic_first_surah_local_global',
          message: `في سورة الفاتحة يتساوى «${labelA}» مع «${labelB}»، لذا تكون هذه العلاقة مستحيلة (0%) بالتعريف.`,
        });
      }
    } else if (isLaterSurahScope) {
      const aIsLocal = config.propertyA.endsWith('_local_pos');
      if (config.operator === 'eq') {
        issues.push({
          code: 'impossible_surah_offset_local_global',
          message: `في السور بعد الفاتحة توجد إزاحة تراكمية موجبة دائماً بين الترقيم المحلي والعام، لذا يستحيل تساوي «${labelA}» مع «${labelB}» (0% حتمياً).`,
        });
      } else if (
        (aIsLocal && config.operator === 'lt') ||
        (!aIsLocal && config.operator === 'gt')
      ) {
        issues.push({
          code: 'deterministic_hierarchical_relation',
          message: `في أي سورة بعد الفاتحة يكون الموضع العام أكبر من الموضع المحلي دائماً بسبب الإزاحة التراكمية، ما يجعل العلاقة صحيحة بنسبة 100% بالتعريف.`,
        });
      } else if (
        (aIsLocal && config.operator === 'gt') ||
        (!aIsLocal && config.operator === 'lt')
      ) {
        issues.push({
          code: 'impossible_hierarchical_relation',
          message: `لا يمكن للموضع المحلي أن يتجاوز الموضع العام أبداً، لذا تبقى النتيجة 0% حتمياً بالتعريف.`,
        });
      } else if (
        (aIsLocal && config.operator === 'multiple_of') ||
        (!aIsLocal && config.operator === 'divides')
      ) {
        issues.push({
          code: 'impossible_hierarchical_relation',
          message: `في أي سورة بعد الفاتحة يكون الموضع المحلي أصغر تماماً من الموضع العام، لذا يستحيل أن يكون الموضع المحلي مضاعفاً للموضع العام أو أن يقسم الموضع العام الموضع المحلي (0% حتمياً).`,
        });
      }
    }
  }

  // 7. General directional hierarchical containment inequalities
  if (
    config.propertyA !== config.propertyB &&
    !(isLaterSurahScope && isSameUnitLocalGlobalPair(config.propertyA, config.propertyB)) &&
    !(isFirstSurahScope && isSameUnitLocalGlobalPair(config.propertyA, config.propertyB))
  ) {
    const aLEb = isPropertyAlwaysLessOrEqual(config.propertyA, config.propertyB);
    const bLEa = isPropertyAlwaysLessOrEqual(config.propertyB, config.propertyA);
    if (aLEb && config.operator === 'gt') {
      issues.push({
        code: 'impossible_hierarchical_relation',
        message: `بحكم التسلسل الهرمي للمواضع والوحدات، لا تتجاوز قيمة «${labelA}» قيمة «${labelB}» أبداً، لذا فإن تحقق الشرط (>) مستحيل (0% حتمياً).`,
      });
    } else if (bLEa && config.operator === 'lt') {
      issues.push({
        code: 'impossible_hierarchical_relation',
        message: `بحكم التسلسل الهرمي للمواضع والوحدات، لا تقل قيمة «${labelA}» عن قيمة «${labelB}» أبداً، لذا فإن تحقق الشرط (<) مستحيل (0% حتمياً).`,
      });
    }
  }

  const hasPrefilterIssue = issues.some(
    (i) =>
      i.code === 'prefilter_one_side_already_prime' ||
      i.code === 'prefilter_second_already_prime' ||
      i.code === 'prefilter_prime_divisor_constraint' ||
      i.code === 'prefilter_sum_even_composite'
  );

  if (hasPrefilterIssue) {
    return {
      status: 'prefilter_circular',
      isIndependentDiscovery: false,
      label: 'نتيجة دائرية أو مقيدة بالتصفية المسبقة',
      summary: issues[0].message,
      issues,
    };
  }

  if (issues.length > 0) {
    return {
      status: 'tautological',
      isIndependentDiscovery: false,
      label: 'علاقة حتمية أو غير مقارنة بحكم التعريف',
      summary: issues[0].message,
      issues,
    };
  }

  return {
    status: 'independent',
    isIndependentDiscovery: true,
    label: 'علاقة مستقلة منطقياً عن التصفية',
    summary:
      'العلاقة تقارن خاصيتين متمايزتين دون حتمية تعريفية أو استنتاج دائري من التصفية المسبقة (فحص منطقي لا يُعد دلالة إحصائية).',
    issues: [],
  };
}

function testRelationPairPassed(a: number, b: number, operator: RelationOperator): boolean {
  switch (operator) {
    case 'eq':
      return a === b;
    case 'gt':
      return a > b;
    case 'lt':
      return a < b;
    case 'multiple_of':
      return b > 0 && a % b === 0;
    case 'divides':
      return a > 0 && b % a === 0;
    case 'both_prime':
      return isPrime(a) && isPrime(b);
    case 'second_is_prime':
      return isPrime(b);
    case 'sum_is_prime':
      return isPrime(a + b);
    case 'diff_is_prime':
      return isPrime(Math.abs(a - b));
  }
}

function formatRelationDetailText(
  a: number,
  b: number,
  operator: RelationOperator,
  matched: boolean
): string {
  switch (operator) {
    case 'eq':
      return `${a.toLocaleString()} ${matched ? '=' : '≠'} ${b.toLocaleString()}`;
    case 'gt':
      return `${a.toLocaleString()} ${matched ? '>' : '≤'} ${b.toLocaleString()}`;
    case 'lt':
      return `${a.toLocaleString()} ${matched ? '<' : '≥'} ${b.toLocaleString()}`;
    case 'multiple_of':
      return b > 0 ? `${a.toLocaleString()} mod ${b.toLocaleString()} = ${a % b}` : 'القسمة على 0 غير معرفة';
    case 'divides':
      return a > 0 ? `${b.toLocaleString()} mod ${a.toLocaleString()} = ${b % a}` : 'القسمة على 0 غير معرفة';
    case 'both_prime': {
      const pA = isPrime(a);
      const pB = isPrime(b);
      return `${a.toLocaleString()} (${pA ? 'أولي' : 'غير أولي'}) · ${b.toLocaleString()} (${pB ? 'أولي' : 'غير أولي'})`;
    }
    case 'second_is_prime':
      return `القيمة الأولى ${a.toLocaleString()} · القيمة الثانية ${b.toLocaleString()} (${matched ? 'أولي' : 'غير أولي'})`;
    case 'sum_is_prime': {
      const s = a + b;
      return `${a.toLocaleString()} + ${b.toLocaleString()} = ${s.toLocaleString()} (${matched ? 'أولي' : 'غير أولي'})`;
    }
    case 'diff_is_prime': {
      const d = Math.abs(a - b);
      return `|${a.toLocaleString()} − ${b.toLocaleString()}| = ${d.toLocaleString()} (${matched ? 'أولي' : 'غير أولي'})`;
    }
  }
}

export function evaluateNumericalRelation(
  index: QuranicPositionIndex,
  config: RelationQueryConfig,
  options?: RelationEvaluationOptions
): RelationEvaluationResult {
  const collectBucket = options?.collectBucket ?? 'all';
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));
  const limit =
    options?.limit !== undefined ? Math.max(0, Math.floor(options.limit)) : Number.POSITIVE_INFINITY;
  const includeContextSnippet = options?.includeContextSnippet ?? collectBucket === 'all';
  const includeBaseline = Boolean(options?.includeBaselineComparison);

  const integrity = assessRelationIntegrity(config);
  const canComputeBaseline =
    includeBaseline &&
    integrity.status !== 'invalid_input' &&
    integrity.status !== 'prefilter_circular' &&
    integrity.status !== 'tautological';

  if (
    config.operator === 'both_prime' ||
    config.operator === 'second_is_prime' ||
    config.operator === 'sum_is_prime' ||
    config.operator === 'diff_is_prime'
  ) {
    warmPrimeSieveUpTo(Math.max(index.totalChars, 114));
  }

  const matchedItems: RelationCaseItem[] = [];
  const unmatchedItems: RelationCaseItem[] = [];
  let matchedCount = 0;
  let unmatchedCount = 0;
  let primeTotal = 0;
  let primeMatched = 0;
  let nonPrimeTotal = 0;
  let nonPrimeMatched = 0;
  const formattedSurahNames = new Map<number, string>();

  const getFormattedSurah = (surah: IndexedSurahBounds): string => {
    let label = formattedSurahNames.get(surah.surahNumber);
    if (label === undefined) {
      label = formatSurahName(surah.surahName);
      formattedSurahNames.set(surah.surahNumber, label);
    }
    return label;
  };

  scanElementsFromIndex(
    index,
    config.elementKind,
    config.scope,
    config.coordinateMode,
    config.onlyPrimePositioned,
    config.surahNumber,
    (surah, localPosition, globalPosition, verse, word, letter, isPrimePosition = true) => {
      const valueA = readDirectPropertyValue(config.propertyA, surah, verse, word, letter);
      const valueB = readDirectPropertyValue(config.propertyB, surah, verse, word, letter);
      const matched = testRelationPairPassed(valueA, valueB, config.operator);

      if (canComputeBaseline) {
        if (isPrimePosition) {
          primeTotal++;
          if (matched) primeMatched++;
        } else {
          nonPrimeTotal++;
          if (matched) nonPrimeMatched++;
        }
      }

      if (config.onlyPrimePositioned && !isPrimePosition) {
        return;
      }

      if (matched) {
        const idxInBucket = matchedCount++;
        if (
          (collectBucket === 'all' || collectBucket === 'matched') &&
          idxInBucket >= offset &&
          matchedItems.length < limit
        ) {
          const surahLabel = getFormattedSurah(surah);
          matchedItems.push({
            surahNumber: surah.surahNumber,
            surahName: surah.surahName,
            verseNumber: verse?.verseNumberInSurah,
            localPosition,
            globalPosition,
            displayText: buildElementDisplayText(config.elementKind, surahLabel, verse, word, letter),
            contextSnippet: includeContextSnippet
              ? buildElementContextSnippet(config.elementKind, surah, verse)
              : '',
            valueA,
            valueB,
            matched: true,
            detailText: formatRelationDetailText(valueA, valueB, config.operator, true),
          });
        }
      } else {
        const idxInBucket = unmatchedCount++;
        if (
          (collectBucket === 'all' || collectBucket === 'unmatched') &&
          idxInBucket >= offset &&
          unmatchedItems.length < limit
        ) {
          const surahLabel = getFormattedSurah(surah);
          unmatchedItems.push({
            surahNumber: surah.surahNumber,
            surahName: surah.surahName,
            verseNumber: verse?.verseNumberInSurah,
            localPosition,
            globalPosition,
            displayText: buildElementDisplayText(config.elementKind, surahLabel, verse, word, letter),
            contextSnippet: includeContextSnippet
              ? buildElementContextSnippet(config.elementKind, surah, verse)
              : '',
            valueA,
            valueB,
            matched: false,
            detailText: formatRelationDetailText(valueA, valueB, config.operator, false),
          });
        }
      }
    },
    canComputeBaseline
  );

  const totalCount = matchedCount + unmatchedCount;
  const matchPercentage = totalCount > 0 ? (matchedCount / totalCount) * 100 : 0;

  let baselineComparison: BaselineComparisonResult | undefined;
  if (includeBaseline) {
    if (integrity.status === 'invalid_input') {
      baselineComparison = buildUnavailableBaselineComparison('invalid_definition', integrity.summary);
    } else if (integrity.status === 'prefilter_circular') {
      baselineComparison = buildUnavailableBaselineComparison(
        'circular_definition',
        'لا تُنشأ مقارنة مرجعية لعلاقة دائرية تعتمد على أولية الموضع نفسه المستخدم في تقسيم المجموعتين.'
      );
    } else if (integrity.status === 'tautological') {
      baselineComparison = buildUnavailableBaselineComparison(
        'tautological_definition',
        `لا تُنشأ مقارنة مرجعية لعلاقة حتمية أو غير مقارنة بحكم التعريف: ${integrity.summary}`
      );
    } else {
      baselineComparison = buildBaselineComparisonResult({
        primeTotal,
        primeMatched,
        nonPrimeTotal,
        nonPrimeMatched,
      });
    }
  }

  return {
    config,
    totalCount,
    matchedCount,
    unmatchedCount,
    matchPercentage,
    matchedItems,
    unmatchedItems,
    integrity,
    ...(baselineComparison ? { baselineComparison } : {}),
  };
}

// =========================================================================
// 5. TOOL C: HYPOTHESIS TESTING LAB & PERSISTENCE
// =========================================================================

export type HypothesisConditionOperator =
  | 'eq'
  | 'gt'
  | 'lt'
  | 'is_prime'
  | 'is_not_prime'
  | 'divisible_by'
  | 'mod_eq'
  | 'eq_property';

export const HYPOTHESIS_OPERATORS: Array<{
  value: HypothesisConditionOperator;
  label: string;
  needsTargetValue: boolean;
  needsDivisor: boolean;
  needsTargetProperty: boolean;
}> = [
  { value: 'is_prime', label: 'عدد أولي', needsTargetValue: false, needsDivisor: false, needsTargetProperty: false },
  { value: 'is_not_prime', label: 'عدد غير أولي', needsTargetValue: false, needsDivisor: false, needsTargetProperty: false },
  { value: 'eq', label: 'يساوي عدداً معيناً (=)', needsTargetValue: true, needsDivisor: false, needsTargetProperty: false },
  { value: 'gt', label: 'أكبر من (>)', needsTargetValue: true, needsDivisor: false, needsTargetProperty: false },
  { value: 'lt', label: 'أصغر من (<)', needsTargetValue: true, needsDivisor: false, needsTargetProperty: false },
  { value: 'divisible_by', label: 'يقبل القسمة على', needsTargetValue: false, needsDivisor: true, needsTargetProperty: false },
  { value: 'mod_eq', label: 'باقي القسمة يساوي', needsTargetValue: true, needsDivisor: true, needsTargetProperty: false },
  { value: 'eq_property', label: 'يساوي خاصية عددية أخرى للعنصر', needsTargetValue: false, needsDivisor: false, needsTargetProperty: true },
];

export interface HypothesisCondition {
  id: string;
  property: NumericPropertyKey;
  operator: HypothesisConditionOperator;
  targetValue?: number;
  divisor?: number;
  targetProperty?: NumericPropertyKey;
}

export interface HypothesisDefinition {
  id: string;
  title: string;
  elementKind: PrimeElementKind;
  scope: PrimeScope;
  surahNumber?: number;
  coordinateMode: PrimeCoordinateMode;
  onlyPrimePositioned: boolean;
  logicalOperator: 'AND' | 'OR';
  conditions: HypothesisCondition[];
}

export interface HypothesisConditionEvaluation {
  conditionId: string;
  propertyLabel: string;
  actualValue: number;
  passed: boolean;
  detailText: string;
}

export interface HypothesisCaseRecord {
  surahNumber: number;
  surahName: string;
  verseNumber?: number;
  localPosition: number;
  globalPosition: number;
  displayText: string;
  contextSnippet: string;
  passed: boolean;
  conditionEvaluations: HypothesisConditionEvaluation[];
}

export type HypothesisIntegrityStatus =
  | 'independent'
  | 'prefilter_circular'
  | 'tautological'
  | 'invalid_input';

export type HypothesisIntegrityIssueCode =
  | 'invalid_divisor'
  | 'invalid_target_value'
  | 'invalid_scope_surah'
  | 'unsupported_property_for_kind'
  | 'prefilter_same_property_prime'
  | 'prefilter_same_property_not_prime'
  | 'prefilter_deterministic_bound'
  | 'prefilter_impossible_non_prime_equality'
  | 'prefilter_impossible_composite_divisor'
  | 'prefilter_impossible_mod_residue'
  | 'prefilter_global_later_surah_parity'
  | 'surah_constant_in_single_surah_scope'
  | 'self_property_comparison'
  | 'trivial_divisor_one'
  | 'impossible_mod_target'
  | 'deterministic_positive_domain_bound'
  | 'duplicate_condition'
  | 'contradictory_or_complementary_conditions'
  | 'contradictory_range_or_modulo_conditions'
  | 'tautological_range_or_conditions'
  | 'deterministic_first_surah_local_global'
  | 'impossible_surah_offset_local_global'
  | 'no_conditions';

export interface HypothesisIntegrityIssue {
  code: HypothesisIntegrityIssueCode;
  conditionId?: string;
  message: string;
}

export interface HypothesisIntegrityAssessment {
  status: HypothesisIntegrityStatus;
  isIndependentDiscovery: boolean;
  label: string;
  summary: string;
  issues: HypothesisIntegrityIssue[];
  affectedConditionIds: string[];
}

export interface HypothesisEvaluationOptions {
  collectBucket?: 'all' | 'matched' | 'failed' | 'none';
  offset?: number;
  limit?: number;
  includeContextSnippet?: boolean;
  includeBaselineComparison?: boolean;
}

export interface HypothesisEvaluationResult {
  hypothesis: HypothesisDefinition;
  statementText: string;
  totalEvaluated: number;
  matchedCount: number;
  failedCount: number;
  matchRate: number;
  matchedCases: HypothesisCaseRecord[];
  failedCases: HypothesisCaseRecord[];
  integrity: HypothesisIntegrityAssessment;
  baselineComparison?: BaselineComparisonResult;
}

export interface SavedHypothesisLastRun {
  mushafType: string;
  mushafId?: 'kufi' | 'madani';
  profileId: string;
  profileName: string;
  surahName?: string;
  statementText?: string;
  integrityStatus?: HypothesisIntegrityStatus;
  integrityLabel?: string;
  totalEvaluated: number;
  matchedCount: number;
  failedCount: number;
  matchRate: number;
  executedAt: string;
}

export interface SavedHypothesisEntry {
  hypothesis: HypothesisDefinition;
  savedAt: string;
  isLegacy?: boolean;
  lastRun: SavedHypothesisLastRun;
}

export interface SavedHypothesesLoadReport {
  entries: SavedHypothesisEntry[];
  corruptedCount: number;
  legacyCount: number;
  errorMessage?: string;
}

export interface HypothesisPersistenceResult {
  ok: boolean;
  entries: SavedHypothesisEntry[];
  errorMessage?: string;
}

export function isValidPositiveIntegerDivisor(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 1
  );
}

export function isValidFiniteNumberInput(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function gcdPositive(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function formatConditionPhrase(cond: HypothesisCondition): string {
  const propLabel = getPropertyDescriptor(cond.property).shortLabel;
  switch (cond.operator) {
    case 'is_prime':
      return `(${propLabel}) عدد أولي`;
    case 'is_not_prime':
      return `(${propLabel}) عدد غير أولي`;
    case 'eq':
      return `(${propLabel}) = ${isValidFiniteNumberInput(cond.targetValue) ? cond.targetValue.toLocaleString() : '[قيمة غير محددة]'}`;
    case 'gt':
      return `(${propLabel}) > ${isValidFiniteNumberInput(cond.targetValue) ? cond.targetValue.toLocaleString() : '[قيمة غير محددة]'}`;
    case 'lt':
      return `(${propLabel}) < ${isValidFiniteNumberInput(cond.targetValue) ? cond.targetValue.toLocaleString() : '[قيمة غير محددة]'}`;
    case 'divisible_by':
      return `(${propLabel}) يقبل القسمة على ${isValidPositiveIntegerDivisor(cond.divisor) ? cond.divisor.toLocaleString() : '[قاسم غير صالح]'}`;
    case 'mod_eq': {
      const divStr = isValidPositiveIntegerDivisor(cond.divisor)
        ? cond.divisor.toLocaleString()
        : '[قاسم غير صالح]';
      const valStr = isValidFiniteNumberInput(cond.targetValue)
        ? cond.targetValue.toLocaleString()
        : '[قيمة غير محددة]';
      return `باقي قسمة (${propLabel}) على ${divStr} يساوي ${valStr}`;
    }
    case 'eq_property': {
      const targetDesc = getPropertyDescriptor(cond.targetProperty ?? cond.property);
      return `(${propLabel}) يساوي (${targetDesc.shortLabel})`;
    }
  }
}

export function formatHypothesisStatement(
  hyp: HypothesisDefinition,
  surahNameLookup?: (num: number) => string
): string {
  const kindLabel: Record<PrimeElementKind, string> = {
    surah: 'السور',
    verse: 'الآيات',
    word: 'الكلمات',
    letter: 'الوحدات الحرفية',
  };
  const scopeLabel =
    hyp.scope === 'quran'
      ? 'في القرآن كاملاً'
      : `داخل ${surahNameLookup ? surahNameLookup(hyp.surahNumber ?? 1) : `السورة ${hyp.surahNumber ?? 1}`}`;
  const posClause = hyp.onlyPrimePositioned
    ? hyp.elementKind === 'surah'
      ? 'التي أرقام ترتيبها أعداد أولية'
      : hyp.coordinateMode === 'local'
        ? 'التي تقع في مواضع محلية أولية'
        : 'التي تقع في مواضع عامة أولية'
    : 'كافةً';

  const joiner = hyp.logicalOperator === 'AND' ? ' و ' : ' أو ';
  const conditionsText =
    hyp.conditions.length > 0
      ? hyp.conditions.map(formatConditionPhrase).join(joiner)
      : 'دون شروط إضافية';

  return `اختبار ما إذا كانت ${kindLabel[hyp.elementKind]} ${posClause} ${scopeLabel} تحقق الشرط: ${conditionsText}.`;
}

interface PreparedHypothesisCondition {
  cond: HypothesisCondition;
  propLabel: string;
  targetLabel: string;
  targetValue: number;
  divisor: number;
  isTargetValueValid: boolean;
  isDivisorValid: boolean;
  targetProp: NumericPropertyKey;
}

function prepareHypothesisConditions(
  conditions: HypothesisCondition[]
): PreparedHypothesisCondition[] {
  return conditions.map((cond) => {
    const propLabel = getPropertyDescriptor(cond.property).shortLabel;
    const targetProp = cond.targetProperty ?? cond.property;
    const targetLabel =
      cond.operator === 'eq_property' ? getPropertyDescriptor(targetProp).shortLabel : '';
    const needsTargetValue =
      cond.operator === 'eq' ||
      cond.operator === 'gt' ||
      cond.operator === 'lt' ||
      cond.operator === 'mod_eq';
    const needsDivisor =
      cond.operator === 'divisible_by' || cond.operator === 'mod_eq';

    const isTargetValueValid = !needsTargetValue || isValidFiniteNumberInput(cond.targetValue);
    const isDivisorValid = !needsDivisor || isValidPositiveIntegerDivisor(cond.divisor);

    const targetValue = isValidFiniteNumberInput(cond.targetValue)
      ? (cond.targetValue as number)
      : Number.NaN;
    const divisor = isValidPositiveIntegerDivisor(cond.divisor)
      ? (cond.divisor as number)
      : Number.NaN;

    return {
      cond,
      propLabel,
      targetLabel,
      targetValue,
      divisor,
      isTargetValueValid,
      isDivisorValid,
      targetProp,
    };
  });
}

function evalPreparedConditionPassed(
  p: PreparedHypothesisCondition,
  surah: IndexedSurahBounds,
  verse?: IndexedVerse,
  word?: IndexedWord,
  letter?: LetterUnit
): boolean {
  if (!p.isDivisorValid || !p.isTargetValueValid) {
    return false;
  }
  const actual = readDirectPropertyValue(p.cond.property, surah, verse, word, letter);
  switch (p.cond.operator) {
    case 'is_prime':
      return isPrime(actual);
    case 'is_not_prime':
      return !isPrime(actual);
    case 'eq':
      return actual === p.targetValue;
    case 'gt':
      return actual > p.targetValue;
    case 'lt':
      return actual < p.targetValue;
    case 'divisible_by':
      return actual % p.divisor === 0;
    case 'mod_eq':
      return actual % p.divisor === p.targetValue;
    case 'eq_property': {
      const targetVal = readDirectPropertyValue(p.targetProp, surah, verse, word, letter);
      return actual === targetVal;
    }
  }
}

function evaluatePreparedConditionRecord(
  p: PreparedHypothesisCondition,
  surah: IndexedSurahBounds,
  verse?: IndexedVerse,
  word?: IndexedWord,
  letter?: LetterUnit
): HypothesisConditionEvaluation {
  const actual = readDirectPropertyValue(p.cond.property, surah, verse, word, letter);
  const { cond, propLabel, targetLabel, targetValue, divisor, targetProp } = p;

  if (!p.isDivisorValid) {
    return {
      conditionId: cond.id,
      propertyLabel: propLabel,
      actualValue: actual,
      passed: false,
      detailText: `${propLabel} = ${actual.toLocaleString()} · قاسم غير صالح (القسمة غير معرّفة)`,
    };
  }
  if (!p.isTargetValueValid) {
    return {
      conditionId: cond.id,
      propertyLabel: propLabel,
      actualValue: actual,
      passed: false,
      detailText: `${propLabel} = ${actual.toLocaleString()} · قيمة المقارنة غير محددة`,
    };
  }

  switch (cond.operator) {
    case 'is_prime': {
      const passed = isPrime(actual);
      return {
        conditionId: cond.id,
        propertyLabel: propLabel,
        actualValue: actual,
        passed,
        detailText: `${propLabel} = ${actual.toLocaleString()} ← ${passed ? 'أولي (متحقق)' : 'غير أولي (مخالف)'}`,
      };
    }
    case 'is_not_prime': {
      const passed = !isPrime(actual);
      return {
        conditionId: cond.id,
        propertyLabel: propLabel,
        actualValue: actual,
        passed,
        detailText: `${propLabel} = ${actual.toLocaleString()} ← ${passed ? 'غير أولي (متحقق)' : 'أولي (مخالف)'}`,
      };
    }
    case 'eq': {
      const passed = actual === targetValue;
      return {
        conditionId: cond.id,
        propertyLabel: propLabel,
        actualValue: actual,
        passed,
        detailText: `${actual.toLocaleString()} ${passed ? '=' : '≠'} ${targetValue.toLocaleString()}`,
      };
    }
    case 'gt': {
      const passed = actual > targetValue;
      return {
        conditionId: cond.id,
        propertyLabel: propLabel,
        actualValue: actual,
        passed,
        detailText: `${actual.toLocaleString()} ${passed ? '>' : '≤'} ${targetValue.toLocaleString()}`,
      };
    }
    case 'lt': {
      const passed = actual < targetValue;
      return {
        conditionId: cond.id,
        propertyLabel: propLabel,
        actualValue: actual,
        passed,
        detailText: `${actual.toLocaleString()} ${passed ? '<' : '≥'} ${targetValue.toLocaleString()}`,
      };
    }
    case 'divisible_by': {
      const rem = actual % divisor;
      const passed = rem === 0;
      return {
        conditionId: cond.id,
        propertyLabel: propLabel,
        actualValue: actual,
        passed,
        detailText: `${actual.toLocaleString()} mod ${divisor.toLocaleString()} = ${rem} (${passed ? 'يقبل القسمة' : 'لا يقبل'})`,
      };
    }
    case 'mod_eq': {
      const rem = actual % divisor;
      const passed = rem === targetValue;
      return {
        conditionId: cond.id,
        propertyLabel: propLabel,
        actualValue: actual,
        passed,
        detailText: `${actual.toLocaleString()} mod ${divisor.toLocaleString()} = ${rem} (${passed ? `= ${targetValue}` : `≠ ${targetValue}`})`,
      };
    }
    case 'eq_property': {
      const targetVal = readDirectPropertyValue(targetProp, surah, verse, word, letter);
      const passed = actual === targetVal;
      return {
        conditionId: cond.id,
        propertyLabel: propLabel,
        actualValue: actual,
        passed,
        detailText: `${propLabel} (${actual.toLocaleString()}) ${passed ? '=' : '≠'} ${targetLabel} (${targetVal.toLocaleString()})`,
      };
    }
  }
}

export function getFilteredPositionPropertyKey(
  elementKind: PrimeElementKind,
  coordinateMode: PrimeCoordinateMode
): NumericPropertyKey {
  switch (elementKind) {
    case 'surah':
      return 'surah_number';
    case 'verse':
      return coordinateMode === 'local' ? 'verse_local_pos' : 'verse_global_pos';
    case 'word':
      return coordinateMode === 'local' ? 'word_local_pos' : 'word_global_pos';
    case 'letter':
      return coordinateMode === 'local' ? 'letter_local_pos' : 'letter_global_pos';
  }
}

function isSameUnitLocalGlobalPair(
  a: NumericPropertyKey,
  b: NumericPropertyKey
): boolean {
  const pairs: Array<[NumericPropertyKey, NumericPropertyKey]> = [
    ['verse_local_pos', 'verse_global_pos'],
    ['word_local_pos', 'word_global_pos'],
    ['letter_local_pos', 'letter_global_pos'],
  ];
  return pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

function normalizeConditionSignature(cond: HypothesisCondition): string {
  switch (cond.operator) {
    case 'is_prime':
    case 'is_not_prime':
      return `${cond.property}:${cond.operator}`;
    case 'eq':
    case 'gt':
    case 'lt': {
      const target = isValidFiniteNumberInput(cond.targetValue)
        ? String(cond.targetValue)
        : 'invalid';
      return `${cond.property}:${cond.operator}:${target}`;
    }
    case 'divisible_by': {
      const div = isValidPositiveIntegerDivisor(cond.divisor)
        ? String(cond.divisor)
        : `invalid:${String(cond.divisor)}`;
      return `${cond.property}:divisible_by:${div}`;
    }
    case 'mod_eq': {
      const div = isValidPositiveIntegerDivisor(cond.divisor)
        ? String(cond.divisor)
        : `invalid:${String(cond.divisor)}`;
      const target = isValidFiniteNumberInput(cond.targetValue)
        ? String(cond.targetValue)
        : 'invalid';
      return `${cond.property}:mod_eq:${div}:${target}`;
    }
    case 'eq_property': {
      const targetProp = cond.targetProperty ?? cond.property;
      const sorted = [cond.property, targetProp].sort();
      return `eq_property:${sorted[0]}:${sorted[1]}`;
    }
  }
}

export function assessHypothesisIntegrity(
  hypothesis: HypothesisDefinition
): HypothesisIntegrityAssessment {
  const issues: HypothesisIntegrityIssue[] = [];
  const affectedConditionIds = new Set<string>();
  const supportedProps = new Set(
    getPropertiesForElementKind(hypothesis.elementKind).map((p) => p.key)
  );

  if (
    hypothesis.scope === 'surah' &&
    hypothesis.surahNumber !== undefined &&
    (!Number.isInteger(hypothesis.surahNumber) ||
      hypothesis.surahNumber < 1 ||
      hypothesis.surahNumber > 114)
  ) {
    issues.push({
      code: 'invalid_scope_surah',
      message: 'رقم السورة المحدد غير صالح؛ يجب أن يكون عدداً صحيحاً بين 1 و 114.',
    });
  }

  if (hypothesis.conditions.length === 0) {
    issues.push({
      code: 'no_conditions',
      message: 'لم يُحدد أي شرط رياضي للفرضية، فتتحقق تلقائياً لجميع العناصر دون اختبار فعلي.',
    });
  }

  const filteredProp = getFilteredPositionPropertyKey(
    hypothesis.elementKind,
    hypothesis.coordinateMode
  );
  const isFirstSurahScope =
    hypothesis.scope === 'surah' && (hypothesis.surahNumber ?? 1) === 1;
  const isLaterSurahScope =
    hypothesis.scope === 'surah' && (hypothesis.surahNumber ?? 1) > 1;

  for (const cond of hypothesis.conditions) {
    const propLabel = getPropertyDescriptor(cond.property).shortLabel;
    const targetProp = cond.targetProperty ?? cond.property;

    if (!supportedProps.has(cond.property)) {
      affectedConditionIds.add(cond.id);
      issues.push({
        code: 'unsupported_property_for_kind',
        conditionId: cond.id,
        message: `الخاصية «${propLabel}» غير متاحة لنوع العنصر المحدد.`,
      });
      continue;
    }

    if (cond.operator === 'eq_property' && !supportedProps.has(targetProp)) {
      affectedConditionIds.add(cond.id);
      const targetLabel = getPropertyDescriptor(targetProp).shortLabel;
      issues.push({
        code: 'unsupported_property_for_kind',
        conditionId: cond.id,
        message: `الخاصية المقارنة «${targetLabel}» غير متاحة لنوع العنصر المحدد.`,
      });
      continue;
    }

    // Input validation: divisor & targetValue (never coerce invalid inputs silently)
    let hasConditionInputError = false;
    if (cond.operator === 'divisible_by' || cond.operator === 'mod_eq') {
      if (cond.divisor === undefined || !Number.isFinite(cond.divisor)) {
        affectedConditionIds.add(cond.id);
        hasConditionInputError = true;
        issues.push({
          code: 'invalid_divisor',
          conditionId: cond.id,
          message: `القاسم في شرط «${propLabel}» فارغ أو غير صالح؛ يرجى إدخال عدد صحيح موجب (≥ 1).`,
        });
      } else if (cond.divisor === 0) {
        affectedConditionIds.add(cond.id);
        hasConditionInputError = true;
        issues.push({
          code: 'invalid_divisor',
          conditionId: cond.id,
          message: `القسمة على صفر غير معرّفة في شرط «${propLabel}»؛ يجب أن يكون القاسم عدداً صحيحاً موجباً.`,
        });
      } else if (!Number.isInteger(cond.divisor) || cond.divisor < 0) {
        affectedConditionIds.add(cond.id);
        hasConditionInputError = true;
        issues.push({
          code: 'invalid_divisor',
          conditionId: cond.id,
          message: `القاسم (${cond.divisor}) في شرط «${propLabel}» غير صالح؛ يجب أن يكون عدداً صحيحاً موجباً (≥ 1).`,
        });
      }
    }

    if (
      cond.operator === 'eq' ||
      cond.operator === 'gt' ||
      cond.operator === 'lt' ||
      cond.operator === 'mod_eq'
    ) {
      if (!isValidFiniteNumberInput(cond.targetValue)) {
        affectedConditionIds.add(cond.id);
        hasConditionInputError = true;
        issues.push({
          code: 'invalid_target_value',
          conditionId: cond.id,
          message: `قيمة المقارنة في شرط «${propLabel}» غير محددة أو غير صالحة؛ يرجى إدخال عدد صحيح.`,
        });
      }
    }

    if (hasConditionInputError) {
      continue;
    }

    // 1. Pre-filter circularity & prime-induced determinism
    const matchesFilteredProperty =
      cond.property === filteredProp ||
      (isFirstSurahScope && isSameUnitLocalGlobalPair(cond.property, filteredProp));

    if (hypothesis.onlyPrimePositioned && matchesFilteredProperty) {
      if (cond.operator === 'is_prime') {
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'prefilter_same_property_prime',
          conditionId: cond.id,
          message: `الشرط الخاص بـ «${propLabel}» يختبر أولية الموضع نفسه الذي استُخدم لتصفية العناصر مسبقاً («ذات موضع أولي فقط»)، لذا فإن التحقق ناتج عن التصفية المسبقة وليس اكتشافاً مستقلاً.`,
        });
      } else if (cond.operator === 'is_not_prime') {
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'prefilter_same_property_not_prime',
          conditionId: cond.id,
          message: `الشرط يختبر عدم أولية «${propLabel}» على عينة مفلترة مسبقاً بأولية الموضع نفسه، ما يجعل الإخفاق (0%) حتمياً بسبب شرط التصفية المسبق.`,
        });
      } else if (cond.operator === 'gt' && (cond.targetValue as number) < 2) {
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'prefilter_deterministic_bound',
          conditionId: cond.id,
          message: `جميع الأعداد الأولية ≥ 2 بحكم التعريف، لذا فإن شرط «${propLabel} > ${(cond.targetValue as number).toLocaleString()}» يتحقق بنسبة 100% بسبب التصفية الأولية المسبقة.`,
        });
      } else if (cond.operator === 'lt' && (cond.targetValue as number) <= 2) {
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'prefilter_deterministic_bound',
          conditionId: cond.id,
          message: `جميع الأعداد الأولية ≥ 2 بحكم التعريف، لذا فإن شرط «${propLabel} < ${(cond.targetValue as number).toLocaleString()}» مستحيل (0% حتمياً) على العينة المفلترة بالأولية.`,
        });
      } else if (
        cond.operator === 'eq' &&
        ((cond.targetValue as number) < 2 || !isPrime(cond.targetValue as number))
      ) {
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'prefilter_impossible_non_prime_equality',
          conditionId: cond.id,
          message: `القيمة ${(cond.targetValue as number).toLocaleString()} ليست عدداً أولياً، لذا فإن مساواتها بـ «${propLabel}» على عينة مفلترة بالأولية مستحيلة (0% حتمياً).`,
        });
      } else if (cond.operator === 'divisible_by') {
        const d = cond.divisor as number;
        if (d >= 4 && !isPrime(d)) {
          affectedConditionIds.add(cond.id);
          issues.push({
            code: 'prefilter_impossible_composite_divisor',
            conditionId: cond.id,
            message: `العدد الأولي لا يقبل القسمة على العدد المركب (${d.toLocaleString()})، لذا فإن النتيجة (0%) حتمية بسبب التصفية الأولية المسبقة.`,
          });
        } else if (
          d === 2 &&
          isLaterSurahScope &&
          hypothesis.coordinateMode === 'global' &&
          hypothesis.elementKind !== 'surah'
        ) {
          affectedConditionIds.add(cond.id);
          issues.push({
            code: 'prefilter_global_later_surah_parity',
            conditionId: cond.id,
            message: `في أي سورة بعد الفاتحة تكون جميع المواضع العامة أكبر من 2، وكل عدد أولي > 2 فردي ولا يقبل القسمة على 2 (0% حتمياً).`,
          });
        }
      } else if (cond.operator === 'mod_eq') {
        const d = cond.divisor as number;
        const r = cond.targetValue as number;
        if (Number.isInteger(r) && r >= 0 && r < d) {
          if (r === 0 && d >= 4 && !isPrime(d)) {
            affectedConditionIds.add(cond.id);
            issues.push({
              code: 'prefilter_impossible_composite_divisor',
              conditionId: cond.id,
              message: `باقي قسمة عدد أولي على العدد المركب (${d.toLocaleString()}) لا يمكن أن يساوي 0، لذا فإن النتيجة (0%) حتمية بسبب التصفية المسبقة.`,
            });
          } else if (r > 0) {
            const g = gcdPositive(r, d);
            if (g > 1 && !(g === r && isPrime(r))) {
              affectedConditionIds.add(cond.id);
              issues.push({
                code: 'prefilter_impossible_mod_residue',
                conditionId: cond.id,
                message: `أي عدد يحقق (${propLabel} mod ${d} = ${r}) يكون مضاعفاً للعدد ${g} وأكبر منه (غير أولي دائماً)، لذا تستحيل مطابقة أي موضع أولي (0% حتمياً).`,
              });
            }
          }
          if (
            d === 2 &&
            isLaterSurahScope &&
            hypothesis.coordinateMode === 'global' &&
            hypothesis.elementKind !== 'surah' &&
            (r === 0 || r === 1)
          ) {
            affectedConditionIds.add(cond.id);
            issues.push({
              code: 'prefilter_global_later_surah_parity',
              conditionId: cond.id,
              message:
                r === 1
                  ? `كل موضع عام أولي في السور بعد الفاتحة أكبر من 2، وبالتالي هو عدد فردي يحقق (mod 2 = 1) بنسبة 100% بحكم التصفية المسبقة.`
                  : `كل موضع عام أولي في السور بعد الفاتحة فردي (> 2)، لذا يستحيل أن يكون باقيه على 2 مساوياً 0 (0% حتمياً).`,
            });
          }
        }
      }
    }

    // 2. Surah-level constant condition when testing sub-surah elements in a single surah
    if (
      hypothesis.scope === 'surah' &&
      hypothesis.elementKind !== 'surah' &&
      cond.property.startsWith('surah_') &&
      (cond.operator !== 'eq_property' || targetProp.startsWith('surah_'))
    ) {
      affectedConditionIds.add(cond.id);
      issues.push({
        code: 'surah_constant_in_single_surah_scope',
        conditionId: cond.id,
        message: `الخاصية «${propLabel}» ثابتة لا تتغير داخل السورة المختارة، فشرطها يختبر سورة واحدة فقط ويعطي نتيجة موحدة (100% أو 0%) لجميع عناصرها دون اختبار على مستوى العنصر.`,
      });
    }

    // 3. Intrinsic positive-domain bounds (>= 1) for gt / lt / eq and invalid mod target
    if (cond.operator === 'gt' && (cond.targetValue as number) < 1) {
      affectedConditionIds.add(cond.id);
      issues.push({
        code: 'deterministic_positive_domain_bound',
        conditionId: cond.id,
        message: `جميع المواضع والأطوال في الفهرس أعداد صحيحة موجبة (≥ 1)، لذا فإن الشرط «${propLabel} > ${(cond.targetValue as number).toLocaleString()}» يتحقق بنسبة 100% حتمياً.`,
      });
    } else if (cond.operator === 'lt' && (cond.targetValue as number) <= 1) {
      affectedConditionIds.add(cond.id);
      issues.push({
        code: 'deterministic_positive_domain_bound',
        conditionId: cond.id,
        message: `جميع المواضع والأطوال في الفهرس ≥ 1، لذا فإن الشرط «${propLabel} < ${(cond.targetValue as number).toLocaleString()}» مستحيل (0% حتمياً).`,
      });
    } else if (
      cond.operator === 'eq' &&
      ((cond.targetValue as number) < 1 || !Number.isInteger(cond.targetValue))
    ) {
      affectedConditionIds.add(cond.id);
      issues.push({
        code: 'deterministic_positive_domain_bound',
        conditionId: cond.id,
        message: `القيمة ${(cond.targetValue as number).toLocaleString()} تقع خارج مجال الأعداد الصحيحة الموجبة (≥ 1) لخاصية «${propLabel}»، لذا تكون النتيجة 0% حتمياً.`,
      });
    } else if (cond.operator === 'mod_eq') {
      const d = cond.divisor as number;
      const r = cond.targetValue as number;
      if (!Number.isInteger(r) || r < 0 || r >= d) {
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'impossible_mod_target',
          conditionId: cond.id,
          message: `باقي القسمة الصحيحة على ${d.toLocaleString()} ينحصر دائماً بين 0 و ${(d - 1).toLocaleString()}، لذا يستحيل أن يساوي ${r.toLocaleString()} (0% حتمياً).`,
        });
      }
    }

    // 4. Trivial self-comparison or single-surah local/global identity/impossibility via eq_property
    if (cond.operator === 'eq_property') {
      if (cond.property === targetProp) {
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'self_property_comparison',
          conditionId: cond.id,
          message: `مقارنة الخاصية «${propLabel}» بنفسها علاقة تطابق حتمية (100% دائماً) ولا تقدم اكتشافاً مستقلاً.`,
        });
      } else if (isFirstSurahScope && isSameUnitLocalGlobalPair(cond.property, targetProp)) {
        const targetLabel = getPropertyDescriptor(targetProp).shortLabel;
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'deterministic_first_surah_local_global',
          conditionId: cond.id,
          message: `في سورة الفاتحة يتطابق «${propLabel}» مع «${targetLabel}» بحكم الترقيم المبدئي للسورة الأولى، فالمساواة بينهما حتمية بالتعريف (100%).`,
        });
      } else if (isLaterSurahScope && isSameUnitLocalGlobalPair(cond.property, targetProp)) {
        const targetLabel = getPropertyDescriptor(targetProp).shortLabel;
        affectedConditionIds.add(cond.id);
        issues.push({
          code: 'impossible_surah_offset_local_global',
          message: `في السور بعد الفاتحة توجد إزاحة تراكمية موجبة بين «${propLabel}» و«${targetLabel}»، لذا يستحيل تساويهما (0% حتمياً).`,
          conditionId: cond.id,
        });
      }
    }

    // 5. Trivial divisor 1 in divisibility / modulo operators
    if (
      (cond.operator === 'divisible_by' || cond.operator === 'mod_eq') &&
      cond.divisor === 1
    ) {
      affectedConditionIds.add(cond.id);
      issues.push({
        code: 'trivial_divisor_one',
        conditionId: cond.id,
        message:
          cond.operator === 'divisible_by'
            ? `القسمة على 1 في شرط «${propLabel}» ذات نتيجة حتمية (100%) لجميع الأعداد الصحيحة ولا تشكل اختباراً مستقلاً.`
            : `باقي القسمة على 1 في شرط «${propLabel}» يساوي 0 دائماً لكل عدد صحيح (نتيجة حتمية لاختبار القسمة).`,
      });
    }
  }

  // 6. Repetitive (duplicate) conditions
  const seenSignatures = new Map<string, string>();
  for (const cond of hypothesis.conditions) {
    const sig = normalizeConditionSignature(cond);
    const firstId = seenSignatures.get(sig);
    if (firstId) {
      affectedConditionIds.add(firstId);
      affectedConditionIds.add(cond.id);
      const propLabel = getPropertyDescriptor(cond.property).shortLabel;
      issues.push({
        code: 'duplicate_condition',
        conditionId: cond.id,
        message: `الشرط المرتبط بـ «${propLabel}» مكرر مع شرط آخر مطابق له ولا يضيف اختباراً مستقلاً.`,
      });
    } else {
      seenSignatures.set(sig, cond.id);
    }
  }

  // 7. Same-property contradictory or tautological compound conditions (respecting AND / OR)
  const conditionsByProperty = new Map<NumericPropertyKey, HypothesisCondition[]>();
  for (const cond of hypothesis.conditions) {
    const list = conditionsByProperty.get(cond.property);
    if (list) list.push(cond);
    else conditionsByProperty.set(cond.property, [cond]);
  }

  for (const [prop, conds] of conditionsByProperty.entries()) {
    if (conds.length < 2) continue;
    const propLabel = getPropertyDescriptor(prop).shortLabel;

    // 7a. prime vs not_prime
    const primeCond = conds.find((c) => c.operator === 'is_prime');
    const nonPrimeCond = conds.find((c) => c.operator === 'is_not_prime');
    if (primeCond && nonPrimeCond) {
      affectedConditionIds.add(primeCond.id);
      affectedConditionIds.add(nonPrimeCond.id);
      issues.push({
        code: 'contradictory_or_complementary_conditions',
        conditionId: nonPrimeCond.id,
        message:
          hypothesis.logicalOperator === 'OR'
            ? `الجمع بـ (أو) بين كون «${propLabel}» أولياً وغير أولي يحقق 100% حتمياً بالتعريف.`
            : `الجمع بـ (و) بين كون «${propLabel}» أولياً وغير أولي متناقض منطقياً (0% حتمياً بالتعريف).`,
      });
    }

    // 7b. Numeric interval and modular compatibility checks on the same property
    const validConds = conds.filter((c) => {
      if (
        (c.operator === 'divisible_by' || c.operator === 'mod_eq') &&
        !isValidPositiveIntegerDivisor(c.divisor)
      ) {
        return false;
      }
      if (
        (c.operator === 'eq' ||
          c.operator === 'gt' ||
          c.operator === 'lt' ||
          c.operator === 'mod_eq') &&
        !isValidFiniteNumberInput(c.targetValue)
      ) {
        return false;
      }
      return true;
    });

    if (hypothesis.logicalOperator === 'AND') {
      let lowerInt = 1;
      let upperInt = Number.POSITIVE_INFINITY;
      const boundCondIds: string[] = [];

      for (const c of validConds) {
        if (c.operator === 'gt') {
          lowerInt = Math.max(lowerInt, Math.floor(c.targetValue as number) + 1);
          boundCondIds.push(c.id);
        } else if (c.operator === 'lt') {
          upperInt = Math.min(upperInt, Math.ceil(c.targetValue as number) - 1);
          boundCondIds.push(c.id);
        } else if (c.operator === 'eq') {
          const v = c.targetValue as number;
          if (Number.isInteger(v)) {
            lowerInt = Math.max(lowerInt, v);
            upperInt = Math.min(upperInt, v);
            boundCondIds.push(c.id);
          }
        }
      }

      if (boundCondIds.length >= 2 && lowerInt > upperInt) {
        boundCondIds.forEach((id) => affectedConditionIds.add(id));
        issues.push({
          code: 'contradictory_range_or_modulo_conditions',
          conditionId: boundCondIds[boundCondIds.length - 1],
          message: `الجمع بـ (و) بين حدود المقارنة على «${propLabel}» متناقض رياضياً ولا يوجد أي عدد صحيح يحقق جميع الشروط معاً (0% حتمياً).`,
        });
      }

      // Check eq v against prime / not_prime / divisibility / modulo on the same property
      const eqConds = validConds.filter(
        (c) => c.operator === 'eq' && Number.isInteger(c.targetValue)
      );
      for (const eqC of eqConds) {
        const v = eqC.targetValue as number;
        for (const other of validConds) {
          if (other.id === eqC.id) continue;
          let conflicts = false;
          if (other.operator === 'is_prime') conflicts = !isPrime(v);
          else if (other.operator === 'is_not_prime') conflicts = isPrime(v);
          else if (other.operator === 'divisible_by') conflicts = v % (other.divisor as number) !== 0;
          else if (other.operator === 'mod_eq') conflicts = v % (other.divisor as number) !== (other.targetValue as number);
          if (conflicts) {
            affectedConditionIds.add(eqC.id);
            affectedConditionIds.add(other.id);
            issues.push({
              code: 'contradictory_range_or_modulo_conditions',
              conditionId: other.id,
              message: `شرط التساوي («${propLabel} = ${v.toLocaleString()}») يتعارض مع شرط آخر على الخاصية نفسها بالربط (و)، ما يجعل النتيجة 0% حتمياً.`,
            });
          }
        }
      }

      // Check CRT consistency between modular conditions (divisible_by / mod_eq)
      const modConds = validConds
        .filter((c) => c.operator === 'divisible_by' || c.operator === 'mod_eq')
        .map((c) => ({
          id: c.id,
          d: c.divisor as number,
          r: c.operator === 'divisible_by' ? 0 : (c.targetValue as number),
        }))
        .filter((m) => Number.isInteger(m.r) && m.r >= 0 && m.r < m.d);

      for (let i = 0; i < modConds.length; i++) {
        for (let j = i + 1; j < modConds.length; j++) {
          const a = modConds[i];
          const b = modConds[j];
          const g = gcdPositive(a.d, b.d);
          if (a.r % g !== b.r % g) {
            affectedConditionIds.add(a.id);
            affectedConditionIds.add(b.id);
            issues.push({
              code: 'contradictory_range_or_modulo_conditions',
              conditionId: b.id,
              message: `شروط القسمة والباقي على «${propLabel}» (mod ${a.d} = ${a.r} و mod ${b.d} = ${b.r}) متناقضة رياضياً (0% حتمياً).`,
            });
          }
        }
      }
    } else {
      // OR: check whether a gt and lt pair covers ALL integers >= 1 (L_int <= U_int + 1)
      const gtConds = validConds.filter((c) => c.operator === 'gt');
      const ltConds = validConds.filter((c) => c.operator === 'lt');
      let foundUniversalOrPair = false;
      for (const gtC of gtConds) {
        const lInt = Math.floor(gtC.targetValue as number) + 1;
        for (const ltC of ltConds) {
          const uInt = Math.ceil(ltC.targetValue as number) - 1;
          if (lInt <= uInt + 1) {
            affectedConditionIds.add(gtC.id);
            affectedConditionIds.add(ltC.id);
            if (!foundUniversalOrPair) {
              foundUniversalOrPair = true;
              issues.push({
                code: 'tautological_range_or_conditions',
                conditionId: ltC.id,
                message: `الجمع بـ (أو) بين «${propLabel} > ${(gtC.targetValue as number).toLocaleString()}» و«${propLabel} < ${(ltC.targetValue as number).toLocaleString()}» يغطي جميع الأعداد الصحيحة (100% تحصيل حاصل).`,
              });
            }
          }
        }
      }
    }
  }

  const hasInvalidInput = issues.some(
    (i) =>
      i.code === 'invalid_divisor' ||
      i.code === 'invalid_target_value' ||
      i.code === 'invalid_scope_surah' ||
      i.code === 'unsupported_property_for_kind'
  );

  if (hasInvalidInput) {
    return {
      status: 'invalid_input',
      isIndependentDiscovery: false,
      label: 'مدخلات غير صالحة للاستكشاف',
      summary: issues[0].message,
      issues,
      affectedConditionIds: Array.from(affectedConditionIds),
    };
  }

  const hasPrefilterIssue = issues.some(
    (i) =>
      i.code === 'prefilter_same_property_prime' ||
      i.code === 'prefilter_same_property_not_prime' ||
      i.code === 'prefilter_deterministic_bound' ||
      i.code === 'prefilter_impossible_non_prime_equality' ||
      i.code === 'prefilter_impossible_composite_divisor' ||
      i.code === 'prefilter_impossible_mod_residue' ||
      i.code === 'prefilter_global_later_surah_parity'
  );

  if (hasPrefilterIssue) {
    return {
      status: 'prefilter_circular',
      isIndependentDiscovery: false,
      label: 'تحقق ناتج عن شرط تصفية مسبق',
      summary: issues[0].message,
      issues,
      affectedConditionIds: Array.from(affectedConditionIds),
    };
  }

  if (issues.length > 0) {
    return {
      status: 'tautological',
      isIndependentDiscovery: false,
      label: 'علاقة حتمية أو تكرارية أو مستحيلة بحكم التعريف',
      summary: issues[0].message,
      issues,
      affectedConditionIds: Array.from(affectedConditionIds),
    };
  }

  return {
    status: 'independent',
    isIndependentDiscovery: true,
    label: 'فرضية مختبرة بصورة مستقلة',
    summary:
      'الشروط مستقلة منطقياً عن التصفية المسبقة ولا تحتوي على مقارنات حتمية أو تكرارية (هذا التصنيف يفحص السلامة المنطقية فقط ولا يعني دلالة إحصائية).',
    issues: [],
    affectedConditionIds: [],
  };
}

export function evaluateHypothesis(
  index: QuranicPositionIndex,
  hypothesis: HypothesisDefinition,
  options?: HypothesisEvaluationOptions
): HypothesisEvaluationResult {
  const collectBucket = options?.collectBucket ?? 'all';
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));
  const limit =
    options?.limit !== undefined ? Math.max(0, Math.floor(options.limit)) : Number.POSITIVE_INFINITY;
  const includeContextSnippet = options?.includeContextSnippet ?? collectBucket === 'all';
  const includeBaseline = Boolean(options?.includeBaselineComparison);

  const matchedCases: HypothesisCaseRecord[] = [];
  const failedCases: HypothesisCaseRecord[] = [];
  let matchedCount = 0;
  let failedCount = 0;
  let primeTotal = 0;
  let primeMatched = 0;
  let nonPrimeTotal = 0;
  let nonPrimeMatched = 0;

  const integrity = assessHypothesisIntegrity(hypothesis);
  const canComputeBaseline =
    includeBaseline &&
    integrity.status !== 'invalid_input' &&
    integrity.status !== 'prefilter_circular';

  const statementText = formatHypothesisStatement(hypothesis, (num) => {
    const b = index.getSurahBounds(num);
    return b ? formatSurahName(b.surahName) : `سورة ${num}`;
  });

  const preparedConditions = prepareHypothesisConditions(hypothesis.conditions);
  const condCount = preparedConditions.length;
  const isAnd = hypothesis.logicalOperator === 'AND';

  if (
    preparedConditions.some(
      (p) => p.cond.operator === 'is_prime' || p.cond.operator === 'is_not_prime'
    )
  ) {
    warmPrimeSieveUpTo(Math.max(index.totalChars, 114));
  }

  const formattedSurahNames = new Map<number, string>();
  const getFormattedSurah = (surah: IndexedSurahBounds): string => {
    let label = formattedSurahNames.get(surah.surahNumber);
    if (label === undefined) {
      label = formatSurahName(surah.surahName);
      formattedSurahNames.set(surah.surahNumber, label);
    }
    return label;
  };

  scanElementsFromIndex(
    index,
    hypothesis.elementKind,
    hypothesis.scope,
    hypothesis.coordinateMode,
    hypothesis.onlyPrimePositioned,
    hypothesis.surahNumber,
    (surah, localPosition, globalPosition, verse, word, letter, isPrimePosition = true) => {
      let passed: boolean;
      if (condCount === 0) {
        passed = true;
      } else if (isAnd) {
        passed = true;
        for (let i = 0; i < condCount; i++) {
          if (!evalPreparedConditionPassed(preparedConditions[i], surah, verse, word, letter)) {
            passed = false;
            break;
          }
        }
      } else {
        passed = false;
        for (let i = 0; i < condCount; i++) {
          if (evalPreparedConditionPassed(preparedConditions[i], surah, verse, word, letter)) {
            passed = true;
            break;
          }
        }
      }

      if (canComputeBaseline) {
        if (isPrimePosition) {
          primeTotal++;
          if (passed) primeMatched++;
        } else {
          nonPrimeTotal++;
          if (passed) nonPrimeMatched++;
        }
      }

      if (hypothesis.onlyPrimePositioned && !isPrimePosition) {
        return;
      }

      if (passed) {
        const idxInBucket = matchedCount++;
        if (
          (collectBucket === 'all' || collectBucket === 'matched') &&
          idxInBucket >= offset &&
          matchedCases.length < limit
        ) {
          const evals: HypothesisConditionEvaluation[] = new Array(condCount);
          for (let i = 0; i < condCount; i++) {
            evals[i] = evaluatePreparedConditionRecord(
              preparedConditions[i],
              surah,
              verse,
              word,
              letter
            );
          }
          const surahLabel = getFormattedSurah(surah);
          matchedCases.push({
            surahNumber: surah.surahNumber,
            surahName: surah.surahName,
            verseNumber: verse?.verseNumberInSurah,
            localPosition,
            globalPosition,
            displayText: buildElementDisplayText(
              hypothesis.elementKind,
              surahLabel,
              verse,
              word,
              letter
            ),
            contextSnippet: includeContextSnippet
              ? buildElementContextSnippet(hypothesis.elementKind, surah, verse)
              : '',
            passed: true,
            conditionEvaluations: evals,
          });
        }
      } else {
        const idxInBucket = failedCount++;
        if (
          (collectBucket === 'all' || collectBucket === 'failed') &&
          idxInBucket >= offset &&
          failedCases.length < limit
        ) {
          const evals: HypothesisConditionEvaluation[] = new Array(condCount);
          for (let i = 0; i < condCount; i++) {
            evals[i] = evaluatePreparedConditionRecord(
              preparedConditions[i],
              surah,
              verse,
              word,
              letter
            );
          }
          const surahLabel = getFormattedSurah(surah);
          failedCases.push({
            surahNumber: surah.surahNumber,
            surahName: surah.surahName,
            verseNumber: verse?.verseNumberInSurah,
            localPosition,
            globalPosition,
            displayText: buildElementDisplayText(
              hypothesis.elementKind,
              surahLabel,
              verse,
              word,
              letter
            ),
            contextSnippet: includeContextSnippet
              ? buildElementContextSnippet(hypothesis.elementKind, surah, verse)
              : '',
            passed: false,
            conditionEvaluations: evals,
          });
        }
      }
    },
    canComputeBaseline
  );

  const totalEvaluated = matchedCount + failedCount;
  const matchRate = totalEvaluated > 0 ? (matchedCount / totalEvaluated) * 100 : 0;

  let baselineComparison: BaselineComparisonResult | undefined;
  if (includeBaseline) {
    if (integrity.status === 'invalid_input') {
      baselineComparison = buildUnavailableBaselineComparison('invalid_definition', integrity.summary);
    } else if (integrity.status === 'prefilter_circular') {
      baselineComparison = buildUnavailableBaselineComparison(
        'circular_definition',
        'لا تُنشأ مقارنة مرجعية لفرضية دائرية تعتمد على أولية الموضع نفسه المستخدم في تقسيم المجموعتين.'
      );
    } else {
      baselineComparison = buildBaselineComparisonResult({
        primeTotal,
        primeMatched,
        nonPrimeTotal,
        nonPrimeMatched,
      });
    }
  }

  return {
    hypothesis,
    statementText,
    totalEvaluated,
    matchedCount,
    failedCount,
    matchRate,
    matchedCases,
    failedCases,
    integrity,
    ...(baselineComparison ? { baselineComparison } : {}),
  };
}

// Hypothesis localStorage persistence & schema validation
const SAVED_HYPOTHESES_STORAGE_KEY = 'prime_positions_saved_hypotheses_v1';

const VALID_ELEMENT_KINDS = new Set<PrimeElementKind>(['surah', 'verse', 'word', 'letter']);
const VALID_SCOPES = new Set<PrimeScope>(['quran', 'surah']);
const VALID_COORDINATE_MODES = new Set<PrimeCoordinateMode>(['local', 'global']);
const VALID_LOGICAL_OPS = new Set<'AND' | 'OR'>(['AND', 'OR']);
const VALID_CONDITION_OPS = new Set<HypothesisConditionOperator>([
  'eq',
  'gt',
  'lt',
  'is_prime',
  'is_not_prime',
  'divisible_by',
  'mod_eq',
  'eq_property',
]);
const VALID_PROPERTY_KEYS = new Set<NumericPropertyKey>(NUMERIC_PROPERTIES.map((p) => p.key));
const VALID_INTEGRITY_STATUSES = new Set<HypothesisIntegrityStatus>([
  'independent',
  'prefilter_circular',
  'tautological',
  'invalid_input',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSavedCondition(
  raw: unknown,
  idx: number,
  allowLegacyDefaults: boolean
): { condition: HypothesisCondition; usedLegacyFallback: boolean } | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.property !== 'string' || !VALID_PROPERTY_KEYS.has(raw.property as NumericPropertyKey)) {
    return null;
  }
  if (
    typeof raw.operator !== 'string' ||
    !VALID_CONDITION_OPS.has(raw.operator as HypothesisConditionOperator)
  ) {
    return null;
  }

  let usedLegacyFallback = false;
  let id: string;
  if (typeof raw.id === 'string' && raw.id.trim().length > 0) {
    id = raw.id;
  } else if (raw.id === undefined) {
    id = `legacy_cond_${idx + 1}`;
    usedLegacyFallback = true;
  } else {
    return null;
  }

  if (raw.targetValue !== undefined && (typeof raw.targetValue !== 'number' || !Number.isFinite(raw.targetValue))) {
    return null;
  }
  if (raw.divisor !== undefined && (typeof raw.divisor !== 'number' || !Number.isFinite(raw.divisor))) {
    return null;
  }
  if (
    raw.targetProperty !== undefined &&
    (typeof raw.targetProperty !== 'string' || !VALID_PROPERTY_KEYS.has(raw.targetProperty as NumericPropertyKey))
  ) {
    return null;
  }

  const op = raw.operator as HypothesisConditionOperator;
  let targetValue = typeof raw.targetValue === 'number' ? raw.targetValue : undefined;
  let divisor = typeof raw.divisor === 'number' ? raw.divisor : undefined;

  // Legacy compatibility: older saved entries could omit default divisor (2) or targetValue (0)
  if (allowLegacyDefaults) {
    if ((op === 'divisible_by' || op === 'mod_eq') && raw.divisor === undefined) {
      divisor = 2;
      usedLegacyFallback = true;
    }
    if ((op === 'eq' || op === 'gt' || op === 'lt' || op === 'mod_eq') && raw.targetValue === undefined) {
      targetValue = 0;
      usedLegacyFallback = true;
    }
  }

  return {
    condition: {
      id,
      property: raw.property as NumericPropertyKey,
      operator: op,
      ...(targetValue !== undefined ? { targetValue } : {}),
      ...(divisor !== undefined ? { divisor } : {}),
      ...(typeof raw.targetProperty === 'string'
        ? { targetProperty: raw.targetProperty as NumericPropertyKey }
        : {}),
    },
    usedLegacyFallback,
  };
}

export function parseSavedHypothesisEntry(
  raw: unknown,
  options?: { allowLegacyDefaults?: boolean }
): SavedHypothesisEntry | null {
  const allowLegacyDefaults = options?.allowLegacyDefaults ?? true;
  if (!isPlainObject(raw)) return null;

  let isLegacy = false;
  // Support both standard { hypothesis, savedAt, lastRun } and legacy top-level HypothesisDefinition
  const rawHypUnknown = isPlainObject(raw.hypothesis)
    ? raw.hypothesis
    : raw.hypothesis === undefined && typeof raw.elementKind === 'string' && Array.isArray(raw.conditions)
      ? ((isLegacy = true), raw)
      : null;

  if (!isPlainObject(rawHypUnknown)) return null;

  if (typeof rawHypUnknown.id !== 'string' || rawHypUnknown.id.trim().length === 0) {
    return null;
  }
  if (
    typeof rawHypUnknown.elementKind !== 'string' ||
    !VALID_ELEMENT_KINDS.has(rawHypUnknown.elementKind as PrimeElementKind)
  ) {
    return null;
  }

  let scope: PrimeScope;
  if (rawHypUnknown.scope === undefined) {
    scope = 'quran';
    isLegacy = true;
  } else if (typeof rawHypUnknown.scope === 'string' && VALID_SCOPES.has(rawHypUnknown.scope as PrimeScope)) {
    scope = rawHypUnknown.scope as PrimeScope;
  } else {
    return null;
  }

  let surahNumber: number | undefined;
  if (rawHypUnknown.surahNumber !== undefined) {
    if (
      typeof rawHypUnknown.surahNumber !== 'number' ||
      !Number.isInteger(rawHypUnknown.surahNumber) ||
      rawHypUnknown.surahNumber < 1 ||
      rawHypUnknown.surahNumber > 114
    ) {
      return null;
    }
    surahNumber = rawHypUnknown.surahNumber;
  } else if (scope === 'surah') {
    surahNumber = 1;
    isLegacy = true;
  }

  let coordinateMode: PrimeCoordinateMode;
  if (rawHypUnknown.coordinateMode === undefined) {
    coordinateMode = 'local';
    isLegacy = true;
  } else if (
    typeof rawHypUnknown.coordinateMode === 'string' &&
    VALID_COORDINATE_MODES.has(rawHypUnknown.coordinateMode as PrimeCoordinateMode)
  ) {
    coordinateMode = rawHypUnknown.coordinateMode as PrimeCoordinateMode;
  } else {
    return null;
  }

  let onlyPrimePositioned: boolean;
  if (rawHypUnknown.onlyPrimePositioned === undefined) {
    onlyPrimePositioned = false;
    isLegacy = true;
  } else if (typeof rawHypUnknown.onlyPrimePositioned === 'boolean') {
    onlyPrimePositioned = rawHypUnknown.onlyPrimePositioned;
  } else {
    return null;
  }

  let logicalOperator: 'AND' | 'OR';
  if (rawHypUnknown.logicalOperator === undefined) {
    logicalOperator = 'AND';
    isLegacy = true;
  } else if (
    typeof rawHypUnknown.logicalOperator === 'string' &&
    VALID_LOGICAL_OPS.has(rawHypUnknown.logicalOperator as 'AND' | 'OR')
  ) {
    logicalOperator = rawHypUnknown.logicalOperator as 'AND' | 'OR';
  } else {
    return null;
  }

  let title: string;
  if (typeof rawHypUnknown.title === 'string') {
    title = rawHypUnknown.title;
  } else if (rawHypUnknown.title === undefined) {
    title = '';
    isLegacy = true;
  } else {
    return null;
  }

  if (!Array.isArray(rawHypUnknown.conditions)) return null;
  const conditions: HypothesisCondition[] = [];
  for (let i = 0; i < rawHypUnknown.conditions.length; i++) {
    const parsedCond = parseSavedCondition(rawHypUnknown.conditions[i], i, allowLegacyDefaults);
    if (!parsedCond) return null;
    if (parsedCond.usedLegacyFallback) isLegacy = true;
    conditions.push(parsedCond.condition);
  }

  const hypothesis: HypothesisDefinition = {
    id: rawHypUnknown.id,
    title: title.trim() || formatHypothesisStatement({
      id: rawHypUnknown.id,
      title: '',
      elementKind: rawHypUnknown.elementKind as PrimeElementKind,
      scope,
      ...(surahNumber !== undefined ? { surahNumber } : {}),
      coordinateMode,
      onlyPrimePositioned,
      logicalOperator,
      conditions,
    }).slice(0, 72),
    elementKind: rawHypUnknown.elementKind as PrimeElementKind,
    scope,
    ...(surahNumber !== undefined ? { surahNumber } : {}),
    coordinateMode,
    onlyPrimePositioned,
    logicalOperator,
    conditions,
  };

  let savedAt: string;
  if (typeof raw.savedAt === 'string' && raw.savedAt.trim().length > 0) {
    savedAt = raw.savedAt;
  } else if (raw.savedAt === undefined) {
    savedAt = '';
    isLegacy = true;
  } else {
    return null;
  }

  let lastRun: SavedHypothesisLastRun;
  if (raw.lastRun === undefined) {
    isLegacy = true;
    const assessed = assessHypothesisIntegrity(hypothesis);
    lastRun = {
      mushafType: 'غير محدد (سجل قديم)',
      profileId: 'legacy',
      profileName: 'غير محدد (سجل قديم)',
      statementText: formatHypothesisStatement(hypothesis),
      integrityStatus: assessed.status,
      integrityLabel: assessed.label,
      totalEvaluated: 0,
      matchedCount: 0,
      failedCount: 0,
      matchRate: 0,
      executedAt: savedAt,
    };
  } else if (isPlainObject(raw.lastRun)) {
    const lr = raw.lastRun;
    if (
      typeof lr.totalEvaluated !== 'number' ||
      !Number.isFinite(lr.totalEvaluated) ||
      lr.totalEvaluated < 0
    ) {
      return null;
    }
    if (
      typeof lr.matchedCount !== 'number' ||
      !Number.isFinite(lr.matchedCount) ||
      lr.matchedCount < 0
    ) {
      return null;
    }

    let failedCount: number;
    if (lr.failedCount === undefined) {
      failedCount = Math.max(0, lr.totalEvaluated - lr.matchedCount);
      isLegacy = true;
    } else if (typeof lr.failedCount === 'number' && Number.isFinite(lr.failedCount) && lr.failedCount >= 0) {
      failedCount = lr.failedCount;
    } else {
      return null;
    }

    let matchRate: number;
    if (lr.matchRate === undefined) {
      matchRate = lr.totalEvaluated > 0 ? (lr.matchedCount / lr.totalEvaluated) * 100 : 0;
      isLegacy = true;
    } else if (typeof lr.matchRate === 'number' && Number.isFinite(lr.matchRate) && lr.matchRate >= 0) {
      matchRate = lr.matchRate;
    } else {
      return null;
    }

    const mushafType =
      typeof lr.mushafType === 'string' && lr.mushafType.trim().length > 0
        ? lr.mushafType
        : ((isLegacy = true), 'غير محدد (سجل قديم)');
    const profileId =
      typeof lr.profileId === 'string' && lr.profileId.trim().length > 0
        ? lr.profileId
        : ((isLegacy = true), 'legacy');
    const profileName =
      typeof lr.profileName === 'string' && lr.profileName.trim().length > 0
        ? lr.profileName
        : ((isLegacy = true), 'غير محدد (سجل قديم)');
    const executedAt =
      typeof lr.executedAt === 'string'
        ? lr.executedAt
        : lr.executedAt === undefined
          ? ((isLegacy = true), savedAt)
          : '';
    if (lr.executedAt !== undefined && typeof lr.executedAt !== 'string') {
      return null;
    }

    if (
      lr.mushafId !== undefined &&
      lr.mushafId !== 'kufi' &&
      lr.mushafId !== 'madani'
    ) {
      return null;
    }
    if (lr.surahName !== undefined && typeof lr.surahName !== 'string') {
      return null;
    }
    if (lr.statementText !== undefined && typeof lr.statementText !== 'string') {
      return null;
    }
    if (
      lr.integrityStatus !== undefined &&
      (typeof lr.integrityStatus !== 'string' ||
        !VALID_INTEGRITY_STATUSES.has(lr.integrityStatus as HypothesisIntegrityStatus))
    ) {
      return null;
    }
    if (lr.integrityLabel !== undefined && typeof lr.integrityLabel !== 'string') {
      return null;
    }

    lastRun = {
      mushafType,
      ...(lr.mushafId === 'kufi' || lr.mushafId === 'madani' ? { mushafId: lr.mushafId } : {}),
      profileId,
      profileName,
      ...(typeof lr.surahName === 'string' ? { surahName: lr.surahName } : {}),
      ...(typeof lr.statementText === 'string' ? { statementText: lr.statementText } : {}),
      ...(typeof lr.integrityStatus === 'string'
        ? { integrityStatus: lr.integrityStatus as HypothesisIntegrityStatus }
        : {}),
      ...(typeof lr.integrityLabel === 'string' ? { integrityLabel: lr.integrityLabel } : {}),
      totalEvaluated: lr.totalEvaluated,
      matchedCount: lr.matchedCount,
      failedCount,
      matchRate,
      executedAt,
    };
  } else {
    return null;
  }

  return {
    hypothesis,
    savedAt,
    ...(isLegacy ? { isLegacy: true } : {}),
    lastRun,
  };
}

export function loadSavedHypothesesDetailed(): SavedHypothesesLoadReport {
  try {
    if (typeof localStorage === 'undefined') {
      return { entries: [], corruptedCount: 0, legacyCount: 0 };
    }
    const raw = localStorage.getItem(SAVED_HYPOTHESES_STORAGE_KEY);
    if (!raw) {
      return { entries: [], corruptedCount: 0, legacyCount: 0 };
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return {
        entries: [],
        corruptedCount: 1,
        legacyCount: 0,
        errorMessage: 'تعذر تحميل الفرضيات المحفوظة لأن بنية البيانات المخزنة غير صالحة.',
      };
    }

    const entries: SavedHypothesisEntry[] = [];
    let corruptedCount = 0;
    let legacyCount = 0;

    for (const item of parsed) {
      const valid = parseSavedHypothesisEntry(item);
      if (!valid) {
        corruptedCount++;
        continue;
      }
      if (valid.isLegacy) legacyCount++;
      entries.push(valid);
    }

    return {
      entries,
      corruptedCount,
      legacyCount,
      ...(corruptedCount > 0
        ? {
            errorMessage: `تم تجاهل ${corruptedCount} سجل تالف أثناء التحميل مع الحفاظ على السجلات السليمة.`,
          }
        : {}),
    };
  } catch {
    return {
      entries: [],
      corruptedCount: 1,
      legacyCount: 0,
      errorMessage: 'تعذر قراءة سجل الفرضيات المحفوظة من التخزين المحلي.',
    };
  }
}

export function loadSavedHypotheses(): SavedHypothesisEntry[] {
  return loadSavedHypothesesDetailed().entries;
}

export function saveHypothesisEntryWithResult(
  entry: SavedHypothesisEntry
): HypothesisPersistenceResult {
  const validated = parseSavedHypothesisEntry(entry, { allowLegacyDefaults: false });
  const current = loadSavedHypothesesDetailed().entries;

  if (!validated) {
    return {
      ok: false,
      entries: current,
      errorMessage: 'تعذر حفظ الفرضية لأن بيانات السجل غير مكتملة أو غير صالحة.',
    };
  }

  const integrity = assessHypothesisIntegrity(validated.hypothesis);
  if (integrity.status === 'invalid_input') {
    return {
      ok: false,
      entries: current,
      errorMessage: integrity.summary || 'تعذر حفظ الفرضية لوجود مدخلات غير صالحة.',
    };
  }

  if (typeof localStorage === 'undefined') {
    return {
      ok: false,
      entries: current,
      errorMessage: 'التخزين المحلي غير متاح في هذه البيئة؛ لم يتم حفظ الفرضية.',
    };
  }

  const idx = current.findIndex((e) => e.hypothesis.id === validated.hypothesis.id);
  const next =
    idx >= 0
      ? current.map((e, i) => (i === idx ? validated : e))
      : [validated, ...current];

  try {
    localStorage.setItem(SAVED_HYPOTHESES_STORAGE_KEY, JSON.stringify(next));
    return {
      ok: true,
      entries: next,
    };
  } catch {
    return {
      ok: false,
      entries: current,
      errorMessage: 'تعذر حفظ الفرضية في التخزين المحلي (قد تكون مساحة التخزين ممتلئة أو محظورة).',
    };
  }
}

export function saveHypothesisEntry(entry: SavedHypothesisEntry): SavedHypothesisEntry[] {
  return saveHypothesisEntryWithResult(entry).entries;
}

export function deleteSavedHypothesisEntryWithResult(id: string): HypothesisPersistenceResult {
  const current = loadSavedHypothesesDetailed().entries;

  if (!id || typeof id !== 'string') {
    return {
      ok: false,
      entries: current,
      errorMessage: 'معرّف الفرضية غير صالح؛ تعذر الحذف.',
    };
  }

  if (typeof localStorage === 'undefined') {
    return {
      ok: false,
      entries: current,
      errorMessage: 'التخزين المحلي غير متاح؛ تعذر حذف الفرضية.',
    };
  }

  const next = current.filter((e) => e.hypothesis.id !== id);
  try {
    localStorage.setItem(SAVED_HYPOTHESES_STORAGE_KEY, JSON.stringify(next));
    return {
      ok: true,
      entries: next,
    };
  } catch {
    return {
      ok: false,
      entries: current,
      errorMessage: 'تعذر حذف الفرضية من التخزين المحلي؛ تم الإبقاء على السجل كما هو.',
    };
  }
}

export function deleteSavedHypothesisEntry(id: string): SavedHypothesisEntry[] {
  return deleteSavedHypothesisEntryWithResult(id).entries;
}
