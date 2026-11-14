import { QuranAyah, QuranSurahCorpus } from '../types';
import { ARABIC_LETTER_NAMES } from './arabic';
import {
  AttachedPronounInfo,
  BUILT_IN_LEVEL1_PRESETS,
  DEFAULT_LEVEL1_CONFIG,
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

const LEVEL1_STORAGE_KEY = 'surah_fingerprint_verse_endings_level1_v1';
const STORAGE_VERSION = 1;

const HAMZA_CHARS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ', 'آ']);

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

function detectAttachedPronoun(units: OrthographicLetterUnit[]): AttachedPronounInfo | null {
  if (units.length < 3) return null;
  const bare = units.map(u => u.ch).join('');
  if (LAFZ_AL_JALALAH_PROTECTED.has(bare)) return null;

  // Check multi-letter pronouns first: همو, كما, هما, هم, كم, هن, كن, نا, ها, ني
  const multiCandidates = ['همو', 'كما', 'هما', 'هم', 'كم', 'هن', 'كن', 'ها', 'نا', 'ني'];
  for (const suffix of multiCandidates) {
    if (bare.endsWith(suffix) && units.length - suffix.length >= 2) {
      // Avoid stripping part of common plural nouns/verbs ending in نا/ون/ين (only strip -نا if clearly preceded by verb/noun or -ها/-هم/-كم)
      if (suffix === 'نا' && bare.endsWith('ينا')) continue;
      if (suffix === 'ني' && (bare.endsWith('اني') || bare.endsWith('وني') || bare.endsWith('يني'))) continue;
      return {
        suffix: `ـ${suffix}`,
        bareSuffix: suffix,
        stemUnitsCount: units.length - suffix.length
      };
    }
  }

  // Single-letter trailing attached pronoun (-ه / -ك)
  const last = units[units.length - 1];
  const pen = units[units.length - 2];
  if (
    last.ch === 'ه' &&
    units.length >= 4 &&
    !last.tanweenFath &&
    !last.tanweenDamm &&
    !last.tanweenKasr &&
    !pen.sukun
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
  targetUnits: OrthographicLetterUnit[]
): {
  spokenCoda: string;
  prevSegmentKind:
    | 'none'
    | 'madd_alif'
    | 'madd_waw'
    | 'madd_yaa'
    | 'leen_waw'
    | 'leen_yaa'
    | 'sukun_consonant'
    | 'short_vowel';
  prevVowelMark: 'fatha' | 'damma' | 'kasra' | 'sukun' | 'none';
  prevLetter: string;
  codaShaddah: boolean;
} {
  if (targetUnits.length === 0) {
    return {
      spokenCoda: 'غير مصنف',
      prevSegmentKind: 'none',
      prevVowelMark: 'none',
      prevLetter: '',
      codaShaddah: false
    };
  }

  const last = targetUnits[targetUnits.length - 1];
  const pen = targetUnits.length >= 2 ? targetUnits[targetUnits.length - 2] : null;
  const prePen = targetUnits.length >= 3 ? targetUnits[targetUnits.length - 3] : null;

  let spokenCoda = HAMZA_CHARS.has(last.ch) ? 'ء' : last.ch;
  if (last.ch === 'ة') spokenCoda = 'ه';
  else if (last.ch === 'ى') spokenCoda = 'ا';
  else if (last.ch === 'ا' && pen && pen.ch === 'و') spokenCoda = 'و';

  let prevSegmentKind:
    | 'none'
    | 'madd_alif'
    | 'madd_waw'
    | 'madd_yaa'
    | 'leen_waw'
    | 'leen_yaa'
    | 'sukun_consonant'
    | 'short_vowel' = 'short_vowel';
  let prevVowelMark: 'fatha' | 'damma' | 'kasra' | 'sukun' | 'none' = 'none';
  let prevLetter = pen ? (HAMZA_CHARS.has(pen.ch) ? 'ء' : pen.ch) : '';

  if (!pen) {
    prevSegmentKind = 'none';
  } else if (last.ch === 'ا' && pen.ch === 'و') {
    prevSegmentKind = 'madd_waw';
    prevVowelMark = 'damma';
    prevLetter = prePen ? prePen.ch : 'و';
  } else if (last.ch === 'ا' || last.ch === 'ى' || last.ch === 'ة') {
    prevSegmentKind = 'madd_alif';
    prevVowelMark = pen.fatha ? 'fatha' : pen.kasra ? 'kasra' : pen.damma ? 'damma' : 'fatha';
  } else if (pen.ch === 'ا' || pen.daggerAlif) {
    prevSegmentKind = 'madd_alif';
    prevVowelMark = 'fatha';
  } else if (pen.ch === 'و') {
    const isLeen = !pen.damma && (pen.sukun || !!prePen?.fatha) && !prePen?.damma;
    prevSegmentKind = isLeen ? 'leen_waw' : 'madd_waw';
    prevVowelMark = isLeen ? 'fatha' : 'damma';
  } else if (pen.ch === 'ي') {
    const isLeen = !pen.kasra && (pen.sukun || !!prePen?.fatha) && !prePen?.kasra;
    prevSegmentKind = isLeen ? 'leen_yaa' : 'madd_yaa';
    prevVowelMark = isLeen ? 'fatha' : 'kasra';
  } else if (pen.sukun) {
    prevSegmentKind = 'sukun_consonant';
    prevVowelMark = prePen?.kasra ? 'kasra' : prePen?.damma ? 'damma' : 'fatha';
  } else {
    prevSegmentKind = 'short_vowel';
    prevVowelMark = pen.kasra ? 'kasra' : pen.damma ? 'damma' : 'fatha';
  }

  return {
    spokenCoda,
    prevSegmentKind,
    prevVowelMark,
    prevLetter,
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
        stemSpokenCoda: 'غير مصنف',
        stemPrevSegmentKind: 'none',
        stemPrevVowelMark: 'none',
        stemCodaShaddah: false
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

  const attachedPronoun = canonical.isMuqattaah ? null : detectAttachedPronoun(units);

  const endsWithTaaMarbutah = lastUnit?.ch === 'ة';
  const endsWithAlifMaqsurah = lastUnit?.ch === 'ى';
  const endsWithAlifFariqah = Boolean(lastUnit?.ch === 'ا' && penUnit?.ch === 'و');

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
  let codaShaddah = Boolean(lastUnit?.shaddah);
  let muqattaahSpokenWord: string | undefined;

  if (canonical.isMuqattaah) {
    const muq = MUQATTAAT_SPOKEN[canonical.normalizedLastWord];
    muqattaahSpokenWord = muq?.word || 'حرف';
    spokenCoda = canonical.rhymeLetter;
    prevSegmentKind = canonical.rhymeLetter === 'ا' ? 'none' : 'madd_alif';
    prevVowelMark = canonical.rhymeLetter === 'ا' ? 'fatha' : 'fatha';
    prevLetter = 'ا';
    codaShaddah = false;
  } else {
    const inferred = inferSegmentFromPhonUnits(units);
    spokenCoda = canonical.rhymeLetter;
    prevSegmentKind = inferred.prevSegmentKind;
    prevVowelMark = inferred.prevVowelMark;
    prevLetter = inferred.prevLetter;

    // Explicit check for Lafz al-Jalalah (لِّلَّهِ / ٱللَّهِ) -> long Alif before ه
    if (bareWord === 'لله' || bareWord.endsWith('الله')) {
      prevSegmentKind = 'madd_alif';
      prevVowelMark = 'fatha';
    } else if (penUnit?.daggerAlif) {
      prevSegmentKind = 'madd_alif';
      prevVowelMark = 'fatha';
    } else if (lastUnit?.ch === 'ا' && penUnit && penUnit.ch !== 'و') {
      // Ending in madd Alif -> preceding consonant is onset
      prevSegmentKind = 'madd_alif';
      prevVowelMark = 'fatha';
      prevLetter = penUnit.ch;
    } else if (lastUnit?.ch === 'ى') {
      prevSegmentKind = 'madd_alif';
      prevVowelMark = 'fatha';
    }

    if (attachedPronoun) {
      prevSegmentKind = 'pronoun_prefix';
    }
  }

  const stemUnits = attachedPronoun ? units.slice(0, attachedPronoun.stemUnitsCount) : units;
  const stemInferred = inferSegmentFromPhonUnits(stemUnits);

  const features: VerseEndingFeatures = {
    rawText,
    rawLastWord,
    displayLastWord: canonical.lastWord,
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
      codaIsAlifMaqsurah: endsWithAlifMaqsurah && canonical.rhymeLetter === 'ا',
      codaHasTanweenFath: endsWithTanweenFath,
      codaHasTanween: codaTanweenType !== 'none',
      codaTanweenType,
      codaShaddah,
      codaFinalHarakah,
      prevSegmentKind,
      prevVowelMark,
      prevLetter,
      stemSpokenCoda: stemInferred.spokenCoda,
      stemPrevSegmentKind: stemInferred.prevSegmentKind,
      stemPrevVowelMark: stemInferred.prevVowelMark,
      stemCodaShaddah: stemInferred.codaShaddah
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
  diacritics: Level1StandardConfig['diacritics'],
  normalization: Level1StandardConfig['normalization'],
  isLastUnit: boolean
): string {
  let out = unit.ch;

  if (diacritics.preserveShaddah && !normalization.flattenShaddah && unit.shaddah) {
    out += '\u0651';
  }

  // Tanween handling is controlled independently by preserveTanween
  if (diacritics.preserveTanween) {
    if (unit.tanweenFath) return out + '\u064B';
    if (unit.tanweenDamm) return out + '\u064C';
    if (unit.tanweenKasr) return out + '\u064D';
  }

  // Short vowels vs surface diacritics:
  // - ignoreDiacritics === false captures the surface inflectional mark on the final letter (even if preserveShortVowels === false),
  //   while preserveShortVowels === true preserves short vowel distinctions across ALL letters in the ending!
  const includeVowelOnThisUnit =
    diacritics.preserveShortVowels || (!diacritics.ignoreDiacritics && isLastUnit);

  if (includeVowelOnThisUnit) {
    if (unit.fatha) out += '\u064E';
    else if (unit.damma) out += '\u064F';
    else if (unit.kasra) out += '\u0650';
  }

  if (diacritics.preserveSukun && unit.sukun) {
    out += '\u0652';
  }

  if (diacritics.preserveMadd) {
    if (unit.daggerAlif) out += '\u0670';
    if (unit.maddah) out += '\u0653';
  }

  return out;
}

function classifyOrthographicSlice(
  features: VerseEndingFeatures,
  config: Level1StandardConfig,
  charLimit: number | 'full'
): { key: string; label: string; parentGroup: string; subKey: string } {
  const { diacritics, normalization, granularity } = config;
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
      // Unify tanween-fath + iwad alif into plain ا
      units[units.length - 2] = { ...units[units.length - 2], tanweenFath: false };
      lastU.ch = 'ا';
      lastU.tanweenFath = false;
    }
  }

  // 4. Optional collapse of internal Madd/Leen carriers before final consonant (unifies ا/و/ي -> ـ[مد])
  let collapsedPreCodaMadd = false;
  if (normalization.collapseMaddAndLeen && units.length >= 3) {
    const pen = units[units.length - 2];
    const last = units[units.length - 1];
    if ((pen.ch === 'ا' || pen.ch === 'و' || pen.ch === 'ي') && last.ch !== 'ا' && last.ch !== 'و' && last.ch !== 'ي') {
      collapsedPreCodaMadd = true;
    }
  }

  const totalLen = units.length;
  const sliceCount = charLimit === 'full' ? totalLen : Math.min(charLimit, totalLen);
  const sliced = units.slice(totalLen - sliceCount);

  const renderedChars = sliced.map((u, idx) =>
    renderUnitMarks(u, diacritics, normalization, idx === sliced.length - 1)
  );

  // If collapseMaddAndLeen targets the pre-final weak letter, unify carrier cleanly
  const finalStr = renderedChars
    .map((token, idx) => {
      const base = sliced[idx].ch;
      if (idx === sliced.length - 2 && (base === 'ا' || base === 'و' || base === 'ي')) {
        if (collapsedPreCodaMadd) return 'ـ[مد]';
      }
      return token;
    })
    .join('');

  const prefix = charLimit === 'full' ? '' : sliced.length < totalLen ? 'ـ' : '';
  const primaryKey = `${prefix}${finalStr}` || features.rawLastWord;
  const parentGroup = sliced[sliced.length - 1]?.ch || features.phonological.canonicalRawiy;

  // Sub-key carries richer orthographic detail when granularity === 'subdivided' or 'detailed_no_merge'
  const richSlice = units
    .slice(Math.max(0, totalLen - (charLimit === 'full' ? totalLen : Math.min(charLimit + 1, totalLen))))
    .map(u => `${u.ch}${u.shaddah ? '\u0651' : ''}${u.tanweenFath ? '\u064B' : u.tanweenDamm ? '\u064C' : u.tanweenKasr ? '\u064D' : u.fatha ? '\u064E' : u.damma ? '\u064F' : u.kasra ? '\u0650' : u.sukun ? '\u0652' : ''}`)
    .join('');
  const detailedSubKey = `${totalLen > sliceCount ? 'ـ' : ''}${richSlice}`;

  if (granularity === 'detailed_no_merge') {
    return {
      key: detailedSubKey || primaryKey,
      label: detailedSubKey || primaryKey,
      parentGroup,
      subKey: detailedSubKey
    };
  }

  return {
    key: primaryKey,
    label: primaryKey,
    parentGroup,
    subKey: detailedSubKey
  };
}

function buildPhonologicalSegment(
  features: VerseEndingFeatures,
  config: Level1StandardConfig,
  mode: 'rawiy' | 'rawiy_with_prev' | 'phonetic_ending' | 'custom_phon'
): { key: string; label: string; parentGroup: string; subKey: string } {
  const { diacritics, normalization, granularity, customParams } = config;
  const ph = features.phonological;
  const or = features.orthographic;

  const useStem = normalization.stripAttachedPronouns && or.attachedPronoun !== null;
  let coda = useStem ? ph.stemSpokenCoda : ph.spokenCoda;
  const prevKind = useStem ? ph.stemPrevSegmentKind : ph.prevSegmentKind;
  const prevVowel = useStem ? ph.stemPrevVowelMark : ph.prevVowelMark;
  const codaShaddah = useStem ? ph.stemCodaShaddah : ph.codaShaddah;

  // Apply independent normalization rules on coda
  if (!useStem) {
    if (ph.codaIsTaaMarbutah) {
      coda = normalization.unifyTaaMarbutah ? 'ه' : 'ة';
    }
    if (ph.codaIsAlifMaqsurah) {
      coda = normalization.unifyAlifMaqsurah ? 'ا' : 'ى';
    }
    if (ph.codaHasTanweenFath && !normalization.normalizeTanweenFathAlif) {
      coda = or.units.length >= 2 && (or.units[or.units.length - 1].ch === 'ا' || or.units[or.units.length - 1].ch === 'ى')
        ? `${HAMZA_CHARS.has(or.units[or.units.length - 2].ch) ? 'ء' : or.units[or.units.length - 2].ch}ًا`
        : `${coda}ً`;
    }
  }

  // Apply independent Shaddah handling
  const shaddahMark =
    !normalization.flattenShaddah && diacritics.preserveShaddah && codaShaddah ? '\u0651' : '';

  // Apply independent Tanween marker when preserveTanween is enabled
  let tanweenSuffix = '';
  if (diacritics.preserveTanween && ph.codaHasTanween && !useStem) {
    if (ph.codaTanweenType === 'fath' && !coda.includes('\u064B')) tanweenSuffix = '\u064B';
    else if (ph.codaTanweenType === 'damm') tanweenSuffix = '\u064C';
    else if (ph.codaTanweenType === 'kasr') tanweenSuffix = '\u064D';
  }

  // Final harakah marker when ignoreDiacritics is OFF (and not already tanween-marked)
  let finalHarakahMark = '';
  const shouldIncludeFinalHarakah =
    (!diacritics.ignoreDiacritics &&
      (mode !== 'rawiy' || granularity === 'detailed_no_merge' || diacritics.preserveShortVowels)) ||
    (mode === 'custom_phon' && customParams.includeFinalHarakah);

  if (shouldIncludeFinalHarakah && !tanweenSuffix && !useStem) {
    if (ph.codaFinalHarakah === 'fatha') finalHarakahMark = '\u064E';
    else if (ph.codaFinalHarakah === 'damma') finalHarakahMark = '\u064F';
    else if (ph.codaFinalHarakah === 'kasra') finalHarakahMark = '\u0650';
    else if (diacritics.preserveSukun && ph.codaFinalHarakah === 'sukun') finalHarakahMark = '\u0652';
  }

  // Build preceding segment string governed independently by diacritics & normalization
  const resolvePrevPrefix = (includePrev: boolean, keepPrevCarrierForMode: boolean): string => {
    if (!includePrev) return '';
    if (ph.isMuqattaah) {
      if (normalization.collapseMaddAndLeen && !keepPrevCarrierForMode) return '';
      return diacritics.preserveMadd || keepPrevCarrierForMode ? 'ـَا' : 'ـا';
    }

    if (prevKind === 'madd_alif') {
      if (normalization.collapseMaddAndLeen && !keepPrevCarrierForMode) return '';
      return diacritics.preserveMadd ? 'ـَا' : 'ـا';
    }
    if (prevKind === 'madd_waw') {
      if (coda === 'و') return diacritics.preserveMadd ? 'ـُو' : 'و';
      if (normalization.collapseMaddAndLeen && !keepPrevCarrierForMode) return '';
      return diacritics.preserveMadd ? 'ـُو' : 'ـو';
    }
    if (prevKind === 'madd_yaa') {
      if (coda === 'ي') return diacritics.preserveMadd ? 'ـِي' : 'ي';
      if (normalization.collapseMaddAndLeen && !keepPrevCarrierForMode) return '';
      return diacritics.preserveMadd ? 'ـِي' : 'ـي';
    }
    if (prevKind === 'leen_waw') {
      if (normalization.collapseMaddAndLeen) {
        return keepPrevCarrierForMode ? 'ـو' : '';
      }
      const sukunPart = diacritics.preserveSukun ? '\u0652' : '';
      return diacritics.preserveMadd ? `ـَو${sukunPart}` : 'ـو(لين)';
    }
    if (prevKind === 'leen_yaa') {
      if (normalization.collapseMaddAndLeen) {
        return keepPrevCarrierForMode ? 'ـي' : '';
      }
      const sukunPart = diacritics.preserveSukun ? '\u0652' : '';
      return diacritics.preserveMadd ? `ـَي${sukunPart}` : 'ـي(لين)';
    }
    if (prevKind === 'sukun_consonant') {
      const vChar = diacritics.preserveShortVowels
        ? prevVowel === 'kasra'
          ? '\u0650'
          : prevVowel === 'damma'
            ? '\u064F'
            : '\u064E'
        : '';
      return diacritics.preserveSukun ? `ـ${vChar}ـ\u0652` : `ـ${vChar}`;
    }
    if (prevKind === 'pronoun_prefix' && or.attachedPronoun) {
      const vChar = diacritics.preserveShortVowels
        ? prevVowel === 'kasra'
          ? '\u0650'
          : prevVowel === 'damma'
            ? '\u064F'
            : '\u064E'
        : '';
      return `ـ${ph.prevLetter}${vChar}`;
    }
    // short_vowel
    if (diacritics.preserveShortVowels) {
      if (prevVowel === 'fatha') return 'ـَ';
      if (prevVowel === 'damma') return 'ـُ';
      if (prevVowel === 'kasra') return 'ـِ';
    }
    return '';
  };

  // Compute rich phonological subKey (used for subdivided & detailed_no_merge)
  const richPrev = resolvePrevPrefix(true, true) || (prevVowel === 'fatha' ? 'ـَ' : prevVowel === 'damma' ? 'ـُ' : prevVowel === 'kasra' ? 'ـِ' : 'ـ');
  const richCoda = `${coda}${codaShaddah ? '\u0651' : ''}`;
  const richSubKey =
    coda === 'ا' || coda === 'ى' || coda === 'و' || coda === 'ي'
      ? ph.canonicalLevel2Pattern
      : `${richPrev}${richCoda}`.startsWith('ـ')
        ? `${richPrev}${richCoda}`
        : `ـ${richPrev}${richCoda}`;

  if (mode === 'rawiy') {
    // Classic Rawiy base + whatever independent toggles the researcher activated
    let key = `${coda}${shaddahMark}${tanweenSuffix}${finalHarakahMark}`;
    if (diacritics.preserveSukun && prevKind === 'sukun_consonant') {
      key = `ـْ${key}`;
    }
    if (diacritics.preserveShortVowels && prevKind === 'short_vowel') {
      const sv = prevVowel === 'kasra' ? 'ـِ' : prevVowel === 'damma' ? 'ـُ' : 'ـَ';
      key = `${sv}${key}`;
    }
    if (diacritics.preserveMadd && !normalization.collapseMaddAndLeen && (prevKind === 'madd_alif' || prevKind === 'madd_waw' || prevKind === 'madd_yaa' || prevKind === 'leen_waw' || prevKind === 'leen_yaa')) {
      const mTag =
        prevKind === 'madd_alif'
          ? 'ـَا'
          : prevKind === 'madd_waw'
            ? 'ـُو'
            : prevKind === 'madd_yaa'
              ? 'ـِي'
              : prevKind === 'leen_waw'
                ? 'ـَوْ'
                : 'ـَيْ';
      if (!coda.startsWith(mTag.slice(-1))) {
        key = `${mTag}${key}`;
      }
    }

    if (granularity === 'detailed_no_merge') {
      const detailed = `${ph.canonicalLevel2Pattern}${finalHarakahMark}`;
      return {
        key: detailed,
        label: detailed,
        parentGroup: coda,
        subKey: ph.canonicalLevel2Pattern
      };
    }

    const label =
      key === coda && ARABIC_LETTER_NAMES[coda]
        ? `${coda}`
        : key;

    return {
      key,
      label,
      parentGroup: coda,
      subKey: ph.canonicalLevel2Pattern
    };
  }

  if (mode === 'rawiy_with_prev' || mode === 'phonetic_ending' || mode === 'custom_phon') {
    const includePrev = mode === 'custom_phon' ? customParams.includePrevSegment : true;
    const keepCarrier = mode === 'rawiy_with_prev';
    let prev = resolvePrevPrefix(includePrev, keepCarrier);

    if (
      (mode === 'rawiy_with_prev' || mode === 'phonetic_ending') &&
      granularity === 'broad' &&
      !diacritics.preserveShortVowels &&
      prevKind === 'short_vowel'
    ) {
      prev = 'ـ';
    }

    let assembled = '';
    if ((coda === 'ا' || coda === 'ى') && ph.prevLetter && (prevKind === 'madd_alif' || prevKind === 'none') && mode === 'phonetic_ending') {
      assembled = `ـ${ph.prevLetter}${shaddahMark}َا`.replace(/ا$/, coda);
    } else if (coda === 'و' && prevKind === 'madd_waw') {
      assembled = `ـُو${or.endsWithAlifFariqah && !normalization.normalizeTanweenFathAlif ? 'ا' : ''}`;
    } else if (coda === 'ي' && prevKind === 'madd_yaa') {
      assembled = `ـِي${shaddahMark}`;
    } else {
      const prefix = prev ? (prev.startsWith('ـ') ? prev : `ـ${prev}`) : 'ـ';
      assembled = `${prefix}${coda}${shaddahMark}${tanweenSuffix}${finalHarakahMark}`;
    }

    if (granularity === 'detailed_no_merge') {
      const exactKey =
        diacritics.preserveTanween || !diacritics.ignoreDiacritics
          ? `${ph.canonicalLevel2Pattern}${finalHarakahMark}`
          : ph.canonicalLevel2Pattern;
      return {
        key: exactKey,
        label: exactKey,
        parentGroup: coda,
        subKey: ph.canonicalLevel2Pattern
      };
    }

    return {
      key: assembled,
      label: assembled,
      parentGroup: coda,
      subKey: richSubKey
    };
  }

  return {
    key: coda,
    label: coda,
    parentGroup: coda,
    subKey: ph.canonicalLevel2Pattern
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
      harakah: features.harakah,
      isUnclassified: true,
      unclassifiedReason: features.invalidReason
    };
  }

  let res: { key: string; label: string; parentGroup: string; subKey: string };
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
    parentGroup: res.parentGroup,
    subKey: res.subKey,
    basisType,
    level2Pattern: features.phonological.canonicalLevel2Pattern,
    canonicalRawiy: features.phonological.canonicalRawiy,
    lastWord: features.displayLastWord,
    rawLastWord: features.rawLastWord,
    harakah: features.harakah,
    isUnclassified: false
  };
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
        parentGroup: classified.parentGroup,
        basisType: classified.basisType,
        count: 0,
        subCounts: new Map<string, number>(),
        isUnclassified: classified.isUnclassified,
        reason: classified.unclassifiedReason
      };
      counts.set(classified.key, entry);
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

  const dom = categories[0] || { key: '-', label: '-', count: 0, percentage: 0 };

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
