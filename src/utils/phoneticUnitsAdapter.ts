import type { QuranAyah, QuranSurahCorpus } from '../types';
import {
  getSharedSearchEngine,
  parseSearchQuery,
  type MushafRasmRulesConfig,
  type OrthographicRulesConfig,
  type SearchMode,
} from '../search';
import {
  analyzeSurahPhoneticUnits,
  checkPhoneticUnitRiwayahSupport,
  type GeminationRole,
  type GhunnahOverlapSource,
  type NasalOverlayInfo,
  type PhoneticAnalysisResult,
  type PhoneticOriginKind,
  type PhoneticPauseMode,
  type PhoneticReasonBreakdown,
  type PhoneticRiwayah,
  type PhoneticStartMode,
  type PhoneticUnit,
  type PhoneticUnitBreakdown,
  type PhoneticUnitKind,
  type PhoneticUnitPosition,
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

export type PhoneticUnitVerificationStatus =
  | 'realized'
  | 'non_realized_rule'
  | 'excluded'
  | 'unresolved_engine'
  | 'unresolved_adapter_isolated';

export type PhoneticUnitGhunnahClass =
  | 'none'
  | 'inherent'
  | 'contextual_realized'
  | 'pending_contextual'
  | 'silent_total_idgham';

export interface PhoneticUnitExplorerRecord {
  // الحقول الأصلية من المحرك محفوظة دون تعديل
  id: string;
  kind: PhoneticUnitKind;
  phoneme: string | null;
  orthographicBase: string;
  orthographicCarrier?: string;
  rawSegment: string;
  originalMarks: string[];
  origin: PhoneticOriginKind;
  isRealized: boolean;
  sourceLetterIndex: number;
  geminationGroupId?: string;
  geminationRole: GeminationRole;
  position: PhoneticUnitPosition;
  appliedContext: PhoneticUnit['appliedContext'];
  nasalOverlay: NasalOverlayInfo;
  reason?: string;
  // حقول التحقق والعرض الخاصة بطبقة المحول دون المساس بالحقول الأصلية
  unitIndex: number;
  effectiveKind: PhoneticUnitKind;
  effectiveIsRealized: boolean;
  isAdapterIsolated: boolean;
  adapterIsolationReason?: string;
  verificationStatus: PhoneticUnitVerificationStatus;
  ghunnahClassification: PhoneticUnitGhunnahClass;
}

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
  units: PhoneticUnitExplorerRecord[];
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
    units: [],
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
  const explorerUnits: PhoneticUnitExplorerRecord[] = [];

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

  for (let unitIndex = 0; unitIndex < result.units.length; unitIndex++) {
    const u = result.units[unitIndex];
    const check = isUnitSafeToConsume(u);
    if (!check.safe) {
      adapterFallbackCount++;
      byKind.unresolved++;
      recordReason(unresolvedMap, u, check.reason);
      explorerUnits.push({
        id: u.id,
        kind: u.kind,
        phoneme: u.phoneme,
        orthographicBase: u.orthographicBase,
        orthographicCarrier: u.orthographicCarrier,
        rawSegment: u.rawSegment,
        originalMarks: u.originalMarks,
        origin: u.origin,
        isRealized: u.isRealized,
        sourceLetterIndex: u.sourceLetterIndex,
        geminationGroupId: u.geminationGroupId,
        geminationRole: u.geminationRole,
        position: u.position,
        appliedContext: u.appliedContext,
        nasalOverlay: u.nasalOverlay,
        reason: u.reason,
        unitIndex,
        effectiveKind: 'unresolved',
        effectiveIsRealized: false,
        isAdapterIsolated: true,
        adapterIsolationReason: check.reason,
        verificationStatus: 'unresolved_adapter_isolated',
        ghunnahClassification: 'none',
      });
      continue;
    }

    const isResolvedRealized =
      u.isRealized &&
      u.kind !== 'unresolved' &&
      u.kind !== 'excluded' &&
      u.kind !== 'silent';

    let ghunnahClassification: PhoneticUnitGhunnahClass = 'none';

    if (isResolvedRealized) {
      realizedUnitsCount++;

      // القرار 2: التداخل الخيشومي المحقق يُؤخذ من (isRealized && hasKhayshoomOverlap) فقط،
      // مع فصل الغنة الذاتية في النون والميم عن السياقية المحققة، ودون تكرار جزئي المشدد.
      if (u.nasalOverlay?.hasKhayshoomOverlap) {
        realizedKhayshoomUnitsCount++;
        if (INHERENT_GHUNNAH_SOURCES.has(u.nasalOverlay.ghunnahSource)) {
          ghunnahClassification = 'inherent';
        } else if (CONTEXTUAL_REALIZED_GHUNNAH_SOURCES.has(u.nasalOverlay.ghunnahSource)) {
          ghunnahClassification = 'contextual_realized';
        }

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
      ghunnahClassification = 'pending_contextual';
    } else if (u.kind === 'silent' && u.nasalOverlay?.ghunnahSource !== 'none') {
      // القرار 2: ghunnahSource !== 'none' على وحدة صامتة (إدغام تام بغنة) لا يثبت غنة مستقلة مكررة.
      silentTotalIdghamWithGhunnahCount++;
      ghunnahClassification = 'silent_total_idgham';
    }

    const verificationStatus: PhoneticUnitVerificationStatus =
      u.kind === 'excluded'
        ? 'excluded'
        : u.kind === 'unresolved'
        ? 'unresolved_engine'
        : isResolvedRealized
        ? 'realized'
        : 'non_realized_rule';

    explorerUnits.push({
      id: u.id,
      kind: u.kind,
      phoneme: u.phoneme,
      orthographicBase: u.orthographicBase,
      orthographicCarrier: u.orthographicCarrier,
      rawSegment: u.rawSegment,
      originalMarks: u.originalMarks,
      origin: u.origin,
      isRealized: u.isRealized,
      sourceLetterIndex: u.sourceLetterIndex,
      geminationGroupId: u.geminationGroupId,
      geminationRole: u.geminationRole,
      position: u.position,
      appliedContext: u.appliedContext,
      nasalOverlay: u.nasalOverlay,
      reason: u.reason,
      unitIndex,
      effectiveKind: u.kind,
      effectiveIsRealized: isResolvedRealized,
      isAdapterIsolated: false,
      verificationStatus,
      ghunnahClassification,
    });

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
    units: explorerUnits,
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

// ============================================================================
// EXPLORER FILTERING, FACETS, INSPECTION, CSV EXPORT & CORPUS COMPARISON
// ============================================================================

export interface PhoneticUnitsSearchOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

export interface PhoneticUnitsFilterState {
  kind: 'all' | PhoneticUnitKind;
  realization: 'all' | 'realized' | 'non_realized';
  phoneme: string;
  orthographicBase: string;
  origin: string;
  unresolvedReason: string;
  ghunnahFilter:
    | 'all'
    | 'any_khayshoom'
    | 'inherent'
    | 'contextual_realized'
    | 'pending_contextual'
    | 'silent_total_idgham';
  verseNumber: number | 'all';
  searchQuery: string;
}

export const DEFAULT_PHONETIC_UNITS_FILTER_STATE: PhoneticUnitsFilterState = {
  kind: 'all',
  realization: 'all',
  phoneme: 'all',
  orthographicBase: 'all',
  origin: 'all',
  unresolvedReason: 'all',
  ghunnahFilter: 'all',
  verseNumber: 'all',
  searchQuery: '',
};

export interface PhoneticUnitsFilterFacets {
  kindCounts: Record<PhoneticUnitKind, number>;
  phonemes: Array<{ value: string; label: string; count: number }>;
  orthographicBases: Array<{ value: string; count: number }>;
  origins: Array<{ value: PhoneticOriginKind; count: number }>;
  unresolvedReasons: Array<{ value: string; count: number }>;
  verseNumbers: number[];
}

function normalizeArabicIndicDigits(input: string): string {
  return input.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function getEffectiveUnresolvedReason(unit: PhoneticUnitExplorerRecord): string {
  if (unit.isAdapterIsolated) {
    return unit.adapterIsolationReason || unit.reason || 'وحدة معزولة في المحول بسبب خلل في العقد';
  }
  return unit.reason || 'غير محسوم';
}

export function computePhoneticUnitsFilterFacets(
  units: PhoneticUnitExplorerRecord[]
): PhoneticUnitsFilterFacets {
  const kindCounts: Record<PhoneticUnitKind, number> = {
    consonant: 0,
    long_vowel: 0,
    short_vowel: 0,
    leen: 0,
    hamzat_wasl: 0,
    silent: 0,
    unresolved: 0,
    excluded: 0,
  };
  const phonemeMap = new Map<string, number>();
  const baseMap = new Map<string, number>();
  const originMap = new Map<PhoneticOriginKind, number>();
  const reasonMap = new Map<string, number>();
  const verseSet = new Set<number>();

  for (const u of units) {
    kindCounts[u.effectiveKind]++;
    const phonemeKey = u.effectiveIsRealized && u.phoneme !== null ? u.phoneme : '__none__';
    phonemeMap.set(phonemeKey, (phonemeMap.get(phonemeKey) || 0) + 1);
    baseMap.set(u.orthographicBase, (baseMap.get(u.orthographicBase) || 0) + 1);
    originMap.set(u.origin, (originMap.get(u.origin) || 0) + 1);
    if (u.effectiveKind === 'unresolved') {
      const r = getEffectiveUnresolvedReason(u);
      reasonMap.set(r, (reasonMap.get(r) || 0) + 1);
    }
    if (typeof u.position.verseNumber === 'number') {
      verseSet.add(u.position.verseNumber);
    }
  }

  const phonemes = Array.from(phonemeMap.entries())
    .map(([value, count]) => ({
      value,
      label: value === '__none__' ? 'بدون صيغة صوتية (ساقط / غير محسوم)' : value,
      count,
    }))
    .sort((a, b) => {
      if (a.value === '__none__') return 1;
      if (b.value === '__none__') return -1;
      return b.count - a.count;
    });

  const orthographicBases = Array.from(baseMap.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count);

  const origins = Array.from(originMap.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count);

  const unresolvedReasons = Array.from(reasonMap.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count);

  const verseNumbers = Array.from(verseSet).sort((a, b) => a - b);

  return {
    kindCounts,
    phonemes,
    orthographicBases,
    origins,
    unresolvedReasons,
    verseNumbers,
  };
}

export function filterPhoneticUnitRecords(
  units: PhoneticUnitExplorerRecord[],
  filters: PhoneticUnitsFilterState,
  searchOptions: PhoneticUnitsSearchOptions = { mode: 'orthographic' }
): PhoneticUnitExplorerRecord[] {
  const q = filters.searchQuery.trim();
  const parsed = q ? parseSearchQuery(q) : null;
  if (parsed && parsed.kind === 'invalid') {
    return [];
  }
  const engine = q ? getSharedSearchEngine() : null;

  return units.filter((u) => {
    if (filters.kind !== 'all' && u.effectiveKind !== filters.kind) {
      return false;
    }
    if (filters.realization === 'realized' && !u.effectiveIsRealized) {
      return false;
    }
    if (filters.realization === 'non_realized' && u.effectiveIsRealized) {
      return false;
    }
    if (filters.phoneme !== 'all') {
      if (filters.phoneme === '__none__') {
        if (u.effectiveIsRealized && u.phoneme !== null) return false;
      } else if (!u.effectiveIsRealized || u.phoneme !== filters.phoneme) {
        return false;
      }
    }
    if (filters.orthographicBase !== 'all' && u.orthographicBase !== filters.orthographicBase) {
      return false;
    }
    if (filters.origin !== 'all' && u.origin !== filters.origin) {
      return false;
    }
    if (filters.unresolvedReason !== 'all') {
      if (u.effectiveKind !== 'unresolved') return false;
      if (getEffectiveUnresolvedReason(u) !== filters.unresolvedReason) return false;
    }
    if (filters.ghunnahFilter !== 'all') {
      if (filters.ghunnahFilter === 'any_khayshoom') {
        if (!u.effectiveIsRealized || !u.nasalOverlay?.hasKhayshoomOverlap) return false;
      } else if (u.ghunnahClassification !== filters.ghunnahFilter) {
        return false;
      }
    }
    if (filters.verseNumber !== 'all' && u.position.verseNumber !== filters.verseNumber) {
      return false;
    }

    if (q && parsed && engine) {
      const normalizedTerms = parsed.terms.map((t) => normalizeArabicIndicDigits(t.trim()));
      const matchesAnyTerm = normalizedTerms.some((term) => {
        if (!term) return false;
        if (/^\d+$/.test(term)) {
          return String(u.position.verseNumber ?? '') === term;
        }
        const safePhoneme = u.effectiveIsRealized ? u.phoneme : null;
        if (
          safePhoneme === term ||
          u.orthographicBase === term ||
          u.orthographicCarrier === term ||
          u.rawSegment === term ||
          u.origin === term
        ) {
          return true;
        }
        return (
          engine.isTextMatch(u.position.wordText, term, searchOptions) ||
          engine.isTextMatch(u.rawSegment, term, searchOptions) ||
          engine.isTextMatch(u.orthographicBase, term, searchOptions) ||
          (safePhoneme ? engine.isTextMatch(safePhoneme, term, searchOptions) : false)
        );
      });
      if (!matchesAnyTerm) return false;
    }

    return true;
  });
}

export interface PhoneticUnitSlotGroup {
  slotIndex: number;
  rawSegment: string;
  sourceLetterIndices: number[];
  units: PhoneticUnitExplorerRecord[];
}

export interface PhoneticUnitWordInspection {
  targetUnit: PhoneticUnitExplorerRecord;
  surahNumber: number;
  verseNumber: number;
  wordIndex: number;
  wordText: string;
  wordUnits: PhoneticUnitExplorerRecord[];
  slots: PhoneticUnitSlotGroup[];
  unresolvedUnitsInWord: PhoneticUnitExplorerRecord[];
  ayahTextUthmani: string | null;
  ayahTokens: Array<{
    token: string;
    isStandaloneWaqf: boolean;
    wordIndex: number | null;
    isTargetWord: boolean;
  }>;
}

const STANDALONE_WAQF_TOKEN_RE = /^[\uFEFF\u06D6-\u06DC\u06DE\u06E9]+$/;

export function inspectPhoneticUnitWordAndAyah(
  allUnits: PhoneticUnitExplorerRecord[],
  targetUnit: PhoneticUnitExplorerRecord,
  ayahs: Array<Pick<QuranAyah, 'numberInSurah' | 'textUthmani'>>
): PhoneticUnitWordInspection {
  const surahNumber = targetUnit.position.surahNumber ?? 0;
  const verseNumber = targetUnit.position.verseNumber ?? 0;
  const wordIndex = targetUnit.position.wordIndex;

  const wordUnits = allUnits
    .filter(
      (u) =>
        (u.position.verseNumber ?? 0) === verseNumber &&
        u.position.wordIndex === wordIndex
    )
    .sort((a, b) => a.position.slotIndex - b.position.slotIndex || a.unitIndex - b.unitIndex);

  const slotMap = new Map<number, PhoneticUnitSlotGroup>();
  for (const wu of wordUnits) {
    const sIdx = wu.position.slotIndex;
    let grp = slotMap.get(sIdx);
    if (!grp) {
      grp = {
        slotIndex: sIdx,
        rawSegment: wu.rawSegment,
        sourceLetterIndices: [wu.sourceLetterIndex],
        units: [],
      };
      slotMap.set(sIdx, grp);
    } else if (!grp.sourceLetterIndices.includes(wu.sourceLetterIndex)) {
      grp.sourceLetterIndices.push(wu.sourceLetterIndex);
    }
    grp.units.push(wu);
  }

  const slots = Array.from(slotMap.values()).sort((a, b) => a.slotIndex - b.slotIndex);
  const unresolvedUnitsInWord = wordUnits.filter((u) => u.effectiveKind === 'unresolved');

  const ayah = ayahs.find((a) => a.numberInSurah === verseNumber);
  const ayahTextUthmani = ayah?.textUthmani ?? null;
  const ayahTokens: PhoneticUnitWordInspection['ayahTokens'] = [];

  if (ayahTextUthmani) {
    const rawTokens = ayahTextUthmani.trim().split(/\s+/).filter(Boolean);
    let lexicalIdx = 0;
    for (const token of rawTokens) {
      const isWaqf = STANDALONE_WAQF_TOKEN_RE.test(token.trim());
      if (isWaqf) {
        ayahTokens.push({
          token,
          isStandaloneWaqf: true,
          wordIndex: null,
          isTargetWord: false,
        });
      } else {
        const currentWordIdx = lexicalIdx++;
        ayahTokens.push({
          token,
          isStandaloneWaqf: false,
          wordIndex: currentWordIdx,
          isTargetWord: currentWordIdx === wordIndex,
        });
      }
    }
  }

  return {
    targetUnit,
    surahNumber,
    verseNumber,
    wordIndex,
    wordText: targetUnit.position.wordText,
    wordUnits,
    slots,
    unresolvedUnitsInWord,
    ayahTextUthmani,
    ayahTokens,
  };
}

export function formatPhoneticKindLabel(kind: PhoneticUnitKind): string {
  switch (kind) {
    case 'consonant':
      return 'صامت (consonant)';
    case 'long_vowel':
      return 'مد طويل (long_vowel)';
    case 'short_vowel':
      return 'حركة قصيرة (short_vowel)';
    case 'leen':
      return 'لين (leen)';
    case 'hamzat_wasl':
      return 'همزة وصل (hamzat_wasl)';
    case 'silent':
      return 'صامتة / ساقطة (silent)';
    case 'unresolved':
      return 'غير محسومة (unresolved)';
    case 'excluded':
      return 'مستثناة (excluded)';
  }
}

export function formatGhunnahClassLabel(cls: PhoneticUnitGhunnahClass): string {
  switch (cls) {
    case 'inherent':
      return 'غنة ذاتية (نون/ميم متحركة أو مظهرة)';
    case 'contextual_realized':
      return 'غنة سياقية محققة (مشددة/إقلاب/إخفاء شفوي)';
    case 'pending_contextual':
      return 'سياق خيشومي معلّق (غير محسوم)';
    case 'silent_total_idgham':
      return 'إدغام تام بغنة (مسند للمشدد التالي)';
    default:
      return 'لا يوجد';
  }
}

export function formatGeminationRoleLabel(role: GeminationRole): string {
  switch (role) {
    case 'first_sakin':
      return 'المشدد الأول (ساكن)';
    case 'second_mutaharrik':
      return 'المشدد الثاني (متحرك)';
    default:
      return 'غير مشدد';
  }
}

export function formatDiacriticMarkLabel(mark: string): string {
  switch (mark) {
    case '\u064E':
      return 'فتحة (َ)';
    case '\u064F':
      return 'ضمة (ُ)';
    case '\u0650':
      return 'كسرة (ِ)';
    case '\u064B':
      return 'تنوين فتح (ً)';
    case '\u064C':
      return 'تنوين ضم (ٌ)';
    case '\u064D':
      return 'تنوين كسر (ٍ)';
    case '\u0651':
      return 'شدة (ّ)';
    case '\u0652':
      return 'سكون (ْ)';
    case '\u06E1':
      return 'سكون قرآني (ۡ)';
    case '\u0653':
      return 'مدة (ٓ)';
    case '\u0670':
      return 'ألف خنجرية (ٰ)';
    case '\u06DF':
      return 'صفر مستدير (۟)';
    case '\u06E0':
      return 'صفر مستطيل (۠)';
    case '\u06E2':
      return 'ميم الإقلاب العليا (ۢ)';
    case '\u06ED':
      return 'ميم الإقلاب السفلى (ۭ)';
    case '\u06E5':
      return 'واو صغيرة (ۥ)';
    case '\u06E6':
      return 'ياء صغيرة (ۦ)';
    case '\u06E8':
      return 'نون صغيرة (ۨ)';
    case '\u06DC':
      return 'سين عليا (ۜ)';
    case '\u06E3':
      return 'سين سفلى (ۣ)';
    case '\u06EA':
      return 'علامة الإمالة (۪)';
    case '\u06EB':
      return 'علامة الإشمام (۫)';
    case '\u06EC':
      return 'علامة التسهيل (۬)';
    case '\u0654':
      return 'همزة فوقية (ٔ)';
    case '\u0655':
      return 'همزة تحتية (ٕ)';
    default:
      return `${mark} (U+${mark.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')})`;
  }
}

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPhoneticUnitsCsvContent(
  units: PhoneticUnitExplorerRecord[],
  meta?: {
    surahNumber?: number;
    surahName?: string;
    riwayahLabel?: string;
    pauseMode?: PhoneticPauseMode;
    startMode?: PhoneticStartMode;
  }
): string {
  const metaLines: string[] = [];
  if (meta?.surahNumber) {
    metaLines.push(
      [
        'مختبر الوحدات الصوتية النصية',
        `السورة ${meta.surahNumber}${meta.surahName ? ` - ${meta.surahName}` : ''}`,
        meta.riwayahLabel || 'حفص عن عاصم',
        meta.pauseMode ? `pause:${meta.pauseMode}` : '',
        meta.startMode ? `start:${meta.startMode}` : '',
        `عدد الوحدات المصدرة بالتصفية: ${units.length}`,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const headers = [
    'السورة',
    'الآية',
    'رقم الكلمة',
    'الكلمة',
    'موضع الخانة',
    'فهرس الأصل الحرفي',
    'الشريحة الأصلية',
    'نوع الوحدة',
    'نوع الوحدة الأصلي بالمحرك',
    'الصوت المستنتج',
    'الأصل الكتابي',
    'الحامل الكتابي',
    'المصدر',
    'حالة التحقق',
    'سبب عدم الحسم أو التوصيف',
    'تداخل الخيشوم',
    'مصدر الغنة',
    'تصنيف الغنة',
    'التشديد',
    'مجموعة التشديد',
  ];

  const rows = units.map((u) => {
    const verificationText = u.isAdapterIsolated
      ? 'غير محسومة (عزل المحول)'
      : u.effectiveIsRealized
      ? 'محققة'
      : u.effectiveKind === 'excluded'
      ? 'مستثناة'
      : u.effectiveKind === 'unresolved'
      ? 'غير محسومة'
      : 'غير محققة حكماً';

    const reasonText = u.isAdapterIsolated
      ? u.adapterIsolationReason || u.reason || ''
      : u.reason || '';

    return [
      u.position.surahNumber ?? '',
      u.position.verseNumber ?? '',
      u.position.wordIndex + 1,
      u.position.wordText,
      u.position.slotIndex,
      u.sourceLetterIndex,
      u.rawSegment,
      formatPhoneticKindLabel(u.effectiveKind),
      u.kind,
      u.effectiveIsRealized ? (u.phoneme ?? '') : '',
      u.orthographicBase,
      u.orthographicCarrier ?? '',
      u.origin,
      verificationText,
      reasonText,
      u.effectiveIsRealized && u.nasalOverlay?.hasKhayshoomOverlap ? 'نعم' : 'لا',
      u.nasalOverlay?.ghunnahSource ?? 'none',
      formatGhunnahClassLabel(u.ghunnahClassification),
      formatGeminationRoleLabel(u.geminationRole),
      u.geminationGroupId ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [...metaLines, headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export interface PhoneticUnitsCorpusComparison {
  isAvailable: boolean;
  unavailableReason?: string;
  riwayah: 'hafs';
  pauseMode: PhoneticPauseMode;
  startMode: PhoneticStartMode;
  excludeMuqattaat: boolean;
  totalSurahsAnalyzed: number;
  totalWordsProcessed: number;
  totalUnitsEmitted: number;
  realizedUnitsCount: number;
  byKind: PhoneticUnitBreakdown['byKind'];
  longVowels: { total: number; alif: number; waw: number; yaa: number };
  shortVowels: { total: number; fathah: number; dammah: number; kasrah: number };
  leen: { total: number; waw: number; yaa: number };
  nasalKhayshoom: PhoneticUnitsNasalMetrics;
  consonants: {
    phoneticUnitsCount: number;
    sourceLettersCount: number;
    geminatedSourceLettersCount: number;
    hamzaStandaloneAndChairCount: number;
  };
}

export interface PhoneticUnitsComparisonRow {
  key: keyof PhoneticUnitBreakdown['byKind'];
  labelArabic: string;
  surahCount: number;
  corpusCount: number;
  contributionPct: number;
  surahDistributionPct: number;
  corpusDistributionPct: number;
}

const hafsCorpusComparisonCache = new Map<string, PhoneticUnitsCorpusComparison>();

export function clearHafsCorpusPhoneticComparisonCache(): void {
  hafsCorpusComparisonCache.clear();
}

export function getOrComputeHafsCorpusPhoneticSummary(
  corpus: QuranSurahCorpus[] | null | undefined,
  options: {
    riwayah: PhoneticRiwayah;
    radarPauseMode: RadarPauseMode;
  }
): PhoneticUnitsCorpusComparison {
  const mappedContext = mapRadarPauseModeToPhoneticContext(options.radarPauseMode);
  const support = checkPhoneticUnitRiwayahSupport(options.riwayah);

  if (!support.supported) {
    return {
      isAvailable: false,
      unavailableReason:
        support.reason || 'المقارنة على إجمالي المصحف متاحة لرواية حفص عن عاصم فقط.',
      riwayah: 'hafs',
      pauseMode: mappedContext.pauseMode,
      startMode: mappedContext.startMode,
      excludeMuqattaat: true,
      totalSurahsAnalyzed: 0,
      totalWordsProcessed: 0,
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
      longVowels: { total: 0, alif: 0, waw: 0, yaa: 0 },
      shortVowels: { total: 0, fathah: 0, dammah: 0, kasrah: 0 },
      leen: { total: 0, waw: 0, yaa: 0 },
      nasalKhayshoom: {
        realizedUnitsCount: 0,
        realizedEventsCount: 0,
        inherentEventsCount: 0,
        contextualRealizedEventsCount: 0,
        pendingContextualCount: 0,
        silentTotalIdghamWithGhunnahCount: 0,
      },
      consonants: {
        phoneticUnitsCount: 0,
        sourceLettersCount: 0,
        geminatedSourceLettersCount: 0,
        hamzaStandaloneAndChairCount: 0,
      },
    };
  }

  if (!corpus || corpus.length !== 114 || corpus.some((s) => s.mushaf === 'madani')) {
    return {
      isAvailable: false,
      unavailableReason:
        'تتعذر المقارنة على إجمالي المصحف لعدم اكتمال السور الـ 114 لمصحف حفص المحلي.',
      riwayah: 'hafs',
      pauseMode: mappedContext.pauseMode,
      startMode: mappedContext.startMode,
      excludeMuqattaat: true,
      totalSurahsAnalyzed: corpus?.length ?? 0,
      totalWordsProcessed: 0,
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
      longVowels: { total: 0, alif: 0, waw: 0, yaa: 0 },
      shortVowels: { total: 0, fathah: 0, dammah: 0, kasrah: 0 },
      leen: { total: 0, waw: 0, yaa: 0 },
      nasalKhayshoom: {
        realizedUnitsCount: 0,
        realizedEventsCount: 0,
        inherentEventsCount: 0,
        contextualRealizedEventsCount: 0,
        pendingContextualCount: 0,
        silentTotalIdghamWithGhunnahCount: 0,
      },
      consonants: {
        phoneticUnitsCount: 0,
        sourceLettersCount: 0,
        geminatedSourceLettersCount: 0,
        hamzaStandaloneAndChairCount: 0,
      },
    };
  }

  const cacheKey = `${mappedContext.pauseMode}:${mappedContext.startMode}:true`;
  const cached = hafsCorpusComparisonCache.get(cacheKey);
  if (cached) return cached;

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
  const longVowels = { total: 0, alif: 0, waw: 0, yaa: 0 };
  const shortVowels = { total: 0, fathah: 0, dammah: 0, kasrah: 0 };
  const leen = { total: 0, waw: 0, yaa: 0 };
  const nasalKhayshoom: PhoneticUnitsNasalMetrics = {
    realizedUnitsCount: 0,
    realizedEventsCount: 0,
    inherentEventsCount: 0,
    contextualRealizedEventsCount: 0,
    pendingContextualCount: 0,
    silentTotalIdghamWithGhunnahCount: 0,
  };
  const consonants = {
    phoneticUnitsCount: 0,
    sourceLettersCount: 0,
    geminatedSourceLettersCount: 0,
    hamzaStandaloneAndChairCount: 0,
  };

  let totalWordsProcessed = 0;
  let totalUnitsEmitted = 0;
  let realizedUnitsCount = 0;

  for (const surah of corpus) {
    const raw = analyzeSurahPhoneticUnits(surah.ayahs, surah.number, {
      riwayah: 'hafs',
      pauseMode: mappedContext.pauseMode,
      startMode: mappedContext.startMode,
      excludeMuqattaat: true,
    });
    const vm = mapPhoneticAnalysisToRadarViewModel(raw, options.radarPauseMode, support.labelArabic);
    totalWordsProcessed += vm.totalWordsProcessed;
    totalUnitsEmitted += vm.totalUnitsEmitted;
    realizedUnitsCount += vm.realizedUnitsCount;

    byKind.consonant += vm.byKind.consonant;
    byKind.long_vowel += vm.byKind.long_vowel;
    byKind.short_vowel += vm.byKind.short_vowel;
    byKind.leen += vm.byKind.leen;
    byKind.hamzat_wasl_realized += vm.byKind.hamzat_wasl_realized;
    byKind.hamzat_wasl_dropped += vm.byKind.hamzat_wasl_dropped;
    byKind.silent += vm.byKind.silent;
    byKind.unresolved += vm.byKind.unresolved;
    byKind.excluded += vm.byKind.excluded;

    longVowels.total += vm.longVowels.total;
    longVowels.alif += vm.longVowels.alif;
    longVowels.waw += vm.longVowels.waw;
    longVowels.yaa += vm.longVowels.yaa;

    shortVowels.total += vm.shortVowels.total;
    shortVowels.fathah += vm.shortVowels.fathah;
    shortVowels.dammah += vm.shortVowels.dammah;
    shortVowels.kasrah += vm.shortVowels.kasrah;

    leen.total += vm.leen.total;
    leen.waw += vm.leen.waw;
    leen.yaa += vm.leen.yaa;

    nasalKhayshoom.realizedUnitsCount += vm.nasalKhayshoom.realizedUnitsCount;
    nasalKhayshoom.realizedEventsCount += vm.nasalKhayshoom.realizedEventsCount;
    nasalKhayshoom.inherentEventsCount += vm.nasalKhayshoom.inherentEventsCount;
    nasalKhayshoom.contextualRealizedEventsCount += vm.nasalKhayshoom.contextualRealizedEventsCount;
    nasalKhayshoom.pendingContextualCount += vm.nasalKhayshoom.pendingContextualCount;
    nasalKhayshoom.silentTotalIdghamWithGhunnahCount += vm.nasalKhayshoom.silentTotalIdghamWithGhunnahCount;

    consonants.phoneticUnitsCount += vm.consonants.phoneticUnitsCount;
    consonants.sourceLettersCount += vm.consonants.sourceLettersCount;
    consonants.geminatedSourceLettersCount += vm.consonants.geminatedSourceLettersCount;
    consonants.hamzaStandaloneAndChairCount += vm.consonants.hamzaStandaloneAndChairCount;
  }

  const result: PhoneticUnitsCorpusComparison = {
    isAvailable: true,
    riwayah: 'hafs',
    pauseMode: mappedContext.pauseMode,
    startMode: mappedContext.startMode,
    excludeMuqattaat: true,
    totalSurahsAnalyzed: corpus.length,
    totalWordsProcessed,
    totalUnitsEmitted,
    realizedUnitsCount,
    byKind,
    longVowels,
    shortVowels,
    leen,
    nasalKhayshoom,
    consonants,
  };

  hafsCorpusComparisonCache.set(cacheKey, result);
  return result;
}

const COMPARISON_KIND_LABELS: Array<{
  key: keyof PhoneticUnitBreakdown['byKind'];
  labelArabic: string;
}> = [
  { key: 'consonant', labelArabic: 'الصوامت (consonant)' },
  { key: 'long_vowel', labelArabic: 'المدود الطويلة (long_vowel)' },
  { key: 'short_vowel', labelArabic: 'الحركات القصيرة (short_vowel)' },
  { key: 'leen', labelArabic: 'اللين (leen)' },
  { key: 'hamzat_wasl_realized', labelArabic: 'همزة الوصل المحققة' },
  { key: 'hamzat_wasl_dropped', labelArabic: 'همزة الوصل الساقطة' },
  { key: 'silent', labelArabic: 'الوحدات الصامتة (silent)' },
  { key: 'unresolved', labelArabic: 'غير المحسومة (unresolved)' },
  { key: 'excluded', labelArabic: 'المستثناة (excluded)' },
];

export function buildSurahVsCorpusComparisonRows(
  surahView: PhoneticUnitsRadarViewModel,
  corpusSummary: PhoneticUnitsCorpusComparison
): PhoneticUnitsComparisonRow[] {
  if (!surahView.isSupported || !corpusSummary.isAvailable) return [];

  const surahTotal = surahView.totalUnitsEmitted || 1;
  const corpusTotal = corpusSummary.totalUnitsEmitted || 1;

  return COMPARISON_KIND_LABELS.map(({ key, labelArabic }) => {
    const surahCount = surahView.byKind[key];
    const corpusCount = corpusSummary.byKind[key];
    const contributionPct =
      corpusCount > 0 ? Number(((surahCount / corpusCount) * 100).toFixed(3)) : 0;
    const surahDistributionPct = Number(((surahCount / surahTotal) * 100).toFixed(2));
    const corpusDistributionPct = Number(((corpusCount / corpusTotal) * 100).toFixed(2));

    return {
      key,
      labelArabic,
      surahCount,
      corpusCount,
      contributionPct,
      surahDistributionPct,
      corpusDistributionPct,
    };
  });
}

