/**
 * phase9Adapters.ts
 * Pure, DOM-free ExportPayload builders for Phase 9 migrated labs:
 * 1. WordFrequenciesLab (overview, explorer, relations — full non-paginated results)
 * 2. OpeningsAndFamiliesLab (29 Muqatta'at + verse heatmap + 6 non-Hawameem families; never duplicates HawameemLab)
 * 3. QuranicPositionExplorer (char, word, word-text, verse, range + 114-surah bounds / surah verses — verbatim Quranic text)
 */

import type { LetterStatsData, QuranAyah, SurahData } from '../types';
import type { FrequencyBucketSummary } from '../labs/wordFrequencies/labAnalytics';
import type {
  CollisionGroup,
  FrequencyLevel,
  OrthographicPolicyConfig,
  RawFormCount,
  Riwayah,
  WordFrequencyRecord,
  WordOccurrence,
} from '../labs/wordFrequencies/types';
import type {
  GroupedAyahCooccurrenceResult,
  RelationGroupingMode,
  TwoWordComparisonResult,
  WordFamilyGroup,
} from '../labs/wordFrequencies/wordFamilyGrouping';
import type { MuqattaatSurahMeta, SurahFamilyMeta } from '../utils/surahFamilies';
import type {
  CharPositionResult,
  IndexedSurahBounds,
  IndexedVerse,
  RangeItem,
  RangeResult,
  VersePositionResult,
  WordPositionResult,
} from '../utils/quranicPositionIndex';
import { formatSurahName } from '../utils/arabic';
import { createExportMetadata } from './exportMetadata';
import type {
  AnalyticsExportPayload,
  AnalyticsSummaryMetric,
  ExportColumn,
  ExportMushafMeta,
  ExportRow,
  ExportScope,
  ExportSectionTable,
  ExportStandardMeta,
} from './exportTypes';

const PRINT_LARGE_TABLE_THRESHOLD = 350;
export const MAX_FULL_RANGE_EXPORT_ITEMS = 25000;

function riwayahLabel(riwayah: Riwayah): string {
  return riwayah === 'warsh' ? 'ورش عن نافع' : 'حفص عن عاصم';
}

function levelLabel(level: FrequencyLevel): string {
  return level === 'graphic' ? 'السطحي الرسومي' : 'السطحي الإملائي';
}

function groupingModeLabel(mode: RelationGroupingMode): string {
  switch (mode) {
    case 'affixes':
      return 'الكلمة بلواصقها وضمائرها';
    case 'partial':
      return 'الاحتواء الجزئي';
    default:
      return String(mode);
  }
}

function searchModeLabel(mode: string): string {
  switch (mode) {
    case 'exact_uthmani':
      return 'المطابقة العثمانية الحرفية';
    case 'graphic':
      return 'الرسومي';
    case 'orthographic':
      return 'الإملائي القياسي';
    case 'mushaf_rasm':
      return 'رسم المصحف';
    default:
      return mode;
  }
}

function largeTablePrintConfig(
  rowCount: number,
  tableTitle: string
): Pick<ExportSectionTable, 'printMode' | 'printSummaryNotice'> {
  if (rowCount <= PRINT_LARGE_TABLE_THRESHOLD) {
    return {};
  }
  return {
    printMode: 'summary-only',
    printSummaryNotice: `يحتوي جدول «${tableTitle}» على ${rowCount.toLocaleString('en-US')} صفاً؛ لذلك يعرض التقرير المطبوع ملخصاً مقروءاً لتجنب إنتاج صفحات غير قابلة للقراءة. جميع الصفوف كاملة 100% في ملفات CSV وXLSX وJSON.`,
  };
}

function decodeAyahKey(key: number): { surah: number; ayah: number } {
  return {
    surah: Math.floor(key / 1000),
    ayah: key % 1000,
  };
}

// ============================================================================
// 1. WordFrequenciesLab (overview, explorer, relations)
// ============================================================================

export type WordFrequenciesSection = 'overview' | 'explorer' | 'relations';

export interface WordFrequenciesExplorerFormRow {
  id: string;
  key: string;
  kind: 'phrase' | 'single_word';
  count: number;
  isExcluded: boolean;
  occurrencesCount: number;
}

export interface WordFrequenciesExplorerOccurrenceRow {
  rowKey: string;
  surah: number;
  ayah: number;
  wordOrderLabel: string;
  rawText: string;
  kind?: 'phrase' | 'single_word';
}

export interface WordFrequenciesNumericMatch {
  group: WordFamilyGroup;
  delta: number;
}

export interface WordFrequenciesNumericResult {
  targetCount: number;
  expectedCount: number | null;
  effectiveTolerance: number;
  isExactMatchOnly?: boolean;
  matches: readonly WordFrequenciesNumericMatch[];
}

export interface WordFrequenciesExportInput {
  activeSection: WordFrequenciesSection;
  scope: ExportScope;
  riwayah: Riwayah;
  level: FrequencyLevel;
  policyId: string;
  appliedPolicy: OrthographicPolicyConfig;
  searchMode: string;
  groupingMode: RelationGroupingMode;
  tokenizationStrategyLabel: string;
  totalAyahs: number;
  totalWords: number;
  uniqueKeysCount: number;
  surahNameByNumber: (surahNumber: number) => string;
  sessionExclusions: Array<{ type: string; label: string; detail?: string }>;
  // Overview data
  topWordsLimit: number;
  distributionSummary: readonly FrequencyBucketSummary[];
  familyGroups: readonly WordFamilyGroup[];
  wordRecords: readonly WordFrequencyRecord[];
  collisionGroups: readonly CollisionGroup[];
  // Explorer data
  explorerSubmittedQuery: string;
  selectedFamilyGroup: WordFamilyGroup | null;
  explorerForms: readonly WordFrequenciesExplorerFormRow[];
  explorerRawForms: readonly RawFormCount[];
  explorerOccurrences: readonly WordFrequenciesExplorerOccurrenceRow[];
  explorerActiveCount: number;
  explorerActiveFormsCount: number;
  explorerTotalFormsCount: number;
  explorerExcludedFormKeys: readonly string[];
  explorerExcludedItemIndices: readonly number[];
  // Relations data
  relationCriterion: string;
  relationCriterionLabel: string;
  relationQuery: string;
  compareQuery: string;
  relationTargetTotalCount: number;
  effectiveRelationTargetCount: number;
  effectiveNumericTolerance: number;
  ratioDirection: string;
  ratioFactor: number;
  complementTarget: number;
  cooccurrenceSortBy: string;
  cooccurrenceExcludeParticles: boolean;
  relationExcludedFormKeys: readonly string[];
  compareExcludedFormKeys: readonly string[];
  numericRelationResult: WordFrequenciesNumericResult | null;
  cooccurrenceResult: GroupedAyahCooccurrenceResult | null;
  twoWordComparisonResult: TwoWordComparisonResult | null;
}

export function buildWordFrequenciesExportPayload(
  input: WordFrequenciesExportInput
): AnalyticsExportPayload {
  const {
    activeSection,
    scope,
    riwayah,
    level,
    policyId,
    appliedPolicy,
    searchMode,
    groupingMode,
    tokenizationStrategyLabel,
    totalAyahs,
    totalWords,
    uniqueKeysCount,
    surahNameByNumber,
    sessionExclusions,
  } = input;

  const mushaf: ExportMushafMeta = {
    id: riwayah,
    name: riwayahLabel(riwayah),
    riwayah,
  };

  const statisticalStandard: ExportStandardMeta = {
    id: `${level}:${policyId}`,
    name: `${levelLabel(level)} (${policyId})`,
  };

  const sectionLabel =
    activeSection === 'overview'
      ? 'النظرة العامة والتوزيع الترددي'
      : activeSection === 'explorer'
      ? 'مستكشف الكلمات والمواضع'
      : 'العلاقات الترددية والمقارنة';

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'riwayah', label: 'الرواية', value: riwayahLabel(riwayah), type: 'text' },
    { key: 'level', label: 'مستوى التحليل', value: levelLabel(level), type: 'text' },
    { key: 'grouping', label: 'منهجية التجميع', value: groupingModeLabel(groupingMode), type: 'text' },
    { key: 'total_ayahs', label: 'إجمالي الآيات', value: totalAyahs, type: 'integer' },
    { key: 'total_words', label: 'إجمالي الكلمات', value: totalWords, type: 'integer' },
    { key: 'unique_keys', label: 'الأشكال الفريدة', value: uniqueKeysCount, type: 'integer' },
  ];

  const seriesTables: ExportSectionTable[] = [];
  const allExclusions = [...sessionExclusions];
  const notes: string[] = [
    'يحافظ هذا التصدير على النص القرآني ورسم الكلمات الأصلي دون تغيير، وتُحفظ التكرارات والنسب كقيم رقمية حقيقية.',
  ];

  let exportedCount = 0;
  let totalAvailableCount = 0;
  let queryMeta: string | string[] | undefined;

  const filters: Record<string, string | number | boolean | string[] | null> = {
    activeSection,
    searchMode: searchModeLabel(searchMode),
    groupingMode: groupingModeLabel(groupingMode),
    tokenizationStrategy: tokenizationStrategyLabel,
  };

  const settings: Record<string, string | number | boolean | null> = {
    riwayah,
    level,
    policyId,
    alefPolicy: appliedPolicy.alefPolicy,
    hamzaSeatPolicy: appliedPolicy.hamzaSeatPolicy,
    taaMarbutaPolicy: appliedPolicy.taaMarbutaPolicy,
    yaaPolicy: appliedPolicy.yaaPolicy,
    daggerAlifPolicy: appliedPolicy.daggerAlifPolicy,
    smallLettersPolicy: appliedPolicy.smallLettersPolicy,
  };

  if (activeSection === 'overview') {
    const useLimit = scope === 'filtered' && input.topWordsLimit > 0;
    const familiesSlice = useLimit
      ? input.familyGroups.slice(0, input.topWordsLimit)
      : input.familyGroups;
    const recordsSlice = useLimit
      ? input.wordRecords.slice(0, input.topWordsLimit)
      : input.wordRecords;

    filters.topWordsLimit = useLimit ? input.topWordsLimit : 'الكل';

    summaryMetrics.push(
      { key: 'family_groups_count', label: 'العوائل/الصيغ المجمعة', value: input.familyGroups.length, type: 'integer' },
      { key: 'exported_families', label: 'العوائل المصدّرة', value: familiesSlice.length, type: 'integer' },
      { key: 'collision_groups', label: 'مجموعات الدمج الإملائي', value: input.collisionGroups.length, type: 'integer' }
    );

    seriesTables.push({
      id: 'frequency_distribution',
      title: 'توزيع الفئات الترددية للمفردات',
      description: 'تجميع العوائل اللفظية حسب شريحة التكرار وفق السياسة النشطة.',
      columns: [
        { key: 'id', label: 'معرّف الفئة', type: 'text' },
        { key: 'labelAr', label: 'الفئة الترددية', type: 'text' },
        { key: 'uniqueWordsCount', label: 'عدد الصيغ الفريدة', type: 'integer' },
        { key: 'totalOccurrencesCount', label: 'إجمالي المواضع', type: 'integer' },
        { key: 'wordsSharePercent', label: 'نسبة الصيغ (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'occurrencesSharePercent', label: 'نسبة المواضع (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: input.distributionSummary.map((b) => ({
        id: b.id,
        labelAr: b.labelAr,
        uniqueWordsCount: b.uniqueWordsCount,
        totalOccurrencesCount: b.totalOccurrencesCount,
        wordsSharePercent: b.wordsSharePercent,
        occurrencesSharePercent: b.occurrencesSharePercent,
      })),
      totalAvailableRows: input.distributionSummary.length,
    });

    const familyColumns: ExportColumn[] = [
      { key: 'rank', label: 'الترتيب', type: 'integer' },
      { key: 'displayKey', label: 'الصيغة الرئيسية', type: 'quran_text', scriptHint: riwayah },
      { key: 'baseStem', label: 'الجذع السطحي', type: 'quran_text', scriptHint: riwayah },
      { key: 'primaryRecordKey', label: 'المفتاح المرجعي', type: 'quran_text', scriptHint: riwayah },
      { key: 'totalCount', label: 'إجمالي التكرار', type: 'integer' },
      { key: 'sharePercent', label: 'النسبة من كلمات المصحف (%)', type: 'percent', percentScale: '0-100', precision: 4 },
      { key: 'formsCount', label: 'عدد الصيغ المندرجة', type: 'integer' },
      { key: 'formsSummary', label: 'ملخص الصيغ المندرجة', type: 'quran_text', scriptHint: riwayah },
    ];
    const familyRows: ExportRow[] = familiesSlice.map((g, idx) => ({
      rank: idx + 1,
      displayKey: g.displayKey,
      baseStem: g.baseStem,
      primaryRecordKey: g.primaryRecordKey,
      totalCount: g.totalCount,
      sharePercent: totalWords > 0 ? Number(((g.totalCount / totalWords) * 100).toFixed(4)) : 0,
      formsCount: g.forms.length,
      formsSummary: g.forms
        .slice(0, 10)
        .map((f) => `${f.key} (${f.count})`)
        .join('، ') + (g.forms.length > 10 ? ` … (+${g.forms.length - 10})` : ''),
    }));
    seriesTables.push({
      id: 'family_groups',
      title: useLimit
        ? `أعلى ${familiesSlice.length} صيغة مجمّعة`
        : 'جميع الصيغ المجمّعة (قائمة كاملة)',
      columns: familyColumns,
      rows: familyRows,
      totalAvailableRows: input.familyGroups.length,
      ...largeTablePrintConfig(familyRows.length, 'الصيغ المجمّعة'),
    });

    const recordColumns: ExportColumn[] = [
      { key: 'rank', label: 'الترتيب', type: 'integer' },
      { key: 'key', label: 'المفتاح القياسي', type: 'quran_text', scriptHint: riwayah },
      { key: 'count', label: 'التكرار', type: 'integer' },
      { key: 'sharePercent', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 4 },
      { key: 'graphicVariantsCount', label: 'عدد الصيغ الرسومية', type: 'integer' },
      { key: 'rawFormsSample', label: 'عينة الأشكال الأصلية', type: 'quran_text', scriptHint: riwayah },
      { key: 'isMergedCollision', label: 'مدمجة إملائياً', type: 'boolean' },
      { key: 'mergeReasons', label: 'أسباب الدمج', type: 'text' },
    ];
    const recordRows: ExportRow[] = recordsSlice.map((rec, idx) => ({
      rank: idx + 1,
      key: rec.key,
      count: rec.count,
      sharePercent: totalWords > 0 ? Number(((rec.count / totalWords) * 100).toFixed(4)) : 0,
      graphicVariantsCount: rec.graphicVariants.length,
      rawFormsSample: rec.rawForms
        .slice(0, 6)
        .map((rf) => `${rf.rawText} (${rf.count})`)
        .join('، '),
      isMergedCollision: rec.isMergedCollision,
      mergeReasons: rec.mergeReasons.join('؛ '),
    }));
    seriesTables.push({
      id: 'word_records',
      title: useLimit
        ? `أعلى ${recordsSlice.length} شكل لفظي منفرد`
        : 'جميع الأشكال اللفظية في المستودع (كاملة)',
      columns: recordColumns,
      rows: recordRows,
      totalAvailableRows: input.wordRecords.length,
      ...largeTablePrintConfig(recordRows.length, 'الأشكال اللفظية'),
    });

    if (input.collisionGroups.length > 0) {
      const collisionRows: ExportRow[] = input.collisionGroups.map((cg, idx) => ({
        rank: idx + 1,
        normalizedKey: cg.normalizedKey,
        mergedCount: cg.mergedCount,
        variantsCount: cg.variants.length,
        variantsSummary: cg.variants
          .map((v) => `${v.graphicKey} (${v.count})`)
          .join('، '),
        reasons: cg.reasons.join('؛ '),
      }));
      seriesTables.push({
        id: 'collision_groups',
        title: 'مجموعات الدمج والتصادم الإملائي',
        columns: [
          { key: 'rank', label: 'الترتيب', type: 'integer' },
          { key: 'normalizedKey', label: 'المفتاح الموحد', type: 'quran_text', scriptHint: riwayah },
          { key: 'mergedCount', label: 'إجمالي التكرار المدمج', type: 'integer' },
          { key: 'variantsCount', label: 'عدد الأصول الرسومية', type: 'integer' },
          { key: 'variantsSummary', label: 'الأصول الرسومية وتكراراتها', type: 'quran_text', scriptHint: riwayah },
          { key: 'reasons', label: 'أسباب الدمج', type: 'text' },
        ],
        rows: collisionRows,
        totalAvailableRows: input.collisionGroups.length,
        ...largeTablePrintConfig(collisionRows.length, 'مجموعات الدمج الإملائي'),
      });
    }

    exportedCount = familiesSlice.length;
    totalAvailableCount = input.familyGroups.length;
  } else if (activeSection === 'explorer') {
    const activeTargetLabel = input.explorerSubmittedQuery.trim()
      ? input.explorerSubmittedQuery.trim()
      : input.selectedFamilyGroup
      ? input.selectedFamilyGroup.displayKey
      : '';
    queryMeta = activeTargetLabel || undefined;
    filters.explorerQuery = activeTargetLabel || null;
    filters.selectedFamily = input.selectedFamilyGroup?.displayKey ?? null;

    if (input.explorerExcludedFormKeys.length > 0) {
      allExclusions.push({
        type: 'explorer_form',
        label: 'صيغ مستبعدة من المستكشف',
        detail: input.explorerExcludedFormKeys.join('، '),
      });
    }
    if (input.explorerExcludedItemIndices.length > 0) {
      allExclusions.push({
        type: 'explorer_query_term',
        label: 'حدود بحث مستبعدة',
        detail: `أرقام الحدود المستبعدة: ${input.explorerExcludedItemIndices.join(', ')}`,
      });
    }

    summaryMetrics.push(
      { key: 'explorer_target', label: 'العبارة / العائلة المستهدفة', value: activeTargetLabel || 'غير محدد', type: 'text' },
      { key: 'active_occurrences', label: 'المواضع النشطة', value: input.explorerActiveCount, type: 'integer' },
      { key: 'active_forms', label: 'الصيغ النشطة', value: input.explorerActiveFormsCount, type: 'integer' },
      { key: 'total_forms', label: 'إجمالي الصيغ المطابقة', value: input.explorerTotalFormsCount, type: 'integer' },
      { key: 'exported_occurrences', label: 'المواضع المصدّرة (كاملة)', value: input.explorerOccurrences.length, type: 'integer' }
    );

    const formRows: ExportRow[] = input.explorerForms.map((f, idx) => ({
      rank: idx + 1,
      key: f.key,
      kind: f.kind === 'phrase' ? 'عبارة' : 'كلمة مفردة',
      count: f.count,
      occurrencesCount: f.occurrencesCount,
      isExcluded: f.isExcluded,
    }));
    seriesTables.push({
      id: 'explorer_forms',
      title: 'الصيغ المطابقة في المستكشف',
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'key', label: 'الصيغة', type: 'quran_text', scriptHint: riwayah },
        { key: 'kind', label: 'النوع', type: 'text' },
        { key: 'count', label: 'عدد المطابقات', type: 'integer' },
        { key: 'occurrencesCount', label: 'عدد المواضع المسجلة', type: 'integer' },
        { key: 'isExcluded', label: 'مستبعدة', type: 'boolean' },
      ],
      rows: formRows,
      totalAvailableRows: input.explorerForms.length,
    });

    const rawFormRows: ExportRow[] = input.explorerRawForms.map((rf, idx) => ({
      rank: idx + 1,
      rawText: rf.rawText,
      count: rf.count,
    }));
    seriesTables.push({
      id: 'explorer_raw_forms',
      title: 'الأشكال القرآنية الأصلية (النشطة)',
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'rawText', label: 'النص القرآني الأصلي', type: 'quran_text', scriptHint: riwayah },
        { key: 'count', label: 'التكرار', type: 'integer' },
      ],
      rows: rawFormRows,
      totalAvailableRows: input.explorerRawForms.length,
    });

    const occRows: ExportRow[] = input.explorerOccurrences.map((row, idx) => ({
      rank: idx + 1,
      surah: row.surah,
      surahName: formatSurahName(surahNameByNumber(row.surah)),
      ayah: row.ayah,
      wordOrder: row.wordOrderLabel,
      kind: row.kind === 'phrase' ? 'عبارة' : 'كلمة مفردة',
      rawText: row.rawText,
    }));
    seriesTables.push({
      id: 'explorer_occurrences',
      title: 'جميع المواضع القرآنية المطابقة (دون اقتطاع صفحات)',
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'surah', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'ayah', label: 'رقم الآية', type: 'integer' },
        { key: 'wordOrder', label: 'ترتيب الكلمة', type: 'text' },
        { key: 'kind', label: 'النوع', type: 'text' },
        { key: 'rawText', label: 'النص المطابق حرفياً', type: 'quran_text', scriptHint: riwayah },
      ],
      rows: occRows,
      totalAvailableRows: input.explorerOccurrences.length,
      ...largeTablePrintConfig(occRows.length, 'المواضع القرآنية المطابقة'),
    });

    notes.push('يشمل جدول المواضع جميع الصفوف النشطة عبر كافة الصفحات وليس الصفحة المعروضة فقط.');
    exportedCount = occRows.length;
    totalAvailableCount = occRows.length;
  } else {
    // relations
    queryMeta = input.compareQuery.trim()
      ? [input.relationQuery.trim(), input.compareQuery.trim()].filter(Boolean)
      : input.relationQuery.trim() || undefined;

    filters.relationCriterion = input.relationCriterionLabel;
    filters.relationQuery = input.relationQuery.trim() || null;
    if (input.relationCriterion === 'compare') {
      filters.compareQuery = input.compareQuery.trim() || null;
    }
    if (input.relationCriterion === 'cooccurrence') {
      filters.cooccurrenceSortBy = input.cooccurrenceSortBy;
      filters.cooccurrenceExcludeParticles = input.cooccurrenceExcludeParticles;
    } else if (input.relationCriterion !== 'compare') {
      filters.effectiveTolerance = input.effectiveNumericTolerance;
      if (input.relationCriterion === 'ratio') {
        filters.ratioDirection = input.ratioDirection;
        filters.ratioFactor = input.ratioFactor;
      }
      if (input.relationCriterion === 'complement') {
        filters.complementTarget = input.complementTarget;
      }
    }

    if (input.relationExcludedFormKeys.length > 0) {
      allExclusions.push({
        type: 'relation_form',
        label: 'صيغ مستبعدة من الكلمة الأساسية',
        detail: input.relationExcludedFormKeys.join('، '),
      });
    }
    if (input.compareExcludedFormKeys.length > 0) {
      allExclusions.push({
        type: 'compare_form',
        label: 'صيغ مستبعدة من الكلمة المقابلة',
        detail: input.compareExcludedFormKeys.join('، '),
      });
    }

    summaryMetrics.push(
      { key: 'relation_criterion', label: 'معيار العلاقة', value: input.relationCriterionLabel, type: 'text' },
      { key: 'relation_target_count', label: 'التكرار المرجعي النشط', value: input.effectiveRelationTargetCount, type: 'integer' }
    );

    if (input.relationCriterion === 'cooccurrence' && input.cooccurrenceResult) {
      const cooc = input.cooccurrenceResult;
      summaryMetrics.push(
        { key: 'target_ayahs', label: 'آيات الكلمة الهدف', value: cooc.targetAyahsCount, type: 'integer' },
        { key: 'cooccurrence_matches', label: 'الكلمات المصاحِبة', value: cooc.matches.length, type: 'integer' }
      );
      const rows: ExportRow[] = cooc.matches.map((m, idx) => ({
        rank: idx + 1,
        displayKey: m.group.displayKey,
        baseStem: m.group.baseStem,
        totalCount: m.group.totalCount,
        sharedAyahsCount: m.sharedAyahsCount,
        candidateAyahsCount: m.candidateAyahsCount,
        targetOverlapPercent: m.targetOverlapPercent,
        jaccardPercent: m.jaccardPercent,
        sampleAyahs: m.sharedAyahKeys
          .slice(0, 6)
          .map((k) => {
            const d = decodeAyahKey(k);
            return `${d.surah}:${d.ayah}`;
          })
          .join('، '),
      }));
      seriesTables.push({
        id: 'cooccurrence_matches',
        title: 'نتائج المصاحبة اللفظية في الآيات',
        columns: [
          { key: 'rank', label: 'الترتيب', type: 'integer' },
          { key: 'displayKey', label: 'الكلمة المصاحِبة', type: 'quran_text', scriptHint: riwayah },
          { key: 'baseStem', label: 'الجذع السطحي', type: 'quran_text', scriptHint: riwayah },
          { key: 'totalCount', label: 'إجمالي تكرارها', type: 'integer' },
          { key: 'sharedAyahsCount', label: 'الآيات المشتركة', type: 'integer' },
          { key: 'candidateAyahsCount', label: 'آيات الكلمة المصاحِبة', type: 'integer' },
          { key: 'targetOverlapPercent', label: 'نسبة التداخل مع الهدف (%)', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'jaccardPercent', label: 'مؤشر جاكارد (%)', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'sampleAyahs', label: 'أمثلة آيات مشتركة (سورة:آية)', type: 'text' },
        ],
        rows,
        totalAvailableRows: cooc.matches.length,
        ...largeTablePrintConfig(rows.length, 'المصاحبة اللفظية'),
      });
      exportedCount = rows.length;
      totalAvailableCount = cooc.matches.length;
    } else if (input.relationCriterion === 'compare' && input.twoWordComparisonResult) {
      const cmp = input.twoWordComparisonResult;
      summaryMetrics.push(
        { key: 'count_a', label: `تكرار الطرف الأول (${input.relationQuery})`, value: cmp.countA, type: 'integer' },
        { key: 'count_b', label: `تكرار الطرف الثاني (${input.compareQuery})`, value: cmp.countB, type: 'integer' },
        { key: 'shared_ayahs', label: 'الآيات المشتركة', value: cmp.sharedAyahsCount, type: 'integer' },
        { key: 'ratio', label: 'النسبة المختصرة', value: `${cmp.ratioA}:${cmp.ratioB}`, type: 'text' }
      );
      seriesTables.push({
        id: 'two_word_comparison',
        title: 'ملخص المقارنة الترددية بين طرفين',
        columns: [
          { key: 'metric', label: 'المؤشر', type: 'text' },
          { key: 'value', label: 'القيمة', type: 'number', precision: 4 },
        ],
        rows: [
          { metric: `تكرار الطرف الأول (${input.relationQuery})`, value: cmp.countA },
          { metric: `تكرار الطرف الثاني (${input.compareQuery})`, value: cmp.countB },
          { metric: 'عدد آيات الطرف الأول', value: cmp.ayahsCountA },
          { metric: 'عدد آيات الطرف الثاني', value: cmp.ayahsCountB },
          { metric: 'الفارق المطلق (أ - ب)', value: cmp.difference },
          { metric: 'القاسم المشترك الأكبر (GCD)', value: cmp.gcd },
          { metric: 'بسط النسبة المختصرة (أ)', value: cmp.ratioA },
          { metric: 'مقام النسبة المختصرة (ب)', value: cmp.ratioB },
          { metric: 'النسبة العشرية (أ ÷ ب)', value: cmp.decimalRatioAtoB ?? null },
          { metric: 'النسبة العشرية (ب ÷ أ)', value: cmp.decimalRatioBtoA ?? null },
          { metric: 'عدد الآيات المشتركة', value: cmp.sharedAyahsCount },
          { metric: 'عدد المواضع المشتركة المسجلة', value: cmp.sharedOccurrences.length },
        ],
      });

      const sharedRows: ExportRow[] = cmp.sharedOccurrences.map((occ: WordOccurrence, idx: number) => ({
        rank: idx + 1,
        surah: occ.surah,
        surahName: formatSurahName(surahNameByNumber(occ.surah)),
        ayah: occ.ayah,
        wordIndex: occ.wordIndex,
        rawText: occ.rawText,
      }));
      if (sharedRows.length > 0) {
        seriesTables.push({
          id: 'shared_occurrences',
          title: 'المواضع داخل الآيات المشتركة',
          columns: [
            { key: 'rank', label: 'م', type: 'integer' },
            { key: 'surah', label: 'رقم السورة', type: 'integer' },
            { key: 'surahName', label: 'السورة', type: 'text' },
            { key: 'ayah', label: 'رقم الآية', type: 'integer' },
            { key: 'wordIndex', label: 'ترتيب الكلمة', type: 'integer' },
            { key: 'rawText', label: 'النص القرآني حرفياً', type: 'quran_text', scriptHint: riwayah },
          ],
          rows: sharedRows,
          totalAvailableRows: sharedRows.length,
          ...largeTablePrintConfig(sharedRows.length, 'المواضع المشتركة'),
        });
      }

      if (cmp.sharedSpans && cmp.sharedSpans.length > 0) {
        const spanRows: ExportRow[] = cmp.sharedSpans.map((sp, idx) => ({
          rank: idx + 1,
          surah: sp.surah,
          surahName: formatSurahName(surahNameByNumber(sp.surah)),
          ayah: sp.ayah,
          rawText: sp.rawText,
          wordIndices: sp.wordIndices.join(','),
        }));
        seriesTables.push({
          id: 'shared_spans',
          title: 'المقاطع/العبارات في الآيات المشتركة',
          columns: [
            { key: 'rank', label: 'م', type: 'integer' },
            { key: 'surah', label: 'رقم السورة', type: 'integer' },
            { key: 'surahName', label: 'السورة', type: 'text' },
            { key: 'ayah', label: 'رقم الآية', type: 'integer' },
            { key: 'rawText', label: 'النص المطابق', type: 'quran_text', scriptHint: riwayah },
            { key: 'wordIndices', label: 'مواضع الكلمات', type: 'text' },
          ],
          rows: spanRows,
          totalAvailableRows: spanRows.length,
          ...largeTablePrintConfig(spanRows.length, 'المقاطع المشتركة'),
        });
      }
      exportedCount = Math.max(1, sharedRows.length);
      totalAvailableCount = Math.max(1, sharedRows.length);
    } else if (input.numericRelationResult) {
      const numRes = input.numericRelationResult;
      summaryMetrics.push(
        { key: 'expected_count', label: 'القيمة المتوقعة للبحث', value: numRes.expectedCount ?? 'غير محدد', type: typeof numRes.expectedCount === 'number' ? 'integer' : 'text' },
        { key: 'tolerance', label: 'هامش التفاوت المسموح', value: numRes.effectiveTolerance, type: 'integer' },
        { key: 'matches_count', label: 'عدد الكلمات المطابقة', value: numRes.matches.length, type: 'integer' }
      );
      const rows: ExportRow[] = numRes.matches.map((m, idx) => ({
        rank: idx + 1,
        displayKey: m.group.displayKey,
        baseStem: m.group.baseStem,
        primaryRecordKey: m.group.primaryRecordKey,
        totalCount: m.group.totalCount,
        delta: m.delta,
        formsCount: m.group.forms.length,
        formsSummary: m.group.forms
          .slice(0, 8)
          .map((f) => `${f.key} (${f.count})`)
          .join('، '),
      }));
      seriesTables.push({
        id: 'numeric_relation_matches',
        title: `النتائج المطابقة لمعيار: ${input.relationCriterionLabel}`,
        columns: [
          { key: 'rank', label: 'الترتيب', type: 'integer' },
          { key: 'displayKey', label: 'الصيغة الرئيسية', type: 'quran_text', scriptHint: riwayah },
          { key: 'baseStem', label: 'الجذع السطحي', type: 'quran_text', scriptHint: riwayah },
          { key: 'primaryRecordKey', label: 'المفتاح المرجعي', type: 'quran_text', scriptHint: riwayah },
          { key: 'totalCount', label: 'التكرار الكلي', type: 'integer' },
          { key: 'delta', label: 'الفارق عن المستهدف', type: 'integer' },
          { key: 'formsCount', label: 'عدد الصيغ', type: 'integer' },
          { key: 'formsSummary', label: 'الصيغ المندرجة', type: 'quran_text', scriptHint: riwayah },
        ],
        rows,
        totalAvailableRows: numRes.matches.length,
        ...largeTablePrintConfig(rows.length, 'نتائج العلاقة الترددية'),
      });
      exportedCount = rows.length;
      totalAvailableCount = numRes.matches.length;
    }
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'word-frequencies',
      labName: 'مختبر الترددات اللفظية',
      subView: activeSection,
      reportTitle: `تقرير مختبر الترددات اللفظية — ${sectionLabel}`,
      reportSubtitle: `${riwayahLabel(riwayah)} · ${levelLabel(level)} · ${groupingModeLabel(groupingMode)}`,
      mushaf,
      statisticalStandard,
      query: queryMeta,
      settings,
      filters,
      exclusions: allExclusions.length > 0 ? allExclusions : undefined,
      scope,
      exportedCount,
      totalAvailableCount,
      notes,
    }),
    summaryMetrics,
    seriesTables,
  };
}

// ============================================================================
// 2. OpeningsAndFamiliesLab (Muqatta'at + Heatmap + non-Hawameem Families)
// ============================================================================

export interface MuqattaatVerseExportRow {
  ayahNumber: number;
  textUthmani: string;
  totalLetters: number;
  openingLetterCounts: Record<string, number>;
  totalOpeningCount: number;
  densityPct: number;
  hasAllLetters: boolean;
  page?: number;
  juz?: number;
}

export interface MuqattaatQuarterExportRow {
  id: number;
  name: string;
  from: number;
  to: number;
  verseCount: number;
  totalCharsInQ: number;
  totalOpeningInQ: number;
  density: number;
  avgPerVerse: number;
}

export interface MuqattaatLetterRankingExportRow {
  letter: string;
  name: string;
  count: number;
  percentage: number;
  rank: number;
}

export interface MuqattaatOpeningDetailExportRow {
  letter: string;
  name: string;
  count: number;
  rank: number;
  percentage: number;
  isTop3: boolean;
  isTop5: boolean;
}

export interface MuqattaatHeatmapExportState {
  surahNumber: number;
  versesData: readonly MuqattaatVerseExportRow[];
  filteredVerseList: readonly MuqattaatVerseExportRow[];
  quartersDistribution: readonly MuqattaatQuarterExportRow[];
  surahLetterRankings: readonly MuqattaatLetterRankingExportRow[];
  openingLettersOverview: {
    totalOpeningLettersCount: number;
    combinedPercentage: number;
    openingDetails: readonly MuqattaatOpeningDetailExportRow[];
    allInTop5: boolean;
    surahTotalChars: number;
  };
  selectedLetter: string;
  metricMode: 'density' | 'count';
  listSearch: string;
  listSort: 'number' | 'density-desc' | 'density-asc' | 'count-desc';
  searchMode: string;
}

export interface OpeningLetterStatRow {
  letter: string;
  letterName: string;
  count: number;
  percentageInSurah: number;
  quranAvg: number;
  relativeRatio: number;
  isHigherThanAverage: boolean;
}

export interface OpeningsAndFamiliesExportInput {
  activeTab: 'muqattaat' | 'families';
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  surahs: readonly SurahData[];
  // Muqatta'at tab
  allMuqattaat: readonly MuqattaatSurahMeta[];
  filteredMuqattaat: readonly MuqattaatSurahMeta[];
  muqattaatSearch: string;
  muqattaatSearchMode: string;
  selectedMuqattaat: MuqattaatSurahMeta;
  selectedSurahData: SurahData;
  openingLettersStats: readonly OpeningLetterStatRow[];
  heatmapState: MuqattaatHeatmapExportState | null;
  // Families tab (MUST exclude hawameem)
  nonHawameemFamilies: readonly SurahFamilyMeta[];
  selectedFamily: SurahFamilyMeta;
}

function listSortLabel(sort: string): string {
  switch (sort) {
    case 'density-desc':
      return 'الأعلى كثافة';
    case 'density-asc':
      return 'الأقل كثافة';
    case 'count-desc':
      return 'الأكثر تكراراً';
    case 'number':
    default:
      return 'ترتيب الآيات';
  }
}

export function buildOpeningsAndFamiliesExportPayload(
  input: OpeningsAndFamiliesExportInput
): AnalyticsExportPayload {
  const { activeTab, scope, mushaf, statisticalStandard, surahs } = input;
  const surahMap = new Map<number, SurahData>(surahs.map((s) => [s.number, s]));
  const scriptHint = mushaf.riwayah === 'warsh' ? 'warsh' : 'hafs';

  const summaryMetrics: AnalyticsSummaryMetric[] = [];
  const seriesTables: ExportSectionTable[] = [];
  const notes: string[] = [
    'لا يكرّر هذا التقرير تصدير عائلة الحواميم السبع؛ إذ يُصدَّر تبويب الحواميم مباشرة من مختبر HawameemLab الموحّد.',
  ];

  let exportedCount = 0;
  let totalAvailableCount = 0;
  let reportTitle = '';
  let reportSubtitle = '';
  const filters: Record<string, string | number | boolean | string[] | null> = {};

  if (activeTab === 'muqattaat') {
    const isFiltered = scope === 'filtered';
    const directoryList = isFiltered ? input.filteredMuqattaat : input.allMuqattaat;
    const selMeta = input.selectedMuqattaat;
    const selSurah = input.selectedSurahData;
    const hm = input.heatmapState && input.heatmapState.surahNumber === selMeta.surahNumber
      ? input.heatmapState
      : null;

    reportTitle = `فواتح الحروف المقطعة وخريطة الآيات — ${formatSurahName(selSurah.name)}`;
    reportSubtitle = `الفاتحة: ${selMeta.openingText} · ${isFiltered ? 'نطاق مفلتر وفق البحث النشط' : 'جميع السور المقطعة الـ 29'}`;

    filters.muqattaatSearch = input.muqattaatSearch.trim() || null;
    filters.muqattaatSearchMode = searchModeLabel(input.muqattaatSearchMode);
    filters.selectedSurah = `${selMeta.surahNumber} - ${formatSurahName(selSurah.name)}`;
    if (hm) {
      filters.heatmapSelectedLetter = hm.selectedLetter === 'all' ? 'جميع حروف الفاتحة' : hm.selectedLetter;
      filters.heatmapMetricMode = hm.metricMode === 'density' ? 'الكثافة (%)' : 'عدد التكرارات';
      filters.heatmapListSearch = hm.listSearch.trim() || null;
      filters.heatmapListSort = listSortLabel(hm.listSort);
    }

    summaryMetrics.push(
      { key: 'selected_surah', label: 'السورة المختارة', value: `${selMeta.surahNumber}. ${formatSurahName(selSurah.name)}`, type: 'text' },
      { key: 'opening', label: 'الفاتحة المقطعة', value: selMeta.openingText, type: 'quran_text' },
      { key: 'opening_letters', label: 'حروف الفاتحة الفريدة', value: selMeta.letters.join('، '), type: 'text' },
      { key: 'muqattaat_count', label: 'عدد السور المصدّرة في الدليل', value: directoryList.length, type: 'integer' },
      { key: 'total_ayahs', label: 'آيات السورة المختارة', value: selSurah.totalAyahs, type: 'integer' },
      { key: 'total_chars', label: 'حروف السورة المختارة', value: selSurah.totalChars, type: 'integer' }
    );
    if (hm) {
      summaryMetrics.push(
        { key: 'combined_opening_pct', label: 'النسبة المجمّعة لحروف الفاتحة (%)', value: hm.openingLettersOverview.combinedPercentage, type: 'number', unit: '%' },
        { key: 'all_in_top_5', label: 'كل حروف الفاتحة ضمن أعلى 5؟', value: hm.openingLettersOverview.allInTop5 ? 'نعم' : 'لا', type: 'text' }
      );
    }

    // Table 1: Muqatta'at Surahs Directory
    seriesTables.push({
      id: 'muqattaat_surahs_directory',
      title: isFiltered
        ? `دليل سور الفواتح المقطعة (المفلتر: ${directoryList.length})`
        : 'دليل سور الفواتح المقطعة الـ 29',
      columns: [
        { key: 'number', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'opening', label: 'الفاتحة', type: 'quran_text', scriptHint },
        { key: 'letters', label: 'الحروف المفككة', type: 'text' },
        { key: 'lettersCount', label: 'عدد حروف الفاتحة الفريدة', type: 'integer' },
        { key: 'revelationType', label: 'مكان النزول', type: 'text' },
        { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
        { key: 'totalWords', label: 'عدد الكلمات', type: 'integer' },
        { key: 'totalChars', label: 'عدد الحروف', type: 'integer' },
      ],
      rows: directoryList.map((m) => {
        const s = surahMap.get(m.surahNumber);
        return {
          number: m.surahNumber,
          surahName: s ? formatSurahName(s.name) : formatSurahName(m.surahName),
          opening: m.openingText,
          letters: m.letters.join('، '),
          lettersCount: m.letters.length,
          revelationType: s ? (s.isMeccan ? 'مكية' : 'مدنية') : '',
          totalAyahs: s?.totalAyahs ?? null,
          totalWords: s?.totalWords ?? null,
          totalChars: s?.totalChars ?? null,
        };
      }),
      totalAvailableRows: input.allMuqattaat.length,
    });

    // Table 2: Selected Surah Opening Letters vs Quran Average
    seriesTables.push({
      id: 'selected_muqattaat_letters',
      title: `إحصاء حروف الفاتحة (${selMeta.openingText}) في ${formatSurahName(selSurah.name)}`,
      columns: [
        { key: 'letter', label: 'الحرف', type: 'text' },
        { key: 'name', label: 'اسم الحرف', type: 'text' },
        { key: 'count', label: 'التكرار في السورة', type: 'integer' },
        { key: 'percentageInSurah', label: 'نسبته في السورة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'quranAvg', label: 'معدله في القرآن (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'relativeRatio', label: 'النسبة المرجعية (سورة ÷ قرآن)', type: 'number', precision: 2 },
        { key: 'isHigherThanAverage', label: 'أعلى من معدل القرآن', type: 'boolean' },
      ],
      rows: input.openingLettersStats.map((st) => ({
        letter: st.letter,
        name: st.letterName,
        count: st.count,
        percentageInSurah: st.percentageInSurah,
        quranAvg: st.quranAvg,
        relativeRatio: st.relativeRatio,
        isHigherThanAverage: st.isHigherThanAverage,
      })),
      totalAvailableRows: input.openingLettersStats.length,
    });

    if (hm) {
      // Table 3: All 28 Letters Ranking in Selected Surah
      seriesTables.push({
        id: 'selected_surah_letter_rankings',
        title: `ترتيب الحروف الـ 28 في ${formatSurahName(selSurah.name)}`,
        columns: [
          { key: 'rank', label: 'الترتيب', type: 'integer' },
          { key: 'letter', label: 'الحرف', type: 'text' },
          { key: 'name', label: 'اسم الحرف', type: 'text' },
          { key: 'count', label: 'التكرار', type: 'integer' },
          { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'isOpeningLetter', label: 'ضمن حروف الفاتحة', type: 'boolean' },
        ],
        rows: hm.surahLetterRankings.map((r) => ({
          rank: r.rank,
          letter: r.letter,
          name: r.name,
          count: r.count,
          percentage: r.percentage,
          isOpeningLetter: selMeta.letters.includes(r.letter),
        })),
        totalAvailableRows: hm.surahLetterRankings.length,
      });

      // Table 4: Structural Quarters Distribution
      seriesTables.push({
        id: 'muqattaat_quarters_distribution',
        title: `التوزيع البنيوي عبر أرباع ${formatSurahName(selSurah.name)}`,
        columns: [
          { key: 'id', label: 'الربع', type: 'integer' },
          { key: 'name', label: 'تسمية الربع', type: 'text' },
          { key: 'from', label: 'من الآية', type: 'integer' },
          { key: 'to', label: 'إلى الآية', type: 'integer' },
          { key: 'verseCount', label: 'عدد الآيات', type: 'integer' },
          { key: 'totalCharsInQ', label: 'إجمالي حروف الربع', type: 'integer' },
          { key: 'totalOpeningInQ', label: 'تكرار الحروف المستهدفة', type: 'integer' },
          { key: 'density', label: 'الكثافة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'avgPerVerse', label: 'المتوسط للآية', type: 'number', precision: 1 },
        ],
        rows: hm.quartersDistribution.map((q) => ({
          id: q.id,
          name: q.name,
          from: q.from,
          to: q.to,
          verseCount: q.verseCount,
          totalCharsInQ: q.totalCharsInQ,
          totalOpeningInQ: q.totalOpeningInQ,
          density: q.density,
          avgPerVerse: q.avgPerVerse,
        })),
        totalAvailableRows: hm.quartersDistribution.length,
      });

      // Table 5: Verse-by-Verse Heatmap Table (Verbatim Uthmani Text!)
      const verseRowsSource = isFiltered ? hm.filteredVerseList : hm.versesData;
      const letterColumns: ExportColumn[] = selMeta.letters.map((ltr) => ({
        key: `letter_${ltr}`,
        label: `حرف ${ltr}`,
        type: 'integer',
      }));
      const verseColumns: ExportColumn[] = [
        { key: 'ayahNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'page', label: 'الصفحة', type: 'integer' },
        { key: 'juz', label: 'الجزء', type: 'integer' },
        { key: 'totalLetters', label: 'إجمالي حروف الآية', type: 'integer' },
        ...letterColumns,
        { key: 'totalOpeningCount', label: 'مجموع حروف الفاتحة', type: 'integer' },
        { key: 'densityPct', label: 'الكثافة (%)', type: 'percent', percentScale: '0-100', precision: 1 },
        { key: 'hasAllLetters', label: 'تحوي كل حروف الفاتحة', type: 'boolean' },
        { key: 'textUthmani', label: 'نص الآية (رسم عثماني)', type: 'quran_text', scriptHint },
      ];
      const verseRows: ExportRow[] = verseRowsSource.map((v) => {
        const row: ExportRow = {
          ayahNumber: v.ayahNumber,
          page: v.page ?? null,
          juz: v.juz ?? null,
          totalLetters: v.totalLetters,
          totalOpeningCount: v.totalOpeningCount,
          densityPct: v.densityPct,
          hasAllLetters: v.hasAllLetters,
          textUthmani: v.textUthmani,
        };
        for (const ltr of selMeta.letters) {
          row[`letter_${ltr}`] = v.openingLetterCounts[ltr] ?? 0;
        }
        return row;
      });
      seriesTables.push({
        id: 'muqattaat_verses_map',
        title: isFiltered
          ? `خريطة الآيات المفلترة (${verseRows.length} من ${hm.versesData.length})`
          : `خريطة الآيات الكاملة — ${formatSurahName(selSurah.name)}`,
        columns: verseColumns,
        rows: verseRows,
        totalAvailableRows: hm.versesData.length,
        ...largeTablePrintConfig(verseRows.length, 'خريطة الآيات'),
      });
      exportedCount = verseRows.length;
      totalAvailableCount = hm.versesData.length;
    } else {
      exportedCount = directoryList.length;
      totalAvailableCount = input.allMuqattaat.length;
    }
  } else {
    // families (strictly excluding hawameem)
    const allowedFamilies = input.nonHawameemFamilies.filter((f) => f.id !== 'hawameem');
    const isSelectedOnly = scope === 'selected';
    const targetFamilies = isSelectedOnly
      ? allowedFamilies.filter((f) => f.id === input.selectedFamily.id)
      : allowedFamilies;

    reportTitle = isSelectedOnly
      ? `عوائل السور القرآنية — ${input.selectedFamily.nameWithPrefix}`
      : 'عوائل السور القرآنية (باستثناء الحواميم السبع)';
    reportSubtitle = isSelectedOnly
      ? input.selectedFamily.description
      : `${allowedFamilies.length} عائلة قرآنية مفصلة (الحواميم تُصدَّر من مختبر HawameemLab)`;

    filters.selectedFamily = input.selectedFamily.name;
    filters.excludedFamily = 'hawameem (تُصدَّر من HawameemLab لمنع التكرار)';

    const summaryRows: ExportRow[] = targetFamilies.map((fam) => {
      const famSurahs = fam.surahNumbers
        .map((num) => surahMap.get(num))
        .filter((s): s is SurahData => Boolean(s));
      const totalAyahs = famSurahs.reduce((acc, s) => acc + s.totalAyahs, 0);
      const totalWords = famSurahs.reduce((acc, s) => acc + s.totalWords, 0);
      const totalChars = famSurahs.reduce((acc, s) => acc + s.totalChars, 0);
      const avgVerseLength = totalAyahs > 0 ? Number((totalWords / totalAyahs).toFixed(1)) : 0;
      return {
        id: fam.id,
        name: fam.name,
        nameWithPrefix: fam.nameWithPrefix,
        surahCount: famSurahs.length,
        totalAyahs,
        totalWords,
        totalChars,
        avgVerseLength,
        surahNumbers: fam.surahNumbers.join(', '),
        description: fam.description,
      };
    });

    const mapRows: ExportRow[] = [];
    for (const fam of targetFamilies) {
      for (const num of fam.surahNumbers) {
        const s = surahMap.get(num);
        if (!s) continue;
        mapRows.push({
          familyId: fam.id,
          familyName: fam.name,
          surahNumber: s.number,
          surahName: formatSurahName(s.name),
          revelationType: s.isMeccan ? 'مكية' : 'مدنية',
          totalAyahs: s.totalAyahs,
          totalWords: s.totalWords,
          totalChars: s.totalChars,
          avgWordsPerAyah: s.totalAyahs > 0 ? Number((s.totalWords / s.totalAyahs).toFixed(2)) : 0,
        });
      }
    }

    summaryMetrics.push(
      { key: 'families_exported', label: 'عدد العوائل المصدّرة', value: targetFamilies.length, type: 'integer' },
      { key: 'surahs_mapped', label: 'عدد السور في الخريطة', value: mapRows.length, type: 'integer' }
    );

    seriesTables.push({
      id: 'families_summary',
      title: 'ملخص عوائل السور القرآنية',
      columns: [
        { key: 'id', label: 'المعرّف', type: 'text' },
        { key: 'name', label: 'العائلة', type: 'text' },
        { key: 'nameWithPrefix', label: 'الاسم الكامل', type: 'text' },
        { key: 'surahCount', label: 'عدد السور', type: 'integer' },
        { key: 'totalAyahs', label: 'إجمالي الآيات', type: 'integer' },
        { key: 'totalWords', label: 'إجمالي الكلمات', type: 'integer' },
        { key: 'totalChars', label: 'إجمالي الحروف', type: 'integer' },
        { key: 'avgVerseLength', label: 'متوسط طول الآية (كلمة/آية)', type: 'number', precision: 1 },
        { key: 'surahNumbers', label: 'أرقام السور', type: 'text' },
        { key: 'description', label: 'التعريف والوصف', type: 'text' },
      ],
      rows: summaryRows,
      totalAvailableRows: allowedFamilies.length,
    });

    seriesTables.push({
      id: 'families_surahs_map',
      title: 'تفصيل السور ضمن كل عائلة',
      columns: [
        { key: 'familyId', label: 'معرّف العائلة', type: 'text' },
        { key: 'familyName', label: 'العائلة', type: 'text' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'revelationType', label: 'مكان النزول', type: 'text' },
        { key: 'totalAyahs', label: 'الآيات', type: 'integer' },
        { key: 'totalWords', label: 'الكلمات', type: 'integer' },
        { key: 'totalChars', label: 'الحروف', type: 'integer' },
        { key: 'avgWordsPerAyah', label: 'متوسط الكلمات/آية', type: 'number', precision: 2 },
      ],
      rows: mapRows,
      totalAvailableRows: mapRows.length,
    });

    exportedCount = mapRows.length;
    totalAvailableCount = allowedFamilies.reduce((acc, f) => acc + f.surahNumbers.length, 0);
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'openings-and-families',
      labName: 'مختبر الفواتح وعوائل السور',
      subView: activeTab,
      reportTitle,
      reportSubtitle,
      mushaf,
      statisticalStandard,
      query: activeTab === 'muqattaat' ? input.muqattaatSearch.trim() || undefined : undefined,
      filters,
      scope,
      exportedCount,
      totalAvailableCount,
      notes,
    }),
    summaryMetrics,
    seriesTables,
  };
}

// ============================================================================
// 3. QuranicPositionExplorer (char, word, word-text, verse, range)
// ============================================================================

export type PositionExplorerMode = 'char' | 'word' | 'word-text' | 'verse' | 'range';

export interface PositionWordSearchExportItem {
  word: WordPositionResult['word'];
  verse: VersePositionResult['verse'];
  matchType: string;
  matchedTerm: string;
  termIndex: number;
  matchedSlice: string;
  matchedWordIndices: number[];
  rawMatchStart: number;
  rawMatchEnd: number;
}

export interface PositionWordSearchExportTermResult {
  term: string;
  termIndex: number;
  kind: string;
  count: number;
}

export interface QuranicPositionExportInput {
  mode: PositionExplorerMode;
  searchScope: 'quran' | 'surah';
  scope: ExportScope;
  selectedSurahNumber: number;
  selectedSurahName: string;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  indexTotals: {
    totalVerses: number;
    totalWords: number;
    totalChars: number;
  };
  surahBounds: readonly IndexedSurahBounds[];
  surahVersesList: readonly IndexedVerse[];
  filteredSurahVerses: readonly IndexedVerse[];
  surahVerseFilter: string;
  // Mode results
  charResult: CharPositionResult | null;
  wordResult: WordPositionResult | null;
  wordSearchResult: {
    query: string;
    matchType: string;
    searchMode: string;
    totalOccurrences: number;
    uniquePositionsCount: number;
    uniqueAyahsCount: number;
    items: readonly PositionWordSearchExportItem[];
    allScopeItemsCount: number;
    termResults: readonly PositionWordSearchExportTermResult[];
    excludedTermIndices: readonly number[];
    focusedTermIndex: number | null;
  } | null;
  verseResult: VersePositionResult | null;
  rangeResult: RangeResult | null;
  /** Complete range items fetched lazily (NOT limited to the 25-row page) */
  fullRangeItems?: readonly RangeItem[] | null;
  rangeTruncatedReason?: string | null;
}

function positionModeLabel(mode: PositionExplorerMode): string {
  switch (mode) {
    case 'char':
      return 'موضع الحرف';
    case 'word':
      return 'موضع الكلمة';
    case 'word-text':
      return 'البحث النصي والموضعي';
    case 'verse':
      return 'موضع الآية';
    case 'range':
      return 'نطاق المواضع';
  }
}

export function buildQuranicPositionExportPayload(
  input: QuranicPositionExportInput
): AnalyticsExportPayload {
  const {
    mode,
    searchScope,
    scope,
    selectedSurahNumber,
    selectedSurahName,
    mushaf,
    statisticalStandard,
    indexTotals,
  } = input;

  const scriptHint = mushaf.riwayah === 'warsh' ? 'warsh' : 'hafs';
  const scopeDesc =
    searchScope === 'surah'
      ? `داخل ${formatSurahName(selectedSurahName)} (${selectedSurahNumber})`
      : 'القرآن الكريم كاملاً';

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'mode', label: 'وضع الفحص', value: positionModeLabel(mode), type: 'text' },
    { key: 'search_scope', label: 'نطاق الفهرسة', value: scopeDesc, type: 'text' },
    { key: 'total_verses', label: 'إجمالي آيات المصحف', value: indexTotals.totalVerses, type: 'integer' },
    { key: 'total_words', label: 'إجمالي كلمات المصحف', value: indexTotals.totalWords, type: 'integer' },
    { key: 'total_chars', label: 'إجمالي حروف المصحف', value: indexTotals.totalChars, type: 'integer' },
  ];

  const seriesTables: ExportSectionTable[] = [];
  const exclusions: Array<{ type: string; label: string; detail?: string }> = [];
  const notes: string[] = [
    'يحافظ هذا التقرير على النصوص القرآنية والتشكيل وعلامات الضبط حرفياً كما وردت في المصحف النشط، وتُحفظ الإحداثيات كأعداد صحيحة.',
  ];
  const filters: Record<string, string | number | boolean | string[] | null> = {
    mode: positionModeLabel(mode),
    searchScope,
    selectedSurah: searchScope === 'surah' ? `${selectedSurahNumber} - ${formatSurahName(selectedSurahName)}` : null,
    surahVerseFilter: input.surahVerseFilter.trim() || null,
  };

  let queryMeta: string | undefined;
  let exportedCount = 0;
  let totalAvailableCount = 0;

  if (mode === 'char' && input.charResult) {
    const c = input.charResult;
    queryMeta = String(searchScope === 'surah' ? c.localCharIndex : c.globalCharIndex);
    seriesTables.push({
      id: 'char_position_detail',
      title: 'تفاصيل موضع الحرف القرآني',
      columns: [
        { key: 'globalCharIndex', label: 'الموضع العام للحرف', type: 'integer' },
        { key: 'localCharIndex', label: 'الموضع داخل السورة', type: 'integer' },
        { key: 'charIndexInVerse', label: 'الموضع داخل الآية', type: 'integer' },
        { key: 'indexInWord', label: 'الموضع داخل الكلمة', type: 'integer' },
        { key: 'totalLettersInWord', label: 'حروف الكلمة', type: 'integer' },
        { key: 'grapheme', label: 'الرسم الأصلي حرفياً', type: 'quran_text', scriptHint },
        { key: 'canonicalLetter', label: 'الحرف القياسي', type: 'text' },
        { key: 'letterName', label: 'اسم الحرف', type: 'text' },
        { key: 'isDecomposedUnit', label: 'وحدة مفككة (1→N)', type: 'boolean' },
        { key: 'sourceCharIndex', label: 'فهرس المحرف الأصلي (0-based)', type: 'integer' },
        { key: 'provenanceNote', label: 'ملاحظة المعيار الإحصائي', type: 'text' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'verseNumberInSurah', label: 'رقم الآية', type: 'integer' },
        { key: 'globalVerseIndex', label: 'الموضع العام للآية', type: 'integer' },
        { key: 'globalWordIndex', label: 'الموضع العام للكلمة', type: 'integer' },
        { key: 'localWordIndex', label: 'الموضع المحلي للكلمة', type: 'integer' },
        { key: 'wordToken', label: 'الكلمة حرفياً', type: 'quran_text', scriptHint },
        { key: 'verseTextUthmani', label: 'نص الآية (رسم عثماني)', type: 'quran_text', scriptHint },
      ],
      rows: [
        {
          globalCharIndex: c.globalCharIndex,
          localCharIndex: c.localCharIndex,
          charIndexInVerse: c.charIndexInVerse,
          indexInWord: c.indexInWord,
          totalLettersInWord: c.totalLettersInWord,
          grapheme: c.grapheme,
          canonicalLetter: c.canonicalLetter,
          letterName: c.letterName,
          isDecomposedUnit: Boolean(c.isDecomposedUnit),
          sourceCharIndex: c.sourceCharIndex ?? null,
          provenanceNote: c.provenanceNote ?? '',
          surahNumber: c.verse.surahNumber,
          surahName: formatSurahName(c.verse.surahName),
          verseNumberInSurah: c.verse.verseNumberInSurah,
          globalVerseIndex: c.verse.globalIndex,
          globalWordIndex: c.word.globalIndex,
          localWordIndex: c.word.indexInSurah,
          wordToken: c.word.token,
          verseTextUthmani: c.verse.textUthmani,
        },
      ],
      totalAvailableRows: 1,
    });
    exportedCount = 1;
    totalAvailableCount = 1;
  } else if (mode === 'word' && input.wordResult) {
    const w = input.wordResult;
    queryMeta = String(searchScope === 'surah' ? w.localWordIndex : w.globalWordIndex);
    seriesTables.push({
      id: 'word_position_detail',
      title: 'تفاصيل موضع الكلمة القرآنية',
      columns: [
        { key: 'globalWordIndex', label: 'الموضع العام للكلمة', type: 'integer' },
        { key: 'localWordIndex', label: 'الموضع داخل السورة', type: 'integer' },
        { key: 'indexInVerse', label: 'الموضع داخل الآية', type: 'integer' },
        { key: 'token', label: 'الكلمة حرفياً', type: 'quran_text', scriptHint },
        { key: 'canonicalText', label: 'النص القياسي', type: 'text' },
        { key: 'normalizedText', label: 'النص الإملائي', type: 'text' },
        { key: 'charCount', label: 'عدد حروف الكلمة', type: 'integer' },
        { key: 'startChar', label: 'بداية الحروف (عام)', type: 'integer' },
        { key: 'endChar', label: 'نهاية الحروف (عام)', type: 'integer' },
        { key: 'startCharInSurah', label: 'بداية الحروف (محلي)', type: 'integer' },
        { key: 'endCharInSurah', label: 'نهاية الحروف (محلي)', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'verseNumberInSurah', label: 'رقم الآية', type: 'integer' },
        { key: 'globalVerseIndex', label: 'الموضع العام للآية', type: 'integer' },
        { key: 'precedingWords', label: 'الكلمات السابقة', type: 'quran_text', scriptHint },
        { key: 'succeedingWords', label: 'الكلمات اللاحقة', type: 'quran_text', scriptHint },
        { key: 'verseTextUthmani', label: 'نص الآية (رسم عثماني)', type: 'quran_text', scriptHint },
      ],
      rows: [
        {
          globalWordIndex: w.globalWordIndex,
          localWordIndex: w.localWordIndex,
          indexInVerse: w.word.indexInVerse,
          token: w.word.token,
          canonicalText: w.word.canonicalText,
          normalizedText: w.word.normalizedText,
          charCount: w.word.charCount,
          startChar: w.word.startChar,
          endChar: w.word.endChar,
          startCharInSurah: w.word.startCharInSurah,
          endCharInSurah: w.word.endCharInSurah,
          surahNumber: w.verse.surahNumber,
          surahName: formatSurahName(w.verse.surahName),
          verseNumberInSurah: w.verse.verseNumberInSurah,
          globalVerseIndex: w.verse.globalIndex,
          precedingWords: w.precedingWords.join(' '),
          succeedingWords: w.succeedingWords.join(' '),
          verseTextUthmani: w.verse.textUthmani,
        },
      ],
      totalAvailableRows: 1,
    });
    exportedCount = 1;
    totalAvailableCount = 1;
  } else if (mode === 'word-text' && input.wordSearchResult) {
    const ws = input.wordSearchResult;
    queryMeta = ws.query;
    filters.wordSearchMode = searchModeLabel(ws.searchMode);
    filters.focusedTermIndex = ws.focusedTermIndex;

    if (ws.excludedTermIndices.length > 0) {
      const excludedNames = ws.excludedTermIndices
        .map((idx) => ws.termResults.find((t) => t.termIndex === idx)?.term ?? `#${idx + 1}`)
        .join('، ');
      exclusions.push({
        type: 'search_term',
        label: 'حدود بحث مستبعدة',
        detail: excludedNames,
      });
    }

    summaryMetrics.push(
      { key: 'query', label: 'عبارة البحث', value: ws.query, type: 'text' },
      { key: 'total_occurrences', label: 'المواضع النشطة المطابقة', value: ws.totalOccurrences, type: 'integer' },
      { key: 'unique_positions', label: 'المواضع الفيزيائية الفريدة', value: ws.uniquePositionsCount, type: 'integer' },
      { key: 'unique_ayahs', label: 'الآيات الفريدة', value: ws.uniqueAyahsCount, type: 'integer' }
    );

    // Per-term breakdown
    if (ws.termResults.length > 0) {
      seriesTables.push({
        id: 'word_text_term_summary',
        title: 'ملخص حدود البحث وتكراراتها',
        columns: [
          { key: 'termIndex', label: 'رقم الحد', type: 'integer' },
          { key: 'term', label: 'الحد / الكلمة', type: 'quran_text', scriptHint },
          { key: 'kind', label: 'نوع الحد', type: 'text' },
          { key: 'count', label: 'عدد المطابقات في النطاق', type: 'integer' },
          { key: 'status', label: 'الحالة في العرض', type: 'text' },
        ],
        rows: ws.termResults.map((t) => {
          const isExcluded = ws.excludedTermIndices.includes(t.termIndex);
          const isFocused = ws.focusedTermIndex === t.termIndex;
          return {
            termIndex: t.termIndex + 1,
            term: t.term,
            kind: t.kind,
            count: t.count,
            status: isExcluded ? 'مستبعد' : isFocused ? 'مُركَّز عليه' : 'مضمّن',
          };
        }),
        totalAvailableRows: ws.termResults.length,
      });
    }

    // Full matching occurrences (NOT pagedItems!)
    const matchRows: ExportRow[] = ws.items.map((item, idx) => ({
      rank: idx + 1,
      surahNumber: item.word.surahNumber,
      surahName: formatSurahName(item.verse.surahName),
      verseNumberInSurah: item.verse.verseNumberInSurah,
      globalVerseIndex: item.verse.globalIndex,
      globalWordIndex: item.word.globalIndex,
      localWordIndex: item.word.indexInSurah,
      indexInVerse: item.word.indexInVerse,
      startChar: item.word.startChar,
      endChar: item.word.endChar,
      matchedTerm: item.matchedTerm,
      matchedSlice: item.matchedSlice,
      wordToken: item.word.token,
      rawMatchStart: item.rawMatchStart,
      rawMatchEnd: item.rawMatchEnd,
      verseTextUthmani: item.verse.textUthmani,
    }));
    seriesTables.push({
      id: 'word_text_matches',
      title: 'جميع نتائج البحث الموضعي (دون اقتطاع صفحات)',
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'verseNumberInSurah', label: 'رقم الآية', type: 'integer' },
        { key: 'globalVerseIndex', label: 'الموضع العام للآية', type: 'integer' },
        { key: 'globalWordIndex', label: 'الموضع العام للكلمة', type: 'integer' },
        { key: 'localWordIndex', label: 'الموضع المحلي للكلمة', type: 'integer' },
        { key: 'indexInVerse', label: 'ترتيب الكلمة بالآية', type: 'integer' },
        { key: 'startChar', label: 'بداية الحرف (عام)', type: 'integer' },
        { key: 'endChar', label: 'نهاية الحرف (عام)', type: 'integer' },
        { key: 'matchedTerm', label: 'الحد المطابق', type: 'quran_text', scriptHint },
        { key: 'matchedSlice', label: 'المقطع المطابق حرفياً', type: 'quran_text', scriptHint },
        { key: 'wordToken', label: 'الكلمة المرجعية حرفياً', type: 'quran_text', scriptHint },
        { key: 'rawMatchStart', label: 'بداية التطابق النصي', type: 'integer' },
        { key: 'rawMatchEnd', label: 'نهاية التطابق النصي', type: 'integer' },
        { key: 'verseTextUthmani', label: 'نص الآية (رسم عثماني)', type: 'quran_text', scriptHint },
      ],
      rows: matchRows,
      totalAvailableRows: ws.allScopeItemsCount,
      ...largeTablePrintConfig(matchRows.length, 'نتائج البحث الموضعي'),
    });
    notes.push('يشمل جدول النتائج جميع المطابقات النشطة عبر كل الصفحات وليس الصفحة المعروضة فقط.');
    exportedCount = matchRows.length;
    totalAvailableCount = ws.allScopeItemsCount;
  } else if (mode === 'verse' && input.verseResult) {
    const v = input.verseResult;
    queryMeta = String(searchScope === 'surah' ? v.localVerseIndex : v.globalVerseIndex);
    seriesTables.push({
      id: 'verse_position_detail',
      title: 'تفاصيل موضع الآية القرآنية',
      columns: [
        { key: 'globalVerseIndex', label: 'الموضع العام للآية', type: 'integer' },
        { key: 'localVerseIndex', label: 'رقم الآية داخل السورة', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'wordCount', label: 'عدد الكلمات', type: 'integer' },
        { key: 'startWord', label: 'بداية الكلمات (عام)', type: 'integer' },
        { key: 'endWord', label: 'نهاية الكلمات (عام)', type: 'integer' },
        { key: 'startWordInSurah', label: 'بداية الكلمات (محلي)', type: 'integer' },
        { key: 'endWordInSurah', label: 'نهاية الكلمات (محلي)', type: 'integer' },
        { key: 'charCount', label: 'عدد الحروف', type: 'integer' },
        { key: 'startChar', label: 'بداية الحروف (عام)', type: 'integer' },
        { key: 'endChar', label: 'نهاية الحروف (عام)', type: 'integer' },
        { key: 'startCharInSurah', label: 'بداية الحروف (محلي)', type: 'integer' },
        { key: 'endCharInSurah', label: 'نهاية الحروف (محلي)', type: 'integer' },
        { key: 'textUthmani', label: 'نص الآية (رسم عثماني)', type: 'quran_text', scriptHint },
      ],
      rows: [
        {
          globalVerseIndex: v.globalVerseIndex,
          localVerseIndex: v.localVerseIndex,
          surahNumber: v.verse.surahNumber,
          surahName: formatSurahName(v.verse.surahName),
          wordCount: v.verse.wordCount,
          startWord: v.verse.startWord,
          endWord: v.verse.endWord,
          startWordInSurah: v.verse.startWordInSurah,
          endWordInSurah: v.verse.endWordInSurah,
          charCount: v.verse.charCount,
          startChar: v.verse.startChar,
          endChar: v.verse.endChar,
          startCharInSurah: v.verse.startCharInSurah,
          endCharInSurah: v.verse.endCharInSurah,
          textUthmani: v.verse.textUthmani,
        },
      ],
      totalAvailableRows: 1,
    });
    exportedCount = 1;
    totalAvailableCount = 1;
  } else if (mode === 'range' && input.rangeResult) {
    const r = input.rangeResult;
    const rangeTypeAr = r.rangeType === 'char' ? 'حرف' : r.rangeType === 'word' ? 'كلمة' : 'آية';
    queryMeta = `${r.localStart ?? r.start}–${r.localEnd ?? r.end} (${rangeTypeAr})`;
    filters.rangeType = rangeTypeAr;
    filters.rangeStart = r.localStart ?? r.start;
    filters.rangeEnd = r.localEnd ?? r.end;

    summaryMetrics.push(
      { key: 'range_type', label: 'نوع النطاق', value: rangeTypeAr, type: 'text' },
      { key: 'range_total', label: 'إجمالي العناصر في النطاق', value: r.totalCount, type: 'integer' },
      { key: 'surahs_spanned', label: 'عدد السور الممتدة', value: r.surahsSpanned.length, type: 'integer' },
      {
        key: 'start_loc',
        label: 'موضع البداية',
        value: `${formatSurahName(r.startLocation.surahName)} — آية ${r.startLocation.verseNumberInSurah}`,
        type: 'text',
      },
      {
        key: 'end_loc',
        label: 'موضع النهاية',
        value: `${formatSurahName(r.endLocation.surahName)} — آية ${r.endLocation.verseNumberInSurah}`,
        type: 'text',
      }
    );

    seriesTables.push({
      id: 'range_surahs_spanned',
      title: 'توزيع عناصر النطاق على السور',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'count', label: 'عدد العناصر', type: 'integer' },
        { key: 'percentage', label: 'النسبة من النطاق (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: r.surahsSpanned.map((sp) => ({
        surahNumber: sp.surahNumber,
        surahName: formatSurahName(sp.surahName),
        count: sp.count,
        percentage: sp.percentage,
      })),
      totalAvailableRows: r.surahsSpanned.length,
    });

    const items = input.fullRangeItems ?? r.items;
    if (input.rangeTruncatedReason) {
      notes.push(input.rangeTruncatedReason);
    } else if (items.length < r.totalCount) {
      notes.push(
        `يحتوي التصدير على ${items.length.toLocaleString('en-US')} عنصر من أصل ${r.totalCount.toLocaleString('en-US')}.`
      );
    }

    const itemRows: ExportRow[] = items.map((it, idx) => ({
      rank: idx + 1,
      type: it.type === 'char' ? 'حرف' : it.type === 'word' ? 'كلمة' : 'آية',
      globalIndex: it.index,
      localIndex: it.localIndex ?? null,
      surahNumber: it.surahNumber,
      surahName: formatSurahName(it.surahName),
      verseNumberInSurah: it.verseNumberInSurah,
      globalVerseIndex: it.globalVerseIndex,
      globalWordIndex: it.globalWordIndex ?? null,
      localWordIndex: it.localWordIndex ?? null,
      textSnippet: it.textSnippet,
    }));
    seriesTables.push({
      id: 'range_items',
      title: `عناصر النطاق (${items.length.toLocaleString('en-US')} من ${r.totalCount.toLocaleString('en-US')})`,
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'type', label: 'النوع', type: 'text' },
        { key: 'globalIndex', label: 'الموضع العام', type: 'integer' },
        { key: 'localIndex', label: 'الموضع المحلي', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'verseNumberInSurah', label: 'رقم الآية', type: 'integer' },
        { key: 'globalVerseIndex', label: 'الموضع العام للآية', type: 'integer' },
        { key: 'globalWordIndex', label: 'الموضع العام للكلمة', type: 'integer' },
        { key: 'localWordIndex', label: 'الموضع المحلي للكلمة', type: 'integer' },
        { key: 'textSnippet', label: 'النص القرآني حرفياً', type: 'quran_text', scriptHint },
      ],
      rows: itemRows,
      totalAvailableRows: r.totalCount,
      ...largeTablePrintConfig(itemRows.length, 'عناصر النطاق'),
    });

    exportedCount = itemRows.length;
    totalAvailableCount = r.totalCount;
  }

  // Context tables: surah verses list (when scope === 'surah') or 114 surah bounds
  const includeContext =
    scope === 'all' || seriesTables.length === 0 || searchScope === 'surah';

  if (searchScope === 'surah' && includeContext) {
    const useFilteredVerses = scope === 'filtered' || input.surahVerseFilter.trim().length > 0;
    const versesToExport = useFilteredVerses ? input.filteredSurahVerses : input.surahVersesList;
    const verseRows: ExportRow[] = versesToExport.map((v) => ({
      verseNumberInSurah: v.verseNumberInSurah,
      globalIndex: v.globalIndex,
      wordCount: v.wordCount,
      startWord: v.startWord,
      endWord: v.endWord,
      charCount: v.charCount,
      startChar: v.startChar,
      endChar: v.endChar,
      textUthmani: v.textUthmani,
    }));
    seriesTables.push({
      id: 'surah_verses_list',
      title: `فهرس آيات ${formatSurahName(selectedSurahName)}${useFilteredVerses ? ' (المفلترة)' : ''}`,
      columns: [
        { key: 'verseNumberInSurah', label: 'رقم الآية', type: 'integer' },
        { key: 'globalIndex', label: 'الموضع العام للآية', type: 'integer' },
        { key: 'wordCount', label: 'الكلمات', type: 'integer' },
        { key: 'startWord', label: 'بداية الكلمة (عام)', type: 'integer' },
        { key: 'endWord', label: 'نهاية الكلمة (عام)', type: 'integer' },
        { key: 'charCount', label: 'الحروف', type: 'integer' },
        { key: 'startChar', label: 'بداية الحرف (عام)', type: 'integer' },
        { key: 'endChar', label: 'نهاية الحرف (عام)', type: 'integer' },
        { key: 'textUthmani', label: 'نص الآية (رسم عثماني)', type: 'quran_text', scriptHint },
      ],
      rows: verseRows,
      totalAvailableRows: input.surahVersesList.length,
      ...largeTablePrintConfig(verseRows.length, `فهرس آيات ${formatSurahName(selectedSurahName)}`),
    });
    if (exportedCount === 0) {
      exportedCount = verseRows.length;
      totalAvailableCount = input.surahVersesList.length;
    }
  } else if (scope === 'all' || seriesTables.length === 0) {
    const boundsRows: ExportRow[] = input.surahBounds.map((b) => ({
      surahNumber: b.surahNumber,
      surahName: formatSurahName(b.surahName),
      revelationType: b.isMeccan ? 'مكية' : 'مدنية',
      totalVerses: b.totalVerses,
      startVerse: b.startVerse,
      endVerse: b.endVerse,
      totalWords: b.totalWords,
      startWord: b.startWord,
      endWord: b.endWord,
      totalChars: b.totalChars,
      startChar: b.startChar,
      endChar: b.endChar,
    }));
    seriesTables.push({
      id: 'surah_bounds_114',
      title: 'حدود السور الـ 114 في الفهرس الموضعي',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'revelationType', label: 'مكان النزول', type: 'text' },
        { key: 'totalVerses', label: 'الآيات', type: 'integer' },
        { key: 'startVerse', label: 'بداية الآيات', type: 'integer' },
        { key: 'endVerse', label: 'نهاية الآيات', type: 'integer' },
        { key: 'totalWords', label: 'الكلمات', type: 'integer' },
        { key: 'startWord', label: 'بداية الكلمات', type: 'integer' },
        { key: 'endWord', label: 'نهاية الكلمات', type: 'integer' },
        { key: 'totalChars', label: 'الحروف', type: 'integer' },
        { key: 'startChar', label: 'بداية الحروف', type: 'integer' },
        { key: 'endChar', label: 'نهاية الحروف', type: 'integer' },
      ],
      rows: boundsRows,
      totalAvailableRows: input.surahBounds.length,
    });
    if (exportedCount === 0) {
      exportedCount = boundsRows.length;
      totalAvailableCount = input.surahBounds.length;
    }
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'quranic-position-explorer',
      labName: 'فهرس المواضع القرآنية',
      subView: `${mode}-${searchScope}`,
      reportTitle: `فهرس المواضع القرآنية — ${positionModeLabel(mode)}`,
      reportSubtitle: `${scopeDesc} · ${mushaf.name} · ${statisticalStandard.name}`,
      mushaf,
      statisticalStandard,
      query: queryMeta,
      filters,
      exclusions: exclusions.length > 0 ? exclusions : undefined,
      scope,
      exportedCount,
      totalAvailableCount,
      notes,
    }),
    summaryMetrics,
    seriesTables,
  };
}

// Re-export convenience type guard
export type { QuranAyah, LetterStatsData };
