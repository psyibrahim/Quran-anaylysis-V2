import { QuranAyah } from '../types';

export interface VerseLetterDensityItem {
  verseNumber: number;
  letterCount: number;
  totalLettersInVerse: number;
  wordCount: number;
  densityPercentage: number;
  textSnippet: string;
  textUthmani: string;
  isPeak: boolean;
}

export interface VerseLetterDistributionResult {
  letter: string; // e.g. 'ا', 'ل', 'م' or 'ALL'
  letterLabel: string;
  items: VerseLetterDensityItem[];
  totalOccurrences: number;
  versesWithLetter: number;
  versesWithoutLetter: number;
  maxOccurrenceInSingleVerse: number;
  peakVerseNumber: number;
  averagePerVerse: number;
}

import { ARABIC_LETTERS } from './arabic';
import {
  StatisticalStandardProfile,
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard
} from './statisticalStandardsEngine';

// Normalize Arabic character according to the canonical 28-letter statistical specification
export function normalizeArabicChar(char: string): string | null {
  if (!char) return null;
  // Strip tashkeel/harakat, waqf, and dagger alif U+0670 (which produces no letter unit)
  const stripped = char.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8\u0640\uFEFF]/g, '');
  if (!stripped) return null;

  // Canonical baseline rules: ئ -> ي, ؤ -> و
  if (stripped === 'ئ') return 'ي';
  if (stripped === 'ؤ') return 'و';

  // Alif and Hamza family
  if (['ا', 'أ', 'إ', 'آ', 'ٱ', 'ء', 'ى', 'ٲ', 'ٳ'].includes(stripped)) {
    if (stripped === 'ى') return 'ي'; // Alif Maqsura grouped with Yaa
    if (stripped === 'ء') return 'ا'; // Hamza on line grouped with Alif in 28-letter alphabet
    return 'ا';
  }
  // Taa Marbuta grouped with Taa in 28-letter statistical counting
  if (stripped === 'ة') return 'ت';
  // Small subscript/superscript letters representing genuine letters in text
  if (['ے', 'ۦ', '\u06E6', '\u06E7', '\u06CE', '\u06CD'].includes(stripped)) return 'ي';
  if (['ۥ', '\u06E5'].includes(stripped)) return 'و';
  if (ARABIC_LETTERS.includes(stripped)) return stripped;
  return null;
}

export function analyzeVerseLetterDistribution(
  ayahs: QuranAyah[],
  targetLetter: string = 'ALL', // 'ALL' or a specific letter like 'ا', 'ب', etc.
  sortBy: 'verse-order' | 'frequency-desc' | 'frequency-asc' = 'verse-order',
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE
): VerseLetterDistributionResult {
  if (!ayahs || ayahs.length === 0) {
    return {
      letter: targetLetter,
      letterLabel: targetLetter === 'ALL' ? 'كافة الحروف' : `حرف ${targetLetter}`,
      items: [],
      totalOccurrences: 0,
      versesWithLetter: 0,
      versesWithoutLetter: 0,
      maxOccurrenceInSingleVerse: 0,
      peakVerseNumber: 1,
      averagePerVerse: 0
    };
  }

  const isBaseline = !profile || profile.id === 'preset_baseline_28';
  const normTarget = isBaseline
    ? (targetLetter === 'ALL' ? 'ALL' : (normalizeArabicChar(targetLetter) || targetLetter))
    : targetLetter;

  let totalOccurrences = 0;
  let versesWithLetter = 0;
  let maxOccurrenceInSingleVerse = -1;
  let peakVerseNumber = 1;

  const rawItems: VerseLetterDensityItem[] = ayahs.map((ayah) => {
    const rawText = ayah.textUthmani || ayah.textSimple || '';
    const words = rawText.trim().split(/\s+/).filter(Boolean);

    let totalLetters = 0;
    let matchCount = 0;

    if (isBaseline) {
      for (const ch of rawText) {
        const norm = normalizeArabicChar(ch);
        if (norm) {
          totalLetters++;
          if (normTarget === 'ALL' || norm === normTarget) {
            matchCount++;
          }
        }
      }
    } else {
      const analysis = analyzeTextWithStandard(rawText, profile);
      totalLetters = analysis.totalUnits;
      if (normTarget === 'ALL') {
        matchCount = analysis.totalUnits;
      } else {
        const targetCat = profile.categories.find(c => c.symbol === normTarget || c.id === normTarget);
        const targetCatId = targetCat ? targetCat.id : normTarget;
        matchCount = analysis.units.filter(u => u.unitChar === normTarget || u.categoryId === targetCatId).length;
      }
    }

    if (matchCount > 0) {
      versesWithLetter++;
    }
    if (matchCount > maxOccurrenceInSingleVerse) {
      maxOccurrenceInSingleVerse = matchCount;
      peakVerseNumber = ayah.numberInSurah;
    }
    totalOccurrences += matchCount;

    const densityPercentage = totalLetters > 0 
      ? Number(((matchCount / totalLetters) * 100).toFixed(1)) 
      : 0;

    const snippet = words.slice(0, 7).join(' ') + (words.length > 7 ? '...' : '');

    return {
      verseNumber: ayah.numberInSurah,
      letterCount: matchCount,
      totalLettersInVerse: totalLetters,
      wordCount: words.length,
      densityPercentage,
      textSnippet: snippet,
      textUthmani: ayah.textUthmani,
      isPeak: false
    };
  });

  // Mark peak items
  rawItems.forEach(item => {
    if (item.letterCount === maxOccurrenceInSingleVerse && maxOccurrenceInSingleVerse > 0) {
      item.isPeak = true;
    }
  });

  // Sort items
  const sortedItems = [...rawItems];
  if (sortBy === 'frequency-desc') {
    sortedItems.sort((a, b) => b.letterCount - a.letterCount || a.verseNumber - b.verseNumber);
  } else if (sortBy === 'frequency-asc') {
    sortedItems.sort((a, b) => a.letterCount - b.letterCount || a.verseNumber - b.verseNumber);
  } else {
    sortedItems.sort((a, b) => a.verseNumber - b.verseNumber);
  }

  const versesWithoutLetter = ayahs.length - versesWithLetter;
  const averagePerVerse = Number((totalOccurrences / Math.max(1, ayahs.length)).toFixed(2));

  return {
    letter: targetLetter,
    letterLabel: targetLetter === 'ALL' ? 'كافة الحروف (الكثافة العامة)' : `حرف «${targetLetter}»`,
    items: sortedItems,
    totalOccurrences,
    versesWithLetter,
    versesWithoutLetter,
    maxOccurrenceInSingleVerse,
    peakVerseNumber,
    averagePerVerse
  };
}
