import type { QuranAyah } from '../types';
import {
  analyzeSurahPhoneticUnits,
  checkPhoneticUnitRiwayahSupport,
  type GhunnahOverlapSource,
  type PhoneticAnalysisResult,
  type PhoneticPauseMode,
  type PhoneticReasonBreakdown,
  type PhoneticRiwayah,
  type PhoneticStartMode,
  type PhoneticUnit,
  type PhoneticUnitBreakdown,
} from './phoneticUnits';

export type RadarPauseMode = 'verse_endings' | 'continuous';

export const PHONETIC_UNITS_METHODOLOGY_NOTICE =
  'هذا تحليل لوحدات صوتية مستنتجة من النص القرآني المشكول، وليس قياساً للنطق الفعلي أو لأداء قارئ بعينه.';

export const PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE =
  'تجربة تحليل الوحدات الصوتية النصية تدعم رواية حفص عن عاصم فقط حالياً، ولا تُشغَّل على رواية ورش أو الروايات غير المحددة منعاً لتطبيق قواعد حفص على رسم أو رواية مختلفة.';

const INHERENT_GHUNNAH_SOURCES = new Set<GhunnahOverlapSource>([
  'noon_inherent',
  'meem_inherent',
  'noon_sakinah_izhar',
  'meem_sakinah_izhar',
  'tanween_izhar',
]);

const CONTEXTUAL_REALIZED_GHUNNAH_SOURCES = new Set<GhunnahOverlapSource>([
  'noon_mushaddadah',
  'meem_mushaddadah',
  'noon_sakinah_iqlab',
  'tanween_iqlab',
  'meem_sakinah_ikhfa',
]);

const VALID_KINDS = new Set([
  'consonant',
  'long_vowel',
  'short_vowel',
  'leen',
  'hamzat_wasl',
  'silent',
  'unresolved',
  'excluded',
]);

export interface PhoneticUnitsConsonantMetrics {
  /** إجمالي وحدات الصوامت الصوتية المحققة (الحرف المشدد = وحدتان: ساكن فمتحرك) */
  phoneticUnitsCount: number;
  /** عدد الأصول الحرفية الصامتة دون مضاعفة الحرف المشدد */
  sourceLettersCount: number;
  /** عدد الصوامت المشددة الأصلية */
  geminatedSourceLettersCount: number;
  /** همزة القطع المحققة وحدها دون دمج همزة الوصل المبدوء بها */
  hamzaStandaloneAndChairCount: number;
}

export interface PhoneticUnitsNasalMetrics {
  /** إجمالي الوحدات المحققة ذات التداخل الخيشومي */
  realizedUnitsCount: number;
  /** إجمالي أحداث الخيشوم المحققة دون تكرار جزئي المشدد */
  realizedEventsCount: number;
  /** الخيشوم الذاتي/الطبيعي في النون والميم المتحركتين والمظهرتين */
  inherentEventsCount: number;
  /** الخيشوم السياقي المحقق (المشددتان، الإقلاب، الإخفاء الشفوي) */
  contextualRealizedEventsCount: number;
  /** السياق الخيشومي المعلّق غير المحسوم (الإخفاء الحقيقي والإدغام الناقص) */
  pendingContextualCount: number;
  /** وحدات صامتة مدغمة تاماً بغنة في المشدد التالي (لا تُعدّ غنة مستقلة مكررة) */
  silentTotalIdghamWithGhunnahCount: number;
}

export interface PhoneticUnitsRadarViewModel {
  isSupported: boolean;
  unsupportedReason?: string;
  riwayah: string;
  riwayahLabelArabic: string;
  surahNumber: number;
  appliedContext: {
    radarPauseMode: RadarPauseMode;
    pauseMode: PhoneticPauseMode;
    startMode: PhoneticStartMode;
    excludeMuqattaat: boolean;
  };
  totalWordsProcessed: number;
  ignoredEditorialMarksCount: number;
  totalUnitsEmitted: number;
  realizedUnitsCount: number;
  byKind: PhoneticUnitBreakdown['byKind'];
  consonants: PhoneticUnitsConsonantMetrics;
  longVowels: {
    total: number;
    alif: number;
    waw: number;
    yaa: number;
  };
  shortVowels: {
    total: number;
    fathah: number;
    dammah: number;
    kasrah: number;
  };
  leen: {
    total: number;
    waw: number;
    yaa: number;
  };
  hamzatWasl: {
    realized: number;
    dropped: number;
  };
  nasalKhayshoom: PhoneticUnitsNasalMetrics;
  silentCount: number;
  unresolved: {
    totalCount: number;
    breakdown: PhoneticReasonBreakdown[];
    adapterFallbackCount: number;
  };
  excluded: {
    totalCount: number;
    breakdown: PhoneticReasonBreakdown[];
  };
  methodologyNotice: string;
}

export function mapRadarPauseModeToPhoneticContext(radarPauseMode: RadarPauseMode): {
  pauseMode: PhoneticPauseMode;
  startMode: PhoneticStartMode;
} {
  if (radarPauseMode === 'continuous') {
    return { pauseMode: 'wasl', startMode: 'ibtida' };
  }
  return { pauseMode: 'waqf', startMode: 'ibtida' };
}

function isUnitSafeToConsume(unit: PhoneticUnit): { safe: boolean; reason?: string } {
  if (!unit || !VALID_KINDS.has(unit.kind)) {
    return {
      safe: false,
      reason: 'وحدة بنوع غير معروف في عقد المحول الصوتي؛ عُزلت كغير محسومة دون إسقاط صامت.',
    };
  }

  if (
    unit.kind === 'consonant' ||
    unit.kind === 'long_vowel' ||
    unit.kind === 'short_vowel' ||
    unit.kind === 'leen'
  ) {
    if (!unit.isRealized || unit.phoneme === null) {
      return {
        safe: false,
        reason: 'وحدة مصنّفة منطوقةً مع غياب التمثيل الصوتي أو التحقق؛ عُزلت كغير محسومة دون تخمين.',
      };
    }
    if (
      unit.kind === 'long_vowel' &&
      unit.phoneme !== 'ا' &&
      unit.phoneme !== 'و' &&
      unit.phoneme !== 'ي'
    ) {
      return {
        safe: false,
        reason: `صائت طويل بصيغة غير قياسية (${unit.phoneme})؛ عُزل كغير محسوم دون إسقاط.`,
      };
    }
    if (
      unit.kind === 'short_vowel' &&
      unit.phoneme !== 'َ' &&
      unit.phoneme !== 'ُ' &&
      unit.phoneme !== 'ِ'
    ) {
      return {
        safe: false,
        reason: `حركة قصيرة بصيغة غير قياسية (${unit.phoneme})؛ عُزلت كغير محسومة دون إسقاط.`,
      };
    }
    if (unit.kind === 'leen' && unit.phoneme !== 'و' && unit.phoneme !== 'ي') {
      return {
        safe: false,
        reason: `وحدة لين بصيغة غير قياسية (${unit.phoneme})؛ عُزلت كغير محسومة دون إسقاط.`,
      };
    }
    return { safe: true };
  }

  if (unit.kind === 'hamzat_wasl') {
    if (unit.isRealized && unit.phoneme !== 'ء') {
      return {
        safe: false,
        reason: 'همزة وصل محققة بدون صيغة صوتية متوقعة؛ عُزلت كغير محسومة.',
      };
    }
    if (!unit.isRealized && unit.phoneme !== null) {
      return {
        safe: false,
        reason: 'همزة وصل ساقطة تحمل صيغة صوتية غير متسقة؛ عُزلت كغير محسومة.',
      };
    }
    return { safe: true };
  }

  // silent | unresolved | excluded
  if (unit.isRealized || unit.phoneme !== null) {
    return {
      safe: false,
      reason: 'وحدة غير محققة تحمل صيغة صوتية متضاربة مع عقد المحرك؛ عُزلت كغير محسومة.',
    };
  }

  return { safe: true };
}

function createUnsupportedViewModel(params: {
  surahNumber: number;
  riwayah: string;
  riwayahLabelArabic: string;
  unsupportedReason: string;
  radarPauseMode: RadarPauseMode;
  pauseMode: PhoneticPauseMode;
  startMode: PhoneticStartMode;
  excludeMuqattaat?: boolean;
}): PhoneticUnitsRadarViewModel {
  return {
    isSupported: false,
    unsupportedReason: params.unsupportedReason,
    riwayah: params.riwayah,
    riwayahLabelArabic: params.riwayahLabelArabic,
    surahNumber: params.surahNumber,
    appliedContext: {
      radarPauseMode: params.radarPauseMode,
      pauseMode: params.pauseMode,
      startMode: params.startMode,
      excludeMuqattaat: params.excludeMuqattaat ?? true,
    },
    totalWordsProcessed: 0,
    ignoredEditorialMarksCount: 0,
    totalUnitsEmitted: 0,
    realizedUnitsCount: 0,
    byKind: {
      consonant: 0,
      long_vowel: 0,
      short_vowel: 0,
      leen: 0,
      hamzat_wasl_realized: 0,
      hamzat_wasl_dropped: 0,
      silent: 0,
      unresolved: 0,
      excluded: 0,
    },
    consonants: {
      phoneticUnitsCount: 0,
      sourceLettersCount: 0,
      geminatedSourceLettersCount: 0,
      hamzaStandaloneAndChairCount: 0,
    },
    longVowels: { total: 0, alif: 0, waw: 0, yaa: 0 },
    shortVowels: { total: 0, fathah: 0, dammah: 0, kasrah: 0 },
    leen: { total: 0, waw: 0, yaa: 0 },
    hamzatWasl: { realized: 0, dropped: 0 },
    nasalKhayshoom: {
      realizedUnitsCount: 0,
      realizedEventsCount: 0,
      inherentEventsCount: 0,
      contextualRealizedEventsCount: 0,
      pendingContextualCount: 0,
      silentTotalIdghamWithGhunnahCount: 0,
    },
    silentCount: 0,
    unresolved: {
      totalCount: 0,
      breakdown: [],
      adapterFallbackCount: 0,
    },
    excluded: {
      totalCount: 0,
      breakdown: [],
    },
    methodologyNotice: PHONETIC_UNITS_METHODOLOGY_NOTICE,
  };
}

/**
 * يحوّل نتيجة محرك الوحدات الصوتية (`PhoneticAnalysisResult`) إلى نموذج عرض آمن ومضبوط الأنواع
 * وفق عقد القسم 16 من METHODOLOGY.md دون أي تعديل على بيانات المحرك أو إعادة تفسير للأحكام.
 */
export function mapPhoneticAnalysisToRadarViewModel(
  result: PhoneticAnalysisResult,
  radarPauseMode: RadarPauseMode,
  riwayahLabelArabic?: string
): PhoneticUnitsRadarViewModel {
  const support = checkPhoneticUnitRiwayahSupport(result.appliedContext?.riwayah);
  const labelArabic = riwayahLabelArabic ?? support.labelArabic;

  if (!result.isSupported || !support.supported) {
    return createUnsupportedViewModel({
      surahNumber: result.surahNumber ?? 0,
      riwayah: result.appliedContext?.riwayah ?? support.riwayah,
      riwayahLabelArabic: labelArabic,
      unsupportedReason:
        result.unsupportedReason || support.reason || PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE,
      radarPauseMode,
      pauseMode: result.appliedContext?.pauseMode ?? 'waqf',
      startMode: result.appliedContext?.startMode ?? 'ibtida',
      excludeMuqattaat: result.appliedContext?.excludeMuqattaat ?? true,
    });
  }

  const byKind: PhoneticUnitBreakdown['byKind'] = {
    consonant: 0,
    long_vowel: 0,
    short_vowel: 0,
    leen: 0,
    hamzat_wasl_realized: 0,
    hamzat_wasl_dropped: 0,
    silent: 0,
    unresolved: 0,
    excluded: 0,
  };

  let realizedUnitsCount = 0;
  let consonantSourceLettersCount = 0;
  let hamzaStandaloneAndChairCount = 0;
  const geminatedConsonantGroups = new Set<string>();

  const longVowels = { total: 0, alif: 0, waw: 0, yaa: 0 };
  const shortVowels = { total: 0, fathah: 0, dammah: 0, kasrah: 0 };
  const leen = { total: 0, waw: 0, yaa: 0 };

  let realizedKhayshoomUnitsCount = 0;
  let realizedGhunnahEventsCount = 0;
  let inherentGhunnahEventsCount = 0;
  let contextualRealizedGhunnahEventsCount = 0;
  let pendingContextualKhayshoomCount = 0;
  let silentTotalIdghamWithGhunnahCount = 0;
  const seenGhunnahGemGroups = new Set<string>();

  let adapterFallbackCount = 0;
  const unresolvedMap = new Map<string, PhoneticReasonBreakdown>();
  const excludedMap = new Map<string, PhoneticReasonBreakdown>();

  const recordReason = (
    targetMap: Map<string, PhoneticReasonBreakdown>,
    unit: PhoneticUnit,
    overrideReason?: string
  ) => {
    const reasonText = overrideReason || unit.reason || 'غير محسوم';
    const key = `${unit.origin}::${reasonText}`;
    let entry = targetMap.get(key);
    if (!entry) {
      entry = {
        origin: unit.origin,
        reason: reasonText,
        count: 0,
        samples: [],
      };
      targetMap.set(key, entry);
    }
    entry.count++;
    if (entry.samples.length < 5) {
      const sampleLabel =
        unit.kind === 'excluded'
          ? unit.position?.wordText || unit.rawSegment
          : `${unit.position?.wordText || ''} (${unit.rawSegment || unit.orthographicBase})`.trim();
      if (sampleLabel && !entry.samples.includes(sampleLabel)) {
        entry.samples.push(sampleLabel);
      }
    }
  };

  for (const u of result.units) {
    const check = isUnitSafeToConsume(u);
    if (!check.safe) {
      adapterFallbackCount++;
      byKind.unresolved++;
      recordReason(unresolvedMap, u, check.reason);
      continue;
    }

    const isResolvedRealized =
      u.isRealized &&
      u.kind !== 'unresolved' &&
      u.kind !== 'excluded' &&
      u.kind !== 'silent';

    if (isResolvedRealized) {
      realizedUnitsCount++;

      // القرار 2: التداخل الخيشومي المحقق يُؤخذ من (isRealized && hasKhayshoomOverlap) فقط،
      // مع فصل الغنة الذاتية في النون والميم عن السياقية المحققة، ودون تكرار جزئي المشدد.
      if (u.nasalOverlay?.hasKhayshoomOverlap) {
        realizedKhayshoomUnitsCount++;
        const isFirstOfGemGroup = u.geminationGroupId
          ? !seenGhunnahGemGroups.has(u.geminationGroupId)
          : u.geminationRole !== 'second_mutaharrik';

        if (u.geminationGroupId) {
          seenGhunnahGemGroups.add(u.geminationGroupId);
        }

        if (isFirstOfGemGroup) {
          realizedGhunnahEventsCount++;
          if (INHERENT_GHUNNAH_SOURCES.has(u.nasalOverlay.ghunnahSource)) {
            inherentGhunnahEventsCount++;
          } else if (CONTEXTUAL_REALIZED_GHUNNAH_SOURCES.has(u.nasalOverlay.ghunnahSource)) {
            contextualRealizedGhunnahEventsCount++;
          }
        }
      }
    } else if (u.kind === 'unresolved' && u.nasalOverlay?.hasKhayshoomOverlap) {
      pendingContextualKhayshoomCount++;
    } else if (u.kind === 'silent' && u.nasalOverlay?.ghunnahSource !== 'none') {
      // القرار 2: ghunnahSource !== 'none' على وحدة صامتة (إدغام تام بغنة) لا يثبت غنة مستقلة مكررة.
      silentTotalIdghamWithGhunnahCount++;
    }

    switch (u.kind) {
      case 'consonant': {
        byKind.consonant++;
        if (u.geminationGroupId) {
          if (!geminatedConsonantGroups.has(u.geminationGroupId)) {
            geminatedConsonantGroups.add(u.geminationGroupId);
            consonantSourceLettersCount++;
          }
        } else if (u.geminationRole !== 'second_mutaharrik') {
          consonantSourceLettersCount++;
        }
        // القرار 1: hamzaStandaloneAndChairCount يعدّ همزة القطع فقط ولا يدمج hamzat_wasl_realized
        if (u.phoneme === 'ء') {
          hamzaStandaloneAndChairCount++;
        }
        break;
      }
      case 'long_vowel': {
        byKind.long_vowel++;
        longVowels.total++;
        if (u.phoneme === 'ا') longVowels.alif++;
        else if (u.phoneme === 'و') longVowels.waw++;
        else if (u.phoneme === 'ي') longVowels.yaa++;
        break;
      }
      case 'short_vowel': {
        byKind.short_vowel++;
        shortVowels.total++;
        if (u.phoneme === 'َ') shortVowels.fathah++;
        else if (u.phoneme === 'ُ') shortVowels.dammah++;
        else if (u.phoneme === 'ِ') shortVowels.kasrah++;
        break;
      }
      case 'leen': {
        byKind.leen++;
        leen.total++;
        if (u.phoneme === 'و') leen.waw++;
        else if (u.phoneme === 'ي') leen.yaa++;
        break;
      }
      case 'hamzat_wasl': {
        if (u.isRealized) byKind.hamzat_wasl_realized++;
        else byKind.hamzat_wasl_dropped++;
        break;
      }
      case 'silent': {
        byKind.silent++;
        break;
      }
      case 'unresolved': {
        byKind.unresolved++;
        recordReason(unresolvedMap, u);
        break;
      }
      case 'excluded': {
        byKind.excluded++;
        recordReason(excludedMap, u);
        break;
      }
    }
  }

  const unresolvedBreakdown = [...unresolvedMap.values()].sort((a, b) => b.count - a.count);
  const excludedBreakdown = [...excludedMap.values()].sort((a, b) => b.count - a.count);

  return {
    isSupported: true,
    riwayah: result.appliedContext.riwayah,
    riwayahLabelArabic: labelArabic,
    surahNumber: result.surahNumber ?? 0,
    appliedContext: {
      radarPauseMode,
      pauseMode: result.appliedContext.pauseMode,
      startMode: result.appliedContext.startMode,
      excludeMuqattaat: result.appliedContext.excludeMuqattaat,
    },
    totalWordsProcessed: result.totalWordsProcessed,
    ignoredEditorialMarksCount: result.ignoredEditorialMarksCount,
    totalUnitsEmitted: result.units.length,
    realizedUnitsCount,
    byKind,
    consonants: {
      phoneticUnitsCount: byKind.consonant,
      sourceLettersCount: consonantSourceLettersCount,
      geminatedSourceLettersCount: geminatedConsonantGroups.size,
      hamzaStandaloneAndChairCount,
    },
    longVowels,
    shortVowels,
    leen,
    hamzatWasl: {
      realized: byKind.hamzat_wasl_realized,
      dropped: byKind.hamzat_wasl_dropped,
    },
    nasalKhayshoom: {
      realizedUnitsCount: realizedKhayshoomUnitsCount,
      realizedEventsCount: realizedGhunnahEventsCount,
      inherentEventsCount: inherentGhunnahEventsCount,
      contextualRealizedEventsCount: contextualRealizedGhunnahEventsCount,
      pendingContextualCount: pendingContextualKhayshoomCount,
      silentTotalIdghamWithGhunnahCount,
    },
    silentCount: byKind.silent,
    unresolved: {
      totalCount: byKind.unresolved,
      breakdown: unresolvedBreakdown,
      adapterFallbackCount,
    },
    excluded: {
      totalCount: byKind.excluded,
      breakdown: excludedBreakdown,
    },
    methodologyNotice: PHONETIC_UNITS_METHODOLOGY_NOTICE,
  };
}

/**
 * نقطة الدخول لطبقة التحويل من واجهة الرادار:
 * تتحقق من دعم الرواية أولاً (حفص فقط)، وتربط وضع الوقف/الوصل بسياق المحرك الرسمي،
 * وتستدعي `analyzeSurahPhoneticUnits` على كامل السورة دون تجزئة أو تكرار.
 */
export function buildPhoneticUnitsRadarViewModel(
  ayahs: Array<Pick<QuranAyah, 'numberInSurah' | 'textUthmani'>>,
  surahNumber: number,
  options: {
    riwayah: PhoneticRiwayah;
    radarPauseMode: RadarPauseMode;
  }
): PhoneticUnitsRadarViewModel {
  const mappedContext = mapRadarPauseModeToPhoneticContext(options.radarPauseMode);
  const support = checkPhoneticUnitRiwayahSupport(options.riwayah);

  if (!support.supported) {
    return createUnsupportedViewModel({
      surahNumber,
      riwayah: support.riwayah,
      riwayahLabelArabic: support.labelArabic,
      unsupportedReason: support.reason || PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE,
      radarPauseMode: options.radarPauseMode,
      pauseMode: mappedContext.pauseMode,
      startMode: mappedContext.startMode,
      excludeMuqattaat: true,
    });
  }

  try {
    const analysis = analyzeSurahPhoneticUnits(ayahs, surahNumber, {
      riwayah: options.riwayah,
      pauseMode: mappedContext.pauseMode,
      startMode: mappedContext.startMode,
      excludeMuqattaat: true,
    });

    return mapPhoneticAnalysisToRadarViewModel(
      analysis,
      options.radarPauseMode,
      support.labelArabic
    );
  } catch (err) {
    const reason =
      err instanceof Error
        ? `تعذر إكمال التحليل التجريبي للوحدات الصوتية: ${err.message}`
        : 'تعذر إكمال التحليل التجريبي للوحدات الصوتية دون التأثير على النتائج الحالية.';
    return createUnsupportedViewModel({
      surahNumber,
      riwayah: support.riwayah,
      riwayahLabelArabic: support.labelArabic,
      unsupportedReason: reason,
      radarPauseMode: options.radarPauseMode,
      pauseMode: mappedContext.pauseMode,
      startMode: mappedContext.startMode,
      excludeMuqattaat: true,
    });
  }
}
