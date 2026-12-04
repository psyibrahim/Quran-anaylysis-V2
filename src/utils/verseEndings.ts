import { QuranSurahCorpus, QuranAyah } from '../types';
import { ARABIC_LETTER_NAMES } from './arabic';

export type VerseEndingLevel = 'rawiy' | 'phonetic';

export interface ClassifiedVerseEnding {
  /** Level 2: Exact phonetic ending rime pattern (النهاية الصوتية الدقيقة) */
  pattern: string;
  /** Level 1: Phonetic final Rawiy letter at pause (حرف الروي الصوتي الأخير) */
  rhymeLetter: string;
  rhymeLetterName: string;
  isUnclassified: boolean;
  unclassifiedReason?: string;
  lastWord: string;
  rawLastWord: string;
  normalizedLastWord: string;
  harakah: string;
  isMuqattaah?: boolean;
}

export interface VerseEndingItem extends ClassifiedVerseEnding {
  verseNumber: number;
}

export interface ExactEndingFrequency {
  ending: string;
  count: number;
  percentage: number;
  exactPercentage: number;
  color: string;
  rawiy?: string;
  isUnclassified?: boolean;
  unclassifiedReason?: string;
}

export interface RhymeFrequency {
  letter: string;
  letterName: string;
  count: number;
  percentage: number;
  exactPercentage: number;
  color: string;
  phoneticPatternsCount: number;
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
  /** Exact mathematical percentage sum (100% when totalVerses > 0) */
  percentagesSum: number;
  /** Sum of 1-decimal rounded row percentages (may differ by ±0.1–0.3% from 100%) */
  roundedPercentagesSum: number;
  dominantEnding: string;
  dominantEndingPercentage: number;
  dominantLetter: string;
  dominantLetterName: string;
  dominantPercentage: number;
  uniformityScore: number; // Level 2 uniformity (0..100)
  rawiyUniformityScore: number; // Level 1 uniformity (0..100)
  rawiyPercentagesSum: number;
  rawiyRoundedPercentagesSum: number;
  rhymeType: 'monorhyme' | 'birhyme' | 'multirhyme';
  rhymeTypeLabel: string;
  rawiyRhymeType: 'monorhyme' | 'birhyme' | 'multirhyme';
  rawiyRhymeTypeLabel: string;
  exactEndings: ExactEndingFrequency[];
  letterFrequencies: RhymeFrequency[];
  shiftPoints: RhymeShiftPoint[];
  rawiyShiftPoints: RhymeShiftPoint[];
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
  rhymeLetter: string;
  harakah: string;
}

export interface CorpusEndingCategory {
  pattern: string;
  rawiy: string;
  count: number;
  percentage: number;
  exactPercentage: number;
  surahsCount: number;
  color: string;
  isUnclassified: boolean;
  unclassifiedReason?: string;
  sampleOccurrences: CorpusEndingOccurrence[];
}

export interface CorpusRawiyCategory {
  letter: string;
  letterName: string;
  count: number;
  percentage: number;
  exactPercentage: number;
  surahsCount: number;
  color: string;
  phoneticPatterns: { pattern: string; count: number }[];
  isUnclassified: boolean;
  unclassifiedReason?: string;
  sampleOccurrences: CorpusEndingOccurrence[];
}

export interface CorpusVerseEndingsAnalysis {
  totalVerses: number;
  totalClassified: number;
  totalUnclassified: number;
  /** Exact mathematical sum (100% when totalVerses > 0) */
  percentagesSum: number;
  /** Sum of displayed 2-decimal rounded values */
  roundedPercentagesSum: number;
  totalCategories: number;
  categories: CorpusEndingCategory[];
  /** Level 1 Rawiy corpus breakdown */
  rawiyPercentagesSum: number;
  rawiyRoundedPercentagesSum: number;
  totalRawiyCategories: number;
  rawiyCategories: CorpusRawiyCategory[];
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
  'د': '#236B67',
  'ر': '#3F6B5A',
  'ه': '#A07E4D',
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
  'ف': '#8C6B37',
  'ء': '#53605E',
  'غير مصنف': '#7A4A3A',
};

const PATTERN_PALETTE = [
  '#1A5C5C', '#2B7470', '#B8935F', '#3F6B5A', '#8C6B37',
  '#236B67', '#A07E4D', '#206561', '#2E5D53', '#5E7570',
];

const MUQATTAAT_PHONETIC: Record<string, { rawiy: string; ending: string }> = {
  'الم': { rawiy: 'م', ending: 'ـِيم' },
  'طسم': { rawiy: 'م', ending: 'ـِيم' },
  'حم': { rawiy: 'م', ending: 'ـِيم' },
  'يس': { rawiy: 'ن', ending: 'ـِين' },
  'طس': { rawiy: 'ن', ending: 'ـِين' },
  'طه': { rawiy: 'ا', ending: 'ـَا' },
  'الر': { rawiy: 'ا', ending: 'ـَا' },
  'المر': { rawiy: 'ا', ending: 'ـَا' },
  'المص': { rawiy: 'د', ending: 'ـَاد' },
  'كهيعص': { rawiy: 'د', ending: 'ـَاد' },
  'عسق': { rawiy: 'ف', ending: 'ـَاف' },
  'ص': { rawiy: 'د', ending: 'ـَاد' },
  'ق': { rawiy: 'ف', ending: 'ـَاف' },
  'ن': { rawiy: 'ن', ending: 'ـُون' },
};

const HAMZA_CHARS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ', 'آ']);

export function getPatternColor(pattern: string): string {
  if (pattern === 'غير مصنف') return RHYME_COLORS['غير مصنف'];
  if (RHYME_COLORS[pattern]) return RHYME_COLORS[pattern];
  const bare = pattern.replace(/^[ـ\s]+/, '').replace(/[\u064B-\u0652]/g, '');
  const lastChar = bare.slice(-1);
  if (RHYME_COLORS[lastChar]) return RHYME_COLORS[lastChar];
  let hash = 0;
  for (let i = 0; i < pattern.length; i++) {
    hash = (hash * 31 + pattern.charCodeAt(i)) >>> 0;
  }
  return PATTERN_PALETTE[hash % PATTERN_PALETTE.length];
}

export function getLetterColor(letter: string): string {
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

interface PhonologicalUnit {
  ch: string;
  shaddah: boolean;
  fatha: boolean;
  damma: boolean;
  kasra: boolean;
  sukun: boolean;
  tanweenFath: boolean;
}

function parsePhonologicalUnits(rawLastWord: string): {
  units: PhonologicalUnit[];
  plainBare: string;
  hasFinalTanweenFath: boolean;
  isMuqattaah: boolean;
} {
  const strippedForMuq = rawLastWord
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»\u06D6-\u06ED\u0610-\u061A\u0640\uFEFF\u200B-\u200F]/g, '')
    .replace(/\u0671/g, 'ا');
  const bareNoShort = strippedForMuq.replace(/[\u064B-\u065F\u0670]/g, '');
  const hasShortOrTanween = /[\u064B-\u0650\u0652\u0656\u0657\u065E\u0670]/.test(strippedForMuq);

  if (!hasShortOrTanween && MUQATTAAT_PHONETIC[bareNoShort]) {
    return {
      units: [],
      plainBare: bareNoShort,
      hasFinalTanweenFath: false,
      isMuqattaah: true
    };
  }

  let s = rawLastWord
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»\u06D6-\u06DC\u06E9\u06E0\u06DF\u06E1\u06E3\u06E4\u06E7\u06E8\u06EA-\u06EC\u0610-\u061A\u0640\uFEFF\u200B-\u200F]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/\u06D2/g, 'ي')
    // Strip Wasl-only trailing Silah / Ya'at al-Zawa'id at verse-end pause (الوقف على رأس الآية)
    .replace(/[\u06E5\u06E6][\u0653]*$/g, '')
    // Internal small waw/yaa represent real madd prolongation letters (e.g. يَسْتَوُۥنَ، ٱلْغَاوُۥنَ)
    .replace(/\u06E5/g, 'و')
    .replace(/\u06E6/g, 'ي')
    // Combining hamza marks -> hamza consonant
    .replace(/[\u0654\u0655]/g, 'ء');

  // Require explicit tanween fath (\u064B / \u0657) or fatha+iqlab meem; never match bare ى
  const hasFinalTanweenFath =
    /[\u064B\u0657][\u06E2\u06ED\u0653]*[ا\u0670ى]?$|[ا\u0670ى][\u064B\u0657][\u06E2\u06ED]*$|\u064E[\u06E2\u06ED][ا\u0670ى]?$/.test(s);

  s = s.replace(/[\u06E2\u06ED\u0653]/g, '');

  // Handle superscript dagger alif (\u0670):
  // - ى + dagger alif stays Alif Maqsurah ى
  // - final ي + dagger alif becomes ى
  // - internal dagger alif becomes long Alif ا (e.g. صَٰر -> صار، تَسْتَفْتِيَٰنِ -> تستفتيان)
  s = s
    .replace(/ى[\u064B-\u065F]*\u0670/g, 'ى')
    .replace(/ي[\u064B-\u065F]*\u0670$/g, 'ى')
    .replace(/\u0670/g, 'ا');

  const units: PhonologicalUnit[] = [];
  for (const ch of s) {
    if (/[\u0621-\u064A]/.test(ch)) {
      units.push({
        ch,
        shaddah: false,
        fatha: false,
        damma: false,
        kasra: false,
        sukun: false,
        tanweenFath: false
      });
    } else if (units.length > 0) {
      const u = units[units.length - 1];
      if (ch === '\u0651') u.shaddah = true;
      else if (ch === '\u064E') u.fatha = true;
      else if (ch === '\u064F') u.damma = true;
      else if (ch === '\u0650') u.kasra = true;
      else if (ch === '\u0652') u.sukun = true;
      else if (ch === '\u064B' || ch === '\u0657') u.tanweenFath = true;
    }
  }

  if (units.length >= 2) {
    const last = units[units.length - 1];
    const pen = units[units.length - 2];
    // Warsh orthographic fatha + dotted yaa at end (اَ۬لَاعْلَي) -> Alif Maqsurah ى
    if (last.ch === 'ي' && !last.shaddah && !last.fatha && !last.damma && !last.kasra && pen.fatha) {
      last.ch = 'ى';
    }
    // Hafs kasra / vocalized dotless yaa (صَدْرِى، ٱلسَّامِرِىُّ، فَنَسِىَ) -> dotted ي
    if (last.ch === 'ى' && (pen.kasra || last.shaddah || last.fatha || last.damma)) {
      last.ch = 'ي';
    }
  }

  return {
    units,
    plainBare: units.map(u => u.ch).join(''),
    hasFinalTanweenFath,
    isMuqattaah: false
  };
}

function normalizeConsonantForRime(ch: string): string {
  return HAMZA_CHARS.has(ch) ? 'ء' : ch;
}

/**
 * Classifies a Quranic verse ending into two independent, complementary levels:
 * - Level 1 (`rhymeLetter` / Rawiy): final phonetic sound/letter at pause (الوقف)
 * - Level 2 (`pattern`): exact phonetic rime structure (short vowels, madd, leen, tanween, shaddah, hamza, haa sakt, taa marbutah)
 */
export function classifyVerseEnding(rawText: string): ClassifiedVerseEnding {
  const words = extractGenuineQuranWords(rawText);
  if (words.length === 0) {
    return {
      pattern: 'غير مصنف',
      rhymeLetter: 'غير مصنف',
      rhymeLetterName: 'غير مصنف',
      isUnclassified: true,
      unclassifiedReason: 'لا توجد كلمة عربية صالحة في نهاية الآية',
      lastWord: '',
      rawLastWord: '',
      normalizedLastWord: '',
      harakah: 'سكون'
    };
  }

  const rawLastWord = words[words.length - 1];
  const cleanMarksTail = rawLastWord
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»\u06D6-\u06DC\u06E9]/g, '')
    .trim();

  const harakah = detectHarakah(cleanMarksTail);
  const displayLastWord = rawLastWord.replace(/[^\u0621-\u065F\u0670\u0671\u06D2]/g, '');
  const parsed = parsePhonologicalUnits(rawLastWord);

  if (parsed.isMuqattaah) {
    const muq = MUQATTAAT_PHONETIC[parsed.plainBare];
    return {
      pattern: muq.ending,
      rhymeLetter: muq.rawiy,
      rhymeLetterName: ARABIC_LETTER_NAMES[muq.rawiy] || muq.rawiy,
      isUnclassified: false,
      lastWord: displayLastWord || parsed.plainBare,
      rawLastWord,
      normalizedLastWord: parsed.plainBare,
      harakah,
      isMuqattaah: true
    };
  }

  const units = parsed.units;
  if (units.length === 0) {
    return {
      pattern: 'غير مصنف',
      rhymeLetter: 'غير مصنف',
      rhymeLetterName: 'غير مصنف',
      isUnclassified: true,
      unclassifiedReason: 'تعذر استخلاص أحرف أساسية صالحة من آخر كلمة',
      lastWord: displayLastWord || rawLastWord,
      rawLastWord,
      normalizedLastWord: '',
      harakah
    };
  }

  const last = units[units.length - 1];
  const pen = units.length >= 2 ? units[units.length - 2] : null;
  const prePen = units.length >= 3 ? units[units.length - 3] : null;

  let pattern: string;
  let rhymeLetter: string;

  if (last.ch === 'ة') {
    // Taa Marbutah stops phonetically as quiescent Haa (هْ) while keeping independent Level 2 identity
    pattern = 'ـَة';
    rhymeLetter = 'ه';
  } else if (parsed.hasFinalTanweenFath) {
    // Tanween Fath stops phonetically on Alif al-Iwad (-ā) -> Level 1 Rawiy = ا
    rhymeLetter = 'ا';
    if (last.ch === 'ى') {
      pattern = 'ـًى';
    } else if (last.ch === 'ا' && pen) {
      const c = normalizeConsonantForRime(pen.ch);
      const sh = pen.shaddah ? '\u0651' : '';
      pattern = `ـ${c}${sh}ًا`;
    } else if (HAMZA_CHARS.has(last.ch)) {
      pattern = 'ـءًا';
    } else {
      pattern = `ـ${normalizeConsonantForRime(last.ch)}ًا`;
    }
  } else if (last.ch === 'ى') {
    rhymeLetter = 'ا';
    pattern = 'ـَى';
  } else if (last.ch === 'ا') {
    if (pen && pen.ch === 'و' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra && !pen.sukun) {
      // Silent Alif Fariqah after plural Waw -> phonetic final sound at pause is و (-ū)
      rhymeLetter = 'و';
      pattern = 'ـُوا';
    } else if (pen && pen.ch === 'ه') {
      rhymeLetter = 'ا';
      pattern = 'ـهَا';
    } else if (pen) {
      rhymeLetter = 'ا';
      const c = normalizeConsonantForRime(pen.ch);
      const sh = pen.shaddah ? '\u0651' : '';
      pattern = `ـ${c}${sh}َا`;
    } else {
      rhymeLetter = 'ا';
      pattern = 'ـَا';
    }
  } else if (last.ch === 'ي') {
    rhymeLetter = 'ي';
    if (last.shaddah) {
      pattern = 'ـِيّ';
    } else {
      pattern = 'ـِي';
    }
  } else if (last.ch === 'ه') {
    rhymeLetter = 'ه';
    // Implicit long Alif in Lafz al-Jalalah (لِّلَّهِ / ٱللَّهِ / لِّلهِ) -> ـَاه at pause
    if (parsed.plainBare === 'لله' || parsed.plainBare.endsWith('الله')) {
      pattern = 'ـَاه';
    } else if (pen && pen.ch === 'ي' && pen.fatha && !last.damma && !last.kasra) {
      pattern = 'ـيَهْ';
    } else if (pen && pen.ch === 'و' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
      if (!pen.sukun && prePen?.damma) pattern = 'ـُوه';
      else if (pen.sukun || prePen?.fatha) pattern = 'ـَوْه';
      else pattern = 'ـوه';
    } else if (pen && pen.ch === 'ي' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
      if (!pen.sukun && prePen?.kasra) pattern = 'ـِيه';
      else if (pen.sukun || prePen?.fatha) pattern = 'ـَيْه';
      else pattern = 'ـيه';
    } else if (pen && pen.ch === 'ا') {
      pattern = 'ـَاه';
    } else {
      const v = pen?.kasra ? '\u0650' : pen?.damma ? '\u064F' : pen?.fatha ? '\u064E' : '';
      pattern = `ـ${v}ه`;
    }
  } else if (last.ch === 'م' && pen && (pen.ch === 'ه' || pen.ch === 'ك')) {
    rhymeLetter = 'م';
    if (pen.ch === 'ه') {
      pattern = `ـه${pen.kasra ? '\u0650' : '\u064F'}مْ`;
    } else {
      pattern = 'ـكُمْ';
    }
  } else {
    const coda = normalizeConsonantForRime(last.ch);
    const sh = last.shaddah ? '\u0651' : '';
    rhymeLetter = coda;

    if (pen && pen.ch === 'ا') {
      pattern = `ـَا${coda}${sh}`;
    } else if (pen && pen.ch === 'و' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
      const isLeen = (pen.sukun || !!prePen?.fatha) && !prePen?.damma;
      const isMadd = !pen.sukun && !!prePen?.damma;
      pattern = isLeen ? `ـَوْ${coda}${sh}` : isMadd ? `ـُو${coda}${sh}` : `ـو${coda}${sh}`;
    } else if (pen && pen.ch === 'ي' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
      const isLeen = (pen.sukun || !!prePen?.fatha) && !prePen?.kasra;
      const isMadd = !pen.sukun && !!prePen?.kasra;
      pattern = isLeen ? `ـَيْ${coda}${sh}` : isMadd ? `ـِي${coda}${sh}` : `ـي${coda}${sh}`;
    } else if (pen?.sukun) {
      const preV = prePen?.kasra ? '\u0650' : prePen?.damma ? '\u064F' : prePen?.fatha ? '\u064E' : '';
      pattern = preV ? `ـ${preV}ـ\u0652${coda}${sh}` : `ـْ${coda}${sh}`;
    } else {
      const pv = pen?.kasra ? '\u0650' : pen?.damma ? '\u064F' : pen?.fatha ? '\u064E' : '';
      pattern = `ـ${pv}${coda}${sh}`;
    }
  }

  return {
    pattern,
    rhymeLetter,
    rhymeLetterName: ARABIC_LETTER_NAMES[rhymeLetter] || rhymeLetter,
    isUnclassified: false,
    lastWord: displayLastWord || parsed.plainBare,
    rawLastWord,
    normalizedLastWord: parsed.plainBare,
    harakah
  };
}

/** Level 1 helper: returns only the Rawiy letter classification */
export function classifyRawiy(rawText: string): { letter: string; letterName: string; isUnclassified: boolean } {
  const c = classifyVerseEnding(rawText);
  return {
    letter: c.rhymeLetter,
    letterName: c.rhymeLetterName,
    isUnclassified: c.isUnclassified
  };
}

/** Level 2 helper: returns only the exact phonetic ending pattern */
export function classifyPhoneticEnding(rawText: string): string {
  return classifyVerseEnding(rawText).pattern;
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
  const endingCounts: Record<string, { count: number; rawiy: string; isUnclassified: boolean; reason?: string }> = {};
  const letterCounts: Record<string, { count: number; patterns: Set<string> }> = {};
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
        rawiy: classified.rhymeLetter,
        isUnclassified: classified.isUnclassified,
        reason: classified.unclassifiedReason
      };
    }
    endingCounts[classified.pattern].count++;

    if (!letterCounts[classified.rhymeLetter]) {
      letterCounts[classified.rhymeLetter] = { count: 0, patterns: new Set<string>() };
    }
    letterCounts[classified.rhymeLetter].count++;
    letterCounts[classified.rhymeLetter].patterns.add(classified.pattern);
  });

  const exactEndings: ExactEndingFrequency[] = Object.entries(endingCounts)
    .map(([ending, info]) => {
      const exactPct = totalVerses > 0 ? (info.count / totalVerses) * 100 : 0;
      return {
        ending,
        rawiy: info.rawiy,
        count: info.count,
        exactPercentage: exactPct,
        percentage: Number(exactPct.toFixed(1)),
        color: getPatternColor(ending),
        isUnclassified: info.isUnclassified || undefined,
        unclassifiedReason: info.reason
      };
    })
    .sort((a, b) => b.count - a.count || a.ending.localeCompare(b.ending, 'ar'));

  const percentagesSum = totalVerses > 0
    ? Number(exactEndings.reduce((sum, item) => sum + item.exactPercentage, 0).toFixed(4))
    : 0;
  const roundedPercentagesSum = Number(
    exactEndings.reduce((sum, item) => sum + item.percentage, 0).toFixed(1)
  );

  const letterFrequencies: RhymeFrequency[] = Object.entries(letterCounts)
    .map(([letter, info]) => {
      const exactPct = totalVerses > 0 ? (info.count / totalVerses) * 100 : 0;
      return {
        letter,
        letterName: ARABIC_LETTER_NAMES[letter] || letter,
        count: info.count,
        exactPercentage: exactPct,
        percentage: Number(exactPct.toFixed(1)),
        color: getLetterColor(letter),
        phoneticPatternsCount: info.patterns.size
      };
    })
    .sort((a, b) => b.count - a.count || a.letter.localeCompare(b.letter, 'ar'));

  const rawiyPercentagesSum = totalVerses > 0
    ? Number(letterFrequencies.reduce((sum, item) => sum + item.exactPercentage, 0).toFixed(4))
    : 0;
  const rawiyRoundedPercentagesSum = Number(
    letterFrequencies.reduce((sum, item) => sum + item.percentage, 0).toFixed(1)
  );

  const dominantEndingItem = exactEndings[0] || { ending: '-', percentage: 0 };
  const dominantLetterItem = letterFrequencies[0] || { letter: '-', letterName: '-', percentage: 0 };

  let sumP2 = 0;
  exactEndings.forEach(ef => {
    const p = ef.count / (totalVerses || 1);
    sumP2 += p * p;
  });
  const uniformityScore = Math.min(100, Math.round(sumP2 * 100));

  let sumRawiyP2 = 0;
  letterFrequencies.forEach(lf => {
    const p = lf.count / (totalVerses || 1);
    sumRawiyP2 += p * p;
  });
  const rawiyUniformityScore = Math.min(100, Math.round(sumRawiyP2 * 100));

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

  let rawiyRhymeType: 'monorhyme' | 'birhyme' | 'multirhyme' = 'multirhyme';
  let rawiyRhymeTypeLabel = 'متعددة حروف الروي';
  if (dominantLetterItem.percentage >= 85) {
    rawiyRhymeType = 'monorhyme';
    rawiyRhymeTypeLabel = `أحادية الروي (${dominantLetterItem.letter})`;
  } else if (
    letterFrequencies.length >= 2 &&
    letterFrequencies[0].percentage + letterFrequencies[1].percentage >= 80
  ) {
    rawiyRhymeType = 'birhyme';
    rawiyRhymeTypeLabel = `ثنائية الروي (${letterFrequencies[0].letter} و ${letterFrequencies[1].letter})`;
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

  const rawiyShiftPoints: RhymeShiftPoint[] = [];
  let runRawiy = verseEndings[0]?.rhymeLetter || '';
  let runRawiyEnding = verseEndings[0]?.pattern || '';
  let runRawiyCount = 0;

  verseEndings.forEach(ve => {
    if (ve.rhymeLetter === runRawiy) {
      runRawiyCount++;
    } else {
      if (runRawiyCount >= 3) {
        rawiyShiftPoints.push({
          verseNumber: ve.verseNumber,
          fromEnding: runRawiyEnding,
          toEnding: ve.pattern,
          fromLetter: runRawiy,
          toLetter: ve.rhymeLetter
        });
      }
      runRawiy = ve.rhymeLetter;
      runRawiyEnding = ve.pattern;
      runRawiyCount = 1;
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
    roundedPercentagesSum,
    dominantEnding: dominantEndingItem.ending,
    dominantEndingPercentage: dominantEndingItem.percentage,
    dominantLetter: dominantLetterItem.letter,
    dominantLetterName: dominantLetterItem.letterName,
    dominantPercentage: dominantLetterItem.percentage,
    uniformityScore,
    rawiyUniformityScore,
    rawiyPercentagesSum,
    rawiyRoundedPercentagesSum,
    rhymeType,
    rhymeTypeLabel,
    rawiyRhymeType,
    rawiyRhymeTypeLabel,
    exactEndings,
    letterFrequencies,
    shiftPoints,
    rawiyShiftPoints,
    verseEndings
  };
}

/**
 * Full-Mushaf Two-Level Aggregator (Level 1 Rawiy + Level 2 Phonetic Endings).
 * Guarantees 100% verse conservation, unrounded mathematical sum = 100%, and zero threshold hiding.
 */
export function analyzeCorpusVerseEndings(corpus: QuranSurahCorpus[]): CorpusVerseEndingsAnalysis {
  let totalVerses = 0;
  let totalClassified = 0;
  let totalUnclassified = 0;

  const patternMap = new Map<
    string,
    {
      rawiy: string;
      count: number;
      surahs: Set<number>;
      isUnclassified: boolean;
      reason?: string;
      occurrences: CorpusEndingOccurrence[];
    }
  >();

  const rawiyMap = new Map<
    string,
    {
      letterName: string;
      count: number;
      surahs: Set<number>;
      phoneticCounts: Map<string, number>;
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

      const occurrence: CorpusEndingOccurrence = {
        surahNumber: surah.number,
        surahName: surah.name,
        verseNumber,
        ayah,
        lastWord: classified.lastWord,
        rawLastWord: classified.rawLastWord,
        rhymeEnding: classified.pattern,
        rhymeLetter: classified.rhymeLetter,
        harakah: classified.harakah
      };

      // Level 2 aggregation
      let patEntry = patternMap.get(classified.pattern);
      if (!patEntry) {
        patEntry = {
          rawiy: classified.rhymeLetter,
          count: 0,
          surahs: new Set<number>(),
          isUnclassified: classified.isUnclassified,
          reason: classified.unclassifiedReason,
          occurrences: []
        };
        patternMap.set(classified.pattern, patEntry);
      }
      patEntry.count++;
      patEntry.surahs.add(surah.number);
      patEntry.occurrences.push(occurrence);

      // Level 1 Rawiy aggregation
      let rawiyEntry = rawiyMap.get(classified.rhymeLetter);
      if (!rawiyEntry) {
        rawiyEntry = {
          letterName: classified.rhymeLetterName,
          count: 0,
          surahs: new Set<number>(),
          phoneticCounts: new Map<string, number>(),
          isUnclassified: classified.isUnclassified,
          reason: classified.unclassifiedReason,
          occurrences: []
        };
        rawiyMap.set(classified.rhymeLetter, rawiyEntry);
      }
      rawiyEntry.count++;
      rawiyEntry.surahs.add(surah.number);
      rawiyEntry.phoneticCounts.set(
        classified.pattern,
        (rawiyEntry.phoneticCounts.get(classified.pattern) || 0) + 1
      );
      rawiyEntry.occurrences.push(occurrence);
    }
  }

  const categories: CorpusEndingCategory[] = Array.from(patternMap.entries())
    .map(([pattern, info]) => {
      const exactPct = totalVerses > 0 ? (info.count / totalVerses) * 100 : 0;
      return {
        pattern,
        rawiy: info.rawiy,
        count: info.count,
        exactPercentage: exactPct,
        percentage: Number(exactPct.toFixed(2)),
        surahsCount: info.surahs.size,
        color: getPatternColor(pattern),
        isUnclassified: info.isUnclassified,
        unclassifiedReason: info.reason,
        sampleOccurrences: info.occurrences
      };
    })
    .sort((a, b) => b.count - a.count || a.pattern.localeCompare(b.pattern, 'ar'));

  const rawiyCategories: CorpusRawiyCategory[] = Array.from(rawiyMap.entries())
    .map(([letter, info]) => {
      const exactPct = totalVerses > 0 ? (info.count / totalVerses) * 100 : 0;
      const phoneticPatterns = Array.from(info.phoneticCounts.entries())
        .map(([pattern, count]) => ({ pattern, count }))
        .sort((a, b) => b.count - a.count || a.pattern.localeCompare(b.pattern, 'ar'));
      return {
        letter,
        letterName: info.letterName,
        count: info.count,
        exactPercentage: exactPct,
        percentage: Number(exactPct.toFixed(2)),
        surahsCount: info.surahs.size,
        color: getLetterColor(letter),
        phoneticPatterns,
        isUnclassified: info.isUnclassified,
        unclassifiedReason: info.reason,
        sampleOccurrences: info.occurrences
      };
    })
    .sort((a, b) => b.count - a.count || a.letter.localeCompare(b.letter, 'ar'));

  const percentagesSum = totalVerses > 0
    ? Number(categories.reduce((sum, c) => sum + c.exactPercentage, 0).toFixed(4))
    : 0;
  const roundedPercentagesSum = Number(
    categories.reduce((sum, c) => sum + c.percentage, 0).toFixed(2)
  );

  const rawiyPercentagesSum = totalVerses > 0
    ? Number(rawiyCategories.reduce((sum, c) => sum + c.exactPercentage, 0).toFixed(4))
    : 0;
  const rawiyRoundedPercentagesSum = Number(
    rawiyCategories.reduce((sum, c) => sum + c.percentage, 0).toFixed(2)
  );

  return {
    totalVerses,
    totalClassified,
    totalUnclassified,
    percentagesSum,
    roundedPercentagesSum,
    totalCategories: categories.length,
    categories,
    rawiyPercentagesSum,
    rawiyRoundedPercentagesSum,
    totalRawiyCategories: rawiyCategories.length,
    rawiyCategories,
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
  ruleBadge?: string;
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

  // criteria.type === 'letter' (Level 1 Rawiy)
  const rawLetter = criteria.value.replace(/[\u0640\s]/g, '').trim();
  const targetLetter = rawLetter === 'غيرمصنف' ? 'غير مصنف' : rawLetter.slice(-1);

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
