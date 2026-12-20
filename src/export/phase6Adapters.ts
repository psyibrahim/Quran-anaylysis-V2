/**
 * phase6Adapters.ts
 * Pure, DOM-free ExportPayload builders for Phase 6 migrated labs:
 * 1. WordComparatorLab (ComparisonExportPayload — strictly separated tables for group summaries,
 *    sub-items, pairwise differences, co-occurrence matrix, form variants, surah distribution,
 *    morphological affixes, full Quranic ayah evidences, and active exclusions)
 * 2. SurahGoldenRatioScatterPlot (AnalyticsExportPayload — full numeric point series, axis
 *    summary statistics, OLS regression parameters & equations, and reference lines)
 * 3. HawameemLab (AnalyticsExportPayload — overview metrics, 12+ statistical dimensions, letter
 *    counts/percentages/deviations, 7x7 cosine similarity matrix, rhyme distribution, verbatim
 *    opening Quranic texts, and classical traditions)
 */

import type {
  ExcludedWordInstance,
  LetterStatsData,
  SurahData,
  WordAyahMatch,
  WordComparisonReport,
  SurahWordBreakdownRow,
} from '../types';
import type { MushafRasmRulesConfig, OrthographicRulesConfig } from '../search/types';
import type {
  DynamicScatterReferenceContext,
  LinearRegressionResult,
  ScatterMetricDefinition,
  SummaryStats,
} from '../utils/scatterMetrics';
import {
  CANONICAL_REVELATION_ORDER,
  calculateSummaryStats,
  getSurahMetricValue,
} from '../utils/scatterMetrics';
import { PHI, PHI_INV } from '../utils/goldenRatio';
import {
  HAWAMEEM_METADATA,
  HAWAMEEM_TRADITIONS,
  type HawameemAggregateReport,
} from '../utils/hawameemData';
import { ARABIC_LETTERS } from '../utils/arabic';
import { createExportMetadata } from './exportMetadata';
import type {
  AnalyticsExportPayload,
  AnalyticsReferenceLine,
  AnalyticsSummaryMetric,
  ComparisonExportPayload,
  ComparisonPartySummary,
  ExportColumn,
  ExportMushafMeta,
  ExportRow,
  ExportScope,
  ExportScriptHint,
  ExportSectionTable,
  ExportStandardMeta,
} from './exportTypes';

// ============================================================================
// 1. WordComparatorLab Adapter
// ============================================================================

export interface WordComparatorExportInput {
  report: WordComparisonReport;
  /** Filtered ayah evidences (used when scope === 'filtered') */
  filteredAyahs: WordAyahMatch[];
  /** Filtered surah breakdown rows (used when scope === 'filtered') */
  filteredSurahRows: SurahWordBreakdownRow[];
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  searchMode: 'orthographic' | 'mushaf_rasm';
  orthographicRules?: OrthographicRulesConfig;
  mushafRasmRules?: MushafRasmRulesConfig;
  excludedVariants: string[];
  excludedInstances: Record<string, ExcludedWordInstance>;
  activeTab: string;
  surahTableFilter?: 'all_matched' | 'cooccur_only';
  surahSearchQuery?: string;
  surahSortBy?: 'surah_num' | 'total_count';
  verseFilterWord?: string;
  variantFilter?: {
    surfaceClean: string;
    slotIndex?: number;
    itemIndex?: number;
    queryText?: string;
  } | null;
}

const BOUNDARY_MODE_LABELS_AR: Record<string, string> = {
  none: 'مطابقة جزئية مرنة',
  ends_at_word_boundary: 'نهاية الكلمة',
  whole_word: 'كلمة كاملة',
};

const MATCH_SCOPE_LABELS_AR: Record<string, string> = {
  partial: 'مطابقة جزئية داخل الكلمة',
  substring: 'مطابقة جزئية داخل الكلمة',
  whole_word: 'كلمة كاملة مستقلة',
  exact_token: 'تطابق تام للتوكن',
  stem_prefix_suffix: 'مع السوابق واللواحق',
};

const TAB_LABELS_AR: Record<string, string> = {
  overview: 'نظرة عامة ومقارنة إحصائية',
  dispersion: 'التشتت عبر السور',
  affixes: 'السوابق واللواحق الصرفية',
  verses: 'شواهد الآيات القرآنية',
  'hizb-simulator': 'محاكي التوزيع الحزبي والسوري',
};

function formatOccurrenceRef(occ: { surah: number; surahName: string; ayah: number } | null): string {
  if (!occ) return '';
  return `${occ.surahName} (${occ.surah}:${occ.ayah})`;
}

function getWordGroupLabel(report: WordComparisonReport, slotIndex: number): string {
  const w = report.words[slotIndex] ?? `مجموعة ${slotIndex + 1}`;
  const isDuplicate = report.words.filter((x) => x === w).length > 1;
  return isDuplicate ? `${w} (ك${slotIndex + 1})` : w;
}

export function buildWordComparatorExportPayload(
  input: WordComparatorExportInput
): ComparisonExportPayload {
  const { report, scope, mushaf, statisticalStandard } = input;
  const scriptHint: ExportScriptHint = mushaf.id === 'madani' ? 'warsh' : 'hafs';
  const modeLabel = input.searchMode === 'mushaf_rasm' ? 'رسم المصحف العثماني' : 'البحث الإملائي';
  const activeAyahs = scope === 'filtered' ? input.filteredAyahs : report.matchingAyahs;
  const activeSurahRows = scope === 'filtered' ? input.filteredSurahRows : report.surahRows;

  // Parties summary
  const parties: ComparisonPartySummary[] = report.singleStats.map((stat, idx) => ({
    id: stat.groupId ?? `slot_${idx}`,
    label: stat.label || getWordGroupLabel(report, idx),
    counts: {
      uniquePositions: stat.uniquePositionsCount ?? stat.totalOccurrences,
      totalMatches: stat.totalMatches ?? stat.totalOccurrences,
      overlappingPositions: stat.overlappingPositionsCount ?? 0,
      ayahCount: stat.ayahCount,
      surahCount: stat.surahCount,
      meccanCount: stat.uniqueMeccanPositionsCount ?? stat.meccanCount,
      medinanCount: stat.uniqueMedinanPositionsCount ?? stat.medinanCount,
    },
    details: {
      query: stat.query,
      boundaryMode: BOUNDARY_MODE_LABELS_AR[stat.boundaryMode ?? 'none'] ?? (stat.boundaryMode ?? 'none'),
      itemCount: stat.items?.length ?? 1,
      firstOccurrence: formatOccurrenceRef(stat.firstOccurrence),
      lastOccurrence: formatOccurrenceRef(stat.lastOccurrence),
    },
  }));

  // 1. Summary table (homogeneous group-level rows — sub-items kept in separate extra table)
  const summaryRows: ExportRow[] = report.singleStats.map((stat, idx) => ({
    groupNumber: idx + 1,
    query: stat.query,
    label: stat.label || getWordGroupLabel(report, idx),
    boundaryMode: BOUNDARY_MODE_LABELS_AR[stat.boundaryMode ?? 'none'] ?? (stat.boundaryMode ?? 'none'),
    itemsCount: stat.items?.length ?? 1,
    uniquePositionsCount: stat.uniquePositionsCount ?? stat.totalOccurrences,
    totalMatches: stat.totalMatches ?? stat.totalOccurrences,
    overlappingPositionsCount: stat.overlappingPositionsCount ?? 0,
    ayahCount: stat.ayahCount,
    surahCount: stat.surahCount,
    meccanCount: stat.meccanCount,
    medinanCount: stat.medinanCount,
    firstOccurrence: formatOccurrenceRef(stat.firstOccurrence),
    lastOccurrence: formatOccurrenceRef(stat.lastOccurrence),
  }));

  const summaryTable: ExportSectionTable = {
    id: 'groups_summary',
    title: 'ملخص مجموعات المقارنة',
    description: 'المؤشرات الإحصائية الإجمالية لكل مجموعة مقارنة (مع فصل العناصر الفرعية في جدول مستقل).',
    columns: [
      { key: 'groupNumber', label: 'رقم المجموعة', type: 'integer', align: 'center' },
      { key: 'query', label: 'الاستعلام المدخل', type: 'text', align: 'start' },
      { key: 'label', label: 'التسمية', type: 'text', align: 'start' },
      { key: 'boundaryMode', label: 'حد المطابقة', type: 'text', align: 'center' },
      { key: 'itemsCount', label: 'عدد العناصر', type: 'integer', align: 'center' },
      { key: 'uniquePositionsCount', label: 'المواضع الفريدة', type: 'integer' },
      { key: 'totalMatches', label: 'إجمالي التطابقات', type: 'integer' },
      { key: 'overlappingPositionsCount', label: 'المواضع المتداخلة', type: 'integer' },
      { key: 'ayahCount', label: 'عدد الآيات', type: 'integer' },
      { key: 'surahCount', label: 'عدد السور', type: 'integer' },
      { key: 'meccanCount', label: 'الورود المكي', type: 'integer' },
      { key: 'medinanCount', label: 'الورود المدني', type: 'integer' },
      { key: 'firstOccurrence', label: 'أول موضع', type: 'text', align: 'start' },
      { key: 'lastOccurrence', label: 'آخر موضع', type: 'text', align: 'start' },
    ],
    rows: summaryRows,
    totalAvailableRows: report.singleStats.length,
  };

  // 2. Shared table: co-occurrence pairs & proximity metrics
  let sharedTable: ExportSectionTable | undefined;
  if (report.cooccurrences.length > 0) {
    sharedTable = {
      id: 'cooccurrence_pairs',
      title: 'التزامن النصي والتقارب',
      description: 'تحليل الآيات والسور المشتركة ومسافات التقارب بالكلمات بين كل زوج من مجموعات المقارنة.',
      columns: [
        { key: 'pairLabel', label: 'الزوج المقارن', type: 'text', align: 'start' },
        { key: 'wordA', label: 'المجموعة الأولى', type: 'text', align: 'start' },
        { key: 'wordB', label: 'المجموعة الثانية', type: 'text', align: 'start' },
        { key: 'sharedAyahCount', label: 'الآيات المشتركة', type: 'integer' },
        { key: 'sharedSurahCount', label: 'السور المشتركة', type: 'integer' },
        { key: 'jaccardSimilarity', label: 'معامل جاكارد', type: 'number', precision: 4 },
        { key: 'minDistance', label: 'أدنى مسافة (كلمة)', type: 'integer' },
        { key: 'avgDistance', label: 'متوسط المسافة (كلمة)', type: 'number', precision: 2 },
        { key: 'adjacentCount', label: 'التجاور المباشر', type: 'integer' },
      ],
      rows: report.cooccurrences.map((co) => ({
        pairLabel: `${co.wordA} ⇄ ${co.wordB}`,
        wordA: co.wordA,
        wordB: co.wordB,
        sharedAyahCount: co.sharedAyahCount,
        sharedSurahCount: co.sharedSurahCount,
        jaccardSimilarity: co.jaccardSimilarity,
        minDistance: co.minDistance ?? null,
        avgDistance: co.avgDistance ?? null,
        adjacentCount: co.adjacentCount,
      })),
      totalAvailableRows: report.cooccurrences.length,
    };
  }

  // 3. Diffs table: explicit numeric pairwise differences between groups
  let diffsTable: ExportSectionTable | undefined;
  if (report.singleStats.length >= 2) {
    const diffRows: ExportRow[] = [];
    for (let i = 0; i < report.singleStats.length; i++) {
      for (let j = i + 1; j < report.singleStats.length; j++) {
        const a = report.singleStats[i];
        const b = report.singleStats[j];
        const uniqA = a.uniquePositionsCount ?? a.totalOccurrences;
        const uniqB = b.uniquePositionsCount ?? b.totalOccurrences;
        const totA = a.totalMatches ?? a.totalOccurrences;
        const totB = b.totalMatches ?? b.totalOccurrences;
        diffRows.push({
          pairLabel: `${getWordGroupLabel(report, i)} − ${getWordGroupLabel(report, j)}`,
          groupA: getWordGroupLabel(report, i),
          groupB: getWordGroupLabel(report, j),
          uniquePosA: uniqA,
          uniquePosB: uniqB,
          uniquePosDiff: uniqA - uniqB,
          totalMatchesA: totA,
          totalMatchesB: totB,
          totalMatchesDiff: totA - totB,
          ayahCountA: a.ayahCount,
          ayahCountB: b.ayahCount,
          ayahCountDiff: a.ayahCount - b.ayahCount,
          surahCountA: a.surahCount,
          surahCountB: b.surahCount,
          surahCountDiff: a.surahCount - b.surahCount,
          meccanDiff: a.meccanCount - b.meccanCount,
          medinanDiff: a.medinanCount - b.medinanCount,
          ratioAtoB: uniqB > 0 ? Number((uniqA / uniqB).toFixed(4)) : null,
        });
      }
    }
    diffsTable = {
      id: 'group_differences',
      title: 'الفروق الإحصائية بين المجموعات',
      description: 'فروق عددية مباشرة (المجموعة الأولى ناقص الثانية) ونسبة التكرار بين كل زوج من المجموعات.',
      columns: [
        { key: 'pairLabel', label: 'المقارنة (أ − ب)', type: 'text', align: 'start' },
        { key: 'groupA', label: 'المجموعة (أ)', type: 'text', align: 'start' },
        { key: 'groupB', label: 'المجموعة (ب)', type: 'text', align: 'start' },
        { key: 'uniquePosA', label: 'مواضع (أ)', type: 'integer' },
        { key: 'uniquePosB', label: 'مواضع (ب)', type: 'integer' },
        { key: 'uniquePosDiff', label: 'فرق المواضع', type: 'integer' },
        { key: 'totalMatchesA', label: 'تطابقات (أ)', type: 'integer' },
        { key: 'totalMatchesB', label: 'تطابقات (ب)', type: 'integer' },
        { key: 'totalMatchesDiff', label: 'فرق التطابقات', type: 'integer' },
        { key: 'ayahCountA', label: 'آيات (أ)', type: 'integer' },
        { key: 'ayahCountB', label: 'آيات (ب)', type: 'integer' },
        { key: 'ayahCountDiff', label: 'فرق الآيات', type: 'integer' },
        { key: 'surahCountA', label: 'سور (أ)', type: 'integer' },
        { key: 'surahCountB', label: 'سور (ب)', type: 'integer' },
        { key: 'surahCountDiff', label: 'فرق السور', type: 'integer' },
        { key: 'meccanDiff', label: 'فرق المكي', type: 'integer' },
        { key: 'medinanDiff', label: 'فرق المدني', type: 'integer' },
        { key: 'ratioAtoB', label: 'نسبة (أ / ب)', type: 'number', precision: 4 },
      ],
      rows: diffRows,
      totalAvailableRows: diffRows.length,
    };
  }

  // 4. Different/Variants table: surface form variants across groups (keeps isExcluded flag explicitly)
  const variantRows: ExportRow[] = [];
  report.singleStats.forEach((stat, gIdx) => {
    const groupLabel = getWordGroupLabel(report, gIdx);
    const items = stat.items ?? [];
    if (items.length > 1) {
      items.forEach((item, iIdx) => {
        (item.variants ?? []).forEach((v) => {
          variantRows.push({
            groupNumber: gIdx + 1,
            groupLabel,
            itemNumber: iIdx + 1,
            queryText: v.queryText ?? item.query,
            surfaceClean: v.surfaceClean,
            surfaceVocalizedSample: v.surfaceVocalizedSample,
            count: v.count,
            percentage: v.percentage,
            status: v.isExcluded ? 'مستبعدة' : 'محتسبة',
          });
        });
      });
    } else {
      (stat.variants ?? []).forEach((v) => {
        variantRows.push({
          groupNumber: gIdx + 1,
          groupLabel,
          itemNumber: 1,
          queryText: v.queryText ?? stat.query,
          surfaceClean: v.surfaceClean,
          surfaceVocalizedSample: v.surfaceVocalizedSample,
          count: v.count,
          percentage: v.percentage,
          status: v.isExcluded ? 'مستبعدة' : 'محتسبة',
        });
      });
    }
  });

  const differentTable: ExportSectionTable | undefined =
    variantRows.length > 0
      ? {
          id: 'form_variants',
          title: 'توزيع الصيغ السطحية',
          description: 'كافة الصيغ السطحية المطابقة لكل مجموعة وعنصر مع بيان حالة الاحتساب أو الاستبعاد.',
          columns: [
            { key: 'groupNumber', label: 'رقم المجموعة', type: 'integer', align: 'center' },
            { key: 'groupLabel', label: 'المجموعة', type: 'text', align: 'start' },
            { key: 'itemNumber', label: 'رقم العنصر', type: 'integer', align: 'center' },
            { key: 'queryText', label: 'الاستعلام', type: 'text', align: 'start' },
            { key: 'surfaceClean', label: 'الصيغة المجردة', type: 'text', align: 'start' },
            { key: 'surfaceVocalizedSample', label: 'نموذج بالرسم العثماني', type: 'quran_text', scriptHint },
            { key: 'count', label: 'التكرار', type: 'integer' },
            { key: 'percentage', label: 'النسبة من المجموعة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
            { key: 'status', label: 'الحالة', type: 'text', align: 'center' },
          ],
          rows: variantRows,
          totalAvailableRows: variantRows.length,
        }
      : undefined;

  // 5. Evidences table: full Quranic ayahs (zero truncation, verbatim textUthmani)
  const evidenceRows: ExportRow[] = activeAyahs.map((ay) => {
    const presentGroups = ay.matchedSlots
      ? report.words
          .map((_, idx) => ((ay.matchedSlots?.[idx]?.length ?? 0) > 0 ? getWordGroupLabel(report, idx) : null))
          .filter((v): v is string => v !== null)
      : Object.keys(ay.matchedWords);

    const activeMatchCount = ay.groupUniquePositionsCount
      ? ay.groupUniquePositionsCount.reduce((sum, n) => sum + n, 0)
      : Object.values(ay.matchedWords).reduce((sum, arr) => sum + arr.length, 0);

    const excludedInAyahCount = ay.excludedSlots
      ? ay.excludedSlots.reduce((sum, arr) => sum + (arr?.length ?? 0), 0)
      : ay.excludedWords
      ? Object.values(ay.excludedWords).reduce((sum, arr) => sum + arr.length, 0)
      : 0;

    return {
      surahNumber: ay.surahNumber,
      surahName: ay.surahName,
      revelationType: ay.isMeccan ? 'مكية' : 'مدنية',
      verseNumber: ay.verseNumber,
      juz: ay.juz,
      page: ay.page,
      presentGroups: presentGroups.join(' + '),
      activeMatchCount,
      excludedInAyahCount,
      textUthmani: ay.textUthmani,
    };
  });

  const evidencesTable: ExportSectionTable = {
    id: 'ayah_evidences',
    title: 'شواهد الآيات القرآنية',
    description: 'النص القرآني العثماني حرفياً لجميع الآيات المطابقة في نطاق التصدير دون اقتطاع.',
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
      { key: 'surahName', label: 'السورة', type: 'text', align: 'start' },
      { key: 'revelationType', label: 'النزول', type: 'text', align: 'center' },
      { key: 'verseNumber', label: 'رقم الآية', type: 'integer', align: 'center' },
      { key: 'juz', label: 'الجزء', type: 'integer', align: 'center' },
      { key: 'page', label: 'الصفحة', type: 'integer', align: 'center' },
      { key: 'presentGroups', label: 'المجموعات الحاضرة', type: 'text', align: 'start' },
      { key: 'activeMatchCount', label: 'عدد المواضع المحتسبة', type: 'integer', align: 'center' },
      { key: 'excludedInAyahCount', label: 'مواضع مستبعدة بالآية', type: 'integer', align: 'center' },
      { key: 'textUthmani', label: 'نص الآية الكريمة', type: 'quran_text', scriptHint, align: 'start' },
    ],
    rows: evidenceRows,
    totalAvailableRows: report.matchingAyahs.length,
  };

  // 6. Extra separated homogeneous tables
  const extraTables: ExportSectionTable[] = [];

  // 6a. Sub-items table (when any group has multiple items or item statistics exist)
  const itemRows: ExportRow[] = [];
  report.singleStats.forEach((stat, gIdx) => {
    const groupLabel = getWordGroupLabel(report, gIdx);
    (stat.items ?? []).forEach((item, iIdx) => {
      itemRows.push({
        groupNumber: gIdx + 1,
        groupLabel,
        itemNumber: iIdx + 1,
        itemQuery: item.query,
        kind: item.kind === 'phrase' ? 'عبارة مركبة' : 'لفظ مفرد',
        uniquePositionsCount: item.uniquePositionsCount,
        totalMatches: item.totalMatches,
        ayahCount: item.ayahCount,
        surahCount: item.surahCount,
        meccanCount: item.meccanCount,
        medinanCount: item.medinanCount,
        firstOccurrence: formatOccurrenceRef(item.firstOccurrence),
        lastOccurrence: formatOccurrenceRef(item.lastOccurrence),
      });
    });
  });
  if (itemRows.length > report.singleStats.length || itemRows.some((r) => r.kind === 'عبارة مركبة')) {
    extraTables.push({
      id: 'group_items',
      title: 'تفصيل عناصر المجموعات',
      description: 'إحصاءات كل عنصر أو عبارة فرعية داخل مجموعات المقارنة بصورة مستقلة.',
      columns: [
        { key: 'groupNumber', label: 'رقم المجموعة', type: 'integer', align: 'center' },
        { key: 'groupLabel', label: 'المجموعة', type: 'text', align: 'start' },
        { key: 'itemNumber', label: 'رقم العنصر', type: 'integer', align: 'center' },
        { key: 'itemQuery', label: 'نص العنصر', type: 'text', align: 'start' },
        { key: 'kind', label: 'نوع الاستعلام', type: 'text', align: 'center' },
        { key: 'uniquePositionsCount', label: 'المواضع الفريدة', type: 'integer' },
        { key: 'totalMatches', label: 'إجمالي التطابقات', type: 'integer' },
        { key: 'ayahCount', label: 'عدد الآيات', type: 'integer' },
        { key: 'surahCount', label: 'عدد السور', type: 'integer' },
        { key: 'meccanCount', label: 'الورود المكي', type: 'integer' },
        { key: 'medinanCount', label: 'الورود المدني', type: 'integer' },
        { key: 'firstOccurrence', label: 'أول موضع', type: 'text', align: 'start' },
        { key: 'lastOccurrence', label: 'آخر موضع', type: 'text', align: 'start' },
      ],
      rows: itemRows,
      totalAvailableRows: itemRows.length,
    });
  }

  // 6b. Surah distribution table
  const surahColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
    { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
    { key: 'revelationType', label: 'النزول', type: 'text', align: 'center' },
    { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
    { key: 'totalWords', label: 'إجمالي كلمات السورة', type: 'integer' },
    { key: 'totalMatchedWords', label: 'إجمالي المواضع الفريدة', type: 'integer' },
    { key: 'hasAllWords', label: 'اجتماع الكل', type: 'boolean', align: 'center' },
    ...report.words.map((_, idx) => ({
      key: `slot_${idx}`,
      label: getWordGroupLabel(report, idx),
      type: 'integer' as const,
    })),
  ];
  const surahDistRows: ExportRow[] = activeSurahRows.map((sr) => {
    const row: ExportRow = {
      surahNumber: sr.surahNumber,
      surahName: sr.surahName,
      revelationType: sr.isMeccan ? 'مكية' : 'مدنية',
      totalAyahs: sr.totalAyahs,
      totalWords: sr.totalWords,
      totalMatchedWords: sr.totalMatchedWords,
      hasAllWords: sr.hasAllWords,
    };
    report.words.forEach((w, idx) => {
      row[`slot_${idx}`] = sr.slotCounts?.[idx] ?? sr.counts[w] ?? 0;
    });
    return row;
  });
  extraTables.push({
    id: 'surah_distribution',
    title: 'توزيع التكرار عبر السور',
    description: 'توزيع المواضع المحتسبة لكل مجموعة عبر السور المطابقة في نطاق التصدير.',
    columns: surahColumns,
    rows: surahDistRows,
    totalAvailableRows: report.surahRows.length,
  });

  // 6c. Morphological affix stats table
  if (report.affixStats.length > 0) {
    extraTables.push({
      id: 'affix_stats',
      title: 'السوابق واللواحق الصرفية',
      description: 'تشريح السوابق واللواحق الصرفية لكل مجموعة مقارنة.',
      columns: [
        { key: 'groupNumber', label: 'رقم المجموعة', type: 'integer', align: 'center' },
        { key: 'query', label: 'المجموعة', type: 'text', align: 'start' },
        { key: 'totalTokens', label: 'إجمالي التوكنات', type: 'integer' },
        { key: 'phraseMatchesCount', label: 'مطابقات العبارات', type: 'integer' },
        { key: 'prefixBare', label: 'مجردة', type: 'integer' },
        { key: 'prefixAl', label: 'مع (الـ)', type: 'integer' },
        { key: 'prefixWa', label: 'مع الواو', type: 'integer' },
        { key: 'prefixFa', label: 'مع الفاء', type: 'integer' },
        { key: 'prefixBi', label: 'مع الباء', type: 'integer' },
        { key: 'prefixLi', label: 'مع اللام', type: 'integer' },
        { key: 'prefixKa', label: 'مع الكاف', type: 'integer' },
        { key: 'prefixSa', label: 'مع السين', type: 'integer' },
        { key: 'prefixCompound', label: 'سابقة مركبة', type: 'integer' },
        { key: 'prefixOther', label: 'سوابق أخرى', type: 'integer' },
        { key: 'suffixBare', label: 'دون لاحقة', type: 'integer' },
        { key: 'suffixPronounHa', label: 'ضمير الغيبة', type: 'integer' },
        { key: 'suffixPronounKa', label: 'ضمير الخطاب', type: 'integer' },
        { key: 'suffixPronounYa', label: 'ضمير المتكلم', type: 'integer' },
        { key: 'suffixPluralNun', label: 'جمع النون/الين', type: 'integer' },
        { key: 'suffixTanween', label: 'تنوين', type: 'integer' },
        { key: 'suffixOther', label: 'لواحق أخرى', type: 'integer' },
      ],
      rows: report.affixStats.map((af, idx) => ({
        groupNumber: (af.slotIndex ?? af.groupIndex ?? idx) + 1,
        query: af.query,
        totalTokens: af.totalTokens,
        phraseMatchesCount: af.phraseMatchesCount ?? 0,
        prefixBare: af.prefixes.bare,
        prefixAl: af.prefixes.al,
        prefixWa: af.prefixes.wa,
        prefixFa: af.prefixes.fa,
        prefixBi: af.prefixes.bi,
        prefixLi: af.prefixes.li,
        prefixKa: af.prefixes.ka,
        prefixSa: af.prefixes.sa,
        prefixCompound: af.prefixes.compound,
        prefixOther: af.prefixes.other,
        suffixBare: af.suffixes.bare,
        suffixPronounHa: af.suffixes.pronounHa,
        suffixPronounKa: af.suffixes.pronounKa,
        suffixPronounYa: af.suffixes.pronounYa,
        suffixPluralNun: af.suffixes.pluralNun,
        suffixTanween: af.suffixes.tanween,
        suffixOther: af.suffixes.other,
      })),
      totalAvailableRows: report.affixStats.length,
    });
  }

  // 6d. Separate exclusions table (never merged into active counts or evidences!)
  const exclusionRows: ExportRow[] = [];
  Object.values(input.excludedInstances).forEach((inst) => {
    const slotIdx = inst.slotIndex ?? inst.groupIndex ?? 0;
    exclusionRows.push({
      exclusionType: 'شاهد فردي مستبعد',
      groupNumber: slotIdx + 1,
      groupQuery: inst.queryWord,
      surfaceClean: inst.tokenClean,
      tokenRaw: inst.tokenRaw,
      surahNumber: inst.surahNumber,
      surahName: inst.surahName,
      verseNumber: inst.verseNumber,
      wordIndex: inst.wordIndex + 1,
      rawKey: inst.instanceKey,
    });
  });
  input.excludedVariants.forEach((rawKey) => {
    const groupItemMatch = /^group:(\d+):item:(\d+)::(.*)$/.exec(rawKey);
    const slotMatch = /^slot:(\d+)::(.*)$/.exec(rawKey);
    if (groupItemMatch) {
      const gIdx = Number(groupItemMatch[1]);
      exclusionRows.push({
        exclusionType: 'صيغة عامة مستبعدة',
        groupNumber: gIdx + 1,
        groupQuery: report.words[gIdx] ?? '',
        surfaceClean: groupItemMatch[3],
        tokenRaw: groupItemMatch[3],
        surahNumber: null,
        surahName: 'كافة السور',
        verseNumber: null,
        wordIndex: null,
        rawKey,
      });
    } else if (slotMatch) {
      const gIdx = Number(slotMatch[1]);
      exclusionRows.push({
        exclusionType: 'صيغة عامة مستبعدة',
        groupNumber: gIdx + 1,
        groupQuery: report.words[gIdx] ?? '',
        surfaceClean: slotMatch[2],
        tokenRaw: slotMatch[2],
        surahNumber: null,
        surahName: 'كافة السور',
        verseNumber: null,
        wordIndex: null,
        rawKey,
      });
    } else {
      exclusionRows.push({
        exclusionType: 'صيغة عامة مستبعدة',
        groupNumber: null,
        groupQuery: report.words.join(' ، '),
        surfaceClean: rawKey,
        tokenRaw: rawKey,
        surahNumber: null,
        surahName: 'كافة السور',
        verseNumber: null,
        wordIndex: null,
        rawKey,
      });
    }
  });
  if (exclusionRows.length > 0) {
    extraTables.push({
      id: 'exclusions',
      title: 'سجل الاستبعادات النشطة',
      description: 'الشواهد الفردية والصيغ العامة المستبعدة صراحةً من الحساب الرياضي والشواهد النشطة.',
      columns: [
        { key: 'exclusionType', label: 'نوع الاستبعاد', type: 'text', align: 'center' },
        { key: 'groupNumber', label: 'رقم المجموعة', type: 'integer', align: 'center' },
        { key: 'groupQuery', label: 'المجموعة', type: 'text', align: 'start' },
        { key: 'surfaceClean', label: 'الصيغة المجردة', type: 'text', align: 'start' },
        { key: 'tokenRaw', label: 'اللفظ بالرسم العثماني', type: 'quran_text', scriptHint },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'السورة', type: 'text', align: 'start' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer', align: 'center' },
        { key: 'wordIndex', label: 'ترتيب الكلمة بالآية', type: 'integer', align: 'center' },
        { key: 'rawKey', label: 'المعرّف المرجعي', type: 'text', align: 'start' },
      ],
      rows: exclusionRows,
      totalAvailableRows: exclusionRows.length,
    });
  }

  // Metadata settings & filters
  const settings: Record<string, string | number | boolean | null> = {
    'نمط المطابقة': modeLabel,
    'نطاق السور الأساسي': report.scope === 'all' ? 'كامل المصحف' : report.scope === 'meccan' ? 'مكية فقط' : 'مدنية فقط',
  };
  if (input.searchMode === 'mushaf_rasm' && input.mushafRasmRules) {
    const r = input.mushafRasmRules;
    settings['توحيد الألفات (رسم)'] = r.unifyAlef;
    settings['توحيد كراسي الهمزة (رسم)'] = r.unifyHamzaSeats;
    settings['توحيد الألف المقصورة والألف (رسم)'] = r.unifyAlifMaqsuraWithAlef;
    settings['توحيد التاء المفتوحة والمربوطة (رسم)'] = r.unifyTaaMaftuhaAndMarbuta;
    settings['نطاق مطابقة الرسم'] = MATCH_SCOPE_LABELS_AR[r.matchScope] ?? r.matchScope;
  } else if (input.orthographicRules) {
    const r = input.orthographicRules;
    settings['توحيد الألفات'] = r.unifyAlef;
    settings['توحيد كراسي الهمزة'] = r.unifyHamzaSeats;
    settings['توحيد التاء المربوطة والهاء'] = r.unifyTaaMarbutaAndHaa;
    settings['توحيد الألف المقصورة والياء'] = r.unifyAlifMaqsuraAndYaa;
    settings['تجاهل التشكيل والعلامات'] = r.ignoreDiacriticsAndMarks;
    settings['نطاق المطابقة'] = MATCH_SCOPE_LABELS_AR[r.matchScope] ?? r.matchScope;
  }

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  if (scope === 'filtered') {
    if (input.verseFilterWord && input.verseFilterWord !== 'all') {
      filters['تصفية الشواهد'] =
        input.verseFilterWord === 'shared_only'
          ? 'الآيات المشتركة فقط'
          : input.verseFilterWord.startsWith('slot:')
          ? getWordGroupLabel(report, Number(input.verseFilterWord.slice(5)))
          : input.verseFilterWord;
    }
    if (input.variantFilter) {
      filters['تصفية الصيغة'] = input.variantFilter.surfaceClean;
    }
    if (input.surahTableFilter === 'cooccur_only') {
      filters['تصفية جدول السور'] = 'السور الجامعة لكل المجموعات فقط';
    }
    if (input.surahSearchQuery && input.surahSearchQuery.trim()) {
      filters['بحث السور'] = input.surahSearchQuery.trim();
    }
    if (input.surahSortBy) {
      filters['ترتيب جدول السور'] =
        input.surahSortBy === 'total_count' ? 'حسب إجمالي المواضع' : 'حسب ترتيب المصحف';
    }
  }

  const exclusionsMeta: Array<{ type: string; label: string; detail?: string }> = [];
  const excludedInstanceCount = Object.keys(input.excludedInstances).length;
  if (excludedInstanceCount > 0) {
    exclusionsMeta.push({
      type: 'excluded_instances',
      label: 'شواهد فردية مستبعدة',
      detail: `${excludedInstanceCount} شاهد`,
    });
  }
  if (input.excludedVariants.length > 0) {
    exclusionsMeta.push({
      type: 'excluded_variants',
      label: 'صيغ عامة مستبعدة',
      detail: `${input.excludedVariants.length} صيغة`,
    });
  }

  const notes: string[] = [
    'تم فصل ملخص المجموعات، والعناصر الفرعية، والفروق العددية، والتزامن النصي، وتوزيع الصيغ السطحية، وتوزيع السور، واللواحق، والشواهد، وسجل الاستبعادات في جداول وأوراق مستقلة دون دمج.',
    'النص القرآني محفوظ حرفياً كما ورد في المصحف النشط دون تطبيع أو اقتطاع.',
  ];
  if (excludedInstanceCount > 0 || input.excludedVariants.length > 0) {
    notes.push('المؤشرات الإحصائية والشواهد النشطة تعكس النتائج بعد تطبيق الاستبعادات الموضحة في جدول «سجل الاستبعادات النشطة».');
  }

  const metadata = createExportMetadata({
    labId: 'word-comparator',
    labName: 'مختبر مقارنة الكلمات',
    subView: TAB_LABELS_AR[input.activeTab] ?? input.activeTab,
    reportTitle: `مقارنة الألفاظ: ${report.words.join(' ، ')}`,
    reportSubtitle: `${modeLabel} — ${mushaf.name}`,
    mushaf,
    statisticalStandard,
    query: report.words,
    settings,
    filters: Object.keys(filters).length > 0 ? filters : undefined,
    exclusions: exclusionsMeta.length > 0 ? exclusionsMeta : undefined,
    scope,
    scopeLabel:
      scope === 'filtered'
        ? 'النتائج المطابقة للفلاتر النشطة'
        : 'كامل نتائج المقارنة (قبل فلاتر العرض)',
    exportedCount: activeAyahs.length > 0 ? activeAyahs.length : activeSurahRows.length,
    totalAvailableCount: activeAyahs.length > 0 ? report.matchingAyahs.length : report.surahRows.length,
    notes,
  });

  return {
    kind: 'comparison',
    metadata,
    comparisonCriterion: `مقارنة الألفاظ القرآنية بنمط ${modeLabel}`,
    parties,
    summaryTable,
    sharedTable,
    differentTable,
    diffsTable,
    evidencesTable,
    extraTables,
  };
}

// ============================================================================
// 2. SurahGoldenRatioScatterPlot Adapter
// ============================================================================

export interface ScatterExportPoint {
  surah: SurahData;
  surahNumber: number;
  surahName: string;
  englishName: string;
  isMeccan: boolean;
  revelationType: 'Meccan' | 'Medinan';
  revelationOrder: number;
  xRaw: number;
  yRaw: number;
}

export interface ScatterPlotExportInput {
  points: ScatterExportPoint[];
  totalAvailableCount: number;
  scope: ExportScope;
  xDef: ScatterMetricDefinition;
  yDef: ScatterMetricDefinition;
  globalMeanWords: number;
  globalMedianWords: number;
  useAnalyticalUnits: boolean;
  dynamicRefCtx: DynamicScatterReferenceContext;
  pearsonR: number | null;
  spearmanRho: number | null;
  regression: LinearRegressionResult | null;
  correlationStrengthAr: string;
  correlationDirectionAr: string;
  showReferenceLines: boolean;
  showRegressionLine: boolean;
  enableJitter: boolean;
  zoomLevel: number;
  zoomFocus: 'center' | 'selected' | 'cluster';
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  revelationFilter: 'all' | 'Meccan' | 'Medinan';
  presetFilter: 'all' | 'towal' | 'hawameem' | 'mufassal' | 'phi-tier' | 'phi-inv-tier';
  searchQuery?: string;
  mushaf?: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
}

const PRESET_FILTER_LABELS_AR: Record<string, string> = {
  all: 'كافة مجموعات السور',
  towal: 'السبع الطوال',
  hawameem: 'الحواميم السبع',
  mufassal: 'المفصل (ق - الناس)',
  'phi-tier': 'نطاق φ (≈ 1.618×)',
  'phi-inv-tier': 'نطاق 1/φ (≈ 0.618×)',
};

export function buildScatterPlotExportPayload(
  input: ScatterPlotExportInput
): AnalyticsExportPayload {
  const { xDef, yDef, points, regression, globalMeanWords, globalMedianWords, useAnalyticalUnits } = input;

  const xValues = points.map((p) => p.xRaw);
  const yValues = points.map((p) => p.yRaw);
  const xStats: SummaryStats | null = calculateSummaryStats(xValues);
  const yStats: SummaryStats | null = calculateSummaryStats(yValues);

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    {
      key: 'sampleSize',
      label: 'عدد السور في العينة',
      value: points.length,
      type: 'integer',
      unit: 'سورة',
      description: `من إجمالي ${input.totalAvailableCount} سورة`,
    },
    {
      key: 'globalMeanWords',
      label: useAnalyticalUnits ? 'متوسط الوحدات التحليلية للسورة' : 'متوسط كلمات السورة العام',
      value: Number(globalMeanWords.toFixed(3)),
      type: 'number',
      unit: useAnalyticalUnits ? 'وحدة' : 'كلمة',
    },
    {
      key: 'globalMedianWords',
      label: useAnalyticalUnits ? 'وسيط الوحدات التحليلية للسورة' : 'وسيط كلمات السورة العام',
      value: Number(globalMedianWords.toFixed(3)),
      type: 'number',
      unit: useAnalyticalUnits ? 'وحدة' : 'كلمة',
    },
    {
      key: 'pearsonR',
      label: 'معامل ارتباط بيرسون (r)',
      value: input.pearsonR,
      type: 'number',
      description: `${input.correlationStrengthAr} • ${input.correlationDirectionAr}`,
    },
    {
      key: 'spearmanRho',
      label: 'معامل ارتباط سبيرمان (ρ)',
      value: input.spearmanRho,
      type: 'number',
    },
    {
      key: 'rSquared',
      label: 'معامل التحديد (R²)',
      value: regression ? regression.rSquared : null,
      type: 'number',
    },
    {
      key: 'slope',
      label: 'ميل خط الانحدار (Slope)',
      value: regression ? regression.slope : null,
      type: 'number',
    },
    {
      key: 'intercept',
      label: 'الجزء المقطوع (Intercept)',
      value: regression ? regression.intercept : null,
      type: 'number',
    },
  ];

  // Collect reference lines unconditionally for accuracy; annotate visual toggle state honestly
  const xRefs = xDef.getReferenceLines
    ? xDef.getReferenceLines(globalMeanWords, globalMedianWords, input.dynamicRefCtx)
    : [];
  const yRefs = yDef.getReferenceLines
    ? yDef.getReferenceLines(globalMeanWords, globalMedianWords, input.dynamicRefCtx)
    : [];

  const visibilitySuffix = input.showReferenceLines ? '' : ' (مخفي بصرياً في الرسم حالياً)';
  const referenceLines: AnalyticsReferenceLine[] = [
    ...xRefs.map((ref) => ({
      label: ref.label,
      value: ref.value,
      axis: 'x' as const,
      description: `${ref.description}${visibilitySuffix}`,
    })),
    ...yRefs.map((ref) => ({
      label: ref.label,
      value: ref.value,
      axis: 'y' as const,
      description: `${ref.description}${visibilitySuffix}`,
    })),
  ];

  const equations: Array<{ label: string; expression: string; description?: string }> = [
    { label: `المحور الأفقي (X): ${xDef.nameAr}`, expression: xDef.mathDefinition, description: xDef.description },
    { label: `المحور الرأسي (Y): ${yDef.nameAr}`, expression: yDef.mathDefinition, description: yDef.description },
    {
      label: 'الثوابت الذهبية المرجعية',
      expression: `φ = ${PHI.toFixed(6)}, 1/φ = ${PHI_INV.toFixed(6)}, φ² = ${(PHI * PHI).toFixed(6)}, 1/φ² = ${(PHI_INV * PHI_INV).toFixed(6)}`,
      description: 'النسب الهندسية المستخدمة في خطوط المرجع ومستويات التناسب',
    },
  ];
  if (regression) {
    equations.push({
      label: 'معادلة الانحدار الخطي (OLS)',
      expression: `${regression.equation} (R² = ${regression.rSquared})`,
      description: input.showRegressionLine
        ? 'خط الانحدار ظاهر على الرسم البياني'
        : 'خط الانحدار محسوب لكنه مخفي بصرياً على الرسم حالياً',
    });
  }

  const wordUnitLabel = useAnalyticalUnits ? 'الوحدات التحليلية' : 'عدد الكلمات';
  const pointRows: ExportRow[] = points.map((pt) => {
    const words = useAnalyticalUnits
      ? (pt.surah.totalAnalyticalUnits ?? pt.surah.totalWords)
      : pt.surah.totalWords;
    const revOrder = CANONICAL_REVELATION_ORDER[pt.surahNumber] || pt.revelationOrder || pt.surahNumber;
    const ratioToMean = globalMeanWords > 0 ? Number((words / globalMeanWords).toFixed(4)) : null;
    const ratioToMedian = globalMedianWords > 0 ? Number((words / globalMedianWords).toFixed(4)) : null;
    const predictedY = regression ? Number(regression.predict(pt.xRaw).toFixed(4)) : null;
    const residualY = regression ? Number((pt.yRaw - regression.predict(pt.xRaw)).toFixed(4)) : null;
    const goldenCutAyah = Math.max(1, Math.min(pt.surah.totalAyahs, Math.round(pt.surah.totalAyahs * PHI_INV)));
    const insideZoomWindow =
      pt.xRaw >= input.xMin && pt.xRaw <= input.xMax && pt.yRaw >= input.yMin && pt.yRaw <= input.yMax;

    // Also confirm exact axis calculation matches scatter engine
    const xVal = Number.isFinite(pt.xRaw)
      ? pt.xRaw
      : getSurahMetricValue(pt.surah, xDef.id, { meanWords: globalMeanWords, medianWords: globalMedianWords, useAnalyticalUnits });
    const yVal = Number.isFinite(pt.yRaw)
      ? pt.yRaw
      : getSurahMetricValue(pt.surah, yDef.id, { meanWords: globalMeanWords, medianWords: globalMedianWords, useAnalyticalUnits });

    return {
      surahNumber: pt.surahNumber,
      surahName: pt.surahName,
      englishName: pt.englishName,
      revelationType: pt.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
      revelationOrder: revOrder,
      totalAyahs: pt.surah.totalAyahs,
      totalWords: words,
      totalChars: pt.surah.totalChars,
      xValue: xVal,
      yValue: yVal,
      ratioToMean,
      ratioToMedian,
      predictedY,
      residualY,
      goldenCutAyah,
      insideZoomWindow,
    };
  });

  const axisSummaryRows: ExportRow[] = [];
  if (xStats) {
    axisSummaryRows.push({
      axis: 'X',
      metricId: xDef.id,
      metricName: xDef.nameAr,
      symbol: xDef.symbol,
      unit: xDef.unit,
      n: xStats.n,
      mean: xStats.mean,
      median: xStats.median,
      min: xStats.min,
      max: xStats.max,
      stdDev: xStats.stdDev,
    });
  }
  if (yStats) {
    axisSummaryRows.push({
      axis: 'Y',
      metricId: yDef.id,
      metricName: yDef.nameAr,
      symbol: yDef.symbol,
      unit: yDef.unit,
      n: yStats.n,
      mean: yStats.mean,
      median: yStats.median,
      min: yStats.min,
      max: yStats.max,
      stdDev: yStats.stdDev,
    });
  }

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'scatter_points',
      title: 'بيانات نقاط المخطط المبعثر',
      description: 'جميع القيم العددية الأصلية المستخدمة في الرسم المبعثر ونسب التقارب وبواقي الانحدار لكل سورة.',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
        { key: 'englishName', label: 'الاسم الإنجليزي', type: 'text', align: 'start' },
        { key: 'revelationType', label: 'النزول', type: 'text', align: 'center' },
        { key: 'revelationOrder', label: 'ترتيب النزول', type: 'integer', align: 'center' },
        { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
        { key: 'totalWords', label: wordUnitLabel, type: 'integer' },
        { key: 'totalChars', label: 'عدد الحروف', type: 'integer' },
        { key: 'xValue', label: `قيمة X (${xDef.nameAr})`, type: 'number', unit: xDef.unit, precision: xDef.precision },
        { key: 'yValue', label: `قيمة Y (${yDef.nameAr})`, type: 'number', unit: yDef.unit, precision: yDef.precision },
        { key: 'ratioToMean', label: 'النسبة إلى المتوسط', type: 'number', precision: 4 },
        { key: 'ratioToMedian', label: 'النسبة إلى الوسيط', type: 'number', precision: 4 },
        { key: 'predictedY', label: 'القيمة المتوقعة (OLS)', type: 'number', precision: 4 },
        { key: 'residualY', label: 'انحراف الانحدار', type: 'number', precision: 4 },
        { key: 'goldenCutAyah', label: 'آية القطع الذهبي', type: 'integer', align: 'center' },
        { key: 'insideZoomWindow', label: 'ضمن نافذة التكبير', type: 'boolean', align: 'center' },
      ],
      rows: pointRows,
      totalAvailableRows: input.totalAvailableCount,
    },
  ];

  if (axisSummaryRows.length > 0) {
    seriesTables.push({
      id: 'axis_summary',
      title: 'ملخص إحصاءات المحورين',
      description: 'الإحصاءات الوصفية الأساسية لقيم المحورين الأفقي والرأسي في العينة المصدرة.',
      columns: [
        { key: 'axis', label: 'المحور', type: 'text', align: 'center' },
        { key: 'metricId', label: 'معرّف المتغير', type: 'text', align: 'start' },
        { key: 'metricName', label: 'اسم المتغير', type: 'text', align: 'start' },
        { key: 'symbol', label: 'الرمز', type: 'text', align: 'center' },
        { key: 'unit', label: 'الوحدة', type: 'text', align: 'center' },
        { key: 'n', label: 'العدد (n)', type: 'integer' },
        { key: 'mean', label: 'المتوسط', type: 'number', precision: 3 },
        { key: 'median', label: 'الوسيط', type: 'number', precision: 3 },
        { key: 'min', label: 'الأدنى', type: 'number', precision: 3 },
        { key: 'max', label: 'الأقصى', type: 'number', precision: 3 },
        { key: 'stdDev', label: 'الانحراف المعياري', type: 'number', precision: 3 },
      ],
      rows: axisSummaryRows,
      totalAvailableRows: axisSummaryRows.length,
    });
  }

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  if (input.revelationFilter !== 'all') {
    filters['نوع النزول'] = input.revelationFilter === 'Meccan' ? 'مكية فقط' : 'مدنية فقط';
  }
  if (input.presetFilter !== 'all') {
    filters['مجموعة السور'] = PRESET_FILTER_LABELS_AR[input.presetFilter] ?? input.presetFilter;
  }
  if (input.searchQuery && input.searchQuery.trim()) {
    filters['البحث'] = input.searchQuery.trim();
  }

  const metadata = createExportMetadata({
    labId: 'surah-scatter-plot',
    labName: 'مختبر المخطط المبعثر والاستكشاف الكمي',
    reportTitle: `علاقة ${xDef.nameAr} مقابل ${yDef.nameAr}`,
    reportSubtitle: `تحليل كمي وانحدار خطي للسور القرآنية (${points.length} سورة)`,
    mushaf: input.mushaf,
    statisticalStandard: input.statisticalStandard,
    settings: {
      'المحور الأفقي (X)': `${xDef.nameAr} (${xDef.symbol})`,
      'المحور الرأسي (Y)': `${yDef.nameAr} (${yDef.symbol})`,
      'وحدة عد الكلمات': useAnalyticalUnits ? 'الوحدات التحليلية' : 'كلمات المصحف',
      'إظهار خطوط المرجع بصرياً': input.showReferenceLines,
      'إظهار خط الانحدار بصرياً': input.showRegressionLine,
      'فض التراكب البصري': input.enableJitter,
      'مستوى التكبير': `${input.zoomLevel}×`,
      'بؤرة التكبير': input.zoomFocus === 'selected' ? 'السورة المحددة' : input.zoomFocus === 'cluster' ? 'التجمع الكثيف' : 'المركز',
      'حدود X المعروضة': `${Number(input.xMin.toFixed(2))} .. ${Number(input.xMax.toFixed(2))}`,
      'حدود Y المعروضة': `${Number(input.yMin.toFixed(2))} .. ${Number(input.yMax.toFixed(2))}`,
    },
    filters: Object.keys(filters).length > 0 ? filters : undefined,
    scope: input.scope,
    scopeLabel: input.scope === 'filtered' ? 'السور المطابقة للتصفية النشطة' : 'جميع سور المصحف',
    exportedCount: points.length,
    totalAvailableCount: input.totalAvailableCount,
    notes: [
      'يشمل التصدير جميع السور المطابقة للتصفية حتى إن كانت خارج نافذة التكبير الحالية، ويُبيّن ذلك عمود «ضمن نافذة التكبير».',
      'القيم العددية محفوظة كأرقام حقيقية قابلة للفرز وإعادة التحليل الإحصائي.',
    ],
  });

  return {
    kind: 'analytics',
    metadata,
    summaryMetrics,
    seriesTables,
    equations,
    referenceLines: referenceLines.length > 0 ? referenceLines : undefined,
  };
}

// ============================================================================
// 3. HawameemLab Adapter
// ============================================================================

export interface HawameemExportInput {
  report: HawameemAggregateReport;
  letterStats: LetterStatsData;
  activeLetters: string[];
  activeSubTab: 'heatmap' | 'charts' | 'matrix' | 'openings';
  useAnalyticalWords: boolean;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
}

const HAWAMEEM_TAB_LABELS_AR: Record<string, string> = {
  heatmap: 'الخريطة الحرارية للحروف',
  charts: 'الرسوم والمؤشرات البيانية',
  matrix: 'المصفوفة الإحصائية الشاملة',
  openings: 'فواتح التنزيل والتشابه',
};

export function buildHawameemExportPayload(
  input: HawameemExportInput
): AnalyticsExportPayload {
  const { report, mushaf, statisticalStandard, useAnalyticalWords } = input;
  const scriptHint: ExportScriptHint = mushaf.id === 'madani' ? 'warsh' : 'hafs';
  const activeLetters = input.activeLetters.length > 0 ? input.activeLetters : ARABIC_LETTERS;

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'surahCount', label: 'عدد سور الحواميم', value: report.surahs.length, type: 'integer', unit: 'سورة' },
    { key: 'totalVerses', label: 'مجموع الآيات', value: report.totalHawameemVerses, type: 'integer', unit: 'آية' },
    {
      key: 'totalWords',
      label: useAnalyticalWords ? 'مجموع الوحدات التحليلية' : 'مجموع الكلمات',
      value: report.totalHawameemWords,
      type: 'integer',
      unit: useAnalyticalWords ? 'وحدة' : 'كلمة',
    },
    { key: 'totalLetters', label: 'مجموع الحروف', value: report.totalHawameemLetters, type: 'integer', unit: 'حرف' },
    { key: 'totalHa', label: 'مجموع حرف (ح)', value: report.totalHawameemHa, type: 'integer', unit: 'حرف' },
    { key: 'avgHaPct', label: 'نسبة حرف (ح) بالحواميم', value: report.avgHawameemHaPct, type: 'percent', unit: '%' },
    { key: 'globalHaPct', label: 'نسبة حرف (ح) بالمصحف', value: report.quranGlobalHaPct, type: 'percent', unit: '%' },
    { key: 'totalMeem', label: 'مجموع حرف (م)', value: report.totalHawameemMeem, type: 'integer', unit: 'حرف' },
    { key: 'avgMeemPct', label: 'نسبة حرف (م) بالحواميم', value: report.avgHawameemMeemPct, type: 'percent', unit: '%' },
    { key: 'globalMeemPct', label: 'نسبة حرف (م) بالمصحف', value: report.quranGlobalMeemPct, type: 'percent', unit: '%' },
    { key: 'totalHaPlusMeem', label: 'مجموع (ح + م)', value: report.totalHawameemHaPlusMeem, type: 'integer', unit: 'حرف' },
    { key: 'avgHaPlusMeemPct', label: 'نسبة (ح + م) بالحواميم', value: report.avgHawameemHaPlusMeemPct, type: 'percent', unit: '%' },
    { key: 'globalHaPlusMeemPct', label: 'نسبة (ح + م) بالمصحف', value: report.quranGlobalHaPlusMeemPct, type: 'percent', unit: '%' },
  ];

  const referenceLines: AnalyticsReferenceLine[] = [
    {
      label: 'المتوسط العام لحرف (ح) في المصحف',
      value: report.quranGlobalHaPct,
      axis: 'y',
      description: 'النسبة المرجعية لحرف الحاء على مستوى كامل المصحف النشط (%)',
    },
    {
      label: 'المتوسط العام لحرف (م) في المصحف',
      value: report.quranGlobalMeemPct,
      axis: 'y',
      description: 'النسبة المرجعية لحرف الميم على مستوى كامل المصحف النشط (%)',
    },
    {
      label: 'المتوسط العام لـ (ح + م) في المصحف',
      value: report.quranGlobalHaPlusMeemPct,
      axis: 'y',
      description: 'النسبة المرجعية المجمّعة للحاء والميم على مستوى كامل المصحف النشط (%)',
    },
  ];

  // Table 1: Overview matrix (all 12+ statistical dimensions per surah)
  const overviewRows: ExportRow[] = report.surahs.map((surah) => {
    const meta = HAWAMEEM_METADATA[surah.number];
    const lStat = report.hawameemLettersStats.find((s) => s.surahNumber === surah.number);
    const topRhyme = surah.ayahs?.verseEndings?.[0];
    return {
      surahNumber: surah.number,
      surahName: surah.name,
      historicalNames: meta ? meta.historicalNames.join(' ، ') : '',
      revelationOrder: meta?.revelationOrder ?? surah.revelationOrder ?? null,
      juz: meta ? meta.juz.join('، ') : '',
      totalAyahs: surah.totalAyahs,
      totalWords: surah.totalWords,
      totalChars: surah.totalChars,
      vocabularyDiversity: Number(surah.vocabularyDiversity.toFixed(2)),
      avgAyahLengthWords: Number(surah.avgAyahLengthWords.toFixed(2)),
      haCount: lStat?.haCount ?? 0,
      haPercentage: lStat?.haPercentage ?? 0,
      meemCount: lStat?.meemCount ?? 0,
      meemPercentage: lStat?.meemPercentage ?? 0,
      haPlusMeemCount: lStat?.haPlusMeemCount ?? 0,
      haPlusMeemPercentage: lStat?.haPlusMeemPercentage ?? 0,
      dominantRhyme: topRhyme?.pattern ?? '',
      dominantRhymeCount: topRhyme?.count ?? null,
      dominantRhymePct: topRhyme?.percentage ?? null,
    };
  });

  // Table 2: Letter counts matrix
  const letterCountColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
    { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
    { key: 'totalLetters', label: 'إجمالي الحروف', type: 'integer' },
    ...activeLetters.map((ch) => ({ key: `cnt_${ch}`, label: ch, type: 'integer' as const })),
  ];
  const letterCountRows: ExportRow[] = report.surahs.map((surah) => {
    const lStat = report.hawameemLettersStats.find((s) => s.surahNumber === surah.number);
    const row: ExportRow = {
      surahNumber: surah.number,
      surahName: surah.name,
      totalLetters: lStat?.totalLetters ?? surah.totalChars,
    };
    activeLetters.forEach((ch) => {
      row[`cnt_${ch}`] = lStat?.letterCounts[ch] ?? 0;
    });
    return row;
  });

  // Table 3: Letter percentages matrix
  const letterPctColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
    { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
    ...activeLetters.map((ch) => ({
      key: `pct_${ch}`,
      label: ch,
      type: 'percent' as const,
      percentScale: '0-100' as const,
      precision: 2,
    })),
  ];
  const letterPctRows: ExportRow[] = report.surahs.map((surah) => {
    const lStat = report.hawameemLettersStats.find((s) => s.surahNumber === surah.number);
    const row: ExportRow = {
      surahNumber: surah.number,
      surahName: surah.name,
    };
    activeLetters.forEach((ch) => {
      row[`pct_${ch}`] = lStat?.letterPercentages[ch] ?? 0;
    });
    return row;
  });

  // Table 4: Letter deviations from Quran average
  const letterDevColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
    { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
    ...activeLetters.map((ch) => ({
      key: `dev_${ch}`,
      label: ch,
      type: 'number' as const,
      precision: 3,
    })),
  ];
  const letterDevRows: ExportRow[] = report.surahs.map((surah) => {
    const lStat = report.hawameemLettersStats.find((s) => s.surahNumber === surah.number);
    const row: ExportRow = {
      surahNumber: surah.number,
      surahName: surah.name,
    };
    activeLetters.forEach((ch) => {
      row[`dev_${ch}`] = lStat?.letterDeviations[ch] ?? 0;
    });
    return row;
  });

  // Table 5: 7x7 Cosine Similarity Matrix
  const simColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
    { key: 'surahName', label: 'السورة', type: 'text', align: 'start' },
    ...report.surahs.map((s) => ({
      key: `s_${s.number}`,
      label: s.name,
      type: 'percent' as const,
      percentScale: '0-100' as const,
      precision: 2,
    })),
  ];
  const simRows: ExportRow[] = report.surahs.map((sA) => {
    const row: ExportRow = { surahNumber: sA.number, surahName: sA.name };
    report.surahs.forEach((sB) => {
      const match = report.similarityMatrix7x7.find((m) => m.surahA === sA.number && m.surahB === sB.number);
      row[`s_${sB.number}`] = match ? match.similarity : 0;
    });
    return row;
  });

  // Table 6: Rhyme distribution
  const totalRhymeVerses = Object.values(report.rhymeDistribution).reduce((sum, c) => sum + c, 0);
  const rhymeRows: ExportRow[] = Object.entries(report.rhymeDistribution)
    .sort((a, b) => b[1] - a[1])
    .map(([pattern, count]) => ({
      pattern,
      count,
      sharePct: totalRhymeVerses > 0 ? Number(((count / totalRhymeVerses) * 100).toFixed(2)) : 0,
    }));

  // Table 7: Verbatim Openings & Tanzil Verses
  const openingsRows: ExportRow[] = report.surahs.map((surah) => {
    const meta = HAWAMEEM_METADATA[surah.number];
    return {
      surahNumber: surah.number,
      surahName: meta?.name ?? surah.name,
      openingUthmani: meta?.openingUthmani ?? '',
      followingVerseUthmani: meta?.followingVerseUthmani ?? '',
      divineAttributesInOpening: meta?.divineAttributesInOpening ?? '',
      thematicSummary: meta?.thematicSummary ?? '',
      centralVerseTopic: meta?.centralVerseTopic ?? '',
    };
  });

  // Table 8: Classical traditions
  const traditionRows: ExportRow[] = HAWAMEEM_TRADITIONS.map((t, idx) => ({
    order: idx + 1,
    quote: t.quote,
    source: t.source,
  }));

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'hawameem_overview',
      title: 'إحصاءات الحواميم السبع',
      description: 'الأبعاد الإحصائية الرئيسية لسور الحواميم السبع (40 — 46) مع تكرار الحاء والميم والقافية الغالبة.',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
        { key: 'historicalNames', label: 'أسماء مأثورة', type: 'text', align: 'start' },
        { key: 'revelationOrder', label: 'ترتيب النزول', type: 'integer', align: 'center' },
        { key: 'juz', label: 'الجزء', type: 'text', align: 'center' },
        { key: 'totalAyahs', label: 'الآيات', type: 'integer' },
        { key: 'totalWords', label: useAnalyticalWords ? 'الوحدات التحليلية' : 'الكلمات', type: 'integer' },
        { key: 'totalChars', label: 'الحروف', type: 'integer' },
        { key: 'vocabularyDiversity', label: 'التنوع المعجمي (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'avgAyahLengthWords', label: 'متوسط طول الآية', type: 'number', precision: 2 },
        { key: 'haCount', label: 'تكرار (ح)', type: 'integer' },
        { key: 'haPercentage', label: 'نسبة (ح) (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'meemCount', label: 'تكرار (م)', type: 'integer' },
        { key: 'meemPercentage', label: 'نسبة (م) (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'haPlusMeemCount', label: 'مجموع (ح+م)', type: 'integer' },
        { key: 'haPlusMeemPercentage', label: 'نسبة (ح+م) (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'dominantRhyme', label: 'القافية الغالبة', type: 'text', align: 'center' },
        { key: 'dominantRhymeCount', label: 'تكرار القافية', type: 'integer' },
        { key: 'dominantRhymePct', label: 'نسبة القافية (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: overviewRows,
      totalAvailableRows: overviewRows.length,
    },
    {
      id: 'hawameem_letter_counts',
      title: 'تكرارات الحروف في الحواميم',
      description: 'عدد مرات ورود كل حرف/فئة وفق المعيار الإحصائي النشط في كل سورة من الحواميم.',
      columns: letterCountColumns,
      rows: letterCountRows,
      totalAvailableRows: letterCountRows.length,
    },
    {
      id: 'hawameem_letter_percentages',
      title: 'نسب الحروف في الحواميم',
      description: 'النسبة المئوية لكل حرف/فئة من إجمالي حروف السورة.',
      columns: letterPctColumns,
      rows: letterPctRows,
      totalAvailableRows: letterPctRows.length,
    },
    {
      id: 'hawameem_letter_deviations',
      title: 'انحراف الحروف عن المتوسط',
      description: 'الفارق بين نسبة الحرف في السورة ونسبته العامة في عموم المصحف النشط (نقطة مئوية).',
      columns: letterDevColumns,
      rows: letterDevRows,
      totalAvailableRows: letterDevRows.length,
    },
    {
      id: 'hawameem_similarity_7x7',
      title: 'مصفوفة التشابه (7×7)',
      description: 'تشابه جيب التمام (Cosine Similarity) بين السور السبع بناءً على متجهات النسب الحرفية النشطة.',
      columns: simColumns,
      rows: simRows,
      totalAvailableRows: simRows.length,
    },
  ];

  if (rhymeRows.length > 0) {
    seriesTables.push({
      id: 'hawameem_rhyme_distribution',
      title: 'توزيع الفواصل والقوافي',
      description: 'توزيع أنماط فواصل الآيات في مجموع سور الحواميم السبع.',
      columns: [
        { key: 'pattern', label: 'نمط الفاصلة', type: 'text', align: 'center' },
        { key: 'count', label: 'التكرار', type: 'integer' },
        { key: 'sharePct', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: rhymeRows,
      totalAvailableRows: rhymeRows.length,
    });
  }

  seriesTables.push(
    {
      id: 'hawameem_openings',
      title: 'فواتح الحواميم والنصوص',
      description: 'النصوص القرآنية الافتتاحية حرفياً والصفات الإلهية والمحاور الموضوعية للسور السبع.',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'السورة', type: 'text', align: 'start' },
        { key: 'openingUthmani', label: 'الفاتحة', type: 'quran_text', scriptHint, align: 'center' },
        { key: 'followingVerseUthmani', label: 'الآيات التالية', type: 'quran_text', scriptHint, align: 'start' },
        { key: 'divineAttributesInOpening', label: 'الصفات الإلهية في الفاتحة', type: 'text', align: 'start' },
        { key: 'thematicSummary', label: 'الملخص الموضوعي', type: 'text', align: 'start' },
        { key: 'centralVerseTopic', label: 'المحور المركزي', type: 'text', align: 'start' },
      ],
      rows: openingsRows,
      totalAvailableRows: openingsRows.length,
    },
    {
      id: 'hawameem_traditions',
      title: 'الآثار المأثورة عن الحواميم',
      description: 'الأقوال والآثار المعروضة في تبويب فواتح الحواميم مع مصادرها.',
      columns: [
        { key: 'order', label: 'م', type: 'integer', align: 'center' },
        { key: 'quote', label: 'الأثر / القول', type: 'text', align: 'start' },
        { key: 'source', label: 'المصدر', type: 'text', align: 'start' },
      ],
      rows: traditionRows,
      totalAvailableRows: traditionRows.length,
    }
  );

  const metadata = createExportMetadata({
    labId: 'hawameem-lab',
    labName: 'مختبر مقارنة سور الحواميم السبع',
    subView: HAWAMEEM_TAB_LABELS_AR[input.activeSubTab] ?? input.activeSubTab,
    reportTitle: 'التقرير الإحصائي والتحليلي لسور الحواميم (40 — 46)',
    reportSubtitle: `${mushaf.name} — ${statisticalStandard.name}`,
    mushaf,
    statisticalStandard,
    settings: {
      'وحدة عد الكلمات': useAnalyticalWords ? 'الوحدات التحليلية' : 'كلمات المصحف',
      'عدد الفئات الحرفية النشطة': activeLetters.length,
      'نطاق السور': '40 — 46 (7 سور مكية)',
    },
    scope: 'all',
    scopeLabel: 'كامل بيانات سور الحواميم السبع',
    exportedCount: report.surahs.length,
    totalAvailableCount: report.surahs.length,
    notes: [
      'يشتمل هذا التقرير على جداول مستقلة للإحصاءات الإجمالية، وتكرارات ونسب وانحرافات الحروف، ومصفوفة التشابه (7×7)، وتوزيع القوافي، وفواتح السور بنصها القرآني، والآثار المأثورة.',
      'تم استبدال الطباعة التقليدية للمتصفح بنظام الطباعة الموحد RTL بخطوط المصحف المحلية دون اقتطاع.',
    ],
  });

  return {
    kind: 'analytics',
    metadata,
    summaryMetrics,
    seriesTables,
    referenceLines,
  };
}
