import { QuranAyah } from '../types';

export type Level1GroupingCriterion =
  | 'rawiy'
  | 'rawiy_with_prev'
  | 'last_2_chars'
  | 'last_3_chars'
  | 'last_4_chars'
  | 'full_word_ending'
  | 'phonetic_ending'
  | 'custom';

export type Level1Granularity = 'broad' | 'subdivided' | 'detailed_no_merge';

export interface Level1DiacriticsConfig {
  /** تجاهل الحركات والتشكيل السطحي في البناء الحرفي وعلامة الإعراب الأخيرة */
  ignoreDiacritics: boolean;
  /** اعتبار الحركات القصيرة (الفتحة/الضمة/الكسرة) فروقاً مستقلة */
  preserveShortVowels: boolean;
  /** اعتبار حروف المد (ا/و/ي) فروقاً مستقلة */
  preserveMadd: boolean;
  /** التمييز بين السكون والحركة */
  preserveSukun: boolean;
  /** التمييز بين المشدد وغير المشدد */
  preserveShaddah: boolean;
  /** التمييز بين التنوين والحركات العادية */
  preserveTanween: boolean;
}

export interface Level1NormalizationConfig {
  /** دمج التاء المربوطة مع الهاء (ة ← ه) */
  unifyTaaMarbutah: boolean;
  /** دمج الألف المقصورة مع الألف (ى ← ا) */
  unifyAlifMaqsurah: boolean;
  /** تطبيع تنوين الفتح والألف التابعة له إلى ألف عوض (ـًا ← ا) */
  normalizeTanweenFathAlif: boolean;
  /** تجريد الضمائر المتصلة الظاهرة (-هم / -كم / -ها / -ه / -كَ / -ي) بقواعد محافظة عند الوقف (تجريد سطحي للضمير، وليس استخراج جذر صرفي) */
  stripAttachedPronouns: boolean;
  /** دمج حروف المد واللين السابقة لحرف الروي */
  collapseMaddAndLeen: boolean;
  /** تخفيف الحروف المشددة (Cّ ← C) */
  flattenShaddah: boolean;
}

export type EffectiveMaddLeenMode =
  | 'full_distinct'
  | 'leen_merged_to_madd'
  | 'madd_unmarked_leen_distinct'
  | 'all_collapsed';

export interface EffectiveLevel1Rules {
  /** إظهار الحركة الإعرابية/الوقفية الأخيرة على الحرف الأخير (يتحكم بها ignoreDiacritics أو customParams.includeFinalHarakah) */
  includeFinalHarakah: boolean;
  /** إظهار الحركات القصيرة الداخلية/السابقة للحرف الأخير (يتحكم بها preserveShortVowels مستقلةً عن ignoreDiacritics) */
  includeInternalShortVowels: boolean;
  /** تمييز التشديد الفعلي: flattenShaddah يغلب preserveShaddah عند التضارب */
  effectiveShaddah: boolean;
  /** تمييز تنوين الضم والكسر */
  effectiveTanweenDammKasr: boolean;
  /** إبقاء تنوين الفتح والألف التابعة له: normalizeTanweenFathAlif: true يوحّد ـًا ← ا ويغلب preserveTanween في تنوين الفتح */
  preserveTanweenFathMarker: boolean;
  /** نمط التعامل رباعي الحالات مع المد واللين */
  maddLeenMode: EffectiveMaddLeenMode;
  /** تمييز السكون */
  effectiveSukun: boolean;
  /** قائمة التضاربات الظاهرة عند الجمع بين مفاتيح متعاكسة */
  conflicts: string[];
}

export interface Level1CustomParams {
  /** الأساس التحليلي: صوتي (عند الوقف) أم رسمي/حرفي (بالكتابة) */
  basis: 'phonological' | 'orthographic';
  /** عدد الأحرف الخلفية في النمط الرسمي أو طول المقطع */
  charCount: 1 | 2 | 3 | 4;
  /** إدخال المقطع الصوتي السابق لحرف الروي */
  includePrevSegment: boolean;
  /** إدخال حركة الحرف الأخير (العلامة الوقفية/الإعرابية) */
  includeFinalHarakah: boolean;
}

export interface Level1StandardConfig {
  groupingCriterion: Level1GroupingCriterion;
  diacritics: Level1DiacriticsConfig;
  normalization: Level1NormalizationConfig;
  granularity: Level1Granularity;
  customParams: Level1CustomParams;
}

export interface Level1StandardProfile {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  createdAt: string;
  updatedAt: string;
  config: Level1StandardConfig;
  hash: string;
}

export interface Level1StandardsStorage {
  version: number;
  activeProfileId: string;
  activeConfig: Level1StandardConfig;
  customProfiles: Level1StandardProfile[];
}

export interface OrthographicLetterUnit {
  /** Base Arabic character */
  ch: string;
  shaddah: boolean;
  fatha: boolean;
  damma: boolean;
  kasra: boolean;
  sukun: boolean;
  tanweenFath: boolean;
  tanweenDamm: boolean;
  tanweenKasr: boolean;
  daggerAlif: boolean;
  maddah: boolean;
}

export interface AttachedPronounInfo {
  suffix: string;
  bareSuffix: string;
  stemUnitsCount: number;
}

/**
 * Immutable rich feature vector extracted once per ayah,
 * strictly separating Orthographic (رسمي/حرفي) from Phonological (صوتي/وقفي).
 */
export interface VerseEndingFeatures {
  rawText: string;
  rawLastWord: string;
  displayLastWord: string;
  normalizedLastWord?: string;
  harakah: string;
  isValid: boolean;
  invalidReason?: string;

  /** Stream 1: Orthographic features (written characters, strictly separated from phonology) */
  orthographic: {
    bareWord: string;
    units: OrthographicLetterUnit[];
    bareWithTanweenMarkers: string;
    endsWithTaaMarbutah: boolean;
    endsWithAlifMaqsurah: boolean;
    endsWithTanweenFath: boolean;
    hasTrailingIwadAlif: boolean;
    endsWithAlifFariqah: boolean;
    attachedPronoun: AttachedPronounInfo | null;
  };

  /** Stream 2: Phonological pause features (spoken units at Waqf) */
  phonological: {
    isMuqattaah: boolean;
    muqattaahSpokenWord?: string;
    canonicalRawiy: string;
    canonicalRawiyName: string;
    canonicalLevel2Pattern: string;
    /** Spoken final consonant/sound (may differ from written last letter: e.g. عسق -> ف, ة -> ه, ـُوا -> و) */
    spokenCoda: string;
    codaIsTaaMarbutah: boolean;
    codaIsAlifMaqsurah: boolean;
    codaHasTanweenFath: boolean;
    codaHasTanween: boolean;
    codaTanweenType: 'none' | 'fath' | 'damm' | 'kasr';
    codaShaddah: boolean;
    codaFinalHarakah: 'fatha' | 'damma' | 'kasra' | 'sukun' | 'tanween_fath' | 'tanween_damm' | 'tanween_kasr';
    /** Segment immediately preceding coda */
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
      | 'short_vowel'
      | 'pronoun_prefix';
    prevVowelMark: 'fatha' | 'damma' | 'kasra' | 'sukun' | 'none';
    prevLetter: string;
    prevLetterShaddah: boolean;
    /** Spoken stem coda when attached pronoun is stripped */
    stemSpokenCoda: string;
    stemPrevSegmentKind:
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
    stemPrevVowelMark: 'fatha' | 'damma' | 'kasra' | 'sukun' | 'none';
    stemPrevLetter: string;
    stemCodaShaddah: boolean;
    stemPrevLetterShaddah: boolean;
  };
}

export interface Level1ClassifiedItem {
  verseNumber: number;
  /** Primary Level 1 category key under active config */
  key: string;
  /** Human-readable category label */
  label: string;
  /** Independent UI rule annotation badge (never merged into word/ending text) */
  ruleBadge?: string;
  /** Parent Rawiy or structural root (used for sub-division & metadata) */
  parentGroup: string;
  /** Sub-segment key (e.g. 'ـُون' inside parentGroup 'ن') */
  subKey: string;
  /** Explicit methodological stream marker */
  basisType: 'phonological' | 'orthographic' | 'hybrid';
  /** Canonical Level 2 pattern kept strictly as reference metadata */
  level2Pattern: string;
  canonicalRawiy: string;
  lastWord: string;
  rawLastWord: string;
  normalizedLastWord?: string;
  harakah: string;
  isUnclassified: boolean;
  unclassifiedReason?: string;
}

export interface Level1SubSegmentStat {
  subKey: string;
  count: number;
  percentage: number;
  exactPercentage: number;
}

export interface Level1CategoryFrequency {
  key: string;
  label: string;
  ruleBadge?: string;
  parentGroup: string;
  basisType: 'phonological' | 'orthographic' | 'hybrid';
  count: number;
  percentage: number;
  exactPercentage: number;
  color: string;
  subSegments: Level1SubSegmentStat[];
  isUnclassified?: boolean;
  unclassifiedReason?: string;
}

export interface Level1ShiftPoint {
  verseNumber: number;
  fromKey: string;
  toKey: string;
}

export interface Level1SurahAnalysis {
  surahNumber: number;
  surahName: string;
  totalVerses: number;
  totalClassified: number;
  totalUnclassified: number;
  percentagesSum: number;
  roundedPercentagesSum: number;
  dominantKey: string;
  dominantLabel: string;
  dominantRuleBadge?: string;
  dominantCount: number;
  dominantPercentage: number;
  uniformityScore: number;
  rhymeType: 'monorhyme' | 'birhyme' | 'multirhyme';
  rhymeTypeLabel: string;
  categories: Level1CategoryFrequency[];
  shiftPoints: Level1ShiftPoint[];
  items: Level1ClassifiedItem[];
}

export interface Level1CorpusOccurrence {
  surahNumber: number;
  surahName: string;
  verseNumber: number;
  ayah: QuranAyah;
  lastWord: string;
  rawLastWord: string;
  categoryKey: string;
  subKey: string;
  canonicalRawiy: string;
  level2Pattern: string;
  harakah: string;
}

export interface Level1CorpusCategory {
  key: string;
  label: string;
  ruleBadge?: string;
  parentGroup: string;
  basisType: 'phonological' | 'orthographic' | 'hybrid';
  count: number;
  percentage: number;
  exactPercentage: number;
  surahsCount: number;
  color: string;
  subSegments: Level1SubSegmentStat[];
  isUnclassified: boolean;
  unclassifiedReason?: string;
  sampleOccurrences: Level1CorpusOccurrence[];
}

export interface Level1CorpusAnalysis {
  totalVerses: number;
  totalClassified: number;
  totalUnclassified: number;
  percentagesSum: number;
  roundedPercentagesSum: number;
  totalCategories: number;
  categories: Level1CorpusCategory[];
  configHash: string;
}

export interface Level1ComparisonSplitRow {
  categoryA: string;
  countA: number;
  pctA: number;
  splitsInto: {
    categoryB: string;
    count: number;
    pctOfA: number;
    pctOfCorpus: number;
  }[];
}

export interface Level1CriteriaComparison {
  totalVerses: number;
  configACategoriesCount: number;
  configBCategoriesCount: number;
  deltaCategories: number;
  topCategoriesA: { key: string; count: number; percentage: number }[];
  topCategoriesB: { key: string; count: number; percentage: number }[];
  splitBreakdown: Level1ComparisonSplitRow[];
}

export const DEFAULT_LEVEL1_CONFIG: Level1StandardConfig = {
  groupingCriterion: 'rawiy',
  diacritics: {
    ignoreDiacritics: true,
    preserveShortVowels: false,
    preserveMadd: false,
    preserveSukun: false,
    preserveShaddah: false,
    preserveTanween: false
  },
  normalization: {
    unifyTaaMarbutah: true,
    unifyAlifMaqsurah: true,
    normalizeTanweenFathAlif: true,
    stripAttachedPronouns: false,
    collapseMaddAndLeen: true,
    flattenShaddah: true
  },
  granularity: 'broad',
  customParams: {
    basis: 'phonological',
    charCount: 2,
    includePrevSegment: true,
    includeFinalHarakah: false
  }
};

export const LEVEL1_GROUPING_LABELS: Record<
  Level1GroupingCriterion,
  { title: string; subtitle: string; streamLabel: string }
> = {
  rawiy: {
    title: 'حرف الروي وحده',
    subtitle: 'يوحد الفواصل وفق آخر صوت منطوق عند الوقف.',
    streamLabel: 'صوتي (وقفي)'
  },
  rawiy_with_prev: {
    title: 'حرف الروي مع المقطع السابق',
    subtitle: 'يفصل مثل: ـُون، ـِين، ـَان، ـَوْف، ـَيْف تحت الروي.',
    streamLabel: 'صوتي (وقفي مقطعي)'
  },
  last_2_chars: {
    title: 'آخر حرفين',
    subtitle: 'استخلاص آخر حرفين مكتوبين من الكلمة الأخيرة (رسمي).',
    streamLabel: 'حرفي (رسمي)'
  },
  last_3_chars: {
    title: 'آخر ثلاثة أحرف',
    subtitle: 'استخلاص آخر 3 أحرف مكتوبة من الكلمة الأخيرة (رسمي).',
    streamLabel: 'حرفي (رسمي)'
  },
  last_4_chars: {
    title: 'آخر أربعة أحرف',
    subtitle: 'استخلاص آخر 4 أحرف مكتوبة من الكلمة الأخيرة (رسمي).',
    streamLabel: 'حرفي (رسمي)'
  },
  full_word_ending: {
    title: 'النهاية الحرفية الكاملة',
    subtitle: 'تصنيف الفاصلة بناءً على آخر كلمة مكتوبة بالكامل.',
    streamLabel: 'حرفي (رسمي)'
  },
  phonetic_ending: {
    title: 'النهاية الصوتية القابلة للتخصيص',
    subtitle: 'بناء النهاية الصوتية الوقفية استجابةً لخيارات التشكيل والتطبيع.',
    streamLabel: 'صوتي (مرن)'
  },
  custom: {
    title: 'معيار مخصص',
    subtitle: 'تركيب يدوي للأساس (صوتي/حرفي) وطول المقطع والحركات.',
    streamLabel: 'مخصص'
  }
};

export const BUILT_IN_LEVEL1_PRESETS: Level1StandardProfile[] = [
  {
    id: 'preset_classic_rawiy',
    name: 'حرف الروي القياسي (الافتراضي)',
    description: 'تصنيف المستوى الأول المعتمد: توحيد الفواصل وفق آخر صوت منطوق عند الوقف.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: DEFAULT_LEVEL1_CONFIG,
    hash: 'lvl1-classic-rawiy'
  },
  {
    id: 'preset_rawiy_prev_segment',
    name: 'حرف الروي + المقطع السابق (فصل ـون / ـين / ـان)',
    description: 'يفصل ـُون وـِين وـَان وما يماثلها مع حفظ التمييز بين المد واللين والحركات القصيرة.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      groupingCriterion: 'rawiy_with_prev',
      diacritics: {
        ignoreDiacritics: true,
        preserveShortVowels: true,
        preserveMadd: true,
        preserveSukun: true,
        preserveShaddah: true,
        preserveTanween: false
      },
      normalization: {
        unifyTaaMarbutah: true,
        unifyAlifMaqsurah: true,
        normalizeTanweenFathAlif: true,
        stripAttachedPronouns: false,
        collapseMaddAndLeen: false,
        flattenShaddah: false
      },
      granularity: 'subdivided',
      customParams: {
        basis: 'phonological',
        charCount: 2,
        includePrevSegment: true,
        includeFinalHarakah: false
      }
    },
    hash: 'lvl1-rawiy-with-prev'
  },
  {
    id: 'preset_last_2_ortho',
    name: 'آخر حرفين (تحليل رسمي/حرفي)',
    description: 'تصنيف شكلي يعتمد آخر حرفين مكتوبين مع الحفاظ على التاء المربوطة والألف المقصورة.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      groupingCriterion: 'last_2_chars',
      diacritics: {
        ignoreDiacritics: true,
        preserveShortVowels: false,
        preserveMadd: true,
        preserveSukun: false,
        preserveShaddah: false,
        preserveTanween: false
      },
      normalization: {
        unifyTaaMarbutah: false,
        unifyAlifMaqsurah: false,
        normalizeTanweenFathAlif: false,
        stripAttachedPronouns: false,
        collapseMaddAndLeen: false,
        flattenShaddah: true
      },
      granularity: 'broad',
      customParams: {
        basis: 'orthographic',
        charCount: 2,
        includePrevSegment: false,
        includeFinalHarakah: false
      }
    },
    hash: 'lvl1-last-2-ortho'
  },
  {
    id: 'preset_phonetic_detailed',
    name: 'التحليل الصوتي المرن (تفصيلي بلا دمج)',
    description: 'التحليل الصوتي الوقفي المنضبط: يحفظ الحركات الداخلية والمد واللين والتشديد والسكون وألف العوض دون دمج، ويسقط حركات الوصل وتنوين الضم والكسر ويقف على التاء المربوطة هاءً.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      groupingCriterion: 'phonetic_ending',
      diacritics: {
        ignoreDiacritics: true,
        preserveShortVowels: true,
        preserveMadd: true,
        preserveSukun: true,
        preserveShaddah: true,
        preserveTanween: false
      },
      normalization: {
        unifyTaaMarbutah: true,
        unifyAlifMaqsurah: false,
        normalizeTanweenFathAlif: true,
        stripAttachedPronouns: false,
        collapseMaddAndLeen: false,
        flattenShaddah: false
      },
      granularity: 'detailed_no_merge',
      customParams: {
        basis: 'phonological',
        charCount: 2,
        includePrevSegment: true,
        includeFinalHarakah: false
      }
    },
    hash: 'lvl1-phonetic-detailed'
  }
];
