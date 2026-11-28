import { QuranAyah } from '../types';
import { ARABIC_LETTERS } from './arabic';
import {
  StatisticalStandardProfile,
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  getTerminalCategories,
  resolveTerminalCategory,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnits
} from './statisticalStandardsEngine';

export interface VerseLetterDensityItem {
  verseNumber: number;
  letterCount: number;
  totalLettersInVerse: number;
  wordCount: number;
  analyticalUnitCount: number;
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

// Legacy single-char helper retained for backwards compatibility with MuqattaatVerseHeatmap
export function normalizeArabicChar(char: string): string | null {
  if (!char) return null;
  const stripped = char.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8\u0640\uFEFF]/g, '');
  if (!stripped) return null;

  if (stripped === 'ئ') return 'ي';
  if (stripped === 'ؤ') return 'و';

  if (['ا', 'أ', 'إ', 'آ', 'ٱ', 'ء', 'ى', 'ٲ', 'ٳ'].includes(stripped)) {
    if (stripped === 'ى') return 'ي';
    if (stripped === 'ء') return 'ا';
    return 'ا';
  }
  if (stripped === 'ة') return 'ت';
  if (['ے', 'ۦ', '\u06E6', '\u06E7', '\u06CE', '\u06CD'].includes(stripped)) return 'ي';
  if (['ۥ', '\u06E5'].includes(stripped)) return 'و';
  if (ARABIC_LETTERS.includes(stripped)) return stripped;
  return null;
}

function resolveTargetCategory(
  targetLetter: string,
  profile: StatisticalStandardProfile
): { categoryId: string | null; symbol: string } {
  const terminalCats = getTerminalCategories(profile);
  const directTerminal = terminalCats.find(
    c => c.symbol === targetLetter || c.id === targetLetter
  );
  if (directTerminal) {
    return { categoryId: directTerminal.id, symbol: directTerminal.symbol };
  }

  const resolution = resolveTerminalCategory(targetLetter, profile);
  if (!resolution.terminalCategoryId) {
    return { categoryId: null, symbol: targetLetter };
  }
  return {
    categoryId: resolution.terminalCategoryId,
    symbol: resolution.terminalCategory?.symbol || targetLetter
  };
}

export function analyzeVerseLetterDistribution(
  ayahs: QuranAyah[],
  targetLetter: string = 'ALL', // 'ALL' or a specific letter/category symbol/id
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

  const effectiveProfile = profile || BASELINE_STANDARD_PROFILE;
  const resolvedTarget = targetLetter === 'ALL'
    ? null
    : resolveTargetCategory(targetLetter, effectiveProfile);

  let totalOccurrences = 0;
  let versesWithLetter = 0;
  let maxOccurrenceInSingleVerse = -1;
  let peakVerseNumber = 1;

  const rawItems: VerseLetterDensityItem[] = ayahs.map((ayah) => {
    const rawText = ayah.textUthmani || ayah.textSimple || '';
    const originalWords = tokenizeOriginalQuranWords(rawText);
    const analyticalUnits = tokenizeStatisticalUnits(rawText, effectiveProfile);

    // Single source of truth: always execute full standards engine (no profile.id bypass)
    const analysis = analyzeTextWithStandard(rawText, effectiveProfile);
    const totalLetters = analysis.totalUnits;

    let matchCount = 0;
    if (targetLetter === 'ALL') {
      matchCount = totalLetters;
    } else if (resolvedTarget && resolvedTarget.categoryId) {
      matchCount = analysis.categoryCounts[resolvedTarget.categoryId] ??
        analysis.units.filter(
          u => u.categoryId === resolvedTarget.categoryId || u.unitChar === resolvedTarget.symbol
        ).length;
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

    const snippet = originalWords.slice(0, 7).join(' ') + (originalWords.length > 7 ? '...' : '');

    return {
      verseNumber: ayah.numberInSurah,
      letterCount: matchCount,
      totalLettersInVerse: totalLetters,
      wordCount: originalWords.length,
      analyticalUnitCount: analyticalUnits.length,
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
