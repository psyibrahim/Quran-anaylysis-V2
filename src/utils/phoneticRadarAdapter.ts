import type { QuranAyah, QuranSurahCorpus } from '../types';
import {
  checkPhoneticUnitRiwayahSupport,
  type PhoneticPauseMode,
  type PhoneticReasonBreakdown,
  type PhoneticRiwayah,
  type PhoneticStartMode,
  type PhoneticUnitBreakdown,
} from './phoneticUnits';
import {
  buildPhoneticUnitsRadarViewModel,
  getCanonicalHafsSurahAyahs,
  getOrComputeHafsCorpusPhoneticSummary,
  mapRadarPauseModeToPhoneticContext,
  PHONETIC_UNITS_METHODOLOGY_NOTICE,
  PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE,
  validateCanonicalHafsCorpus,
  type PhoneticUnitsCorpusComparison,
  type PhoneticUnitsNasalMetrics,
  type PhoneticUnitsRadarViewModel,
  type RadarPauseMode,
} from './phoneticUnitsAdapter';

export type SurahSourceScope = 'full_surah' | 'explicit_partial_ayahs';

/**
 * الجرد التشغيلي المغلق للصوامت العربية الـ 28 المحققة في محرك الوحدات الصوتية
 * (باستبعاد الألف المدية `'ا'` التي تنتمي حصراً لمجموعة الصوائت الطويلة `longVowelCounts` في مخرج الجوف).
 */
export const OPERATIONAL_CONSONANTS_28 = [
  'ء', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص',
  'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي',
] as const;

export type OperationalConsonant28 = (typeof OPERATIONAL_CONSONANTS_28)[number];

export const SHIDDAH_CONSONANTS: readonly OperationalConsonant28[] = [
  'ء', 'ب', 'ت', 'ج', 'د', 'ط', 'ق', 'ك',
]; // 8
export const BAYNIYYAH_CONSONANTS: readonly OperationalConsonant28[] = [
  'ر', 'ع', 'ل', 'م', 'ن',
]; // 5
export const RAKHAWAH_CONSONANTS: readonly OperationalConsonant28[] = [
  'ث', 'ح', 'خ', 'ذ', 'ز', 'س', 'ش', 'ص', 'ض', 'ظ', 'غ', 'ف', 'ه', 'و', 'ي',
]; // 15  (8 + 5 + 15 = 28)

export const HAMS_CONSONANTS: readonly OperationalConsonant28[] = [
  'ت', 'ث', 'ح', 'خ', 'س', 'ش', 'ص', 'ف', 'ك', 'ه',
]; // 10
export const JAHR_CONSONANTS: readonly OperationalConsonant28[] = [
  'ء', 'ب', 'ج', 'د', 'ذ', 'ر', 'ز', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ق', 'ل', 'م', 'ن', 'و', 'ي',
]; // 18  (10 + 18 = 28)

export const ISTIILA_CONSONANTS: readonly OperationalConsonant28[] = [
  'خ', 'ص', 'ض', 'ط', 'ظ', 'غ', 'ق',
]; // 7
export const ISTIFAL_CONSONANTS: readonly OperationalConsonant28[] = [
  'ء', 'ب', 'ت', 'ث', 'ج', 'ح', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ع', 'ف', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي',
]; // 21  (7 + 21 = 28)

export const ITBAQ_CONSONANTS: readonly OperationalConsonant28[] = [
  'ص', 'ض', 'ط', 'ظ',
]; // 4
export const INFITAH_CONSONANTS: readonly OperationalConsonant28[] = [
  'ء', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي',
]; // 24  (4 + 24 = 28)

export const SAFEER_CONSONANTS: readonly OperationalConsonant28[] = ['ز', 'س', 'ص']; // 3
export const QALQALAH_INTRINSIC_CONSONANTS: readonly OperationalConsonant28[] = ['ب', 'ج', 'د', 'ط', 'ق']; // 5

export const HALQ_CONSONANTS: readonly OperationalConsonant28[] = [
  'ء', 'ح', 'خ', 'ع', 'غ', 'ه',
]; // 6
export const LISAN_CONSONANTS: readonly OperationalConsonant28[] = [
  'ت', 'ث', 'ج', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ق', 'ك', 'ل', 'ن', 'ي',
]; // 18
export const SHAFATAN_CONSONANTS: readonly OperationalConsonant28[] = [
  'ب', 'ف', 'م', 'و',
]; // 4  (6 + 18 + 4 = 28)

const OPERATIONAL_CONSONANT_SET = new Set<string>(OPERATIONAL_CONSONANTS_28);

export interface PhoneticRatioMetric {
  numerator: number;
  denominator: number;
  count: number;
  percentage: number;
  exactPercentage: number;
}

export interface PhoneticRadarTraitsGroup {
  strength: {
    shiddah: PhoneticRatioMetric;
    bayniyyah: PhoneticRatioMetric;
    rakhawah: PhoneticRatioMetric;
  };
  voice: {
    hams: PhoneticRatioMetric;
    jahr: PhoneticRatioMetric;
  };
  elevation: {
    istiila: PhoneticRatioMetric;
    istifal: PhoneticRatioMetric;
  };
  occlusion: {
    itbaq: PhoneticRatioMetric;
    infitah: PhoneticRatioMetric;
  };
  special: {
    safeer: PhoneticRatioMetric;
    qalqalahIntrinsic: PhoneticRatioMetric;
  };
}

export interface PhoneticJawfMakhrajMetric extends PhoneticRatioMetric {
  alifCount: number;
  wawCount: number;
  yaaCount: number;
}

export interface PhoneticHalqMakhrajMetric extends PhoneticRatioMetric {
  baseHalqWithoutWaslCount: number;
  hamzatWaslRealizedCount: number;
}

export interface PhoneticLisanMakhrajMetric extends PhoneticRatioMetric {
  consonantsCount: number;
  leenYaaCount: number;
}

export interface PhoneticShafatanMakhrajMetric extends PhoneticRatioMetric {
  consonantsCount: number;
  leenWawCount: number;
}

export interface PhoneticRadarMakharijGroup {
  jawf: PhoneticJawfMakhrajMetric;
  halq: PhoneticHalqMakhrajMetric;
  lisan: PhoneticLisanMakhrajMetric;
  shafatan: PhoneticShafatanMakhrajMetric;
}

export interface PhoneticLeenIndicator {
  total: number;
  waw: number;
  yaa: number;
  denominatorMakharij: number;
  percentageOfMakharij: number;
  exactPercentageOfMakharij: number;
  per100Words: number;
  noteArabic: string;
}

export interface PhoneticKhayshoomIndicator extends PhoneticUnitsNasalMetrics {
  denominatorMakharij: number;
  denominatorConsonants: number;
  overlapPctOfMakharij: number;
  exactOverlapPctOfMakharij: number;
  overlapPctOfConsonants: number;
  exactOverlapPctOfConsonants: number;
  isNonExclusive: true;
  noteArabic: string;
}

export interface PhoneticRadarCoverageInfo {
  totalUnitsEmitted: number;
  totalRealizedUnits: number;
  classifiedInConsonantsCount: number;
  classifiedInMakharijCount: number;
  classifiedMakharijPctOfEmitted: number;
  classifiedConsonantsPctOfEmitted: number;
  byKind: PhoneticUnitBreakdown['byKind'];
  shortVowelsCount: number;
  silentCount: number;
  hamzatWaslDroppedCount: number;
  unresolvedCount: number;
  unresolvedPctOfEmitted: number;
  unresolvedBreakdown: PhoneticReasonBreakdown[];
  excludedCount: number;
  excludedBreakdown: PhoneticReasonBreakdown[];
  adapterFallbackCount: number;
  unmappedConsonantsCount: number;
  unmappedConsonantPhonemes: string[];
}

export interface PhoneticRadarDenominators {
  /** مقام الصفات الذاتية = مجموع الصوامت الـ28 المحققة + همزة الوصل المبتدأ بها (hamzat_wasl_realized) */
  consonantUnits: number;
  /** عدد وحدات الصوامت الصادرة من المحرك قبل دمج همزة الوصل */
  engineConsonantUnits: number;
  /** عدد الأصول الحرفية الصامتة دون مضاعفة التشديد (للمرجعية فقط؛ لا يُستخدم مقاماً لنسب الوحدات) */
  sourceConsonantLetters: number;
  /** عدد الحروف المشددة الأصلية */
  geminatedSourceLetters: number;
  /** مقام المخارج الحصرية = D_cons + حروف المد الجوفية + حروف اللين */
  makharijUnits: number;
  totalRealizedUnits: number;
  totalUnitsEmitted: number;
  totalWordsProcessed: number;
  ignoredEditorialMarksCount: number;
}

export interface PhoneticRadarSideMetrics {
  denominators: PhoneticRadarDenominators;
  hamzaBreakdown: {
    standaloneAndChairCount: number;
    hamzatWaslRealizedCount: number;
    hamzatWaslDroppedCount: number;
    effectiveHamzaCount: number;
  };
  rawConsonantCounts: Record<string, number>;
  effectiveConsonantCounts: Record<OperationalConsonant28, number>;
  traits: PhoneticRadarTraitsGroup;
  makharij: PhoneticRadarMakharijGroup;
  separateIndicators: {
    leen: PhoneticLeenIndicator;
    khayshoom: PhoneticKhayshoomIndicator;
  };
  coverage: PhoneticRadarCoverageInfo;
}

export type PhoneticRadarAxisId =
  | 'shiddah'
  | 'bayniyyah'
  | 'rakhawah'
  | 'hams'
  | 'jahr'
  | 'istiila'
  | 'itbaq'
  | 'safeer';

export interface PhoneticRadarAxisItem {
  id: PhoneticRadarAxisId;
  labelArabic: string;
  sublabelArabic: string;
  lettersSummaryArabic: string;
  denominatorUnitArabic: string;
  surahCount: number;
  surahDenominator: number;
  surahPct: number;
  surahExactPct: number;
  quranCount: number | null;
  quranDenominator: number | null;
  quranPct: number | null;
  quranExactPct: number | null;
  deltaPct: number | null;
}

export type PhoneticMakhrajBarId = 'lisan' | 'shafatan' | 'halq' | 'jawf';

export interface PhoneticMakhrajBarItem {
  id: PhoneticMakhrajBarId;
  labelArabic: string;
  sublabelArabic: string;
  denominatorUnitArabic: string;
  surahCount: number;
  surahDenominator: number;
  surahPct: number;
  surahExactPct: number;
  quranCount: number | null;
  quranDenominator: number | null;
  quranPct: number | null;
  quranExactPct: number | null;
  deltaPct: number | null;
}

export interface PhoneticRadarAndMakharijViewModel {
  isSupported: boolean;
  unsupportedReason?: string;
  riwayah: string;
  riwayahLabelArabic: string;
  surahNumber: number;
  sourceEngine: 'phoneticUnits';
  appliedContext: {
    radarPauseMode: RadarPauseMode;
    pauseMode: PhoneticPauseMode;
    startMode: PhoneticStartMode;
    excludeMuqattaat: true;
    isolatedFromStatisticalStandards: true;
    hamzatWaslPolicy: 'merged_into_hamza_in_adapter_only';
    surahSourceScope: SurahSourceScope;
    surahAyahsAnalyzedCount: number;
  };
  corpusStatus: {
    isAvailable: boolean;
    totalSurahsAnalyzed: number;
    unavailableReason?: string;
  };
  methodologyNotice: string;
  surah: PhoneticRadarSideMetrics | null;
  quranAverage: PhoneticRadarSideMetrics | null;
  radarAxes: PhoneticRadarAxisItem[];
  makharijBars: PhoneticMakhrajBarItem[];
}

function roundPct2(exactPct: number): number {
  return Number(exactPct.toFixed(2));
}

function makeRatio(numerator: number, denominator: number): PhoneticRatioMetric {
  const exactPercentage = denominator > 0 ? (numerator / denominator) * 100 : 0;
  return {
    numerator,
    denominator,
    count: numerator,
    percentage: roundPct2(exactPercentage),
    exactPercentage,
  };
}

function sumConsonants(
  counts: Record<OperationalConsonant28, number>,
  letters: readonly OperationalConsonant28[]
): number {
  let total = 0;
  for (const letter of letters) {
    total += counts[letter] || 0;
  }
  return total;
}

interface RawAggregationInput {
  totalWordsProcessed: number;
  ignoredEditorialMarksCount: number;
  totalUnitsEmitted: number;
  realizedUnitsCount: number;
  byKind: PhoneticUnitBreakdown['byKind'];
  rawConsonantCounts: Record<string, number>;
  sourceConsonantLetters: number;
  geminatedSourceLetters: number;
  longVowels: { total: number; alif: number; waw: number; yaa: number };
  leen: { total: number; waw: number; yaa: number };
  nasalKhayshoom: PhoneticUnitsNasalMetrics;
  unresolvedBreakdown: PhoneticReasonBreakdown[];
  excludedBreakdown: PhoneticReasonBreakdown[];
  adapterFallbackCount: number;
}

function computeSideMetrics(input: RawAggregationInput): PhoneticRadarSideMetrics {
  const effectiveConsonantCounts = {} as Record<OperationalConsonant28, number>;
  for (const c of OPERATIONAL_CONSONANTS_28) {
    effectiveConsonantCounts[c] = 0;
  }

  let unmappedConsonantsCount = 0;
  const unmappedConsonantPhonemes: string[] = [];

  for (const [phoneme, count] of Object.entries(input.rawConsonantCounts)) {
    if (OPERATIONAL_CONSONANT_SET.has(phoneme)) {
      effectiveConsonantCounts[phoneme as OperationalConsonant28] += count;
    } else {
      unmappedConsonantsCount += count;
      unmappedConsonantPhonemes.push(phoneme);
    }
  }

  const standaloneAndChairCount = effectiveConsonantCounts['ء'];
  const hamzatWaslRealizedCount = input.byKind.hamzat_wasl_realized;
  const hamzatWaslDroppedCount = input.byKind.hamzat_wasl_dropped;

  // دمج hamzat_wasl_realized مع الهمزة في طبقة الـ Adapter فقط دون تعديل المحرك الأصلي
  effectiveConsonantCounts['ء'] += hamzatWaslRealizedCount;
  const effectiveHamzaCount = effectiveConsonantCounts['ء'];

  let dCons = 0;
  for (const c of OPERATIONAL_CONSONANTS_28) {
    dCons += effectiveConsonantCounts[c];
  }

  const dMakharij = dCons + input.longVowels.total + input.leen.total;

  // الصفات الذاتية (مغلقة على D_cons)
  const shiddahCount = sumConsonants(effectiveConsonantCounts, SHIDDAH_CONSONANTS);
  const bayniyyahCount = sumConsonants(effectiveConsonantCounts, BAYNIYYAH_CONSONANTS);
  const rakhawahCount = sumConsonants(effectiveConsonantCounts, RAKHAWAH_CONSONANTS);

  const hamsCount = sumConsonants(effectiveConsonantCounts, HAMS_CONSONANTS);
  const jahrCount = sumConsonants(effectiveConsonantCounts, JAHR_CONSONANTS);

  const istiilaCount = sumConsonants(effectiveConsonantCounts, ISTIILA_CONSONANTS);
  const istifalCount = sumConsonants(effectiveConsonantCounts, ISTIFAL_CONSONANTS);

  const itbaqCount = sumConsonants(effectiveConsonantCounts, ITBAQ_CONSONANTS);
  const infitahCount = sumConsonants(effectiveConsonantCounts, INFITAH_CONSONANTS);

  const safeerCount = sumConsonants(effectiveConsonantCounts, SAFEER_CONSONANTS);
  const qalqalahIntrinsicCount = sumConsonants(
    effectiveConsonantCounts,
    QALQALAH_INTRINSIC_CONSONANTS
  );

  // المخارج العامة الأربعة الحصرية (مغلقة على D_makharij)
  const jawfRatio = makeRatio(input.longVowels.total, dMakharij);

  const halqCount = sumConsonants(effectiveConsonantCounts, HALQ_CONSONANTS);
  const halqRatio = makeRatio(halqCount, dMakharij);

  const lisanConsonantsCount = sumConsonants(effectiveConsonantCounts, LISAN_CONSONANTS);
  const lisanTotal = lisanConsonantsCount + input.leen.yaa;
  const lisanRatio = makeRatio(lisanTotal, dMakharij);

  const shafatanConsonantsCount = sumConsonants(effectiveConsonantCounts, SHAFATAN_CONSONANTS);
  const shafatanTotal = shafatanConsonantsCount + input.leen.waw;
  const shafatanRatio = makeRatio(shafatanTotal, dMakharij);

  // مؤشرا اللين والخيشوم المنفصلان
  const leenExactPctOfMakharij = dMakharij > 0 ? (input.leen.total / dMakharij) * 100 : 0;
  const leenPer100Words =
    input.totalWordsProcessed > 0 ? (input.leen.total / input.totalWordsProcessed) * 100 : 0;

  const khayshoomExactMakh =
    dMakharij > 0 ? (input.nasalKhayshoom.realizedUnitsCount / dMakharij) * 100 : 0;
  const khayshoomExactCons =
    dCons > 0 ? (input.nasalKhayshoom.realizedUnitsCount / dCons) * 100 : 0;

  const emittedDenom = input.totalUnitsEmitted;

  return {
    denominators: {
      consonantUnits: dCons,
      engineConsonantUnits: input.byKind.consonant,
      sourceConsonantLetters: input.sourceConsonantLetters,
      geminatedSourceLetters: input.geminatedSourceLetters,
      makharijUnits: dMakharij,
      totalRealizedUnits: input.realizedUnitsCount,
      totalUnitsEmitted: input.totalUnitsEmitted,
      totalWordsProcessed: input.totalWordsProcessed,
      ignoredEditorialMarksCount: input.ignoredEditorialMarksCount,
    },
    hamzaBreakdown: {
      standaloneAndChairCount,
      hamzatWaslRealizedCount,
      hamzatWaslDroppedCount,
      effectiveHamzaCount,
    },
    rawConsonantCounts: { ...input.rawConsonantCounts },
    effectiveConsonantCounts,
    traits: {
      strength: {
        shiddah: makeRatio(shiddahCount, dCons),
        bayniyyah: makeRatio(bayniyyahCount, dCons),
        rakhawah: makeRatio(rakhawahCount, dCons),
      },
      voice: {
        hams: makeRatio(hamsCount, dCons),
        jahr: makeRatio(jahrCount, dCons),
      },
      elevation: {
        istiila: makeRatio(istiilaCount, dCons),
        istifal: makeRatio(istifalCount, dCons),
      },
      occlusion: {
        itbaq: makeRatio(itbaqCount, dCons),
        infitah: makeRatio(infitahCount, dCons),
      },
      special: {
        safeer: makeRatio(safeerCount, dCons),
        qalqalahIntrinsic: makeRatio(qalqalahIntrinsicCount, dCons),
      },
    },
    makharij: {
      jawf: {
        ...jawfRatio,
        alifCount: input.longVowels.alif,
        wawCount: input.longVowels.waw,
        yaaCount: input.longVowels.yaa,
      },
      halq: {
        ...halqRatio,
        baseHalqWithoutWaslCount: halqCount - hamzatWaslRealizedCount,
        hamzatWaslRealizedCount,
      },
      lisan: {
        ...lisanRatio,
        consonantsCount: lisanConsonantsCount,
        leenYaaCount: input.leen.yaa,
      },
      shafatan: {
        ...shafatanRatio,
        consonantsCount: shafatanConsonantsCount,
        leenWawCount: input.leen.waw,
      },
    },
    separateIndicators: {
      leen: {
        total: input.leen.total,
        waw: input.leen.waw,
        yaa: input.leen.yaa,
        denominatorMakharij: dMakharij,
        percentageOfMakharij: roundPct2(leenExactPctOfMakharij),
        exactPercentageOfMakharij: leenExactPctOfMakharij,
        per100Words: roundPct2(leenPer100Words),
        noteArabic:
          'حروف اللين (الواو والياء الساكنتان بعد فتحة) معروضة هنا كمؤشر مستقل عن الجوف، وتُحسب موضعياً في الشفتين واللسان ضمن التوزيع العام.',
      },
      khayshoom: {
        ...input.nasalKhayshoom,
        denominatorMakharij: dMakharij,
        denominatorConsonants: dCons,
        overlapPctOfMakharij: roundPct2(khayshoomExactMakh),
        exactOverlapPctOfMakharij: khayshoomExactMakh,
        overlapPctOfConsonants: roundPct2(khayshoomExactCons),
        exactOverlapPctOfConsonants: khayshoomExactCons,
        isNonExclusive: true,
        noteArabic:
          'الخيشوم مؤشر تداخلي غير حصري يصاحب النون والميم المحققتين؛ لا يُطرح من اللسان أو الشفتين ولا يُجمع ضمن نسبة الـ 100% للمخارج الأربعة.',
      },
    },
    coverage: {
      totalUnitsEmitted: input.totalUnitsEmitted,
      totalRealizedUnits: input.realizedUnitsCount,
      classifiedInConsonantsCount: dCons,
      classifiedInMakharijCount: dMakharij,
      classifiedMakharijPctOfEmitted:
        emittedDenom > 0 ? roundPct2((dMakharij / emittedDenom) * 100) : 0,
      classifiedConsonantsPctOfEmitted:
        emittedDenom > 0 ? roundPct2((dCons / emittedDenom) * 100) : 0,
      byKind: { ...input.byKind },
      shortVowelsCount: input.byKind.short_vowel,
      silentCount: input.byKind.silent,
      hamzatWaslDroppedCount: input.byKind.hamzat_wasl_dropped,
      unresolvedCount: input.byKind.unresolved,
      unresolvedPctOfEmitted:
        emittedDenom > 0 ? roundPct2((input.byKind.unresolved / emittedDenom) * 100) : 0,
      unresolvedBreakdown: input.unresolvedBreakdown,
      excludedCount: input.byKind.excluded,
      excludedBreakdown: input.excludedBreakdown,
      adapterFallbackCount: input.adapterFallbackCount,
      unmappedConsonantsCount,
      unmappedConsonantPhonemes,
    },
  };
}

function fromSurahViewModel(vm: PhoneticUnitsRadarViewModel): RawAggregationInput {
  return {
    totalWordsProcessed: vm.totalWordsProcessed,
    ignoredEditorialMarksCount: vm.ignoredEditorialMarksCount,
    totalUnitsEmitted: vm.totalUnitsEmitted,
    realizedUnitsCount: vm.realizedUnitsCount,
    byKind: vm.byKind,
    rawConsonantCounts: vm.consonantCounts,
    sourceConsonantLetters: vm.consonants.sourceLettersCount,
    geminatedSourceLetters: vm.consonants.geminatedSourceLettersCount,
    longVowels: vm.longVowels,
    leen: vm.leen,
    nasalKhayshoom: vm.nasalKhayshoom,
    unresolvedBreakdown: vm.unresolved.breakdown,
    excludedBreakdown: vm.excluded.breakdown,
    adapterFallbackCount: vm.unresolved.adapterFallbackCount,
  };
}

function fromCorpusComparison(comp: PhoneticUnitsCorpusComparison): RawAggregationInput {
  return {
    totalWordsProcessed: comp.totalWordsProcessed,
    ignoredEditorialMarksCount: 0,
    totalUnitsEmitted: comp.totalUnitsEmitted,
    realizedUnitsCount: comp.realizedUnitsCount,
    byKind: comp.byKind,
    rawConsonantCounts: comp.consonantCounts,
    sourceConsonantLetters: comp.consonants.sourceLettersCount,
    geminatedSourceLetters: comp.consonants.geminatedSourceLettersCount,
    longVowels: comp.longVowels,
    leen: comp.leen,
    nasalKhayshoom: comp.nasalKhayshoom,
    unresolvedBreakdown: comp.unresolvedBreakdown.map((b) => ({
      origin: b.origin,
      reason: b.reason,
      count: b.count,
      samples: [...b.samples],
    })),
    excludedBreakdown: comp.excludedBreakdown.map((b) => ({
      origin: b.origin,
      reason: b.reason,
      count: b.count,
      samples: [...b.samples],
    })),
    adapterFallbackCount: comp.adapterFallbackCount,
  };
}

function buildRadarAxes(
  surah: PhoneticRadarSideMetrics,
  quranAverage: PhoneticRadarSideMetrics | null
): PhoneticRadarAxisItem[] {
  const unitLabel = 'وحدة صامتة محققة';
  const specs: Array<{
    id: PhoneticRadarAxisId;
    labelArabic: string;
    sublabelArabic: string;
    lettersSummaryArabic: string;
    pick: (m: PhoneticRadarSideMetrics) => PhoneticRatioMetric;
  }> = [
    {
      id: 'shiddah',
      labelArabic: 'الشدة',
      sublabelArabic: '(أجد قط بكت)',
      lettersSummaryArabic: '8 صوامت: ء، ب، ت، ج، د، ط، ق، ك (مع ة وصلاً وهمزة الوصل ابتداءً)',
      pick: (m) => m.traits.strength.shiddah,
    },
    {
      id: 'bayniyyah',
      labelArabic: 'التوسط',
      sublabelArabic: '(لن عمر)',
      lettersSummaryArabic: '5 صوامت: ر، ع، ل، م، ن (مع ميم الإقلاب ونون التنوين المظهر)',
      pick: (m) => m.traits.strength.bayniyyah,
    },
    {
      id: 'rakhawah',
      labelArabic: 'الرخاوة',
      sublabelArabic: '(باقي الصوامت الـ 15)',
      lettersSummaryArabic: '15 صامتاً دون الألف المدية (مع ة وقفاً كهاء و صۜ كسين)',
      pick: (m) => m.traits.strength.rakhawah,
    },
    {
      id: 'hams',
      labelArabic: 'الهمس',
      sublabelArabic: '(فحثه شخص سكت)',
      lettersSummaryArabic: '10 صوامت: ت، ث، ح، خ، س، ش، ص، ف، ك، ه',
      pick: (m) => m.traits.voice.hams,
    },
    {
      id: 'jahr',
      labelArabic: 'الجهر',
      sublabelArabic: '(انحباس النفس)',
      lettersSummaryArabic: '18 صامتاً دون حروف المد الجوفية',
      pick: (m) => m.traits.voice.jahr,
    },
    {
      id: 'istiila',
      labelArabic: 'الاستعلاء',
      sublabelArabic: '(خص ضغط قظ)',
      lettersSummaryArabic: '7 صوامت ذاتية الاستعلاء (دون التفخيم السياقي للراء واللام)',
      pick: (m) => m.traits.elevation.istiila,
    },
    {
      id: 'itbaq',
      labelArabic: 'الإطباق',
      sublabelArabic: '(ص ض ط ظ)',
      lettersSummaryArabic: '4 صوامت مطبقة (مع استبعاد صۜ المحولة إلى سين)',
      pick: (m) => m.traits.occlusion.itbaq,
    },
    {
      id: 'safeer',
      labelArabic: 'الصفير',
      sublabelArabic: '(ص ز س)',
      lettersSummaryArabic: '3 صوامت صفيرية (مع إدراج صۜ في س)',
      pick: (m) => m.traits.special.safeer,
    },
  ];

  return specs.map((spec) => {
    const s = spec.pick(surah);
    const q = quranAverage ? spec.pick(quranAverage) : null;
    return {
      id: spec.id,
      labelArabic: spec.labelArabic,
      sublabelArabic: spec.sublabelArabic,
      lettersSummaryArabic: spec.lettersSummaryArabic,
      denominatorUnitArabic: unitLabel,
      surahCount: s.count,
      surahDenominator: s.denominator,
      surahPct: s.percentage,
      surahExactPct: s.exactPercentage,
      quranCount: q ? q.count : null,
      quranDenominator: q ? q.denominator : null,
      quranPct: q ? q.percentage : null,
      quranExactPct: q ? q.exactPercentage : null,
      deltaPct: q ? roundPct2(s.exactPercentage - q.exactPercentage) : null,
    };
  });
}

function buildMakharijBars(
  surah: PhoneticRadarSideMetrics,
  quranAverage: PhoneticRadarSideMetrics | null
): PhoneticMakhrajBarItem[] {
  const unitLabel = 'وحدة نطقية غير قصيرة';
  const specs: Array<{
    id: PhoneticMakhrajBarId;
    labelArabic: string;
    sublabelArabic: string;
    pick: (m: PhoneticRadarSideMetrics) => PhoneticRatioMetric;
  }> = [
    {
      id: 'lisan',
      labelArabic: 'اللسان',
      sublabelArabic: '18 صامتاً + ياء اللين',
      pick: (m) => m.makharij.lisan,
    },
    {
      id: 'shafatan',
      labelArabic: 'الشفتان',
      sublabelArabic: 'ب، ف، م، و + واو اللين',
      pick: (m) => m.makharij.shafatan,
    },
    {
      id: 'halq',
      labelArabic: 'الحلق',
      sublabelArabic: '6 حروف (ء، ه، ع، ح، غ، خ)',
      pick: (m) => m.makharij.halq,
    },
    {
      id: 'jawf',
      labelArabic: 'الجوف',
      sublabelArabic: 'حروف المد الثلاثة (ا، و، ي)',
      pick: (m) => m.makharij.jawf,
    },
  ];

  return specs.map((spec) => {
    const s = spec.pick(surah);
    const q = quranAverage ? spec.pick(quranAverage) : null;
    return {
      id: spec.id,
      labelArabic: spec.labelArabic,
      sublabelArabic: spec.sublabelArabic,
      denominatorUnitArabic: unitLabel,
      surahCount: s.count,
      surahDenominator: s.denominator,
      surahPct: s.percentage,
      surahExactPct: s.exactPercentage,
      quranCount: q ? q.count : null,
      quranDenominator: q ? q.denominator : null,
      quranPct: q ? q.percentage : null,
      quranExactPct: q ? q.exactPercentage : null,
      deltaPct: q ? roundPct2(s.exactPercentage - q.exactPercentage) : null,
    };
  });
}

function areAyahListsIdentical(
  a: Array<Pick<QuranAyah, 'numberInSurah' | 'textUthmani'>>,
  b: Array<Pick<QuranAyah, 'numberInSurah' | 'textUthmani'>>
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i]?.numberInSurah !== b[i]?.numberInSurah ||
      a[i]?.textUthmani !== b[i]?.textUthmani
    ) {
      return false;
    }
  }
  return true;
}

/**
 * عقد صريح لاختيار مصدر السورة:
 * - يتحقق من صلاحية رقم السورة (1..114) وموثوقية `hafsCorpus` عند تمريره.
 * - لتحليل سورة كاملة: يأخذ السورة الكاملة من `hafsCorpus` (أو يتحقق من اكتمالها إن غاب).
 * - لا يتجاهل `surahAyahs` الجزئية أو المختلفة بصمت عندما يُمرَّر `hafsCorpus` الكامل؛
 *   بل يشترط التصريح بـ `surahScope: 'explicit_partial_ayahs'` إذا كان المقصود تحليلاً جزئياً.
 */
function resolveHafsSurahAyahs(params: {
  surahNumber: number;
  providedAyahs?: Array<Pick<QuranAyah, 'numberInSurah' | 'textUthmani'>>;
  hafsCorpus: QuranSurahCorpus[] | null | undefined;
  surahScope?: SurahSourceScope;
}):
  | {
      status: 'resolved';
      ayahs: Array<Pick<QuranAyah, 'numberInSurah' | 'textUthmani'>>;
      resolvedScope: SurahSourceScope;
    }
  | {
      status: 'rejected';
      reason: string;
    } {
  if (
    !Number.isInteger(params.surahNumber) ||
    params.surahNumber < 1 ||
    params.surahNumber > 114
  ) {
    return {
      status: 'rejected',
      reason: 'رقم السورة غير صالح؛ يجب أن يكون عدداً صحيحاً بين 1 و 114.',
    };
  }

  let corpusSurahAyahs: QuranAyah[] | null = null;
  if (params.hafsCorpus !== undefined && params.hafsCorpus !== null) {
    const corpusValidation = validateCanonicalHafsCorpus(params.hafsCorpus);
    if (!corpusValidation.valid) {
      return {
        status: 'rejected',
        reason:
          corpusValidation.reason ||
          'تم رصد بيانات غير متوافقة مع متن حفص العثماني المعتمد؛ يُحجب التحليل منعاً لخلط الروايات.',
      };
    }
    const foundSurah = params.hafsCorpus.find((s) => s.number === params.surahNumber);
    if (!foundSurah || !Array.isArray(foundSurah.ayahs) || foundSurah.ayahs.length === 0) {
      return {
        status: 'rejected',
        reason: `السورة رقم ${params.surahNumber} غير موجودة أو فارغة في متن حفص المعتمد.`,
      };
    }
    corpusSurahAyahs = foundSurah.ayahs;
  }

  const provided = params.providedAyahs;
  const hasProvided = Array.isArray(provided) && provided.length > 0;
  const canonicalAyahs = corpusSurahAyahs ?? getCanonicalHafsSurahAyahs(params.surahNumber);

  if (!hasProvided) {
    if (params.surahScope === 'explicit_partial_ayahs') {
      return {
        status: 'rejected',
        reason: 'نطاق التحليل الجزئي المصرَّح (explicit_partial_ayahs) يتطلب تمرير آيات في surahAyahs.',
      };
    }
    if (!corpusSurahAyahs) {
      return {
        status: 'rejected',
        reason: 'لم تتوفر آيات السورة ولا مصحف حفص المعتمد للتحليل.',
      };
    }
    return {
      status: 'resolved',
      ayahs: corpusSurahAyahs,
      resolvedScope: 'full_surah',
    };
  }

  const matchesFullCanonical =
    canonicalAyahs !== null && areAyahListsIdentical(provided, canonicalAyahs);

  if (matchesFullCanonical) {
    if (params.surahScope === 'explicit_partial_ayahs') {
      return {
        status: 'resolved',
        ayahs: provided,
        resolvedScope: 'explicit_partial_ayahs',
      };
    }
    return {
      status: 'resolved',
      ayahs: corpusSurahAyahs ?? provided,
      resolvedScope: 'full_surah',
    };
  }

  // الآيات الممررة جزئية أو مختلفة عن السورة الكاملة
  if (params.surahScope === 'full_surah') {
    return {
      status: 'rejected',
      reason:
        'تعارض في نطاق التحليل: طُلب تحليل السورة كاملة (full_surah) لكن surahAyahs الممررة جزئية أو لا تطابق السورة الكاملة في متن حفص المعتمد.',
    };
  }

  if (corpusSurahAyahs && params.surahScope !== 'explicit_partial_ayahs') {
    return {
      status: 'rejected',
      reason:
        'تعارض في مصدر السورة: مُرِّرت آيات جزئية أو مختلفة في surahAyahs مع مصحف حفص الكامل (hafsCorpus) دون تصريح مقصود؛ لتحليل السورة كاملة امتنع عن تمرير surahAyahs الجزئية، ولتحليل آيات محددة صراحةً مرّر surahScope: "explicit_partial_ayahs".',
    };
  }

  return {
    status: 'resolved',
    ayahs: provided,
    resolvedScope: 'explicit_partial_ayahs',
  };
}

export function buildPhoneticRadarAndMakharijAnalysis(params: {
  surahAyahs?: Array<Pick<QuranAyah, 'numberInSurah' | 'textUthmani'>>;
  surahNumber: number;
  hafsCorpus: QuranSurahCorpus[] | null | undefined;
  riwayah: PhoneticRiwayah;
  radarPauseMode: RadarPauseMode;
  surahScope?: SurahSourceScope;
}): PhoneticRadarAndMakharijViewModel {
  const mappedContext = mapRadarPauseModeToPhoneticContext(params.radarPauseMode);
  const support = checkPhoneticUnitRiwayahSupport(params.riwayah);

  const makeUnsupported = (reason: string): PhoneticRadarAndMakharijViewModel => ({
    isSupported: false,
    unsupportedReason: reason,
    riwayah: support.riwayah,
    riwayahLabelArabic: support.labelArabic,
    surahNumber: params.surahNumber,
    sourceEngine: 'phoneticUnits',
    appliedContext: {
      radarPauseMode: params.radarPauseMode,
      pauseMode: mappedContext.pauseMode,
      startMode: mappedContext.startMode,
      excludeMuqattaat: true,
      isolatedFromStatisticalStandards: true,
      hamzatWaslPolicy: 'merged_into_hamza_in_adapter_only',
      surahSourceScope: params.surahScope ?? 'full_surah',
      surahAyahsAnalyzedCount: 0,
    },
    corpusStatus: {
      isAvailable: false,
      totalSurahsAnalyzed: 0,
      unavailableReason: reason,
    },
    methodologyNotice: PHONETIC_UNITS_METHODOLOGY_NOTICE,
    surah: null,
    quranAverage: null,
    radarAxes: [],
    makharijBars: [],
  });

  if (!support.supported) {
    return makeUnsupported(support.reason || PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE);
  }

  const resolvedAyahs = resolveHafsSurahAyahs({
    surahNumber: params.surahNumber,
    providedAyahs: params.surahAyahs,
    hafsCorpus: params.hafsCorpus,
    surahScope: params.surahScope,
  });

  if (resolvedAyahs.status === 'rejected') {
    return makeUnsupported(resolvedAyahs.reason);
  }

  const surahVm = buildPhoneticUnitsRadarViewModel(resolvedAyahs.ayahs, params.surahNumber, {
    riwayah: 'hafs',
    radarPauseMode: params.radarPauseMode,
  });

  if (!surahVm.isSupported) {
    return makeUnsupported(
      surahVm.unsupportedReason || PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE
    );
  }

  const corpusSummary = getOrComputeHafsCorpusPhoneticSummary(params.hafsCorpus, {
    riwayah: 'hafs',
    radarPauseMode: params.radarPauseMode,
  });

  const surahMetrics = computeSideMetrics(fromSurahViewModel(surahVm));
  const quranAverageMetrics = corpusSummary.isAvailable
    ? computeSideMetrics(fromCorpusComparison(corpusSummary))
    : null;

  return {
    isSupported: true,
    riwayah: 'hafs',
    riwayahLabelArabic: support.labelArabic,
    surahNumber: params.surahNumber,
    sourceEngine: 'phoneticUnits',
    appliedContext: {
      radarPauseMode: params.radarPauseMode,
      pauseMode: mappedContext.pauseMode,
      startMode: mappedContext.startMode,
      excludeMuqattaat: true,
      isolatedFromStatisticalStandards: true,
      hamzatWaslPolicy: 'merged_into_hamza_in_adapter_only',
      surahSourceScope: resolvedAyahs.resolvedScope,
      surahAyahsAnalyzedCount: resolvedAyahs.ayahs.length,
    },
    corpusStatus: {
      isAvailable: corpusSummary.isAvailable,
      totalSurahsAnalyzed: corpusSummary.totalSurahsAnalyzed,
      unavailableReason: corpusSummary.unavailableReason,
    },
    methodologyNotice: PHONETIC_UNITS_METHODOLOGY_NOTICE,
    surah: surahMetrics,
    quranAverage: quranAverageMetrics,
    radarAxes: buildRadarAxes(surahMetrics, quranAverageMetrics),
    makharijBars: buildMakharijBars(surahMetrics, quranAverageMetrics),
  };
}
