import { QuranAyah, QuranSurahCorpus } from '../types';
import { ARABIC_LETTER_NAMES } from './arabic';
import {
  AttachedPronounInfo,
  BUILT_IN_LEVEL1_PRESETS,
  DEFAULT_LEVEL1_CONFIG,
  EffectiveLevel1Rules,
  EffectiveMaddLeenMode,
  Level1CategoryFrequency,
  Level1ClassifiedItem,
  Level1CorpusAnalysis,
  Level1CorpusOccurrence,
  Level1CriteriaComparison,
  Level1ShiftPoint,
  Level1StandardConfig,
  Level1StandardProfile,
  Level1StandardsStorage,
  Level1SurahAnalysis,
  OrthographicLetterUnit,
  VerseEndingFeatures
} from '../types/verseEndingsStandards';
import {
  classifyVerseEnding,
  extractGenuineQuranWords,
  getLetterColor,
  getPatternColor
} from './verseEndings';
import {
  getSharedSearchEngine,
  loadActiveMushafRasmRules,
  loadActiveOrthographicRules,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  SearchMode,
} from '../search';

const LEVEL1_STORAGE_KEY = 'surah_fingerprint_verse_endings_level1_v1';
const STORAGE_VERSION = 1;

const HAMZA_CHARS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ', 'آ']);
const COLLAPSED_MADD_SIGN = '\u0653';
const MADD_COLLAPSED_RULE_BADGE = 'مد مدمج';

const MUQATTAAT_SPOKEN: Record<string, { word: string; rawiy: string; prevWithRawiy: string }> = {
  'الم': { word: 'ميم', rawiy: 'م', prevWithRawiy: 'ـِيم' },
  'طسم': { word: 'ميم', rawiy: 'م', prevWithRawiy: 'ـِيم' },
  'حم': { word: 'ميم', rawiy: 'م', prevWithRawiy: 'ـِيم' },
  'يس': { word: 'سين', rawiy: 'ن', prevWithRawiy: 'ـِين' },
  'طس': { word: 'سين', rawiy: 'ن', prevWithRawiy: 'ـِين' },
  'طه': { word: 'ها', rawiy: 'ا', prevWithRawiy: 'ـَا' },
  'الر': { word: 'را', rawiy: 'ا', prevWithRawiy: 'ـَا' },
  'المر': { word: 'را', rawiy: 'ا', prevWithRawiy: 'ـَا' },
  'المص': { word: 'صاد', rawiy: 'د', prevWithRawiy: 'ـَاد' },
  'كهيعص': { word: 'صاد', rawiy: 'د', prevWithRawiy: 'ـَاد' },
  'عسق': { word: 'قاف', rawiy: 'ف', prevWithRawiy: 'ـَاف' },
  'ص': { word: 'صاد', rawiy: 'د', prevWithRawiy: 'ـَاد' },
  'ق': { word: 'قاف', rawiy: 'ف', prevWithRawiy: 'ـَاف' },
  'ن': { word: 'نون', rawiy: 'ن', prevWithRawiy: 'ـُون' }
};

const LAFZ_AL_JALALAH_PROTECTED = new Set(['الله', 'لله', 'بالله', 'تالله', 'والله', 'فالله', 'اله', 'الهه']);

// WeakMap cache per exact ayah reference for instant zero-reparse switching
const ayahFeaturesWeakCache = new WeakMap<QuranAyah, VerseEndingFeatures>();
const textFeaturesCache = new Map<string, VerseEndingFeatures>();

export function cloneLevel1Config(config: Level1StandardConfig): Level1StandardConfig {
  return {
    groupingCriterion: config.groupingCriterion,
    diacritics: { ...config.diacritics },
    normalization: { ...config.normalization },
    granularity: config.granularity,
    customParams: { ...config.customParams }
  };
}

export function getLevel1ConfigHash(config: Level1StandardConfig): string {
  const canonical = JSON.stringify({
    g: config.groupingCriterion,
    gr: config.granularity,
    d: [
      config.diacritics.ignoreDiacritics ? 1 : 0,
      config.diacritics.preserveShortVowels ? 1 : 0,
      config.diacritics.preserveMadd ? 1 : 0,
      config.diacritics.preserveSukun ? 1 : 0,
      config.diacritics.preserveShaddah ? 1 : 0,
      config.diacritics.preserveTanween ? 1 : 0
    ].join(''),
    n: [
      config.normalization.unifyTaaMarbutah ? 1 : 0,
      config.normalization.unifyAlifMaqsurah ? 1 : 0,
      config.normalization.normalizeTanweenFathAlif ? 1 : 0,
      config.normalization.stripAttachedPronouns ? 1 : 0,
      config.normalization.collapseMaddAndLeen ? 1 : 0,
      config.normalization.flattenShaddah ? 1 : 0
    ].join(''),
    c: config.groupingCriterion === 'custom'
      ? `${config.customParams.basis}-${config.customParams.charCount}-${config.customParams.includePrevSegment ? 1 : 0}-${config.customParams.includeFinalHarakah ? 1 : 0}`
      : 'std'
  });
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `l1-${hash.toString(16)}`;
}

export function configsEqual(a: Level1StandardConfig, b: Level1StandardConfig): boolean {
  return getLevel1ConfigHash(a) === getLevel1ConfigHash(b);
}

/**
 * Explicit precedence contract resolving any potential tension between diacritics,
 * structural normalizations, and custom parameters in deterministic order.
 */
export function resolveEffectiveLevel1Rules(config: Level1StandardConfig): EffectiveLevel1Rules {
  const { diacritics, normalization, groupingCriterion, customParams } = config;
  const conflicts: string[] = [];

  // 1. Final surface vowel mark (on last unit):
  //    customParams.includeFinalHarakah (in 'custom') or !ignoreDiacritics
  const forcedCustomFinal = groupingCriterion === 'custom' && customParams.includeFinalHarakah;
  const includeFinalHarakah = forcedCustomFinal || !diacritics.ignoreDiacritics;
  if (forcedCustomFinal && diacritics.ignoreDiacritics) {
    conflicts.push('المعيار المخصص يفرض ضم الحركة الأخيرة رغم تفعيل تجاهل التشكيل السطحي.');
  }

  // 2. Internal/pre-final short vowels: strictly governed by preserveShortVowels (independent of ignoreDiacritics)
  const includeInternalShortVowels = diacritics.preserveShortVowels;

  // 3. Shaddah: structural flattenShaddah overrides preserveShaddah
  const effectiveShaddah = diacritics.preserveShaddah && !normalization.flattenShaddah;
  if (diacritics.preserveShaddah && normalization.flattenShaddah) {
    conflicts.push('تخفيف الحروف المشددة (Cّ ← C) يُبطل أثر خيار تمييز المشدد.');
  }

  // 4. Tanween: normalizeTanweenFathAlif overrides preserveTanween on Fath Tanween (ـًا ← ا) ONLY;
  //    Damm (ـٌ) and Kasr (ـٍ) remain governed independently by preserveTanween.
  const effectiveTanweenDammKasr = diacritics.preserveTanween;
  const preserveTanweenFathMarker = !normalization.normalizeTanweenFathAlif;
  if (diacritics.preserveTanween && normalization.normalizeTanweenFathAlif) {
    conflicts.push('تطبيع تنوين الفتح (ـًا ← ا) يوحّد ـًا مع الألف مع بقاء تمييز ـٌ و ـٍ.');
  }

  // 5. Four-quadrant Madd & Leen resolution
  let maddLeenMode: EffectiveMaddLeenMode;
  if (diacritics.preserveMadd && !normalization.collapseMaddAndLeen) {
    maddLeenMode = 'full_distinct';
  } else if (diacritics.preserveMadd && normalization.collapseMaddAndLeen) {
    maddLeenMode = 'leen_merged_to_madd';
  } else if (!diacritics.preserveMadd && !normalization.collapseMaddAndLeen) {
    maddLeenMode = 'madd_unmarked_leen_distinct';
  } else {
    maddLeenMode = 'all_collapsed';
  }

  // 6. Sukun preservation: independent of ignoreDiacritics
  const effectiveSukun = diacritics.preserveSukun;

  return {
    includeFinalHarakah,
    includeInternalShortVowels,
    effectiveShaddah,
    effectiveTanweenDammKasr,
    preserveTanweenFathMarker,
    maddLeenMode,
    effectiveSukun,
    conflicts
  };
}

function detectAttachedPronoun(
  units: OrthographicLetterUnit[],
  endsWithTanweenFath: boolean,
  rawLastWord: string
): AttachedPronounInfo | null {
  if (units.length < 3) return null;
  // Arabic attached pronouns are indeclinable and never carry tanween
  if (endsWithTanweenFath) return null;
  const last = units[units.length - 1];
  if (last.tanweenFath || last.tanweenDamm || last.tanweenKasr) return null;

  const bare = units.map(u => u.ch).join('');
  if (LAFZ_AL_JALALAH_PROTECTED.has(bare)) return null;

  const hasDefiniteArticle = (() => {
    const startsAt = (i: number): boolean => {
      if (units.length <= i + 2) return false;
      const uAlif = units[i];
      const uLam = units[i + 1];
      const uNext = units[i + 2];
      return (
        uAlif.ch === 'ا' &&
        uLam.ch === 'ل' &&
        !uAlif.fatha &&
        !uAlif.damma &&
        Boolean(uNext.shaddah || (!uAlif.kasra && uLam.sukun))
      );
    };
    if (startsAt(0)) return true;
    const first = units[0];
    if (
      (first.ch === 'و' || first.ch === 'ف' || first.ch === 'ب' || first.ch === 'ك') &&
      startsAt(1)
    ) {
      return true;
    }
    return false;
  })();

  const pen = units[units.length - 2];
  const prePen = units.length >= 3 ? units[units.length - 3] : null;
  const prePrePen = units.length >= 4 ? units[units.length - 4] : null;

  // Check multi-letter pronouns longest-first with morphological/diacritic guards
  const multiCandidates = ['همو', 'كما', 'هما', 'هم', 'كم', 'هن', 'كن', 'ها', 'نا', 'ني'] as const;
  for (const suffix of multiCandidates) {
    if (!bare.endsWith(suffix) || units.length - suffix.length < 2) continue;

    if (suffix === 'همو') {
      if (!prePen || (!prePen.damma && !prePen.kasra)) continue;
    } else if (suffix === 'كما') {
      if (!prePen || !prePen.damma) continue;
    } else if (suffix === 'هما') {
      if (!prePen || (!prePen.damma && !prePen.kasra)) continue;
    } else if (suffix === 'هم') {
      if (!pen.damma && !pen.kasra) continue;
    } else if (suffix === 'كم') {
      if (!pen.damma) continue;
    } else if (suffix === 'هن') {
      // Rejects كَٱلْعِهْنِ (70:9) where ه is sakin and ن is non-geminated
      if ((!pen.damma && !pen.kasra) || !last.shaddah) continue;
    } else if (suffix === 'كن') {
      if (!pen.damma || !last.shaddah) continue;
    } else if (suffix === 'ها') {
      // Genuine ـهَا always has fatha on ه (rejects tanween / non-pronoun ه)
      if (!pen.fatha) continue;
    } else if (suffix === 'نا') {
      // Structural non-pronoun guards (no hardcoded suffix blacklists like endsWith('ينا'|'ونا')):
      // - Hafs pausal silent Alif marker (\u06DF) on ٱلظُّنُونَا۠ (33:10)
      // - Definite article الـ (mutually exclusive with attached possessive -نا, e.g. Warsh اِ۬لظُّنُونَاۖ)
      if (rawLastWord.includes('\u06DF') || hasDefiniteArticle) continue;
      if (!pen.fatha || !prePen) continue;
      const preIsConsonantalOrShort =
        prePen.sukun || prePen.fatha || prePen.damma || prePen.kasra || prePen.shaddah;
      const preIsValidMaddOrLeen =
        (prePen.ch === 'ا' &&
          (!prePrePen ||
            prePrePen.fatha ||
            prePrePen.shaddah ||
            prePrePen.daggerAlif ||
            rawLastWord.includes('\u06EA'))) ||
        (prePen.ch === 'ي' &&
          (prePen.sukun || Boolean(prePrePen?.fatha) || Boolean(prePrePen?.kasra))) ||
        (prePen.ch === 'و' &&
          (prePen.sukun || Boolean(prePrePen?.fatha) || Boolean(prePrePen?.damma)));
      if (!preIsConsonantalOrShort && !preIsValidMaddOrLeen) continue;
      // If ن carries shaddah (e.g. بَيَّنَّا), first ن belongs to the stem
      if (pen.shaddah) {
        return {
          suffix: 'ـنا',
          bareSuffix: 'نا',
          stemUnitsCount: units.length - 1
        };
      }
    } else if (suffix === 'ني') {
      // Genuine object -ني attaches to verbs after fatha (rejects nouns like لِسَانِے and عَيْنِيَ)
      if (units.length < 5 || !pen.kasra || !prePen?.fatha || last.fatha || last.damma || last.kasra) {
        continue;
      }
    }

    return {
      suffix: `ـ${suffix}`,
      bareSuffix: suffix,
      stemUnitsCount: units.length - suffix.length
    };
  }

  // 1-letter suffix ـكَ (2nd-person object/possessive): conservative guard (len >= 4, fatha on ك, non-radical)
  const KAF_RADICAL_BLACKLIST = new Set([
    'أفك', 'افك', 'أهلك', 'اهلك', 'تبارك', 'أدرك', 'ادرك', 'أشرك', 'اشرك',
    'فلك', 'ملك', 'سلك', 'ترك', 'هلك', 'حلك', 'ضحك', 'مسك', 'سبك', 'شبك', 'فتك'
  ]);
  if (
    last.ch === 'ك' &&
    units.length >= 4 &&
    last.fatha &&
    !last.shaddah &&
    pen.fatha &&
    !KAF_RADICAL_BLACKLIST.has(bare)
  ) {
    return {
      suffix: 'ـك',
      bareSuffix: 'ك',
      stemUnitsCount: units.length - 1
    };
  }

  // 1-letter possessive suffix ـي / ـى (1st-person possessive -ī after kasra):
  // Conservative guard: len >= 4, kasra on penultimate consonant, unvowelled non-geminated final ي/ى
  // Rejects verbs (فَنَسِىَ), nisbah (ٱلسَّامِرِىُّ), plural/taraaqi (ٱلتَّرَاقِىَ), Alif Maqsurah (اَ۬لَاعْلَي), and مِّنِّے
  if (
    (last.ch === 'ي' || last.ch === 'ى') &&
    units.length >= 4 &&
    pen.kasra &&
    !pen.shaddah &&
    !last.shaddah &&
    !last.fatha &&
    !last.damma &&
    !last.kasra
  ) {
    return {
      suffix: 'ـي',
      bareSuffix: 'ي',
      stemUnitsCount: units.length - 1
    };
  }

  // Single-letter trailing attached pronoun (-هُ / -هِ):
  // Rejects Haa al-Sakt (كِتَٰبِيَهْ / مَالِيَهْ / هِيَهْ) and radical kasra after fatha (Warsh يَنتَهِ)
  if (
    last.ch === 'ه' &&
    units.length >= 3 &&
    (last.damma || last.kasra) &&
    !(last.kasra && pen.fatha)
  ) {
    return {
      suffix: 'ـه',
      bareSuffix: 'ه',
      stemUnitsCount: units.length - 1
    };
  }

  return null;
}

function parseOrthographicUnits(rawLastWord: string): {
  units: OrthographicLetterUnit[];
  endsWithTanweenFath: boolean;
  hasTrailingIwadAlif: boolean;
} {
  let s = rawLastWord
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»\u06D6-\u06DC\u06E9\u06E0\u06DF\u06E1\u06E3\u06E4\u06E7\u06E8\u06EA-\u06EC\u0610-\u061A\u0640\uFEFF\u200B-\u200F]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/\u06D2/g, 'ي')
    .replace(/[\u06E5\u06E6][\u0653]*$/g, '')
    .replace(/\u06E5/g, 'و')
    .replace(/\u06E6/g, 'ي')
    .replace(/[\u0654\u0655]/g, 'ء');

  const endsWithTanweenFath =
    /[\u064B\u0657][\u06E2\u06ED\u0653]*[ا\u0670ى]?$|[ا\u0670ى][\u064B\u0657][\u06E2\u06ED]*$|\u064E[\u06E2\u06ED][ا\u0670ى]?$/.test(s);

  s = s.replace(/[\u06E2\u06ED]/g, '');

  const units: OrthographicLetterUnit[] = [];
  for (const ch of s) {
    if (/[\u0621-\u064A]/.test(ch)) {
      units.push({
        ch,
        shaddah: false,
        fatha: false,
        damma: false,
        kasra: false,
        sukun: false,
        tanweenFath: false,
        tanweenDamm: false,
        tanweenKasr: false,
        daggerAlif: false,
        maddah: false
      });
    } else if (units.length > 0) {
      const u = units[units.length - 1];
      if (ch === '\u0651') u.shaddah = true;
      else if (ch === '\u064E') u.fatha = true;
      else if (ch === '\u064F') u.damma = true;
      else if (ch === '\u0650') u.kasra = true;
      else if (ch === '\u0652') u.sukun = true;
      else if (ch === '\u064B' || ch === '\u0657') u.tanweenFath = true;
      else if (ch === '\u064C' || ch === '\u065E') u.tanweenDamm = true;
      else if (ch === '\u064D' || ch === '\u0656') u.tanweenKasr = true;
      else if (ch === '\u0670') u.daggerAlif = true;
      else if (ch === '\u0653') u.maddah = true;
    }
  }

  const last = units[units.length - 1];
  const pen = units.length >= 2 ? units[units.length - 2] : null;
  const hasTrailingIwadAlif = Boolean(
    endsWithTanweenFath && last && (last.ch === 'ا' || last.ch === 'ى') && pen
  );

  return { units, endsWithTanweenFath, hasTrailingIwadAlif };
}

function inferSegmentFromPhonUnits(
  targetUnits: OrthographicLetterUnit[],
  endsWithTanweenFath = false,
  canonicalRawiy?: string
): {
  spokenCoda: string;
  prevSegmentKind:
    | 'none'
    | 'madd_alif'
    | 'madd_waw'
    | 'madd_yaa'
    | 'leen_waw'
    | 'leen_yaa'
    | 'unmarked_waw'
    | 'unmarked_yaa'
    | 'sukun_consonant'
    | 'short_vowel';
  prevVowelMark: 'fatha' | 'damma' | 'kasra' | 'sukun' | 'none';
  prevLetter: string;
  prevLetterShaddah: boolean;
  codaShaddah: boolean;
} {
  if (targetUnits.length === 0) {
    return {
      spokenCoda: 'غير مصنف',
      prevSegmentKind: 'none',
      prevVowelMark: 'none',
      prevLetter: '',
      prevLetterShaddah: false,
      codaShaddah: false
    };
  }

  // Normalize phonological script conventions without mutating orthographic units:
  // - Dotless Uthmani ى pronounced as Yaa (صَدْرِى / فَنَسِىَ / ٱلسَّامِرِىُّ)
  // - Warsh final ي pronounced as Alif Maqsurah (اَ۬لَاعْلَي)
  const phonUnits = targetUnits.map(u => ({ ...u }));
  const rawLast = phonUnits[phonUnits.length - 1];
  if (canonicalRawiy === 'ي' && rawLast.ch === 'ى') {
    rawLast.ch = 'ي';
  } else if (canonicalRawiy === 'ا' && rawLast.ch === 'ي') {
    rawLast.ch = 'ى';
  } else if (!canonicalRawiy && rawLast.daggerAlif) {
    // Stem extracted before attached pronoun with daggerAlif:
    // - Warsh unvocalized يٰ (e.g. تَقْو۪يٰهُمْۖ / بَنَيٰهَا) represents Alif Maqsurah ى
    // - Vocalized يَٰ (e.g. Hafs وَسُقْيَٰهَا -> سُقْيَا) is consonantal Yaa + fatha + Alif
    if (
      rawLast.ch === 'ي' &&
      !rawLast.fatha &&
      !rawLast.kasra &&
      !rawLast.damma &&
      !rawLast.shaddah
    ) {
      rawLast.ch = 'ى';
    } else if (rawLast.ch !== 'ا' && rawLast.ch !== 'ى') {
      rawLast.daggerAlif = false;
      phonUnits.push({
        ch: 'ا',
        shaddah: false,
        fatha: false,
        damma: false,
        kasra: false,
        sukun: false,
        tanweenFath: false,
        tanweenDamm: false,
        tanweenKasr: false,
        daggerAlif: false,
        maddah: false
      });
    }
  }

  const last = phonUnits[phonUnits.length - 1];
  const pen = phonUnits.length >= 2 ? phonUnits[phonUnits.length - 2] : null;
  const prePen = phonUnits.length >= 3 ? phonUnits[phonUnits.length - 3] : null;

  const alifFariqahPen = Boolean(
    !endsWithTanweenFath &&
      last.ch === 'ا' &&
      pen &&
      pen.ch === 'و' &&
      !pen.shaddah &&
      !pen.fatha &&
      !pen.damma &&
      !pen.kasra &&
      !pen.sukun
  );

  let spokenCoda = HAMZA_CHARS.has(last.ch) ? 'ء' : last.ch;
  if (last.ch === 'ة') spokenCoda = 'ه';
  else if (last.ch === 'ى') spokenCoda = 'ا';
  else if (alifFariqahPen) spokenCoda = 'و';

  let prevSegmentKind:
    | 'none'
    | 'madd_alif'
    | 'madd_waw'
    | 'madd_yaa'
    | 'leen_waw'
    | 'leen_yaa'
    | 'unmarked_waw'
    | 'unmarked_yaa'
    | 'sukun_consonant'
    | 'short_vowel' = 'short_vowel';
  let prevVowelMark: 'fatha' | 'damma' | 'kasra' | 'sukun' | 'none' = 'none';
  let prevLetter = pen ? (HAMZA_CHARS.has(pen.ch) ? 'ء' : pen.ch) : '';
  let prevLetterShaddah = Boolean(pen?.shaddah);
  const prePenLetter = prePen ? (HAMZA_CHARS.has(prePen.ch) ? 'ء' : prePen.ch) : '';
  const prePenShaddah = Boolean(prePen?.shaddah);

  if (!pen) {
    prevSegmentKind = 'none';
    prevLetterShaddah = false;
  } else if (alifFariqahPen) {
    // Silent Alif Fariqah after plural Waw (تَعُولُوا۟ -> ـُو)
    prevSegmentKind = 'madd_waw';
    prevVowelMark = 'damma';
    prevLetter = prePenLetter || 'و';
    prevLetterShaddah = prePen ? prePenShaddah : false;
  } else if (endsWithTanweenFath && (last.ch === 'ا' || last.ch === 'ى')) {
    // Tanween Fath + Iwad Alif (رَقِيبًۭا / ضَبْحًۭا / هُزُوًۭا / طُوًى)
    prevSegmentKind = 'short_vowel';
    prevVowelMark = 'fatha';
  } else if (last.ch === 'ا' || last.ch === 'ى') {
    // True final Madd Alif / Alif Maqsurah (ٱلْأَعْلَى / مَا / طه / شَتَّىٰ / جَلَّىٰ)
    prevSegmentKind = 'madd_alif';
    prevVowelMark = 'fatha';
  } else if (last.ch === 'ة') {
    // Taa Marbutah preceded by Alif/daggerAlif vs verified Madd vs unmarked glide vs short vowel
    if (pen.ch === 'ا' || pen.daggerAlif) {
      prevSegmentKind = 'madd_alif';
      prevVowelMark = 'fatha';
      if (pen.ch === 'ا') {
        prevLetter = prePenLetter;
        prevLetterShaddah = prePenShaddah;
      }
    } else if (pen.ch === 'و' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
      if (!pen.sukun && prePen?.damma) {
        prevSegmentKind = 'madd_waw';
        prevVowelMark = 'damma';
      } else if (pen.sukun || prePen?.fatha) {
        prevSegmentKind = 'leen_waw';
        prevVowelMark = 'fatha';
      } else {
        prevSegmentKind = 'unmarked_waw';
        prevVowelMark = 'none';
      }
      prevLetter = prePenLetter;
      prevLetterShaddah = prePenShaddah;
    } else if (pen.ch === 'ي' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
      if (!pen.sukun && prePen?.kasra) {
        prevSegmentKind = 'madd_yaa';
        prevVowelMark = 'kasra';
      } else if (pen.sukun || prePen?.fatha) {
        prevSegmentKind = 'leen_yaa';
        prevVowelMark = 'fatha';
      } else {
        prevSegmentKind = 'unmarked_yaa';
        prevVowelMark = 'none';
      }
      prevLetter = prePenLetter;
      prevLetterShaddah = prePenShaddah;
    } else {
      prevSegmentKind = 'short_vowel';
      prevVowelMark = pen.kasra ? 'kasra' : pen.damma ? 'damma' : pen.fatha ? 'fatha' : 'none';
    }
  } else if (pen.ch === 'ا' || pen.daggerAlif) {
    prevSegmentKind = 'madd_alif';
    prevVowelMark = 'fatha';
    if (pen.ch === 'ا') {
      prevLetter = prePenLetter;
      prevLetterShaddah = prePenShaddah;
    }
  } else if (pen.ch === 'و') {
    const penIsConsonantal = pen.shaddah || pen.fatha || pen.damma || pen.kasra;
    if (penIsConsonantal) {
      prevSegmentKind = 'short_vowel';
      prevVowelMark = pen.kasra ? 'kasra' : pen.damma ? 'damma' : 'fatha';
    } else {
      const isLeen = (pen.sukun || !!prePen?.fatha) && !prePen?.damma;
      const isMadd = !pen.sukun && !!prePen?.damma;
      if (isLeen) {
        prevSegmentKind = 'leen_waw';
        prevVowelMark = 'fatha';
      } else if (isMadd) {
        prevSegmentKind = 'madd_waw';
        prevVowelMark = 'damma';
      } else {
        prevSegmentKind = 'unmarked_waw';
        prevVowelMark = 'none';
      }
      prevLetter = prePenLetter;
      prevLetterShaddah = prePenShaddah;
    }
  } else if (pen.ch === 'ي') {
    const penIsConsonantal = pen.shaddah || pen.fatha || pen.damma || pen.kasra;
    if (penIsConsonantal) {
      prevSegmentKind = 'short_vowel';
      prevVowelMark = pen.kasra ? 'kasra' : pen.damma ? 'damma' : 'fatha';
    } else {
      const isLeen = (pen.sukun || !!prePen?.fatha) && !prePen?.kasra;
      const isMadd = !pen.sukun && !!prePen?.kasra;
      if (isLeen) {
        prevSegmentKind = 'leen_yaa';
        prevVowelMark = 'fatha';
      } else if (isMadd) {
        prevSegmentKind = 'madd_yaa';
        prevVowelMark = 'kasra';
      } else {
        prevSegmentKind = 'unmarked_yaa';
        prevVowelMark = 'none';
      }
      prevLetter = prePenLetter;
      prevLetterShaddah = prePenShaddah;
    }
  } else if (pen.sukun) {
    prevSegmentKind = 'sukun_consonant';
    prevVowelMark = prePen?.kasra
      ? 'kasra'
      : prePen?.damma
        ? 'damma'
        : prePen?.fatha
          ? 'fatha'
          : 'none';
  } else {
    prevSegmentKind = 'short_vowel';
    prevVowelMark = pen.kasra ? 'kasra' : pen.damma ? 'damma' : pen.fatha ? 'fatha' : 'none';
  }

  return {
    spokenCoda,
    prevSegmentKind,
    prevVowelMark,
    prevLetter,
    prevLetterShaddah,
    codaShaddah: last.shaddah
  };
}

/**
 * Extracts immutable rich orthographic + phonological features from an ayah.
 * Does NOT alter source text or Level 2 classification.
 */
export function extractVerseEndingFeatures(rawText: string): VerseEndingFeatures {
  const cached = textFeaturesCache.get(rawText);
  if (cached) return cached;

  const canonical = classifyVerseEnding(rawText);
  const words = extractGenuineQuranWords(rawText);

  if (canonical.isUnclassified || words.length === 0) {
    const invalidFeat: VerseEndingFeatures = {
      rawText,
      rawLastWord: canonical.rawLastWord,
      displayLastWord: canonical.lastWord,
      normalizedLastWord: canonical.normalizedLastWord,
      harakah: canonical.harakah,
      isValid: false,
      invalidReason: canonical.unclassifiedReason || 'غير مصنف',
      orthographic: {
        bareWord: '',
        units: [],
        bareWithTanweenMarkers: '',
        endsWithTaaMarbutah: false,
        endsWithAlifMaqsurah: false,
        endsWithTanweenFath: false,
        hasTrailingIwadAlif: false,
        endsWithAlifFariqah: false,
        attachedPronoun: null
      },
      phonological: {
        isMuqattaah: false,
        canonicalRawiy: 'غير مصنف',
        canonicalRawiyName: 'غير مصنف',
        canonicalLevel2Pattern: 'غير مصنف',
        spokenCoda: 'غير مصنف',
        codaIsTaaMarbutah: false,
        codaIsAlifMaqsurah: false,
        codaHasTanweenFath: false,
        codaHasTanween: false,
        codaTanweenType: 'none',
        codaShaddah: false,
        codaFinalHarakah: 'sukun',
        prevSegmentKind: 'none',
        prevVowelMark: 'none',
        prevLetter: '',
        prevLetterShaddah: false,
        stemSpokenCoda: 'غير مصنف',
        stemPrevSegmentKind: 'none',
        stemPrevVowelMark: 'none',
        stemPrevLetter: '',
        stemCodaShaddah: false,
        stemPrevLetterShaddah: false
      }
    };
    textFeaturesCache.set(rawText, invalidFeat);
    return invalidFeat;
  }

  const rawLastWord = words[words.length - 1];
  const { units, endsWithTanweenFath, hasTrailingIwadAlif } = parseOrthographicUnits(rawLastWord);
  const bareWord = units.map(u => u.ch).join('');
  const lastUnit = units[units.length - 1];
  const penUnit = units.length >= 2 ? units[units.length - 2] : null;

  const attachedPronoun = canonical.isMuqattaah
    ? null
    : detectAttachedPronoun(units, endsWithTanweenFath, rawLastWord);

  const endsWithTaaMarbutah = lastUnit?.ch === 'ة';
  const endsWithAlifMaqsurah = lastUnit?.ch === 'ى';
  const endsWithAlifFariqah = Boolean(!endsWithTanweenFath && lastUnit?.ch === 'ا' && penUnit?.ch === 'و');

  let codaTanweenType: 'none' | 'fath' | 'damm' | 'kasr' = 'none';
  if (endsWithTanweenFath) codaTanweenType = 'fath';
  else if (lastUnit?.tanweenDamm || canonical.harakah === 'تنوين ضم') codaTanweenType = 'damm';
  else if (lastUnit?.tanweenKasr || canonical.harakah === 'تنوين كسر') codaTanweenType = 'kasr';

  let codaFinalHarakah:
    | 'fatha'
    | 'damma'
    | 'kasra'
    | 'sukun'
    | 'tanween_fath'
    | 'tanween_damm'
    | 'tanween_kasr' = 'sukun';
  if (codaTanweenType === 'fath') codaFinalHarakah = 'tanween_fath';
  else if (codaTanweenType === 'damm') codaFinalHarakah = 'tanween_damm';
  else if (codaTanweenType === 'kasr') codaFinalHarakah = 'tanween_kasr';
  else if (lastUnit?.fatha) codaFinalHarakah = 'fatha';
  else if (lastUnit?.damma) codaFinalHarakah = 'damma';
  else if (lastUnit?.kasra) codaFinalHarakah = 'kasra';
  else codaFinalHarakah = 'sukun';

  let spokenCoda = canonical.rhymeLetter;
  let prevSegmentKind: VerseEndingFeatures['phonological']['prevSegmentKind'] = 'short_vowel';
  let prevVowelMark: VerseEndingFeatures['phonological']['prevVowelMark'] = 'none';
  let prevLetter = penUnit ? penUnit.ch : '';
  let prevLetterShaddah = false;
  let codaShaddah = Boolean(lastUnit?.shaddah);
  let muqattaahSpokenWord: string | undefined;

  if (canonical.isMuqattaah) {
    const muq = MUQATTAAT_SPOKEN[canonical.normalizedLastWord];
    muqattaahSpokenWord = muq?.word || 'حرف';
    spokenCoda = canonical.rhymeLetter;
    codaShaddah = false;
    prevLetterShaddah = false;
    if (muq?.prevWithRawiy === 'ـِيم' || muq?.prevWithRawiy === 'ـِين') {
      prevSegmentKind = 'madd_yaa';
      prevVowelMark = 'kasra';
      prevLetter = muq.word.slice(0, 1);
    } else if (muq?.prevWithRawiy === 'ـُون') {
      prevSegmentKind = 'madd_waw';
      prevVowelMark = 'damma';
      prevLetter = muq.word.slice(0, 1);
    } else {
      prevSegmentKind = 'madd_alif';
      prevVowelMark = 'fatha';
      prevLetter = muq?.word.slice(0, 1) || 'ه';
    }
  } else {
    const inferred = inferSegmentFromPhonUnits(units, endsWithTanweenFath, canonical.rhymeLetter);
    spokenCoda = canonical.rhymeLetter;
    prevSegmentKind = inferred.prevSegmentKind;
    prevVowelMark = inferred.prevVowelMark;
    prevLetter = inferred.prevLetter;
    prevLetterShaddah = inferred.prevLetterShaddah;

    // Explicit check for Lafz al-Jalalah (لِّلَّهِ / ٱللَّهِ) -> long Alif before ه
    if (bareWord === 'لله' || bareWord.endsWith('الله')) {
      prevSegmentKind = 'madd_alif';
      prevVowelMark = 'fatha';
      prevLetterShaddah = Boolean(penUnit?.shaddah);
    } else if (
      penUnit?.daggerAlif &&
      !endsWithTanweenFath &&
      lastUnit?.ch !== 'ا' &&
      lastUnit?.ch !== 'ى'
    ) {
      prevSegmentKind = 'madd_alif';
      prevVowelMark = 'fatha';
      prevLetterShaddah = Boolean(penUnit?.shaddah);
    }

    if (attachedPronoun && attachedPronoun.bareSuffix.length >= 2) {
      prevSegmentKind = 'pronoun_prefix';
      prevVowelMark = penUnit?.kasra
        ? 'kasra'
        : penUnit?.damma
          ? 'damma'
          : penUnit?.fatha
            ? 'fatha'
            : 'none';
      prevLetterShaddah = Boolean(penUnit?.shaddah);
    }
  }

  const stemUnits = attachedPronoun ? units.slice(0, attachedPronoun.stemUnitsCount) : units;
  const stemInferred = inferSegmentFromPhonUnits(stemUnits, false);

  const features: VerseEndingFeatures = {
    rawText,
    rawLastWord,
    displayLastWord: canonical.lastWord,
    normalizedLastWord: canonical.normalizedLastWord,
    harakah: canonical.harakah,
    isValid: true,
    orthographic: {
      bareWord,
      units,
      bareWithTanweenMarkers: rawLastWord,
      endsWithTaaMarbutah,
      endsWithAlifMaqsurah,
      endsWithTanweenFath,
      hasTrailingIwadAlif,
      endsWithAlifFariqah,
      attachedPronoun
    },
    phonological: {
      isMuqattaah: Boolean(canonical.isMuqattaah),
      muqattaahSpokenWord,
      canonicalRawiy: canonical.rhymeLetter,
      canonicalRawiyName: canonical.rhymeLetterName,
      canonicalLevel2Pattern: canonical.pattern,
      spokenCoda,
      codaIsTaaMarbutah: endsWithTaaMarbutah,
      codaIsAlifMaqsurah:
        (endsWithAlifMaqsurah || lastUnit?.ch === 'ي') && canonical.rhymeLetter === 'ا',
      codaHasTanweenFath: endsWithTanweenFath,
      codaHasTanween: codaTanweenType !== 'none',
      codaTanweenType,
      codaShaddah,
      codaFinalHarakah,
      prevSegmentKind,
      prevVowelMark,
      prevLetter,
      prevLetterShaddah,
      stemSpokenCoda: stemInferred.spokenCoda,
      stemPrevSegmentKind: stemInferred.prevSegmentKind,
      stemPrevVowelMark: stemInferred.prevVowelMark,
      stemPrevLetter: stemInferred.prevLetter,
      stemCodaShaddah: stemInferred.codaShaddah,
      stemPrevLetterShaddah: stemInferred.prevLetterShaddah
    }
  };

  textFeaturesCache.set(rawText, features);
  return features;
}

export function getAyahFeatures(ayah: QuranAyah): VerseEndingFeatures {
  const existing = ayahFeaturesWeakCache.get(ayah);
  if (existing) return existing;
  const text = ayah.textUthmani || ayah.textSimple || '';
  const feat = extractVerseEndingFeatures(text);
  ayahFeaturesWeakCache.set(ayah, feat);
  return feat;
}

function renderUnitMarks(
  unit: OrthographicLetterUnit,
  rules: EffectiveLevel1Rules,
  preserveMadd: boolean,
  isLastUnit: boolean
): string {
  let out = unit.ch;

  if (rules.effectiveShaddah && unit.shaddah) {
    out += '\u0651';
  }

  // Tanween marks (note: normalizeTanweenFathAlif already cleared unit.tanweenFath if true)
  if (rules.effectiveTanweenDammKasr) {
    if (unit.tanweenFath) return out + '\u064B';
    if (unit.tanweenDamm) return out + '\u064C';
    if (unit.tanweenKasr) return out + '\u064D';
  }

  // Explicit precedence:
  // - final unit short vowels obey rules.includeFinalHarakah (!ignoreDiacritics or custom.includeFinalHarakah)
  // - internal/pre-final unit short vowels obey rules.includeInternalShortVowels (preserveShortVowels)
  const includeVowelOnThisUnit = isLastUnit
    ? rules.includeFinalHarakah
    : rules.includeInternalShortVowels;

  if (includeVowelOnThisUnit) {
    if (unit.fatha) out += '\u064E';
    else if (unit.damma) out += '\u064F';
    else if (unit.kasra) out += '\u0650';
  }

  if (rules.effectiveSukun && unit.sukun) {
    out += '\u0652';
  }

  if (preserveMadd) {
    if (unit.daggerAlif) out += '\u0670';
    if (unit.maddah) out += '\u0653';
  }

  return out;
}

function isOrthographicWeakCarrier(
  unit: OrthographicLetterUnit,
  prevUnit: OrthographicLetterUnit | null
): boolean {
  if (unit.ch === 'ا') return true;
  if (unit.ch === 'و') {
    return (
      !unit.shaddah &&
      !unit.fatha &&
      !unit.damma &&
      !unit.kasra &&
      !unit.tanweenFath &&
      !unit.tanweenDamm &&
      !unit.tanweenKasr &&
      (unit.sukun || Boolean(prevUnit?.damma) || Boolean(prevUnit?.fatha))
    );
  }
  if (unit.ch === 'ي') {
    return (
      !unit.shaddah &&
      !unit.fatha &&
      !unit.damma &&
      !unit.kasra &&
      !unit.tanweenFath &&
      !unit.tanweenDamm &&
      !unit.tanweenKasr &&
      (unit.sukun || Boolean(prevUnit?.kasra) || Boolean(prevUnit?.fatha))
    );
  }
  return false;
}

function classifyOrthographicSlice(
  features: VerseEndingFeatures,
  config: Level1StandardConfig,
  charLimit: number | 'full'
): { key: string; label: string; ruleBadge?: string; parentGroup: string; subKey: string } {
  const { diacritics, normalization, granularity } = config;
  const rules = resolveEffectiveLevel1Rules(config);
  let units = features.orthographic.units.map(u => ({ ...u }));

  // 1. Strip attached pronouns if configured
  if (normalization.stripAttachedPronouns && features.orthographic.attachedPronoun) {
    units = units.slice(0, Math.max(1, features.orthographic.attachedPronoun.stemUnitsCount));
  }

  // 2. Apply letter-level normalizations cleanly
  units = units.map(u => {
    let ch = u.ch;
    if (normalization.unifyTaaMarbutah && ch === 'ة') ch = 'ه';
    if (normalization.unifyAlifMaqsurah && ch === 'ى') ch = 'ا';
    return { ...u, ch };
  });

  // 3. Tanween Fath + trailing Alif rule
  if (
    normalization.normalizeTanweenFathAlif &&
    features.orthographic.endsWithTanweenFath &&
    units.length >= 2
  ) {
    const lastU = units[units.length - 1];
    if (lastU.ch === 'ا' || lastU.ch === 'ى') {
      units[units.length - 2] = { ...units[units.length - 2], tanweenFath: false };
      lastU.ch = 'ا';
      lastU.tanweenFath = false;
    }
  }

  // 4. Collapse verified non-consonantal weak Madd/Leen carriers before final consonant
  //    ONLY for suffix slices (never mutate full written words in full_word_ending, and never inject "[مد]").
  let collapsedPreCodaMadd = false;
  if (charLimit !== 'full' && normalization.collapseMaddAndLeen && units.length >= 3) {
    const prePen = units[units.length - 3];
    const pen = units[units.length - 2];
    const last = units[units.length - 1];
    if (
      isOrthographicWeakCarrier(pen, prePen) &&
      last.ch !== 'ا' &&
      last.ch !== 'و' &&
      last.ch !== 'ي'
    ) {
      collapsedPreCodaMadd = true;
    }
  }

  const renderSliceString = (
    sliceUnits: OrthographicLetterUnit[],
    showCollapse: boolean,
    hasLeadingPrefix: boolean
  ): string => {
    const rendered = sliceUnits.map((u, idx) =>
      renderUnitMarks(u, rules, diacritics.preserveMadd, idx === sliceUnits.length - 1)
    );
    return rendered
      .map((token, idx) => {
        if (showCollapse && collapsedPreCodaMadd && idx === sliceUnits.length - 2) {
          return idx === 0 && hasLeadingPrefix
            ? COLLAPSED_MADD_SIGN
            : `ـ${COLLAPSED_MADD_SIGN}`;
        }
        return token;
      })
      .join('');
  };

  const totalLen = units.length;
  const sliceCount = charLimit === 'full' ? totalLen : Math.min(charLimit, totalLen);
  const sliced = units.slice(totalLen - sliceCount);
  const prefix = charLimit === 'full' ? '' : sliced.length < totalLen ? 'ـ' : '';
  const finalStr = renderSliceString(sliced, charLimit !== 'full', Boolean(prefix));
  const primaryKey = `${prefix}${finalStr}` || features.rawLastWord;
  const parentGroup = sliced[sliced.length - 1]?.ch || features.phonological.canonicalRawiy;
  const ruleBadge =
    charLimit !== 'full' && collapsedPreCodaMadd && sliced.length >= 2
      ? MADD_COLLAPSED_RULE_BADGE
      : undefined;

  // Detailed subKey keeps the original uncollapsed weak letter in subSegments unless granularity is detailed_no_merge
  const detailedCount =
    charLimit === 'full' ? totalLen : Math.min(charLimit + 1, totalLen);
  const detailedSlice = units.slice(totalLen - detailedCount);
  const detailedPrefix = charLimit === 'full' ? '' : detailedSlice.length < totalLen ? 'ـ' : '';
  const detailedStrForPrimary = renderSliceString(
    detailedSlice,
    charLimit !== 'full',
    Boolean(detailedPrefix)
  );
  const detailedStrUncollapsed = renderSliceString(
    detailedSlice,
    false,
    Boolean(detailedPrefix)
  );
  const detailedPrimaryKey = `${detailedPrefix}${detailedStrForPrimary}` || primaryKey;
  const detailedUncollapsedSubKey = `${detailedPrefix}${detailedStrUncollapsed}` || primaryKey;

  if (granularity === 'detailed_no_merge') {
    return {
      key: detailedPrimaryKey,
      label: detailedPrimaryKey,
      ruleBadge,
      parentGroup,
      subKey: detailedUncollapsedSubKey
    };
  }

  return {
    key: primaryKey,
    label: primaryKey,
    ruleBadge,
    parentGroup,
    subKey: detailedUncollapsedSubKey
  };
}

function buildPhonologicalSegment(
  features: VerseEndingFeatures,
  config: Level1StandardConfig,
  mode: 'rawiy' | 'rawiy_with_prev' | 'phonetic_ending' | 'custom_phon'
): { key: string; label: string; ruleBadge?: string; parentGroup: string; subKey: string } {
  const { normalization, granularity, customParams } = config;
  const rules = resolveEffectiveLevel1Rules(config);
  const ph = features.phonological;
  const or = features.orthographic;

  const useStem = normalization.stripAttachedPronouns && or.attachedPronoun !== null;
  let coda = useStem ? ph.stemSpokenCoda : ph.spokenCoda;
  const rawPrevKind = useStem ? ph.stemPrevSegmentKind : ph.prevSegmentKind;
  const prevVowel = useStem ? ph.stemPrevVowelMark : ph.prevVowelMark;
  const codaShaddah = useStem ? ph.stemCodaShaddah : ph.codaShaddah;

  const stemLast = useStem && or.attachedPronoun
    ? or.units[Math.max(0, or.attachedPronoun.stemUnitsCount - 1)]
    : or.units[or.units.length - 1];

  const onsetLetter = useStem ? ph.stemPrevLetter : ph.prevLetter;
  const onsetShaddah = useStem ? ph.stemPrevLetterShaddah : ph.prevLetterShaddah;

  // Apply independent letter normalizations on coda
  if (!useStem) {
    if (ph.codaIsTaaMarbutah) {
      coda = normalization.unifyTaaMarbutah ? 'ه' : 'ة';
    }
    if (ph.codaIsAlifMaqsurah) {
      coda = normalization.unifyAlifMaqsurah ? 'ا' : 'ى';
    }
  } else {
    if (stemLast?.ch === 'ة') coda = normalization.unifyTaaMarbutah ? 'ه' : 'ة';
    if (
      stemLast?.ch === 'ى' ||
      (stemLast?.ch === 'ي' &&
        stemLast?.daggerAlif &&
        !stemLast?.fatha &&
        !stemLast?.kasra &&
        !stemLast?.damma &&
        !stemLast?.shaddah)
    ) {
      coda = normalization.unifyAlifMaqsurah ? 'ا' : 'ى';
    }
  }

  // Tanween Fath + Iwad Alif handling (only for true Iwad-bearing forms; NEVER add Alif to ةً or bare ءً)
  const rawTanweenFathMode = !useStem && ph.codaHasTanweenFath && rules.preserveTanweenFathMarker;
  const rawTanweenHasIwad = rawTanweenFathMode && or.hasTrailingIwadAlif && !ph.codaIsTaaMarbutah;
  // When normalizeTanweenFathAlif unifies ـًا into pausal Alif (مَدّ العِوَض), its phonological prevKind is madd_alif
  const prevKind =
    !rawTanweenFathMode && !useStem && ph.codaHasTanweenFath && (coda === 'ا' || coda === 'ى')
      ? 'madd_alif'
      : rawPrevKind;

  // For 56:35 إِنشَآءًۭ when normalizeTanweenFathAlif=false: preserve spoken ء coda rather than Alif Iwad
  if (rawTanweenFathMode && !ph.codaIsTaaMarbutah && !or.hasTrailingIwadAlif && or.units[or.units.length - 1]?.ch === 'ء') {
    coda = 'ء';
  }

  let rawTanweenFathStemCoda = '';
  let rawTanweenFathStemShaddah = '';
  let rawTanweenFathAlif = 'ا';
  if (rawTanweenHasIwad && or.units.length >= 2) {
    const preUnit = or.units[or.units.length - 2];
    const lastUnit = or.units[or.units.length - 1];
    rawTanweenFathStemCoda = HAMZA_CHARS.has(preUnit.ch) ? 'ء' : preUnit.ch;
    rawTanweenFathStemShaddah = rules.effectiveShaddah && preUnit.shaddah ? '\u0651' : '';
    rawTanweenFathAlif =
      lastUnit.ch === 'ى' && !normalization.unifyAlifMaqsurah ? 'ى' : 'ا';
  }

  // Shaddah mark (explicit precedence: flattenShaddah overrides preserveShaddah)
  const shaddahMark = rules.effectiveShaddah && codaShaddah ? '\u0651' : '';
  const onsetShaddahMark = rules.effectiveShaddah && onsetShaddah ? '\u0651' : '';

  // Tanween suffix for Damm / Kasr, plus non-Iwad Tanween Fath (ـاءً when unnormalized, and ـةً when preserveTanween=true)
  let tanweenSuffix = '';
  if (!useStem && ph.codaHasTanween) {
    if (ph.codaTanweenType === 'fath' && !rawTanweenHasIwad && rawTanweenFathMode && !ph.codaIsTaaMarbutah) {
      tanweenSuffix = '\u064B';
    } else if (rules.effectiveTanweenDammKasr) {
      if (ph.codaTanweenType === 'fath' && ph.codaIsTaaMarbutah) tanweenSuffix = '\u064B';
      else if (ph.codaTanweenType === 'damm') tanweenSuffix = '\u064C';
      else if (ph.codaTanweenType === 'kasr') tanweenSuffix = '\u064D';
    }
  }

  // Final surface vowel / explicit sukun mark:
  // Governed uniformly by rules.includeFinalHarakah (for short vowels) and rules.effectiveSukun (for explicit sukun)
  // For stripped stems ending in a moving vocalized Yaa (e.g. غَشِيَهُمْ -> غَشِيَ, نَادِيَهُۥ -> نَادِيَ),
  // preserve its original short vowel whenever short vowels or final harakah are enabled so it never collapses into Madd Yaa (ـِي).
  let finalHarakahMark = '';
  if (!tanweenSuffix && !useStem && !rawTanweenHasIwad) {
    if (rules.includeFinalHarakah) {
      if (ph.codaFinalHarakah === 'fatha') finalHarakahMark = '\u064E';
      else if (ph.codaFinalHarakah === 'damma') finalHarakahMark = '\u064F';
      else if (ph.codaFinalHarakah === 'kasra') finalHarakahMark = '\u0650';
    }
    if (
      rules.effectiveSukun &&
      !ph.isMuqattaah &&
      !or.endsWithAlifFariqah &&
      or.units[or.units.length - 1]?.sukun &&
      coda !== 'ا' &&
      coda !== 'ى'
    ) {
      finalHarakahMark = '\u0652';
    }
  } else if (useStem && coda === 'ي' && stemLast?.ch === 'ي' && !stemLast.daggerAlif) {
    if (rules.includeFinalHarakah || rules.includeInternalShortVowels) {
      if (stemLast.fatha) finalHarakahMark = '\u064E';
      else if (stemLast.damma) finalHarakahMark = '\u064F';
      else if (stemLast.kasra) finalHarakahMark = '\u0650';
    }
    if (!finalHarakahMark && rules.effectiveSukun && stemLast.sukun) {
      finalHarakahMark = '\u0652';
    }
  }

  // Resolve 4-quadrant Madd / Leen + Short Vowel preceding segment prefix
  const resolveMaddOrLeenToken = (kind: typeof prevKind, modeOverride?: typeof rules.maddLeenMode): string => {
    const modeQ = modeOverride ?? rules.maddLeenMode;
    if (kind === 'madd_alif') {
      if (modeQ === 'full_distinct' || modeQ === 'leen_merged_to_madd') return 'ـَا';
      if (modeQ === 'madd_unmarked_leen_distinct') return 'ـا';
      return `ـ${COLLAPSED_MADD_SIGN}`;
    }
    if (kind === 'madd_waw') {
      if (modeQ === 'full_distinct' || modeQ === 'leen_merged_to_madd') return 'ـُو';
      if (modeQ === 'madd_unmarked_leen_distinct') return 'ـو';
      return `ـ${COLLAPSED_MADD_SIGN}`;
    }
    if (kind === 'madd_yaa') {
      if (modeQ === 'full_distinct' || modeQ === 'leen_merged_to_madd') return 'ـِي';
      if (modeQ === 'madd_unmarked_leen_distinct') return 'ـي';
      return `ـ${COLLAPSED_MADD_SIGN}`;
    }
    if (kind === 'leen_waw') {
      if (modeQ === 'full_distinct') return `ـَو${rules.effectiveSukun ? '\u0652' : ''}`;
      if (modeQ === 'leen_merged_to_madd') return 'ـُو'; // Homorganic merge with Madd Waw
      if (modeQ === 'madd_unmarked_leen_distinct') return 'ـو(لين)';
      return `ـ${COLLAPSED_MADD_SIGN}`;
    }
    if (kind === 'leen_yaa') {
      if (modeQ === 'full_distinct') return `ـَي${rules.effectiveSukun ? '\u0652' : ''}`;
      if (modeQ === 'leen_merged_to_madd') return 'ـِي'; // Homorganic merge with Madd Yaa
      if (modeQ === 'madd_unmarked_leen_distinct') return 'ـي(لين)';
      return `ـ${COLLAPSED_MADD_SIGN}`;
    }
    return '';
  };

  const resolvePrevPrefix = (
    includePrev: boolean,
    hasOnset: boolean,
    modeOverride?: typeof rules.maddLeenMode
  ): string => {
    if (!includePrev) return '';

    if (
      prevKind === 'madd_alif' ||
      prevKind === 'madd_waw' ||
      prevKind === 'madd_yaa' ||
      prevKind === 'leen_waw' ||
      prevKind === 'leen_yaa'
    ) {
      return resolveMaddOrLeenToken(prevKind, modeOverride);
    }
    if (prevKind === 'unmarked_waw') return 'ـو';
    if (prevKind === 'unmarked_yaa') return 'ـي';
    if (prevKind === 'sukun_consonant') {
      const vChar = rules.includeInternalShortVowels
        ? prevVowel === 'kasra'
          ? '\u0650'
          : prevVowel === 'damma'
            ? '\u064F'
            : prevVowel === 'fatha'
              ? '\u064E'
              : ''
        : '';
      if (hasOnset) {
        return rules.effectiveSukun ? `ـ${vChar}\u0652` : `ـ${vChar}`;
      }
      return rules.effectiveSukun ? `ـ${vChar}ـ\u0652` : `ـ${vChar}`;
    }
    if (prevKind === 'pronoun_prefix' && or.attachedPronoun) {
      const vChar = rules.includeInternalShortVowels
        ? prevVowel === 'kasra'
          ? '\u0650'
          : prevVowel === 'damma'
            ? '\u064F'
            : '\u064E'
        : '';
      return `ـ${ph.prevLetter}${onsetShaddahMark}${vChar}`;
    }
    if (prevKind === 'short_vowel') {
      if (rules.includeInternalShortVowels) {
        if (prevVowel === 'fatha') return 'ـَ';
        if (prevVowel === 'damma') return 'ـُ';
        if (prevVowel === 'kasra') return 'ـِ';
      }
      return '';
    }
    return '';
  };

  const formatRawiyKey = (): string => {
    if (rawTanweenHasIwad) {
      return `ـً${rawTanweenFathAlif}`;
    }
    let key = `${coda}${shaddahMark}${tanweenSuffix}${finalHarakahMark}`;
    if (rules.effectiveSukun && prevKind === 'sukun_consonant') {
      key = `ـْ${key}`;
    }
    if (rules.includeInternalShortVowels && prevKind === 'short_vowel') {
      const sv = prevVowel === 'kasra' ? 'ـِ' : prevVowel === 'damma' ? 'ـُ' : prevVowel === 'fatha' ? 'ـَ' : '';
      if (sv) key = `${sv}${key}`;
    }
    if (
      config.diacritics.preserveMadd &&
      (prevKind === 'madd_alif' ||
        prevKind === 'madd_waw' ||
        prevKind === 'madd_yaa' ||
        prevKind === 'leen_waw' ||
        prevKind === 'leen_yaa')
    ) {
      const mTag = resolveMaddOrLeenToken(prevKind);
      if (mTag && !coda.startsWith(mTag.slice(-1))) {
        key = `${mTag}${key}`;
      }
    }
    return key;
  };

  const formatSegmentKey = (
    includePrev: boolean,
    withOnset: boolean,
    modeOverride?: typeof rules.maddLeenMode
  ): string => {
    const activeMaddMode = modeOverride ?? rules.maddLeenMode;
    const isNonTaaTanweenFath = !useStem && ph.codaHasTanweenFath && !ph.codaIsTaaMarbutah;
    if (
      isNonTaaTanweenFath &&
      (rawTanweenHasIwad || (includePrev && withOnset))
    ) {
      if (!includePrev) return `ـً${rawTanweenFathAlif}`;
      if (!withOnset || or.units.length < 3) {
        if (rawTanweenHasIwad) {
          return `ـ${rawTanweenFathStemCoda}${rawTanweenFathStemShaddah}ً${rawTanweenFathAlif}`;
        }
      } else {
        const stemIdx = or.hasTrailingIwadAlif ? or.units.length - 2 : or.units.length - 1;
        const stemUnit = or.units[stemIdx];
        const stemCodaCh = HAMZA_CHARS.has(stemUnit.ch) ? 'ء' : stemUnit.ch;
        const stemCodaShaddah = rules.effectiveShaddah && stemUnit.shaddah ? '\u0651' : '';
        const preUnit = stemIdx >= 1 ? or.units[stemIdx - 1] : null;
        const prePreUnit = stemIdx >= 2 ? or.units[stemIdx - 2] : null;

        let tanweenFathEnding =
          activeMaddMode === 'full_distinct' || activeMaddMode === 'leen_merged_to_madd'
            ? '\u064Eا'
            : 'ا';
        if (rules.preserveTanweenFathMarker) {
          if (or.hasTrailingIwadAlif) {
            const lastUnit = or.units[or.units.length - 1];
            const alifChar = lastUnit.ch === 'ى' && !normalization.unifyAlifMaqsurah ? 'ى' : 'ا';
            tanweenFathEnding = `\u064B${alifChar}`;
          } else {
            tanweenFathEnding = '\u064B';
          }
        }

        if (!preUnit) {
          return `ـ${stemCodaCh}${stemCodaShaddah}${tanweenFathEnding}`;
        }

        const preCh = HAMZA_CHARS.has(preUnit.ch) ? 'ء' : preUnit.ch;
        const preShaddah = rules.effectiveShaddah && preUnit.shaddah ? '\u0651' : '';
        const preShortVowel = rules.includeInternalShortVowels
          ? preUnit.kasra
            ? '\u0650'
            : preUnit.damma
              ? '\u064F'
              : preUnit.fatha
                ? '\u064E'
                : ''
          : '';

        const isPlainMaddAlif =
          preUnit.ch === 'ا' &&
          !preUnit.shaddah &&
          !preUnit.fatha &&
          !preUnit.damma &&
          !preUnit.kasra &&
          !preUnit.sukun;

        let preSeg = `ـ${preCh}${preShaddah}${preShortVowel}`;
        if (preUnit.daggerAlif || isPlainMaddAlif) {
          const maddOnsetUnit = preUnit.daggerAlif ? preUnit : prePreUnit;
          const maddOnsetCh = maddOnsetUnit
            ? HAMZA_CHARS.has(maddOnsetUnit.ch)
              ? 'ء'
              : maddOnsetUnit.ch
            : '';
          const maddOnsetShaddah =
            maddOnsetUnit && rules.effectiveShaddah && maddOnsetUnit.shaddah ? '\u0651' : '';
          if (activeMaddMode === 'all_collapsed') {
            preSeg = maddOnsetCh
              ? `ـ${maddOnsetCh}${maddOnsetShaddah}ـ${COLLAPSED_MADD_SIGN}`
              : `ـ${COLLAPSED_MADD_SIGN}`;
          } else {
            const maddVowel = activeMaddMode === 'madd_unmarked_leen_distinct' ? '' : '\u064E';
            preSeg = `ـ${maddOnsetCh}${maddOnsetShaddah}${maddVowel}ا`;
          }
        } else if (
          (preUnit.ch === 'و' || preUnit.ch === 'ي') &&
          !preUnit.shaddah &&
          !preUnit.fatha &&
          !preUnit.damma &&
          !preUnit.kasra &&
          !preUnit.sukun
        ) {
          const maddOnsetCh = prePreUnit
            ? HAMZA_CHARS.has(prePreUnit.ch)
              ? 'ء'
              : prePreUnit.ch
            : '';
          const maddOnsetShaddah =
            prePreUnit && rules.effectiveShaddah && prePreUnit.shaddah ? '\u0651' : '';
          if (activeMaddMode === 'all_collapsed') {
            preSeg = maddOnsetCh
              ? `ـ${maddOnsetCh}${maddOnsetShaddah}ـ${COLLAPSED_MADD_SIGN}`
              : `ـ${COLLAPSED_MADD_SIGN}`;
          } else {
            const maddVowel =
              activeMaddMode === 'madd_unmarked_leen_distinct'
                ? ''
                : preUnit.ch === 'و'
                  ? '\u064F'
                  : '\u0650';
            preSeg = `ـ${maddOnsetCh}${maddOnsetShaddah}${maddVowel}${preUnit.ch}`;
          }
        } else if (preUnit.sukun) {
          const isLeenWaw = preUnit.ch === 'و' && Boolean(prePreUnit?.fatha);
          const isLeenYaa = preUnit.ch === 'ي' && Boolean(prePreUnit?.fatha);
          if ((isLeenWaw || isLeenYaa) && activeMaddMode === 'all_collapsed') {
            preSeg = `ـ${COLLAPSED_MADD_SIGN}`;
          } else if ((isLeenWaw || isLeenYaa) && activeMaddMode === 'leen_merged_to_madd') {
            preSeg = isLeenWaw ? 'ـ\u064Fو' : 'ـ\u0650ي';
          } else if ((isLeenWaw || isLeenYaa) && activeMaddMode === 'madd_unmarked_leen_distinct') {
            preSeg = isLeenWaw ? 'ـو(لين)' : 'ـي(لين)';
          } else {
            const vChar = rules.includeInternalShortVowels
              ? prePreUnit?.kasra
                ? '\u0650'
                : prePreUnit?.damma
                  ? '\u064F'
                  : prePreUnit?.fatha
                    ? '\u064E'
                    : ''
              : '';
            const sukunMark = rules.effectiveSukun ? '\u0652' : '';
            preSeg = `ـ${vChar}${preCh}${preShaddah}${sukunMark}`;
          }
        }

        return `${preSeg}${stemCodaCh}${stemCodaShaddah}${tanweenFathEnding}`;
      }
    }

    // Special handling for vocalic final endings (ا / ى / ـُو / ـِي) so they NEVER duplicate Alif (ـَاا)
    if (
      (coda === 'ا' || coda === 'ى') &&
      (prevKind === 'madd_alif' || prevKind === 'none')
    ) {
      if (!includePrev) return `${coda}${shaddahMark}`;
      if (activeMaddMode === 'all_collapsed') {
        return withOnset && onsetLetter
          ? `ـ${onsetLetter}${onsetShaddahMark}ـ${COLLAPSED_MADD_SIGN}`
          : `ـ${COLLAPSED_MADD_SIGN}`;
      }
      const vowelMark = activeMaddMode === 'madd_unmarked_leen_distinct' ? '' : '\u064E';
      if (withOnset && onsetLetter) {
        return `ـ${onsetLetter}${onsetShaddahMark}${vowelMark}${coda}`;
      }
      return `ـ${vowelMark}${coda}`;
    }

    if (coda === 'و' && prevKind === 'madd_waw') {
      if (!includePrev) return `${coda}${shaddahMark}${finalHarakahMark}`;
      if (activeMaddMode === 'all_collapsed') {
        return withOnset && onsetLetter
          ? `ـ${onsetLetter}${onsetShaddahMark}ـ${COLLAPSED_MADD_SIGN}`
          : `ـ${COLLAPSED_MADD_SIGN}`;
      }
      const coreBody = activeMaddMode === 'madd_unmarked_leen_distinct' ? 'و' : '\u064Fو';
      const onsetSeg = withOnset && onsetLetter ? `${onsetLetter}${onsetShaddahMark}` : '';
      return `ـ${onsetSeg}${coreBody}${shaddahMark}${finalHarakahMark}`;
    }

    if (coda === 'ي' && prevKind === 'madd_yaa') {
      if (!includePrev) return `${coda}${shaddahMark}${finalHarakahMark}`;
      if (activeMaddMode === 'all_collapsed') {
        return withOnset && onsetLetter
          ? `ـ${onsetLetter}${onsetShaddahMark}ـ${COLLAPSED_MADD_SIGN}`
          : `ـ${COLLAPSED_MADD_SIGN}`;
      }
      const coreBody = activeMaddMode === 'madd_unmarked_leen_distinct' ? 'ي' : '\u0650ي';
      const onsetSeg = withOnset && onsetLetter ? `${onsetLetter}${onsetShaddahMark}` : '';
      return `ـ${onsetSeg}${coreBody}${shaddahMark}${finalHarakahMark}`;
    }

    const willHaveOnset = Boolean(withOnset && onsetLetter && prevKind !== 'pronoun_prefix');

    // CVCC: separate prePen short vowel onto the preceding carrier from pen's consonant + sukun
    if (includePrev && prevKind === 'sukun_consonant' && willHaveOnset) {
      const vChar = rules.includeInternalShortVowels
        ? prevVowel === 'kasra'
          ? '\u0650'
          : prevVowel === 'damma'
            ? '\u064F'
            : prevVowel === 'fatha'
              ? '\u064E'
              : ''
        : '';
      const sukunMark = rules.effectiveSukun ? '\u0652' : '';
      return `ـ${vChar}${onsetLetter}${onsetShaddahMark}${sukunMark}${coda}${shaddahMark}${tanweenSuffix}${finalHarakahMark}`;
    }

    let prev = resolvePrevPrefix(includePrev, willHaveOnset, modeOverride);
    if (
      includePrev &&
      (mode === 'rawiy_with_prev' || mode === 'phonetic_ending') &&
      granularity === 'broad' &&
      !rules.includeInternalShortVowels &&
      prevKind === 'short_vowel'
    ) {
      prev = 'ـ';
    }

    const prefixBody = prev ? prev.replace(/^ـ+/, '') : '';
    const onsetPart =
      willHaveOnset && onsetLetter !== prefixBody
        ? `${onsetLetter}${onsetShaddahMark}`
        : '';
    const collapsedJoiner = onsetPart && prefixBody === COLLAPSED_MADD_SIGN ? 'ـ' : '';
    const prefix = includePrev ? `ـ${onsetPart}${collapsedJoiner}${prefixBody}` : '';
    return `${prefix}${coda}${shaddahMark}${tanweenSuffix}${finalHarakahMark}`;
  };

  const isCollapsedWeakSegment = (includePrev: boolean): boolean => {
    if (!includePrev || rules.maddLeenMode !== 'all_collapsed') return false;
    return (
      prevKind === 'madd_alif' ||
      prevKind === 'madd_waw' ||
      prevKind === 'madd_yaa' ||
      prevKind === 'leen_waw' ||
      prevKind === 'leen_yaa' ||
      (prevKind === 'none' && (coda === 'ا' || coda === 'ى'))
    );
  };

  if (mode === 'rawiy') {
    const baseKey = formatRawiyKey();
    // subSegments keep full Madd/Leen phonological distinction independently of any normalization collapse
    const subSegment = formatSegmentKey(true, false, 'full_distinct');

    if (granularity === 'detailed_no_merge') {
      const detailedKey = formatSegmentKey(true, true);
      const detailedSubKey = formatSegmentKey(true, true, 'full_distinct');
      return {
        key: detailedKey,
        label: detailedKey,
        ruleBadge: isCollapsedWeakSegment(true) ? MADD_COLLAPSED_RULE_BADGE : undefined,
        parentGroup: coda,
        subKey: detailedSubKey
      };
    }

    return {
      key: baseKey,
      label: baseKey,
      parentGroup: coda,
      subKey: subSegment
    };
  }

  // mode === 'rawiy_with_prev' | 'phonetic_ending' | 'custom_phon'
  const includePrev = mode === 'custom_phon' ? customParams.includePrevSegment : true;
  const baseWithOnset = mode === 'phonetic_ending' && (coda === 'ا' || coda === 'ى') && prevKind === 'madd_alif';
  const assembled = formatSegmentKey(includePrev, baseWithOnset);
  // Always preserve uncollapsed Madd/Leen & onset distinction in subSegments for full recoverability
  const uncollapsedSubKey = formatSegmentKey(true, true, 'full_distinct');
  const ruleBadge = isCollapsedWeakSegment(includePrev) ? MADD_COLLAPSED_RULE_BADGE : undefined;

  if (granularity === 'detailed_no_merge') {
    const detailedKey = formatSegmentKey(includePrev, true);
    return {
      key: detailedKey,
      label: detailedKey,
      ruleBadge,
      parentGroup: coda,
      subKey: uncollapsedSubKey
    };
  }

  return {
    key: assembled,
    label: assembled,
    ruleBadge,
    parentGroup: coda,
    subKey: uncollapsedSubKey
  };
}

/**
 * Classifies a single ayah under ANY Level 1 configuration.
 * Guaranteed: 100% deterministic, never drops valid verses, preserves strict separation
 * between orthographic and phonological representations.
 */
export function classifyLevel1VerseEnding(
  rawTextOrFeatures: string | VerseEndingFeatures,
  config: Level1StandardConfig
): Omit<Level1ClassifiedItem, 'verseNumber'> {
  const features =
    typeof rawTextOrFeatures === 'string'
      ? extractVerseEndingFeatures(rawTextOrFeatures)
      : rawTextOrFeatures;

  if (!features.isValid) {
    return {
      key: 'غير مصنف',
      label: 'غير مصنف',
      parentGroup: 'غير مصنف',
      subKey: 'غير مصنف',
      basisType: 'phonological',
      level2Pattern: 'غير مصنف',
      canonicalRawiy: 'غير مصنف',
      lastWord: features.displayLastWord,
      rawLastWord: features.rawLastWord,
      normalizedLastWord: features.normalizedLastWord,
      harakah: features.harakah,
      isUnclassified: true,
      unclassifiedReason: features.invalidReason
    };
  }

  let res: { key: string; label: string; ruleBadge?: string; parentGroup: string; subKey: string };
  let basisType: 'phonological' | 'orthographic' | 'hybrid' = 'phonological';

  switch (config.groupingCriterion) {
    case 'rawiy':
      res = buildPhonologicalSegment(features, config, 'rawiy');
      basisType = 'phonological';
      break;
    case 'rawiy_with_prev':
      res = buildPhonologicalSegment(features, config, 'rawiy_with_prev');
      basisType = 'phonological';
      break;
    case 'phonetic_ending':
      res = buildPhonologicalSegment(features, config, 'phonetic_ending');
      basisType = 'phonological';
      break;
    case 'last_2_chars':
      res = classifyOrthographicSlice(features, config, 2);
      basisType = 'orthographic';
      break;
    case 'last_3_chars':
      res = classifyOrthographicSlice(features, config, 3);
      basisType = 'orthographic';
      break;
    case 'last_4_chars':
      res = classifyOrthographicSlice(features, config, 4);
      basisType = 'orthographic';
      break;
    case 'full_word_ending':
      res = classifyOrthographicSlice(features, config, 'full');
      basisType = 'orthographic';
      break;
    case 'custom':
      if (config.customParams.basis === 'orthographic') {
        res = classifyOrthographicSlice(features, config, config.customParams.charCount);
        basisType = 'orthographic';
      } else {
        res = buildPhonologicalSegment(features, config, 'custom_phon');
        basisType = 'phonological';
      }
      break;
    default:
      res = buildPhonologicalSegment(features, config, 'rawiy');
      basisType = 'phonological';
  }

  return {
    key: res.key,
    label: res.label,
    ruleBadge: res.ruleBadge,
    parentGroup: res.parentGroup,
    subKey: res.subKey,
    basisType,
    level2Pattern: features.phonological.canonicalLevel2Pattern,
    canonicalRawiy: features.phonological.canonicalRawiy,
    lastWord: features.displayLastWord,
    rawLastWord: features.rawLastWord,
    normalizedLastWord: features.normalizedLastWord,
    harakah: features.harakah,
    isUnclassified: false
  };
}

export interface VerseEndingSearchOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

function resolveVerseEndingSearchOptions(
  searchOptions?: VerseEndingSearchOptions
): {
  mode: SearchMode;
  orthographicRules: Partial<OrthographicRulesConfig>;
  mushafRasmRules: Partial<MushafRasmRulesConfig>;
} {
  if (searchOptions) {
    return {
      mode: searchOptions.mode,
      orthographicRules: searchOptions.orthographicRules ?? loadActiveOrthographicRules(),
      mushafRasmRules: searchOptions.mushafRasmRules ?? loadActiveMushafRasmRules(),
    };
  }
  return {
    mode: 'orthographic',
    orthographicRules: loadActiveOrthographicRules(),
    mushafRasmRules: loadActiveMushafRasmRules(),
  };
}

export function matchesVerseEndingText(
  target: string | undefined | null,
  query: string,
  searchOptions?: VerseEndingSearchOptions
): boolean {
  const q = query.trim();
  if (!q) return true;
  if (!target) return false;
  const resolved = resolveVerseEndingSearchOptions(searchOptions);
  const effectiveQuery = resolved.mode === 'mushaf_rasm' ? query : q;
  return getSharedSearchEngine().isTextMatch(target, effectiveQuery, resolved);
}

export function matchesRibbonVerseItem(
  item: {
    verseNumber: number;
    lastWord?: string;
    normalizedLastWord?: string;
    label?: string;
    pattern?: string;
    canonicalRawiy?: string;
    rhymeLetter?: string;
    basisType?: 'phonological' | 'orthographic' | 'hybrid';
  },
  query: string,
  searchOptions?: VerseEndingSearchOptions
): boolean {
  const q = query.trim();
  if (!q) return true;
  const resolved = resolveVerseEndingSearchOptions(searchOptions);
  const effectiveQuery = resolved.mode === 'mushaf_rasm' ? query : q;
  const parsed = parseSearchQuery(effectiveQuery, { mode: resolved.mode });
  if (parsed.kind === 'invalid') return false;

  const engine = getSharedSearchEngine();

  const numericTerms = parsed.terms.filter(t => /^\d+$/.test(t));
  if (numericTerms.some(t => String(item.verseNumber).includes(t))) {
    return true;
  }

  const wordTarget = item.lastWord || item.normalizedLastWord;
  const labelText = item.label ?? item.pattern ?? '';
  const rawiyText = item.canonicalRawiy ?? item.rhymeLetter ?? '';
  const skipOrthographicLabel =
    resolved.mode === 'mushaf_rasm' &&
    item.basisType === 'orthographic' &&
    Boolean(item.lastWord);

  return (
    Boolean(wordTarget && engine.isTextMatch(wordTarget, effectiveQuery, resolved)) ||
    (!skipOrthographicLabel &&
      Boolean(labelText && engine.isTextMatch(labelText, effectiveQuery, resolved))) ||
    Boolean(rawiyText && engine.isTextMatch(rawiyText, effectiveQuery, resolved))
  );
}

function resolveCategoryColor(key: string, parentGroup: string): string {
  if (key === 'غير مصنف') return getLetterColor('غير مصنف');
  const bareParent = parentGroup.replace(/[\u064B-\u065F\u0670\u0640]/g, '').slice(-1);
  if (key === bareParent) return getLetterColor(bareParent);
  return getPatternColor(key);
}

export function analyzeSurahLevel1WithConfig(
  surahCorpus: QuranSurahCorpus,
  config: Level1StandardConfig
): Level1SurahAnalysis {
  const ayahs = surahCorpus.ayahs || [];
  const totalVerses = ayahs.length;

  const items: Level1ClassifiedItem[] = [];
  const counts = new Map<
    string,
    {
      label: string;
      ruleBadge?: string;
      parentGroup: string;
      basisType: 'phonological' | 'orthographic' | 'hybrid';
      count: number;
      subCounts: Map<string, number>;
      isUnclassified: boolean;
      reason?: string;
    }
  >();

  let totalClassified = 0;
  let totalUnclassified = 0;

  for (let i = 0; i < ayahs.length; i++) {
    const ayah = ayahs[i];
    const verseNumber = ayah.numberInSurah || i + 1;
    const features = getAyahFeatures(ayah);
    const classified = classifyLevel1VerseEnding(features, config);

    items.push({ verseNumber, ...classified });

    if (classified.isUnclassified) totalUnclassified++;
    else totalClassified++;

    let entry = counts.get(classified.key);
    if (!entry) {
      entry = {
        label: classified.label,
        ruleBadge: classified.ruleBadge,
        parentGroup: classified.parentGroup,
        basisType: classified.basisType,
        count: 0,
        subCounts: new Map<string, number>(),
        isUnclassified: classified.isUnclassified,
        reason: classified.unclassifiedReason
      };
      counts.set(classified.key, entry);
    } else if (!entry.ruleBadge && classified.ruleBadge) {
      entry.ruleBadge = classified.ruleBadge;
    }
    entry.count++;
    entry.subCounts.set(classified.subKey, (entry.subCounts.get(classified.subKey) || 0) + 1);
  }

  const categories: Level1CategoryFrequency[] = Array.from(counts.entries())
    .map(([key, info]) => {
      const exactPct = totalVerses > 0 ? (info.count / totalVerses) * 100 : 0;
      const subSegments = Array.from(info.subCounts.entries())
        .map(([subKey, subCount]) => {
          const subExact = info.count > 0 ? (subCount / info.count) * 100 : 0;
          return {
            subKey,
            count: subCount,
            exactPercentage: subExact,
            percentage: Number(subExact.toFixed(1))
          };
        })
        .sort((a, b) => b.count - a.count || a.subKey.localeCompare(b.subKey, 'ar'));

      return {
        key,
        label: info.label,
        ruleBadge: info.ruleBadge,
        parentGroup: info.parentGroup,
        basisType: info.basisType,
        count: info.count,
        exactPercentage: exactPct,
        percentage: Number(exactPct.toFixed(1)),
        color: resolveCategoryColor(key, info.parentGroup),
        subSegments,
        isUnclassified: info.isUnclassified || undefined,
        unclassifiedReason: info.reason
      };
    })
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'ar'));

  const percentagesSum =
    totalVerses > 0
      ? Number(categories.reduce((acc, c) => acc + c.exactPercentage, 0).toFixed(4))
      : 0;
  const roundedPercentagesSum = Number(
    categories.reduce((acc, c) => acc + c.percentage, 0).toFixed(1)
  );

  const dom = categories[0] || { key: '-', label: '-', ruleBadge: undefined as string | undefined, count: 0, percentage: 0 };

  let sumP2 = 0;
  for (const cat of categories) {
    const p = cat.count / (totalVerses || 1);
    sumP2 += p * p;
  }
  const uniformityScore = Math.min(100, Math.round(sumP2 * 100));

  let rhymeType: 'monorhyme' | 'birhyme' | 'multirhyme' = 'multirhyme';
  let rhymeTypeLabel = 'متعددة الأنماط';
  if (dom.percentage >= 85) {
    rhymeType = 'monorhyme';
    rhymeTypeLabel = `أحادية الفئة (${dom.label})`;
  } else if (categories.length >= 2 && categories[0].percentage + categories[1].percentage >= 80) {
    rhymeType = 'birhyme';
    rhymeTypeLabel = `ثنائية الفئات (${categories[0].label} و ${categories[1].label})`;
  }

  const shiftPoints: Level1ShiftPoint[] = [];
  let runKey = items[0]?.key || '';
  let runCount = 0;
  for (const item of items) {
    if (item.key === runKey) {
      runCount++;
    } else {
      if (runCount >= 3) {
        shiftPoints.push({ verseNumber: item.verseNumber, fromKey: runKey, toKey: item.key });
      }
      runKey = item.key;
      runCount = 1;
    }
  }

  return {
    surahNumber: surahCorpus.number,
    surahName: surahCorpus.name,
    totalVerses,
    totalClassified,
    totalUnclassified,
    percentagesSum,
    roundedPercentagesSum,
    dominantKey: dom.key,
    dominantLabel: dom.label,
    dominantRuleBadge: dom.ruleBadge,
    dominantCount: dom.count,
    dominantPercentage: dom.percentage,
    uniformityScore,
    rhymeType,
    rhymeTypeLabel,
    categories,
    shiftPoints,
    items
  };
}

export function analyzeCorpusLevel1WithConfig(
  corpus: QuranSurahCorpus[],
  config: Level1StandardConfig
): Level1CorpusAnalysis {
  let totalVerses = 0;
  let totalClassified = 0;
  let totalUnclassified = 0;

  const map = new Map<
    string,
    {
      label: string;
      ruleBadge?: string;
      parentGroup: string;
      basisType: 'phonological' | 'orthographic' | 'hybrid';
      count: number;
      surahs: Set<number>;
      subCounts: Map<string, number>;
      isUnclassified: boolean;
      reason?: string;
      occurrences: Level1CorpusOccurrence[];
    }
  >();

  for (const surah of corpus) {
    const ayahs = surah.ayahs || [];
    for (let idx = 0; idx < ayahs.length; idx++) {
      const ayah = ayahs[idx];
      totalVerses++;
      const verseNumber = ayah.numberInSurah || idx + 1;
      const features = getAyahFeatures(ayah);
      const classified = classifyLevel1VerseEnding(features, config);

      if (classified.isUnclassified) totalUnclassified++;
      else totalClassified++;

      const occ: Level1CorpusOccurrence = {
        surahNumber: surah.number,
        surahName: surah.name,
        verseNumber,
        ayah,
        lastWord: classified.lastWord,
        rawLastWord: classified.rawLastWord,
        categoryKey: classified.key,
        subKey: classified.subKey,
        canonicalRawiy: classified.canonicalRawiy,
        level2Pattern: classified.level2Pattern,
        harakah: classified.harakah
      };

      let entry = map.get(classified.key);
      if (!entry) {
        entry = {
          label: classified.label,
          ruleBadge: classified.ruleBadge,
          parentGroup: classified.parentGroup,
          basisType: classified.basisType,
          count: 0,
          surahs: new Set<number>(),
          subCounts: new Map<string, number>(),
          isUnclassified: classified.isUnclassified,
          reason: classified.unclassifiedReason,
          occurrences: []
        };
        map.set(classified.key, entry);
      } else if (!entry.ruleBadge && classified.ruleBadge) {
        entry.ruleBadge = classified.ruleBadge;
      }
      entry.count++;
      entry.surahs.add(surah.number);
      entry.subCounts.set(classified.subKey, (entry.subCounts.get(classified.subKey) || 0) + 1);
      entry.occurrences.push(occ);
    }
  }

  const categories = Array.from(map.entries())
    .map(([key, info]) => {
      const exactPct = totalVerses > 0 ? (info.count / totalVerses) * 100 : 0;
      const subSegments = Array.from(info.subCounts.entries())
        .map(([subKey, subCount]) => {
          const subExact = info.count > 0 ? (subCount / info.count) * 100 : 0;
          return {
            subKey,
            count: subCount,
            exactPercentage: subExact,
            percentage: Number(subExact.toFixed(1))
          };
        })
        .sort((a, b) => b.count - a.count || a.subKey.localeCompare(b.subKey, 'ar'));

      return {
        key,
        label: info.label,
        ruleBadge: info.ruleBadge,
        parentGroup: info.parentGroup,
        basisType: info.basisType,
        count: info.count,
        exactPercentage: exactPct,
        percentage: Number(exactPct.toFixed(2)),
        surahsCount: info.surahs.size,
        color: resolveCategoryColor(key, info.parentGroup),
        subSegments,
        isUnclassified: info.isUnclassified,
        unclassifiedReason: info.reason,
        sampleOccurrences: info.occurrences
      };
    })
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'ar'));

  const percentagesSum =
    totalVerses > 0
      ? Number(categories.reduce((acc, c) => acc + c.exactPercentage, 0).toFixed(4))
      : 0;
  const roundedPercentagesSum = Number(
    categories.reduce((acc, c) => acc + c.percentage, 0).toFixed(2)
  );

  return {
    totalVerses,
    totalClassified,
    totalUnclassified,
    percentagesSum,
    roundedPercentagesSum,
    totalCategories: categories.length,
    categories,
    configHash: getLevel1ConfigHash(config)
  };
}

export function filterAyahsByLevel1Category(
  ayahs: QuranAyah[],
  config: Level1StandardConfig,
  categoryKey: string,
  subKey?: string
): {
  matchedAyahs: {
    ayah: QuranAyah;
    lastWord: string;
    rawLastWord: string;
    rhymeEnding: string;
    rhymeLetter: string;
    rhymeLetterName: string;
    harakah: string;
    ruleBadge?: string;
    subKey: string;
  }[];
  subVariants: { label: string; count: number }[];
  totalInSurah: number;
} {
  const totalInSurah = ayahs.length;
  const categoryMatches: {
    ayah: QuranAyah;
    lastWord: string;
    rawLastWord: string;
    rhymeEnding: string;
    rhymeLetter: string;
    rhymeLetterName: string;
    harakah: string;
    ruleBadge?: string;
    subKey: string;
  }[] = [];

  const subCounts = new Map<string, number>();

  for (const ayah of ayahs) {
    const features = getAyahFeatures(ayah);
    const classified = classifyLevel1VerseEnding(features, config);
    if (classified.key === categoryKey) {
      categoryMatches.push({
        ayah,
        lastWord: classified.lastWord,
        rawLastWord: classified.rawLastWord,
        rhymeEnding: classified.key,
        rhymeLetter: classified.parentGroup,
        rhymeLetterName: ARABIC_LETTER_NAMES[classified.parentGroup] || classified.parentGroup,
        harakah: classified.harakah,
        ruleBadge: classified.ruleBadge,
        subKey: classified.subKey
      });
      subCounts.set(classified.subKey, (subCounts.get(classified.subKey) || 0) + 1);
    }
  }

  let subVariants: { label: string; count: number }[] = [];
  if (subCounts.size > 1) {
    subVariants = [
      { label: 'الكل', count: categoryMatches.length },
      ...Array.from(subCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
        .map(([label, count]) => ({ label, count }))
    ];
  }

  const filtered =
    !subKey || subKey === 'الكل'
      ? categoryMatches
      : categoryMatches.filter(m => m.subKey === subKey);

  return {
    matchedAyahs: filtered,
    subVariants,
    totalInSurah
  };
}

/**
 * Direct side-by-side comparison of two Level 1 criteria (e.g., Rawiy-only vs Sub-segmented)
 * with exact mathematical accounting showing how each Group A splits into Group B.
 */
export function compareLevel1Standards(
  corpus: QuranSurahCorpus[],
  configA: Level1StandardConfig,
  configB: Level1StandardConfig
): Level1CriteriaComparison {
  let totalVerses = 0;
  const countsA = new Map<string, number>();
  const countsB = new Map<string, number>();
  const crossMap = new Map<string, Map<string, number>>();

  for (const surah of corpus) {
    for (const ayah of surah.ayahs || []) {
      totalVerses++;
      const features = getAyahFeatures(ayah);
      const resA = classifyLevel1VerseEnding(features, configA);
      const resB = classifyLevel1VerseEnding(features, configB);

      countsA.set(resA.key, (countsA.get(resA.key) || 0) + 1);
      countsB.set(resB.key, (countsB.get(resB.key) || 0) + 1);

      let inner = crossMap.get(resA.key);
      if (!inner) {
        inner = new Map<string, number>();
        crossMap.set(resA.key, inner);
      }
      inner.set(resB.key, (inner.get(resB.key) || 0) + 1);
    }
  }

  const sortedA = Array.from(countsA.entries())
    .map(([key, count]) => ({
      key,
      count,
      percentage: totalVerses > 0 ? Number(((count / totalVerses) * 100).toFixed(2)) : 0
    }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'ar'));

  const sortedB = Array.from(countsB.entries())
    .map(([key, count]) => ({
      key,
      count,
      percentage: totalVerses > 0 ? Number(((count / totalVerses) * 100).toFixed(2)) : 0
    }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'ar'));

  const splitBreakdown = sortedA.map(itemA => {
    const inner = crossMap.get(itemA.key) || new Map<string, number>();
    const splitsInto = Array.from(inner.entries())
      .map(([categoryB, count]) => ({
        categoryB,
        count,
        pctOfA: itemA.count > 0 ? Number(((count / itemA.count) * 100).toFixed(1)) : 0,
        pctOfCorpus: totalVerses > 0 ? Number(((count / totalVerses) * 100).toFixed(2)) : 0
      }))
      .sort((a, b) => b.count - a.count || a.categoryB.localeCompare(b.categoryB, 'ar'));

    return {
      categoryA: itemA.key,
      countA: itemA.count,
      pctA: itemA.percentage,
      splitsInto
    };
  });

  return {
    totalVerses,
    configACategoriesCount: sortedA.length,
    configBCategoriesCount: sortedB.length,
    deltaCategories: sortedB.length - sortedA.length,
    topCategoriesA: sortedA,
    topCategoriesB: sortedB,
    splitBreakdown
  };
}

/**
 * Computes normalized Weighted Jaccard similarity (0..100%) across all 114 Surahs
 * using ONLY the active Level 1 configuration. Completely independent of Level 2.
 */
export function computeLevel1SimilarityMatrix(
  corpus: QuranSurahCorpus[],
  config: Level1StandardConfig
): {
  surahNumbers: number[];
  surahNames: string[];
  matrix: number[][];
  dominantKeys: string[];
  configHash: string;
} {
  const n = corpus.length;
  const distVectors: Map<string, number>[] = new Array(n);
  const surahNumbers: number[] = new Array(n);
  const surahNames: string[] = new Array(n);
  const dominantKeys: string[] = new Array(n);

  for (let i = 0; i < n; i++) {
    const s = corpus[i];
    surahNumbers[i] = s.number;
    surahNames[i] = s.name;
    const ayahs = s.ayahs || [];
    const total = ayahs.length || 1;
    const rawCounts = new Map<string, number>();
    for (const ayah of ayahs) {
      const features = getAyahFeatures(ayah);
      const c = classifyLevel1VerseEnding(features, config);
      rawCounts.set(c.key, (rawCounts.get(c.key) || 0) + 1);
    }

    let bestKey = '-';
    let bestCount = -1;
    const probMap = new Map<string, number>();
    for (const [k, cnt] of rawCounts.entries()) {
      probMap.set(k, cnt / total);
      if (cnt > bestCount) {
        bestCount = cnt;
        bestKey = k;
      }
    }
    dominantKeys[i] = bestKey;
    distVectors[i] = probMap;
  }

  const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    matrix[i][i] = 100;
    const vA = distVectors[i];
    for (let j = i + 1; j < n; j++) {
      const vB = distVectors[j];
      let minSum = 0;
      for (const [k, pA] of vA.entries()) {
        const pB = vB.get(k);
        if (pB !== undefined) {
          minSum += Math.min(pA, pB);
        }
      }
      const maxSum = 2 - minSum;
      const sim = maxSum > 0 ? Number(((minSum / maxSum) * 100).toFixed(1)) : 0;
      matrix[i][j] = sim;
      matrix[j][i] = sim;
    }
  }

  return {
    surahNumbers,
    surahNames,
    matrix,
    dominantKeys,
    configHash: getLevel1ConfigHash(config)
  };
}

export function getTopLevel1SimilarSurahs(
  corpus: QuranSurahCorpus[],
  baseSurahNumber: number,
  config: Level1StandardConfig,
  limit = 10
): {
  surahNumber: number;
  surahName: string;
  similarity: number;
  dominantKey: string;
  sharedCategories: { key: string; pctBase: number; pctTarget: number }[];
}[] {
  const { matrix, surahNumbers, surahNames, dominantKeys } = computeLevel1SimilarityMatrix(
    corpus,
    config
  );
  const baseIdx = surahNumbers.indexOf(baseSurahNumber);
  if (baseIdx === -1) return [];

  const baseDist = new Map<string, number>();
  const baseAyahs = corpus[baseIdx].ayahs || [];
  const baseTotal = baseAyahs.length || 1;
  for (const ayah of baseAyahs) {
    const k = classifyLevel1VerseEnding(getAyahFeatures(ayah), config).key;
    baseDist.set(k, (baseDist.get(k) || 0) + 1 / baseTotal);
  }

  const results: {
    surahNumber: number;
    surahName: string;
    similarity: number;
    dominantKey: string;
    sharedCategories: { key: string; pctBase: number; pctTarget: number }[];
  }[] = [];

  for (let j = 0; j < corpus.length; j++) {
    if (j === baseIdx) continue;
    const targetDist = new Map<string, number>();
    const targetAyahs = corpus[j].ayahs || [];
    const targetTotal = targetAyahs.length || 1;
    for (const ayah of targetAyahs) {
      const k = classifyLevel1VerseEnding(getAyahFeatures(ayah), config).key;
      targetDist.set(k, (targetDist.get(k) || 0) + 1 / targetTotal);
    }

    const sharedCategories: { key: string; pctBase: number; pctTarget: number }[] = [];
    for (const [k, pB] of baseDist.entries()) {
      const pT = targetDist.get(k);
      if (pT !== undefined) {
        sharedCategories.push({
          key: k,
          pctBase: Number((pB * 100).toFixed(1)),
          pctTarget: Number((pT * 100).toFixed(1))
        });
      }
    }
    sharedCategories.sort((a, b) => Math.min(b.pctBase, b.pctTarget) - Math.min(a.pctBase, a.pctTarget));

    results.push({
      surahNumber: surahNumbers[j],
      surahName: surahNames[j],
      similarity: matrix[baseIdx][j],
      dominantKey: dominantKeys[j],
      sharedCategories: sharedCategories.slice(0, 4)
    });
  }

  results.sort((a, b) => b.similarity - a.similarity || a.surahNumber - b.surahNumber);
  return results.slice(0, limit);
}

// LocalStorage Persistence Helpers
export function loadLevel1StandardsStorage(): Level1StandardsStorage {
  const fallback: Level1StandardsStorage = {
    version: STORAGE_VERSION,
    activeProfileId: BUILT_IN_LEVEL1_PRESETS[0].id,
    activeConfig: cloneLevel1Config(DEFAULT_LEVEL1_CONFIG),
    customProfiles: []
  };

  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(LEVEL1_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Level1StandardsStorage>;
    if (!parsed || typeof parsed !== 'object' || !parsed.activeConfig) return fallback;

    const mergedConfig: Level1StandardConfig = {
      groupingCriterion: parsed.activeConfig.groupingCriterion || DEFAULT_LEVEL1_CONFIG.groupingCriterion,
      granularity: parsed.activeConfig.granularity || DEFAULT_LEVEL1_CONFIG.granularity,
      diacritics: {
        ...DEFAULT_LEVEL1_CONFIG.diacritics,
        ...(parsed.activeConfig.diacritics || {})
      },
      normalization: {
        ...DEFAULT_LEVEL1_CONFIG.normalization,
        ...(parsed.activeConfig.normalization || {})
      },
      customParams: {
        ...DEFAULT_LEVEL1_CONFIG.customParams,
        ...(parsed.activeConfig.customParams || {})
      }
    };

    return {
      version: STORAGE_VERSION,
      activeProfileId: parsed.activeProfileId || 'custom_unsaved',
      activeConfig: mergedConfig,
      customProfiles: Array.isArray(parsed.customProfiles) ? parsed.customProfiles : []
    };
  } catch {
    return fallback;
  }
}

export function saveLevel1StandardsStorage(storage: Level1StandardsStorage): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LEVEL1_STORAGE_KEY, JSON.stringify(storage));
  } catch {
    // Ignore storage quota errors
  }
}

export function createCustomLevel1Profile(
  name: string,
  description: string,
  config: Level1StandardConfig
): Level1StandardProfile {
  const now = new Date().toISOString();
  const cloned = cloneLevel1Config(config);
  return {
    id: `custom_l1_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    description: description.trim() || 'معيار مخصص محفوظ للمستوى الأول',
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
    config: cloned,
    hash: getLevel1ConfigHash(cloned)
  };
}

export function describeActiveLevel1Config(config: Level1StandardConfig): {
  summaryLines: string[];
  activeFlagsCount: number;
} {
  const d = config.diacritics;
  const n = config.normalization;
  const activeD: string[] = [];
  if (d.ignoreDiacritics) activeD.push('تجاهل التشكيل السطحي');
  if (d.preserveShortVowels) activeD.push('حفظ الحركات القصيرة');
  if (d.preserveMadd) activeD.push('حفظ المدود مستقلة');
  if (d.preserveSukun) activeD.push('تمييز السكون');
  if (d.preserveShaddah) activeD.push('تمييز المشدد');
  if (d.preserveTanween) activeD.push('تمييز التنوين');

  const activeN: string[] = [];
  if (n.unifyTaaMarbutah) activeN.push('ة ← ه');
  if (n.unifyAlifMaqsurah) activeN.push('ى ← ا');
  if (n.normalizeTanweenFathAlif) activeN.push('ـًا ← ا');
  if (n.stripAttachedPronouns) activeN.push('تجريد الضمائر المتصلة');
  if (n.collapseMaddAndLeen) activeN.push('دمج المد واللين');
  if (n.flattenShaddah) activeN.push('تخفيف الشدة');

  const granularityLabel =
    config.granularity === 'broad'
      ? 'تجميع واسع'
      : config.granularity === 'subdivided'
        ? 'تجميع مع تقسيمات فرعية'
        : 'تصنيف تفصيلي دون دمج';

  return {
    summaryLines: [
      `التجميع: ${config.groupingCriterion}`,
      `التفصيل: ${granularityLabel}`,
      `الحركات: ${activeD.length > 0 ? activeD.join(' · ') : 'بلا تمييز إضافي'}`,
      `التطبيع: ${activeN.length > 0 ? activeN.join(' · ') : 'إبقاء كامل الفروق'}`
    ],
    activeFlagsCount: activeD.length + activeN.length
  };
}
