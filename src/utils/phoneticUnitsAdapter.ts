import type { QuranAyah, QuranSurahCorpus } from '../types';
import canonicalHafsCorpusRaw from '../data/quranCorpus.json';
import {
  getSharedSearchEngine,
  parseSearchQuery,
  type MushafRasmRulesConfig,
  type OrthographicRulesConfig,
  type RasmBoundaryMode,
  type SearchBoundaryMode,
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
  consonantCounts: Record<string, number>;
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
    consonantCounts: {},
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
  const consonantCounts: Record<string, number> = {};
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
        if (u.phoneme) {
          consonantCounts[u.phoneme] = (consonantCounts[u.phoneme] || 0) + 1;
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
    consonantCounts,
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
  boundaryMode?: SearchBoundaryMode;
  rasmBoundaryMode?: RasmBoundaryMode;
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
      label: value === '__none__' ? 'بدون صوت منطوق (غير منطوق أو غير محسوم)' : value,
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
  const parsed = q ? parseSearchQuery(filters.searchQuery, { mode: searchOptions.mode }) : null;
  if (parsed && parsed.kind === 'invalid') {
    return [];
  }
  const explicitBoundaryMode: SearchBoundaryMode | undefined =
    searchOptions.boundaryMode ?? searchOptions.rasmBoundaryMode;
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
      const matchesAnyTerm = parsed.terms.some((rawTerm, termIndex) => {
        const term = normalizeArabicIndicDigits(rawTerm.trim());
        if (!term) return false;
        if (/^\d+$/.test(term)) {
          return String(u.position.verseNumber ?? '') === term;
        }
        const termBoundaryMode: SearchBoundaryMode =
          explicitBoundaryMode ??
          parsed.parsedTerms?.[termIndex]?.boundaryMode ??
          parsed.termBoundaryModes?.[termIndex] ??
          parsed.boundaryMode ??
          (parsed.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none');
        const termSearchOptions: PhoneticUnitsSearchOptions = {
          ...searchOptions,
          boundaryMode: termBoundaryMode,
          ...(searchOptions.mode === 'mushaf_rasm' ? { rasmBoundaryMode: termBoundaryMode } : {}),
        };
        const safePhoneme = u.effectiveIsRealized ? u.phoneme : null;
        if (
          termBoundaryMode !== 'ends_at_word_boundary' &&
          (safePhoneme === term ||
            u.orthographicBase === term ||
            u.orthographicCarrier === term ||
            u.rawSegment === term ||
            u.origin === term)
        ) {
          return true;
        }
        return (
          engine.isTextMatch(u.position.wordText, term, termSearchOptions) ||
          engine.isTextMatch(u.rawSegment, term, termSearchOptions) ||
          engine.isTextMatch(u.orthographicBase, term, termSearchOptions) ||
          (safePhoneme ? engine.isTextMatch(safePhoneme, term, termSearchOptions) : false)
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
      return 'صامت';
    case 'long_vowel':
      return 'مدّ طويل';
    case 'short_vowel':
      return 'حركة قصيرة';
    case 'leen':
      return 'حرف لين';
    case 'hamzat_wasl':
      return 'همزة وصل';
    case 'silent':
      return 'غير منطوق في هذا السياق';
    case 'unresolved':
      return 'غير محسوم';
    case 'excluded':
      return 'مستبعد من التحليل';
  }
}

export function explainPhoneticUnitStatus(record: PhoneticUnitExplorerRecord): string {
  switch (record.verificationStatus) {
    case 'realized':
      return 'متحقق صوتياً بحسب التحليل النصي للسياق المختار.';
    case 'non_realized_rule':
      if (record.effectiveKind === 'hamzat_wasl') {
        return 'همزة وصل ساقطة في درج الكلام لأنها مسبوقة بكلمة متصلة.';
      }
      return 'غير منطوق في هذا السياق: حرف مرسوم يسقط نطقه بحسب قاعدة القراءة أو الوقف المختارة.';
    case 'excluded':
      return 'مستبعد من التحليل: لم تُحتسب هذه الوحدة ضمن النتائج الصوتية (مثل الحروف المقطعة في فواتح السور).';
    case 'unresolved_adapter_isolated':
      return 'غير محسوم: لم تتوفر بيانات مكتملة متسقة للتحقق من هذه الوحدة، فعُزلت دون تخمين.';
    case 'unresolved_engine':
    default:
      return 'غير محسوم: لم تتوفر في النص أو السياق معلومات كافية لتحديد هذه الوحدة بثقة.';
  }
}

export function formatPhoneticOriginLabel(origin: PhoneticOriginKind): string {
  switch (origin) {
    case 'base_consonant':
      return 'حرف صامت أصلي';
    case 'hamza_standalone':
      return 'همزة قطع مفردة';
    case 'hamza_on_chair':
      return 'همزة قطع على كرسي';
    case 'hamza_combining':
      return 'همزة قطع تركيبية';
    case 'geminated_consonant':
      return 'حرف مشدد (مفكك إلى ساكن فمتحرك)';
    case 'taa_marbuta_wasl':
      return 'تاء مربوطة تنطق تاءً في الوصل';
    case 'taa_marbuta_waqf':
      return 'تاء مربوطة تنطق هاءً عند الوقف';
    case 'sad_as_seen':
      return 'صاد تقرأ سيناً في رواية حفص';
    case 'small_noon':
      return 'نون وقائية صغيرة';
    case 'small_yaa_consonant':
      return 'ياء صغيرة صامتة';
    case 'small_waw_consonant':
      return 'واو صغيرة صامتة';
    case 'initial_wasl_shaddah_dropped_in_ibtida':
      return 'تخفيف التشديد بعد همزة الوصل عند الابتداء';
    case 'tanween_izhar':
      return 'نون تنوين محققة عند الإظهار';
    case 'tanween_iltiqa_sakinayn':
      return 'نون تنوين محركة لالتقاء الساكنين';
    case 'madd_alif':
      return 'ألف مدية';
    case 'madd_alif_dagger':
      return 'ألف خنجرية مدية';
    case 'madd_alif_maqsura':
      return 'ألف مقصورة مدية';
    case 'madd_waw':
      return 'واو مدية';
    case 'madd_yaa':
      return 'ياء مدية';
    case 'madd_yaa_maqsura':
      return 'ياء مدية في رسم الألف المقصورة';
    case 'madd_small_waw':
      return 'صلة صغرى بواو مدية';
    case 'madd_small_yaa':
      return 'صلة صغرى بياء مدية';
    case 'madd_iwad_waqf':
      return 'مد العوض عند الوقف على تنوين الفتح';
    case 'sifr_mustateel_waqf':
      return 'ألف عليها صفر مستطيل تثبت وقفاً';
    case 'short_fathah':
      return 'فتحة قصيرة';
    case 'short_dammah':
      return 'ضمة قصيرة';
    case 'short_kasrah':
      return 'كسرة قصيرة';
    case 'shortened_before_wasl':
      return 'حركة مقصورة لالتقاء الساكنين في الوصل';
    case 'iltiqa_sakinayn_kasrah':
      return 'كسرة عارضة لالتقاء الساكنين';
    case 'tanween_short_vowel':
      return 'حركة التنوين القصيرة';
    case 'leen_waw':
      return 'واو لين ساكنة بعد فتح';
    case 'leen_yaa':
      return 'ياء لين ساكنة بعد فتح';
    case 'hamzat_wasl_ibtida':
      return 'همزة وصل منطوقة عند الابتداء';
    case 'hamzat_wasl_wasl':
      return 'همزة وصل ساقطة في الوصل';
    case 'sifr_mustadir':
      return 'حرف عليه صفر مستدير لا ينطق';
    case 'sifr_mustateel_wasl':
      return 'ألف عليها صفر مستطيل تسقط وصلاً';
    case 'total_idgham_into_next_shaddah':
      return 'حرف مدغم إدغاماً تاماً في المشدد التالي';
    case 'silah_dropped_in_waqf':
      return 'مد الصلة الساقط عند الوقف';
    case 'short_vowel_dropped_in_waqf':
      return 'حركة قصيرة ساقطة عند الوقف';
    case 'tanween_dropped_in_waqf':
      return 'تنوين ساقط عند الوقف';
    case 'tanween_idgham_total':
      return 'نون تنوين مدغمة إدغاماً تاماً';
    case 'tanween_fath_alif_seat_in_wasl':
      return 'ألف تنوين الفتح الساقطة في الوصل';
    case 'madd_dropped_before_wasl':
      return 'حرف مد ساقط لالتقاء الساكنين في الوصل';
    case 'tanween_ikhfa':
      return 'إخفاء نون التنوين';
    case 'tanween_iqlab':
      return 'إقلاب نون التنوين';
    case 'tanween_idgham_naqis':
      return 'إدغام ناقص لنون التنوين';
    case 'tanween_end_without_context':
      return 'تنوين في آخر الآية دون سياق وصل تالٍ';
    case 'noon_ikhfa':
      return 'إخفاء النون الساكنة';
    case 'noon_iqlab':
      return 'إقلاب النون الساكنة';
    case 'noon_idgham_naqis':
      return 'إدغام ناقص للنون الساكنة';
    case 'idgham_naqis_ta_taa':
      return 'إدغام متجانسين ناقص (الطاء في التاء)';
    case 'idgham_qaf_kaf':
      return 'إدغام القاف في الكاف (موضع خلاف بين التمام والنقصان)';
    case 'shaddah_at_ibtida_unresolved':
      return 'حرف مشدد في موضع الابتداء';
    case 'imalah_kubra':
      return 'موضع إمالة كبرى';
    case 'ishmam_rawm':
      return 'موضع إشمام أو روم';
    case 'tasheel_hamza':
      return 'موضع تسهيل للهمزة';
    case 'sad_seen_dual_reading':
      return 'موضع يجوز فيه الوجهان: الصاد والسين';
    case 'bare_letter_unclassified':
      return 'حرف مجرد غير مضبوط بالحركات';
    case 'unrecognized_orthographic_unit':
      return 'رسم كتابي غير متعرف عليه في قواعد التحليل';
    case 'muqattaat_opening':
      return 'حروف مقطعة في فواتح السور';
    default:
      return 'قاعدة تحليلية أخرى';
  }
}

export function formatGhunnahSourceLabel(source: PhoneticUnit['nasalOverlay']['ghunnahSource']): string {
  switch (source) {
    case 'noon_inherent':
      return 'غنة ذاتية أصلية في حرف النون';
    case 'meem_inherent':
      return 'غنة ذاتية أصلية في حرف الميم';
    case 'noon_mushaddadah':
      return 'غنة أكمل ما تكون في النون المشددة';
    case 'meem_mushaddadah':
      return 'غنة أكمل ما تكون في الميم المشددة';
    case 'noon_sakinah_izhar':
      return 'غنة أصلية خفيفة مع إظهار النون الساكنة';
    case 'noon_sakinah_ikhfa':
      return 'سياق إخفاء النون الساكنة';
    case 'noon_sakinah_iqlab':
      return 'غنة الإقلاب للنون الساكنة';
    case 'noon_sakinah_idgham_ghunnah':
      return 'إدغام النون الساكنة بغنة';
    case 'meem_sakinah_izhar':
      return 'غنة أصلية خفيفة مع الإظهار الشفوي';
    case 'meem_sakinah_ikhfa':
      return 'غنة الإخفاء الشفوي للميم الساكنة';
    case 'meem_sakinah_idgham':
      return 'إدغام الميم الساكنة في مثلها';
    case 'tanween_izhar':
      return 'غنة أصلية خفيفة مع إظهار التنوين';
    case 'tanween_ikhfa':
      return 'سياق إخفاء التنوين';
    case 'tanween_iqlab':
      return 'غنة الإقلاب للتنوين';
    case 'tanween_idgham_ghunnah':
      return 'إدغام التنوين بغنة';
    case 'none':
    default:
      return 'لا يوجد تداخل خيشومي';
  }
}

export function formatUtteranceWordRoleLabel(
  role: PhoneticUnitPosition['utteranceWordRole']
): string {
  switch (role) {
    case 'single':
      return 'كلمة مستقلة (ابتداءً ووقفاً)';
    case 'initial':
      return 'بداية المقطع القرائي (ابتداء)';
    case 'medial':
      return 'وسط المقطع القرائي (درج الوصل)';
    case 'final':
      return 'نهاية المقطع القرائي (موضع وقف)';
  }
}

export function formatGhunnahClassLabel(cls: PhoneticUnitGhunnahClass): string {
  switch (cls) {
    case 'inherent':
      return 'غنة ذاتية (نون أو ميم متحركة أو مظهرة)';
    case 'contextual_realized':
      return 'غنة سياقية محققة (مشددة أو إقلاب أو إخفاء شفوي)';
    case 'pending_contextual':
      return 'سياق خيشومي معلّق (غير محسوم)';
    case 'silent_total_idgham':
      return 'إدغام تام بغنة (مسند للحرف المشدد التالي)';
    default:
      return 'لا يوجد';
  }
}

export function formatGeminationRoleLabel(role: GeminationRole): string {
  switch (role) {
    case 'first_sakin':
      return 'الجزء الأول من الحرف المشدد (ساكن)';
    case 'second_mutaharrik':
      return 'الجزء الثاني من الحرف المشدد (متحرك)';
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
      return `علامة ضبط (${mark})`;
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
    const pauseArabic =
      meta.pauseMode === 'waqf'
        ? 'وضع القراءة: الوقف على رؤوس الآي'
        : meta.pauseMode === 'wasl'
        ? 'وضع القراءة: الوصل التام'
        : '';
    const startArabic =
      meta.startMode === 'ibtida'
        ? 'حالة الابتداء: بداية الآية'
        : meta.startMode === 'wasl'
        ? 'حالة الابتداء: موصول بما قبله'
        : '';

    metaLines.push(
      [
        'مختبر الوحدات الصوتية النصية',
        `السورة ${meta.surahNumber}${meta.surahName ? ` - ${meta.surahName}` : ''}`,
        meta.riwayahLabel || 'حفص عن عاصم',
        pauseArabic,
        startArabic,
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
    'ترتيب الوحدة داخل الكلمة',
    'موضع الحرف الأصلي',
    'الجزء المكتوب',
    'تصنيف الوحدة',
    'التصنيف الأساسي قبل التحقق',
    'الصوت المستنتج',
    'الحرف الأصلي',
    'كرسي الحرف',
    'القاعدة المفسرة',
    'حالة النطق الصوتي',
    'سبب عدم الحسم أو التوصيف',
    'تداخل الخيشوم',
    'مصدر الغنة',
    'تصنيف الغنة',
    'حالة التشديد',
    'معرف مجموعة التشديد',
  ];

  const rows = units.map((u) => {
    const verificationText = u.isAdapterIsolated
      ? 'غير محسوم (تعذّر التحقق التلقائي)'
      : u.effectiveIsRealized
      ? 'متحقق صوتياً'
      : u.effectiveKind === 'excluded'
      ? 'مستبعد من التحليل'
      : u.effectiveKind === 'unresolved'
      ? 'غير محسوم'
      : 'غير منطوق في هذا السياق';

    const reasonText = u.isAdapterIsolated
      ? u.adapterIsolationReason || u.reason || ''
      : u.reason || '';

    return [
      u.position.surahNumber ?? '',
      u.position.verseNumber ?? '',
      u.position.wordIndex + 1,
      u.position.wordText,
      u.position.slotIndex + 1,
      u.sourceLetterIndex + 1,
      u.rawSegment,
      formatPhoneticKindLabel(u.effectiveKind),
      formatPhoneticKindLabel(u.kind),
      u.effectiveIsRealized ? (u.phoneme ?? '') : '',
      u.orthographicBase,
      u.orthographicCarrier ?? '',
      formatPhoneticOriginLabel(u.origin),
      verificationText,
      reasonText,
      u.effectiveIsRealized && u.nasalOverlay?.hasKhayshoomOverlap ? 'نعم' : 'لا',
      formatGhunnahSourceLabel(u.nasalOverlay?.ghunnahSource ?? 'none'),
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
  consonantCounts: Record<string, number>;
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
  unresolvedBreakdown: PhoneticReasonBreakdown[];
  excludedBreakdown: PhoneticReasonBreakdown[];
  adapterFallbackCount: number;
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

export interface CanonicalHafsCorpusValidation {
  valid: boolean;
  reason?: string;
}

const CANONICAL_HAFS_CORPUS: QuranSurahCorpus[] = Array.isArray(canonicalHafsCorpusRaw)
  ? (canonicalHafsCorpusRaw as QuranSurahCorpus[])
  : ((canonicalHafsCorpusRaw as { surahs?: QuranSurahCorpus[] }).surahs ?? []);

const canonicalHafsBySurahNumber = new Map<number, QuranSurahCorpus>(
  CANONICAL_HAFS_CORPUS.map((s) => [s.number, s])
);

const canonicalCorpusValidationCache = new WeakMap<
  QuranSurahCorpus[],
  CanonicalHafsCorpusValidation
>();

export const HAFS_CANONICAL_CORPUS_INVALID_MESSAGE =
  'مصدر المصحف الممرَّر لا يطابق متن حفص العثماني الكوفي المعتمد محلياً؛ يُرفض التحليل منعاً لخلط الروايات أو استخدام متن غير موثّق.';

/**
 * يتحقق صراحةً وبشكل حتمي من أن المصحف الممرَّر يطابق متن حفص العثماني الكوفي الرسمي المدمج
 * (رقم كل سورة وآياتها ونصوصها العثمانية)، ولا يكتفي بفحص وسم `mushaf` أو عدد السور/الكلمات.
 */
export function validateCanonicalHafsCorpus(
  corpus: QuranSurahCorpus[] | null | undefined
): CanonicalHafsCorpusValidation {
  if (!Array.isArray(corpus) || corpus.length === 0) {
    return {
      valid: false,
      reason: 'تتعذر المقارنة على إجمالي المصحف لعدم توفر بيانات مصحف حفص المحلي.',
    };
  }

  if (corpus.some((s) => s?.mushaf && s.mushaf !== 'kufi')) {
    return {
      valid: false,
      reason: HAFS_CANONICAL_CORPUS_INVALID_MESSAGE,
    };
  }

  const cached = canonicalCorpusValidationCache.get(corpus);
  if (cached) return cached;

  let validation: CanonicalHafsCorpusValidation = { valid: true };

  if (corpus !== CANONICAL_HAFS_CORPUS) {
    if (corpus.length !== CANONICAL_HAFS_CORPUS.length) {
      validation = {
        valid: false,
        reason: HAFS_CANONICAL_CORPUS_INVALID_MESSAGE,
      };
    } else {
      const seenNumbers = new Set<number>();
      for (let i = 0; i < corpus.length; i++) {
        const surah = corpus[i];
        if (
          !surah ||
          !Number.isInteger(surah.number) ||
          seenNumbers.has(surah.number) ||
          !Array.isArray(surah.ayahs)
        ) {
          validation = { valid: false, reason: HAFS_CANONICAL_CORPUS_INVALID_MESSAGE };
          break;
        }
        seenNumbers.add(surah.number);

        const refSurah = canonicalHafsBySurahNumber.get(surah.number);
        if (!refSurah || surah.ayahs.length !== refSurah.ayahs.length) {
          validation = { valid: false, reason: HAFS_CANONICAL_CORPUS_INVALID_MESSAGE };
          break;
        }

        if (surah.ayahs !== refSurah.ayahs) {
          let ayahsMatch = true;
          for (let j = 0; j < refSurah.ayahs.length; j++) {
            const a = surah.ayahs[j];
            const refA = refSurah.ayahs[j];
            if (
              !a ||
              a.numberInSurah !== refA.numberInSurah ||
              a.textUthmani !== refA.textUthmani
            ) {
              ayahsMatch = false;
              break;
            }
          }
          if (!ayahsMatch) {
            validation = { valid: false, reason: HAFS_CANONICAL_CORPUS_INVALID_MESSAGE };
            break;
          }
        }
      }
    }
  }

  canonicalCorpusValidationCache.set(corpus, validation);
  return validation;
}

export function getCanonicalHafsSurahAyahs(surahNumber: number): QuranAyah[] | null {
  return canonicalHafsBySurahNumber.get(surahNumber)?.ayahs ?? null;
}

let hafsCorpusComparisonCache = new WeakMap<
  QuranSurahCorpus[],
  Map<string, PhoneticUnitsCorpusComparison>
>();

export function clearHafsCorpusPhoneticComparisonCache(): void {
  hafsCorpusComparisonCache = new WeakMap<
    QuranSurahCorpus[],
    Map<string, PhoneticUnitsCorpusComparison>
  >();
}

function mergeBreakdownEntries(
  targetMap: Map<string, PhoneticReasonBreakdown>,
  entries: PhoneticReasonBreakdown[]
): void {
  for (const item of entries) {
    const key = `${item.origin}::${item.reason}`;
    let existing = targetMap.get(key);
    if (!existing) {
      existing = {
        origin: item.origin,
        reason: item.reason,
        count: item.count,
        samples: item.samples.slice(0, 5),
      };
      targetMap.set(key, existing);
    } else {
      existing.count += item.count;
      if (existing.samples.length < 5) {
        for (const smp of item.samples) {
          if (existing.samples.length >= 5) break;
          if (!existing.samples.includes(smp)) {
            existing.samples.push(smp);
          }
        }
      }
    }
  }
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

  const makeUnavailable = (
    reason: string,
    totalSurahsAnalyzed = 0
  ): PhoneticUnitsCorpusComparison => ({
    isAvailable: false,
    unavailableReason: reason,
    riwayah: 'hafs',
    pauseMode: mappedContext.pauseMode,
    startMode: mappedContext.startMode,
    excludeMuqattaat: true,
    totalSurahsAnalyzed,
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
    consonantCounts: {},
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
    unresolvedBreakdown: [],
    excludedBreakdown: [],
    adapterFallbackCount: 0,
  });

  if (!support.supported) {
    return makeUnavailable(
      support.reason || 'المقارنة على إجمالي المصحف متاحة لرواية حفص عن عاصم فقط.',
      0
    );
  }

  const corpusValidation = validateCanonicalHafsCorpus(corpus);
  if (!corpus || !corpusValidation.valid) {
    return makeUnavailable(
      corpusValidation.reason ||
        'تتعذر المقارنة على إجمالي المصحف لعدم اكتمال السور الـ 114 لمصحف حفص المحلي.',
      corpus?.length ?? 0
    );
  }

  const cacheKey = `${support.riwayah}:${mappedContext.pauseMode}:${mappedContext.startMode}:true`;
  let corpusCacheMap = hafsCorpusComparisonCache.get(corpus);
  const cached = corpusCacheMap?.get(cacheKey);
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
  const consonantCounts: Record<string, number> = {};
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
  const unresolvedMap = new Map<string, PhoneticReasonBreakdown>();
  const excludedMap = new Map<string, PhoneticReasonBreakdown>();

  let totalWordsProcessed = 0;
  let totalUnitsEmitted = 0;
  let realizedUnitsCount = 0;
  let adapterFallbackCount = 0;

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
    adapterFallbackCount += vm.unresolved.adapterFallbackCount;

    byKind.consonant += vm.byKind.consonant;
    byKind.long_vowel += vm.byKind.long_vowel;
    byKind.short_vowel += vm.byKind.short_vowel;
    byKind.leen += vm.byKind.leen;
    byKind.hamzat_wasl_realized += vm.byKind.hamzat_wasl_realized;
    byKind.hamzat_wasl_dropped += vm.byKind.hamzat_wasl_dropped;
    byKind.silent += vm.byKind.silent;
    byKind.unresolved += vm.byKind.unresolved;
    byKind.excluded += vm.byKind.excluded;

    for (const [phoneme, count] of Object.entries(vm.consonantCounts)) {
      consonantCounts[phoneme] = (consonantCounts[phoneme] || 0) + count;
    }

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

    mergeBreakdownEntries(unresolvedMap, vm.unresolved.breakdown);
    mergeBreakdownEntries(excludedMap, vm.excluded.breakdown);
  }

  const unresolvedBreakdown = [...unresolvedMap.values()].sort((a, b) => b.count - a.count);
  const excludedBreakdown = [...excludedMap.values()].sort((a, b) => b.count - a.count);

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
    consonantCounts,
    longVowels,
    shortVowels,
    leen,
    nasalKhayshoom,
    consonants,
    unresolvedBreakdown,
    excludedBreakdown,
    adapterFallbackCount,
  };

  if (!corpusCacheMap) {
    corpusCacheMap = new Map<string, PhoneticUnitsCorpusComparison>();
    hafsCorpusComparisonCache.set(corpus, corpusCacheMap);
  }
  corpusCacheMap.set(cacheKey, result);
  return result;
}

const COMPARISON_KIND_LABELS: Array<{
  key: keyof PhoneticUnitBreakdown['byKind'];
  labelArabic: string;
}> = [
  { key: 'consonant', labelArabic: 'الصوامت' },
  { key: 'long_vowel', labelArabic: 'المدود الطويلة' },
  { key: 'short_vowel', labelArabic: 'الحركات القصيرة' },
  { key: 'leen', labelArabic: 'حروف اللين' },
  { key: 'hamzat_wasl_realized', labelArabic: 'همزة الوصل المنطوقة' },
  { key: 'hamzat_wasl_dropped', labelArabic: 'همزة الوصل الساقطة' },
  { key: 'silent', labelArabic: 'غير المنطوقة في هذا السياق' },
  { key: 'unresolved', labelArabic: 'غير المحسومة' },
  { key: 'excluded', labelArabic: 'المستبعدة من التحليل' },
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

