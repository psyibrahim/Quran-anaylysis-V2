import { QuranSurahCorpus, QuranAyah } from '../types';
import { ARABIC_LETTER_NAMES } from './arabic';

export interface ClassifiedVerseEnding {
  pattern: string;
  isUnclassified: boolean;
  unclassifiedReason?: string;
  lastWord: string;
  rawLastWord: string;
  normalizedLastWord: string;
  rhymeLetter: string;
  rhymeLetterName: string;
  harakah: string;
}

export interface VerseEndingItem extends ClassifiedVerseEnding {
  verseNumber: number;
}

export interface ExactEndingFrequency {
  ending: string;
  count: number;
  percentage: number;
  color: string;
  isUnclassified?: boolean;
  unclassifiedReason?: string;
}

export interface RhymeFrequency {
  letter: string;
  letterName: string;
  count: number;
  percentage: number;
  color: string;
}

export interface RhymeShiftPoint {
  verseNumber: number;
  fromEnding: string;
  toEnding: string;
  fromLetter: string;
  toLetter: string;
}

export interface SurahVerseEndingsAnalysis {
  surahNumber: number;
  surahName: string;
  totalVerses: number;
  totalClassified: number;
  totalUnclassified: number;
  unclassifiedAyahs: { verseNumber: number; rawText: string; reason: string }[];
  percentagesSum: number;
  dominantEnding: string;
  dominantEndingPercentage: number;
  dominantLetter: string;
  dominantLetterName: string;
  dominantPercentage: number;
  uniformityScore: number; // 0 to 100
  rhymeType: 'monorhyme' | 'birhyme' | 'multirhyme';
  rhymeTypeLabel: string;
  exactEndings: ExactEndingFrequency[];
  letterFrequencies: RhymeFrequency[];
  shiftPoints: RhymeShiftPoint[];
  verseEndings: VerseEndingItem[];
}

export interface CorpusEndingOccurrence {
  surahNumber: number;
  surahName: string;
  verseNumber: number;
  ayah: QuranAyah;
  lastWord: string;
  rawLastWord: string;
  rhymeEnding: string;
  harakah: string;
}

export interface CorpusEndingCategory {
  pattern: string;
  count: number;
  percentage: number;
  surahsCount: number;
  color: string;
  isUnclassified: boolean;
  unclassifiedReason?: string;
  sampleOccurrences: CorpusEndingOccurrence[];
}

export interface CorpusVerseEndingsAnalysis {
  totalVerses: number;
  totalClassified: number;
  totalUnclassified: number;
  percentagesSum: number;
  totalCategories: number;
  categories: CorpusEndingCategory[];
  unclassifiedOccurrences: {
    surahNumber: number;
    surahName: string;
    verseNumber: number;
    rawText: string;
    reason: string;
  }[];
}

// Colors aligned with Manuscript Visual Identity
const RHYME_COLORS: Record<string, string> = {
  'ن': '#1A5C5C',
  'م': '#2B7470',
  'ا': '#B8935F',
  'ى': '#C5A16A',
  'ها': '#8C6B37',
  'د': '#236B67',
  'ر': '#3F6B5A',
  'ه': '#A07E4D',
  'ة': '#997744',
  'ب': '#206561',
  'ق': '#134747',
  'ج': '#3A4A47',
  'ط': '#2E5D53',
  'ك': '#286B63',
  'ل': '#5E7570',
  'و': '#B8935F',
  'ي': '#1A5C5C',
  'ت': '#7A4A3A',
  'س': '#2B7470',
  'ص': '#8C6B37',
  'ع': '#3F6B5A',
  'غير مصنف': '#7A4A3A',
};

const PATTERN_PALETTE = [
  '#1A5C5C', '#2B7470', '#B8935F', '#3F6B5A', '#8C6B37',
  '#236B67', '#A07E4D', '#206561', '#2E5D53', '#5E7570',
];

export function getPatternColor(pattern: string): string {
  if (pattern === 'غير مصنف') return RHYME_COLORS['غير مصنف'];
  if (RHYME_COLORS[pattern]) return RHYME_COLORS[pattern];
  const bare = pattern.replace(/^[ـ\s]+/, '').replace(/\s*\(لين\)$/, '').replace(/[\u064B\u0652]/g, '');
  const lastChar = bare.slice(-1);
  if (RHYME_COLORS[lastChar]) return RHYME_COLORS[lastChar];
  let hash = 0;
  for (let i = 0; i < pattern.length; i++) {
    hash = (hash * 31 + pattern.charCodeAt(i)) >>> 0;
  }
  return PATTERN_PALETTE[hash % PATTERN_PALETTE.length];
}

function getLetterColor(letter: string): string {
  return RHYME_COLORS[letter] || '#53605E';
}

/**
 * Extracts genuine Arabic word tokens from raw Quranic text,
 * excluding standalone waqf signs, verse digits, and ornamental markers.
 */
export function extractGenuineQuranWords(rawText: string): string[] {
  if (!rawText) return [];
  const cleaned = rawText
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»]/g, ' ')
    .trim();

  return cleaned
    .split(/\s+/)
    .filter(w => /[\u0621-\u064A\u0671\u0670\u06D2]/.test(w));
}

/**
 * Standard plain Arabic cleaner for general orthographic normalization.
 */
export function cleanPlainArabic(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
    .replace(/ے/g, 'ي')
    .replace(/ۥ/g, '')
    .replace(/ۦ/g, '')
    .replace(/\u0640/g, '')
    .replace(/[^\u0621-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectHarakah(cleanMarksTail: string): string {
  const endSlice = cleanMarksTail.slice(-5);
  if (/[\u064B\u0657]/.test(endSlice) || /\u064E[\u06E2\u06ED]/.test(endSlice)) {
    return 'تنوين فتح';
  }
  if (/[\u064C\u065E]/.test(endSlice) || /\u064F[\u06E2\u06ED]/.test(endSlice)) {
    return 'تنوين ضم';
  }
  if (/[\u064D\u0656]/.test(endSlice) || /\u0650[\u06E2\u06ED]/.test(endSlice)) {
    return 'تنوين كسر';
  }
  for (let i = cleanMarksTail.length - 1; i >= Math.max(0, cleanMarksTail.length - 4); i--) {
    const ch = cleanMarksTail[i];
    if (ch === '\u064E') return 'فتحة';
    if (ch === '\u064F') return 'ضمة';
    if (ch === '\u0650') return 'كسرة';
    if (ch === '\u0652') return 'سكون';
  }
  return 'سكون';
}

/**
 * Classifies a Quranic verse ending into its independent structural pattern
 * directly from the raw Uthmani/Madani ayah text without merging distinct patterns.
 */
export function classifyVerseEnding(rawText: string): ClassifiedVerseEnding {
  const words = extractGenuineQuranWords(rawText);
  if (words.length === 0) {
    return {
      pattern: 'غير مصنف',
      isUnclassified: true,
      unclassifiedReason: 'لا توجد كلمة عربية صالحة في نهاية الآية',
      lastWord: '',
      rawLastWord: '',
      normalizedLastWord: '',
      rhymeLetter: 'غير مصنف',
      rhymeLetterName: 'غير مصنف',
      harakah: 'سكون'
    };
  }

  const rawLastWord = words[words.length - 1];
  const cleanMarksTail = rawLastWord
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»\u06D6-\u06DC\u06E9]/g, '')
    .trim();

  const harakah = detectHarakah(cleanMarksTail);
  const tail5 = cleanMarksTail.slice(-5);
  const tail8 = cleanMarksTail.slice(-8);

  const hasTanweenFath =
    /[\u064B\u0657]/.test(tail5) || /\u064E[\u06E2\u06ED]/.test(tail5);

  const endsWithYaaAfterFatha =
    /\u064Eي[\u064B-\u065F\u0670\u06D6-\u06ED]*$/.test(cleanMarksTail);

  const isLeenCandidate =
    /\u064E[يو]\u0652?[\u0621-\u064A][\u064B-\u065F\u06D6-\u06ED]*$/.test(tail8);

  // Preserve hamzas, superscript alif (\u0670), and Warsh/Hafs dotless yaa behavior
  let wNoMarks = rawLastWord
    .replace(/[\uFEFF\u200B-\u200F\u0640]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/\u06D2/g, 'ي')
    .replace(/[\u0654\u0655]/g, 'ء')
    .replace(/ى[\u064B-\u065F]*\u0670/g, 'ى')
    .replace(/ي[\u064B-\u065F]*\u0670/g, 'ى')
    .replace(/\u0670/g, 'ا')
    .replace(/(\u0650[\u0651\u0653]*)ى/g, '$1ي');

  if (endsWithYaaAfterFatha) {
    wNoMarks = wNoMarks.replace(/ي(?=[\u064B-\u065F\u06D6-\u06ED]*$)/, 'ى');
  }

  wNoMarks = wNoMarks
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A]/g, '')
    .replace(/[^\u0621-\u064A]/g, '');

  const displayLastWord = rawLastWord.replace(/[^\u0621-\u065F\u0670\u0671\u06D2]/g, '');

  if (!wNoMarks) {
    return {
      pattern: 'غير مصنف',
      isUnclassified: true,
      unclassifiedReason: 'تعذر استخلاص أحرف أساسية صالحة من آخر كلمة',
      lastWord: displayLastWord || rawLastWord,
      rawLastWord,
      normalizedLastWord: '',
      rhymeLetter: 'غير مصنف',
      rhymeLetterName: 'غير مصنف',
      harakah
    };
  }

  const len = wNoMarks.length;
  const last1 = wNoMarks.slice(-1);
  const last2 = len >= 2 ? wNoMarks.slice(-2) : last1;
  const pen = len >= 2 ? wNoMarks[len - 2] : '';

  const isHaaSakt =
    wNoMarks.endsWith('يه') &&
    /ي[\u0651\u0653]*\u064E[\u064B-\u065F\u0670\u06D6-\u06ED]*ه[^\u064F\u0650]*$/.test(cleanMarksTail);

  let pattern: string;

  if (last1 === 'ا') {
    if (hasTanweenFath) {
      pattern = pen ? `ـ${pen}ًا` : 'ـا';
    } else if (last2 === 'وا') {
      pattern = 'ـوا';
    } else {
      pattern = `ـ${last2}`;
    }
  } else if (last1 === 'ى') {
    pattern = hasTanweenFath ? 'ـًى' : 'ـى';
  } else if (last1 === 'ي') {
    pattern = 'ـي';
  } else if (last1 === 'ة') {
    pattern = 'ـة';
  } else if (last1 === 'ه') {
    pattern = isHaaSakt ? 'ـيَهْ' : 'ـه';
  } else if (pen === 'ا' || pen === 'و' || pen === 'ي') {
    pattern = isLeenCandidate ? `ـ${last2} (لين)` : `ـ${last2}`;
  } else if (last2 === 'هم') {
    pattern = 'ـهم';
  } else if (last2 === 'كم') {
    pattern = 'ـكم';
  } else {
    pattern = `ـ${last1}`;
  }

  // Secondary consonant letter view (keeps letter breakdown consistent)
  let rhymeLetter = last1;
  if (pattern === 'ـيَهْ') {
    rhymeLetter = 'ه';
  } else if (pattern === 'ـها') {
    rhymeLetter = 'ها';
  } else if (pattern === 'ـوا') {
    rhymeLetter = 'و';
  } else if (last1 === 'ا' && hasTanweenFath && pen) {
    rhymeLetter = pen;
  } else if (rhymeLetter === 'أ' || rhymeLetter === 'إ' || rhymeLetter === 'آ' || rhymeLetter === 'ٱ') {
    rhymeLetter = 'ا';
  }

  return {
    pattern,
    isUnclassified: false,
    lastWord: displayLastWord || wNoMarks,
    rawLastWord,
    normalizedLastWord: wNoMarks,
    rhymeLetter,
    rhymeLetterName: ARABIC_LETTER_NAMES[rhymeLetter] || rhymeLetter,
    harakah
  };
}

export function classifyExactEnding(rawText: string): string {
  return classifyVerseEnding(rawText).pattern;
}

export function extractVerseEnding(rawText: string): string {
  return classifyVerseEnding(rawText).pattern;
}

export function extractLastWordAndRhyme(text: string): {
  lastWord: string;
  rawLastWord: string;
  rhymeLetter: string;
  harakah: string;
} {
  const c = classifyVerseEnding(text);
  return {
    lastWord: c.lastWord,
    rawLastWord: c.rawLastWord,
    rhymeLetter: c.rhymeLetter,
    harakah: c.harakah
  };
}

export function normalizeIndependentPattern(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed === 'غير مصنف') return 'غير مصنف';
  return trimmed.startsWith('ـ') ? trimmed : `ـ${trimmed}`;
}

export function analyzeSurahVerseEndings(surahCorpus: QuranSurahCorpus): SurahVerseEndingsAnalysis {
  const ayahs = surahCorpus.ayahs || [];
  const totalVerses = ayahs.length;

  const verseEndings: VerseEndingItem[] = [];
  const endingCounts: Record<string, { count: number; isUnclassified: boolean; reason?: string }> = {};
  const letterCounts: Record<string, number> = {};
  const unclassifiedAyahs: { verseNumber: number; rawText: string; reason: string }[] = [];

  let totalClassified = 0;
  let totalUnclassified = 0;

  ayahs.forEach((ayah, idx) => {
    const text = ayah.textUthmani || ayah.textSimple || '';
    const verseNumber = ayah.numberInSurah || idx + 1;
    const classified = classifyVerseEnding(text);

    verseEndings.push({
      verseNumber,
      ...classified
    });

    if (classified.isUnclassified) {
      totalUnclassified++;
      unclassifiedAyahs.push({
        verseNumber,
        rawText: text,
        reason: classified.unclassifiedReason || 'غير مصنف'
      });
    } else {
      totalClassified++;
    }

    if (!endingCounts[classified.pattern]) {
      endingCounts[classified.pattern] = {
        count: 0,
        isUnclassified: classified.isUnclassified,
        reason: classified.unclassifiedReason
      };
    }
    endingCounts[classified.pattern].count++;

    letterCounts[classified.rhymeLetter] = (letterCounts[classified.rhymeLetter] || 0) + 1;
  });

  const exactEndings: ExactEndingFrequency[] = Object.entries(endingCounts)
    .map(([ending, info]) => ({
      ending,
      count: info.count,
      percentage: totalVerses > 0 ? Number(((info.count / totalVerses) * 100).toFixed(1)) : 0,
      color: getPatternColor(ending),
      isUnclassified: info.isUnclassified || undefined,
      unclassifiedReason: info.reason
    }))
    .sort((a, b) => b.count - a.count || a.ending.localeCompare(b.ending, 'ar'));

  const percentagesSum = Number(
    exactEndings.reduce((sum, item) => sum + item.percentage, 0).toFixed(1)
  );

  const letterFrequencies: RhymeFrequency[] = Object.entries(letterCounts)
    .map(([letter, count]) => ({
      letter,
      letterName: ARABIC_LETTER_NAMES[letter] || letter,
      count,
      percentage: totalVerses > 0 ? Number(((count / totalVerses) * 100).toFixed(1)) : 0,
      color: getLetterColor(letter)
    }))
    .sort((a, b) => b.count - a.count || a.letter.localeCompare(b.letter, 'ar'));

  const dominantEndingItem = exactEndings[0] || { ending: '-', percentage: 0 };
  const dominantLetterItem = letterFrequencies[0] || { letter: '-', letterName: '-', percentage: 0 };

  let sumP2 = 0;
  exactEndings.forEach(ef => {
    const p = ef.count / (totalVerses || 1);
    sumP2 += p * p;
  });
  const uniformityScore = Math.min(100, Math.round(sumP2 * 100));

  let rhymeType: 'monorhyme' | 'birhyme' | 'multirhyme' = 'multirhyme';
  let rhymeTypeLabel = 'فواصل متعددة الأنماط';

  if (dominantEndingItem.percentage >= 85) {
    rhymeType = 'monorhyme';
    rhymeTypeLabel = `أحادية الفاصلة (${dominantEndingItem.ending})`;
  } else if (
    exactEndings.length >= 2 &&
    exactEndings[0].percentage + exactEndings[1].percentage >= 80
  ) {
    rhymeType = 'birhyme';
    rhymeTypeLabel = `ثنائية الفاصلة (${exactEndings[0].ending} و ${exactEndings[1].ending})`;
  }

  const shiftPoints: RhymeShiftPoint[] = [];
  let currentRunEnding = verseEndings[0]?.pattern || '';
  let currentRunLetter = verseEndings[0]?.rhymeLetter || '';
  let currentRunCount = 0;

  verseEndings.forEach(ve => {
    if (ve.pattern === currentRunEnding) {
      currentRunCount++;
    } else {
      if (currentRunCount >= 3) {
        shiftPoints.push({
          verseNumber: ve.verseNumber,
          fromEnding: currentRunEnding,
          toEnding: ve.pattern,
          fromLetter: currentRunLetter,
          toLetter: ve.rhymeLetter
        });
      }
      currentRunEnding = ve.pattern;
      currentRunLetter = ve.rhymeLetter;
      currentRunCount = 1;
    }
  });

  return {
    surahNumber: surahCorpus.number,
    surahName: surahCorpus.name,
    totalVerses,
    totalClassified,
    totalUnclassified,
    unclassifiedAyahs,
    percentagesSum,
    dominantEnding: dominantEndingItem.ending,
    dominantEndingPercentage: dominantEndingItem.percentage,
    dominantLetter: dominantLetterItem.letter,
    dominantLetterName: dominantLetterItem.letterName,
    dominantPercentage: dominantLetterItem.percentage,
    uniformityScore,
    rhymeType,
    rhymeTypeLabel,
    exactEndings,
    letterFrequencies,
    shiftPoints,
    verseEndings
  };
}

/**
 * Full-Mushaf independent endings aggregator.
 * Guarantees conservation of verses and zero minimum threshold hiding rare patterns.
 */
export function analyzeCorpusVerseEndings(corpus: QuranSurahCorpus[]): CorpusVerseEndingsAnalysis {
  let totalVerses = 0;
  let totalClassified = 0;
  let totalUnclassified = 0;

  const map = new Map<
    string,
    {
      count: number;
      surahs: Set<number>;
      isUnclassified: boolean;
      reason?: string;
      occurrences: CorpusEndingOccurrence[];
    }
  >();

  const unclassifiedOccurrences: {
    surahNumber: number;
    surahName: string;
    verseNumber: number;
    rawText: string;
    reason: string;
  }[] = [];

  for (const surah of corpus) {
    for (let idx = 0; idx < (surah.ayahs?.length || 0); idx++) {
      const ayah = surah.ayahs[idx];
      totalVerses++;
      const text = ayah.textUthmani || ayah.textSimple || '';
      const classified = classifyVerseEnding(text);
      const verseNumber = ayah.numberInSurah || idx + 1;

      if (classified.isUnclassified) {
        totalUnclassified++;
        unclassifiedOccurrences.push({
          surahNumber: surah.number,
          surahName: surah.name,
          verseNumber,
          rawText: text,
          reason: classified.unclassifiedReason || 'غير مصنف'
        });
      } else {
        totalClassified++;
      }

      let entry = map.get(classified.pattern);
      if (!entry) {
        entry = {
          count: 0,
          surahs: new Set<number>(),
          isUnclassified: classified.isUnclassified,
          reason: classified.unclassifiedReason,
          occurrences: []
        };
        map.set(classified.pattern, entry);
      }

      entry.count++;
      entry.surahs.add(surah.number);
      entry.occurrences.push({
        surahNumber: surah.number,
        surahName: surah.name,
        verseNumber,
        ayah,
        lastWord: classified.lastWord,
        rawLastWord: classified.rawLastWord,
        rhymeEnding: classified.pattern,
        harakah: classified.harakah
      });
    }
  }

  const categories: CorpusEndingCategory[] = Array.from(map.entries())
    .map(([pattern, info]) => ({
      pattern,
      count: info.count,
      percentage: totalVerses > 0 ? Number(((info.count / totalVerses) * 100).toFixed(2)) : 0,
      surahsCount: info.surahs.size,
      color: getPatternColor(pattern),
      isUnclassified: info.isUnclassified,
      unclassifiedReason: info.reason,
      sampleOccurrences: info.occurrences
    }))
    .sort((a, b) => b.count - a.count || a.pattern.localeCompare(b.pattern, 'ar'));

  const percentagesSum = Number(
    categories.reduce((sum, c) => sum + c.percentage, 0).toFixed(2)
  );

  return {
    totalVerses,
    totalClassified,
    totalUnclassified,
    percentagesSum,
    totalCategories: categories.length,
    categories,
    unclassifiedOccurrences
  };
}

export interface MatchedRhymeAyah {
  ayah: QuranAyah;
  lastWord: string;
  rawLastWord: string;
  rhymeEnding: string;
  rhymeLetter?: string;
  rhymeLetterName?: string;
  harakah?: string;
  surahNumber?: number;
  surahName?: string;
}

export interface RhymeFilterCriteria {
  type: 'pattern' | 'ending' | 'letter';
  value: string;
  subValue?: string;
}

export function getMatchingAyahsForRhyme(
  ayahs: QuranAyah[],
  criteria: RhymeFilterCriteria
): {
  matchedAyahs: MatchedRhymeAyah[];
  subVariants: { label: string; count: number }[];
  totalInSurah: number;
} {
  const totalInSurah = ayahs.length;
  const allAnalyzed: MatchedRhymeAyah[] = ayahs.map(a => {
    const text = a.textUthmani || a.textSimple || '';
    const c = classifyVerseEnding(text);
    return {
      ayah: a,
      lastWord: c.lastWord,
      rawLastWord: c.rawLastWord,
      rhymeEnding: c.pattern,
      rhymeLetter: c.rhymeLetter,
      rhymeLetterName: c.rhymeLetterName,
      harakah: c.harakah
    };
  });

  if (criteria.type === 'pattern' || criteria.type === 'ending') {
    const target = normalizeIndependentPattern(criteria.value);
    const matched = allAnalyzed.filter(item => item.rhymeEnding === target);
    return {
      matchedAyahs: matched,
      subVariants: [],
      totalInSurah
    };
  }

  // criteria.type === 'letter'
  const rawLetter = criteria.value.replace(/[\u0640\s]/g, '').trim();
  const targetLetter = rawLetter === 'غيرمصنف'
    ? 'غير مصنف'
    : (rawLetter === 'ها' || rawLetter.endsWith('ها'))
      ? 'ها'
      : rawLetter.slice(-1);

  const letterMatches = allAnalyzed.filter(item => item.rhymeLetter === targetLetter);

  const endingCounts: Record<string, number> = {};
  letterMatches.forEach(item => {
    endingCounts[item.rhymeEnding] = (endingCounts[item.rhymeEnding] || 0) + 1;
  });

  let subVariants: { label: string; count: number }[] = [];
  const activeEndings = Object.entries(endingCounts).filter(([_, count]) => count > 0);
  if (activeEndings.length > 1) {
    subVariants = [
      { label: 'الكل', count: letterMatches.length },
      ...activeEndings
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
        .map(([ending, count]) => ({ label: ending, count }))
    ];
  }

  const filtered = letterMatches.filter(item => {
    if (!criteria.subValue || criteria.subValue === 'الكل') return true;
    return item.rhymeEnding === normalizeIndependentPattern(criteria.subValue);
  });

  return {
    matchedAyahs: filtered,
    subVariants,
    totalInSurah
  };
}
