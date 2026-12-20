/**
 * phase10Adapters.ts
 * Pure, DOM-free ExportPayload builders for Phase 10 migrated labs:
 * 1. PrimePositionsLab (surahs, verses, words, letters, distribution, relations, hypotheses)
 *    - Strictly separates independent results from circular / tautological / invalid results.
 *    - Preserves filters, draft vs committed configs, saved hypotheses, and exclusions.
 * 2. Dashboard (macro indicators, Meccan/Medinan stats, frequent letters, extremes, verse-length histogram)
 * 3. SurahExplorer (all 114 surahs or filtered+sorted surahs, Sahaba clusters, verbatim ayah extremes)
 */

import type {
  GlobalLetterStat,
  LetterStatsData,
  MacroStatsData,
  QuranSurahCorpus,
  SurahData,
} from '../types';
import type { QuranicPositionIndex } from '../utils/quranicPositionIndex';
import type {
  BaselineComparisonResult,
  HierarchicalRepetitionAssessment,
  HypothesisCaseRecord,
  HypothesisDefinition,
  HypothesisEvaluationResult,
  PrimeCoordinateMode,
  PrimeDistributionSummary,
  PrimeElementKind,
  PrimeLetterItem,
  PrimeScope,
  PrimeSurahItem,
  PrimeVerseItem,
  PrimeWordItem,
  RelationCaseItem,
  RelationEvaluationResult,
  RelationQueryConfig,
  SavedHypothesisEntry,
  SmallSampleSensitivityAssessment,
  SurahDistributionRow,
} from '../utils/primePositionsEngine';
import type { StatisticalStandardProfile } from '../types/statisticalStandards';
import {
  analyzeTextWithStandard,
  getWordTokenizationLabel,
  isAnalyticalSplitActive,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnits,
} from '../utils/statisticalStandardsEngine';
import { SAHABA_CLUSTERS, getSurahClusterDisplayInfo } from '../data/sahabaClusters';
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
export const MAX_PRIME_BUCKET_EXPORT_ROWS = 50000;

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

function getScriptHint(mushaf: ExportMushafMeta): 'hafs' | 'warsh' {
  return mushaf.riwayah === 'warsh' || mushaf.id === 'madani' ? 'warsh' : 'hafs';
}

function elementKindLabel(kind: PrimeElementKind): string {
  switch (kind) {
    case 'surah':
      return 'السور';
    case 'verse':
      return 'الآيات';
    case 'word':
      return 'الكلمات';
    case 'letter':
      return 'الوحدات الحرفية';
  }
}

function scopeLabelArabic(scope: PrimeScope, surahName?: string): string {
  if (scope !== 'surah') return 'القرآن كاملاً';
  if (!surahName) return 'سورة محددة';
  const formatted = formatSurahName(surahName).trim();
  return formatted.startsWith('سورة') ? formatted : `سورة ${formatted}`;
}

function coordinateModeLabel(mode: PrimeCoordinateMode): string {
  return mode === 'local' ? 'محلي (داخل السورة)' : 'عام (في المصحف)';
}

function integrityClassificationLabel(
  status: 'independent' | 'prefilter_circular' | 'tautological' | 'invalid_input'
): string {
  switch (status) {
    case 'independent':
      return 'مستقلة منطقياً';
    case 'prefilter_circular':
      return 'غير مستقلة — دائرية (مرتبطة بالتصفية المسبقة)';
    case 'tautological':
      return 'غير مستقلة — تحصيلية / مستحيلة رياضياً';
    case 'invalid_input':
      return 'مدخلات غير صالحة';
  }
}

function baselineStatusLabel(status: BaselineComparisonResult['status']): string {
  switch (status) {
    case 'comparable':
      return 'مقارنة متاحة (وصفية)';
    case 'insufficient_prime_elements':
      return 'عناصر أولية غير كافية';
    case 'insufficient_non_prime_elements':
      return 'عناصر غير أولية غير كافية';
    case 'insufficient_both_elements':
      return 'عناصر المجموعتين غير كافية';
    case 'invalid_definition':
      return 'تعريف غير صالح — المقارنة محجوبة';
    case 'circular_definition':
      return 'تعريف دائري — المقارنة محجوبة';
    case 'tautological_definition':
      return 'تعريف تحصيلي — المقارنة محجوبة';
  }
}

function buildBaselineComparisonTable(
  id: string,
  title: string,
  baseline: BaselineComparisonResult | undefined,
  isIndependent: boolean
): ExportSectionTable | null {
  if (!baseline) return null;
  const rows: ExportRow[] = [
    {
      group: 'المواضع الأولية',
      totalCount: baseline.primeGroup.totalCount,
      matchedCount: baseline.primeGroup.matchedCount,
      unmatchedCount: baseline.primeGroup.unmatchedCount,
      matchRatePercent:
        baseline.primeGroup.hasEnoughElements && baseline.primeGroup.matchRate !== null
          ? Number(baseline.primeGroup.matchRate.toFixed(4))
          : null,
      availability: baseline.primeGroup.hasEnoughElements
        ? isIndependent
          ? 'متاح (مستقل)'
          : 'خام (غير مستقل)'
        : baseline.primeGroup.unavailableReason || 'غير متاح',
    },
    {
      group: 'المواضع غير الأولية (خط الأساس)',
      totalCount: baseline.nonPrimeGroup.totalCount,
      matchedCount: baseline.nonPrimeGroup.matchedCount,
      unmatchedCount: baseline.nonPrimeGroup.unmatchedCount,
      matchRatePercent:
        baseline.nonPrimeGroup.hasEnoughElements && baseline.nonPrimeGroup.matchRate !== null
          ? Number(baseline.nonPrimeGroup.matchRate.toFixed(4))
          : null,
      availability: baseline.nonPrimeGroup.hasEnoughElements
        ? isIndependent
          ? 'متاح (مستقل)'
          : 'خام (غير مستقل)'
        : baseline.nonPrimeGroup.unavailableReason || 'غير متاح',
    },
    {
      group: 'المجتمع الكامل',
      totalCount: baseline.fullPopulation.totalCount,
      matchedCount: baseline.fullPopulation.matchedCount,
      unmatchedCount: baseline.fullPopulation.unmatchedCount,
      matchRatePercent:
        baseline.fullPopulation.hasEnoughElements && baseline.fullPopulation.matchRate !== null
          ? Number(baseline.fullPopulation.matchRate.toFixed(4))
          : null,
      availability: baseline.fullPopulation.hasEnoughElements
        ? isIndependent
          ? 'متاح (مستقل)'
          : 'خام (غير مستقل)'
        : baseline.fullPopulation.unavailableReason || 'غير متاح',
    },
    {
      group: 'الفارق (الأولي − غير الأولي) بالنقطة المئوية',
      totalCount: null,
      matchedCount: null,
      unmatchedCount: null,
      matchRatePercent:
        baseline.isComparable && baseline.differencePercentagePoints !== null
          ? Number(baseline.differencePercentagePoints.toFixed(4))
          : null,
      availability: baselineStatusLabel(baseline.status),
    },
  ];

  return {
    id,
    title,
    description: `${baselineStatusLabel(baseline.status)} — ${baseline.unavailableReason ?? baseline.methodologyNote}`,
    columns: [
      { key: 'group', label: 'المجموعة / المقارنة', type: 'text' },
      { key: 'totalCount', label: 'المقام (الإجمالي)', type: 'integer' },
      { key: 'matchedCount', label: 'المتطابق', type: 'integer' },
      { key: 'unmatchedCount', label: 'غير المتطابق', type: 'integer' },
      { key: 'matchRatePercent', label: 'النسبة (%) / الفارق (ن.م)', type: 'number', precision: 2 },
      { key: 'availability', label: 'الحالة والتصنيف', type: 'text' },
    ],
    rows,
    totalAvailableRows: rows.length,
  };
}

// ============================================================================
// 1. PrimePositionsLab
// ============================================================================

export type PrimePositionsSectionId =
  | 'surahs'
  | 'verses'
  | 'words'
  | 'letters'
  | 'distribution'
  | 'relations'
  | 'hypotheses';

export interface PrimeSurahsExportState {
  allItems: readonly PrimeSurahItem[];
  filteredItems: readonly PrimeSurahItem[];
  searchText: string;
  revelationFilter: 'all' | 'meccan' | 'medinan';
  quickSurahNumber: number | null;
  sortBy: 'number' | 'verses' | 'words' | 'chars';
  sortDir: 'asc' | 'desc';
}

export interface PrimeVersesExportState {
  scope: PrimeScope;
  surahNumber: number;
  coordinateMode: PrimeCoordinateMode;
  viewMode: string;
  filterText: string;
  allItems: readonly PrimeVerseItem[];
  filteredItems: readonly PrimeVerseItem[];
}

export interface PrimeWordsExportState {
  scope: PrimeScope;
  surahNumber: number;
  coordinateMode: PrimeCoordinateMode;
  viewMode: string;
  filterText: string;
  surahFilter: number;
  allItems: readonly PrimeWordItem[];
  filteredItems: readonly PrimeWordItem[];
}

export interface PrimeLettersExportState {
  scope: PrimeScope;
  surahNumber: number;
  coordinateMode: PrimeCoordinateMode;
  selectedCanonical: string;
  filterText: string;
  allItems: readonly PrimeLetterItem[];
  filteredItems: readonly PrimeLetterItem[];
}

export interface PrimeDistributionExportState {
  elementKind: Exclude<PrimeElementKind, 'surah'>;
  coordinateMode: PrimeCoordinateMode;
  filterMode: 'all' | 'prime-surahs' | 'meccan' | 'medinan';
  tierFilter: number | null;
  tierLabels?: readonly string[];
  resolveTierLevel?: (percentage: number) => number;
  sortBy: 'surah' | 'count' | 'percentage' | 'total';
  sortDir: 'asc' | 'desc';
  smallSampleThreshold: number;
  summary: PrimeDistributionSummary;
  filteredRows: readonly SurahDistributionRow[];
}

export interface PrimeRelationsExportState {
  draftConfig: RelationQueryConfig;
  committedConfig: RelationQueryConfig;
  hasPendingDraftChanges: boolean;
  resultTab: 'matched' | 'unmatched';
  showBaselineComparison: boolean;
  smallSampleThreshold: number;
  formulationSentence: string;
  mathFormula: string;
  denominatorLabel: string;
  evaluation: RelationEvaluationResult;
  baselineComparison?: BaselineComparisonResult;
  smallSampleAssessments?: readonly SmallSampleSensitivityAssessment[];
  hierarchyAssessment?: HierarchicalRepetitionAssessment | null;
}

export interface PrimeHypothesesExportState {
  draft: HypothesisDefinition;
  committed: HypothesisDefinition;
  hasPendingDraftChanges: boolean;
  caseTab: 'matched' | 'failed';
  showBaselineComparison: boolean;
  smallSampleThreshold: number;
  statementText: string;
  denominatorLabel: string;
  evaluation: HypothesisEvaluationResult;
  baselineComparison?: BaselineComparisonResult;
  smallSampleAssessment?: SmallSampleSensitivityAssessment | null;
  hierarchyAssessment?: HierarchicalRepetitionAssessment | null;
  savedHypotheses: readonly SavedHypothesisEntry[];
  savedLoadNotice?: string | null;
}

export interface PrimePositionsExportInput {
  activeSection: PrimePositionsSectionId;
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  index: QuranicPositionIndex;
  surahsState?: PrimeSurahsExportState;
  versesState?: PrimeVersesExportState;
  wordsState?: PrimeWordsExportState;
  lettersState?: PrimeLettersExportState;
  distributionState?: PrimeDistributionExportState;
  relationsState?: PrimeRelationsExportState;
  hypothesesState?: PrimeHypothesesExportState;
}

const DEFAULT_TIER_LABELS = [
  'غياب تام (0%)',
  'نادر (< 2%)',
  'منخفض (2-5%)',
  'معتدل (5-8%)',
  'مرتفع (8-12%)',
  'مرتفع جداً (12-16%)',
  'ذروة (> 16%)',
];

function formatPrimeSavedHypothesisRow(
  entry: SavedHypothesisEntry,
  idx: number
): ExportRow {
  const status = entry.lastRun.integrityStatus ?? 'independent';
  const isIndependent = status === 'independent';
  return {
    rank: idx + 1,
    id: entry.hypothesis.id,
    title: entry.hypothesis.title,
    statementText: entry.lastRun.statementText ?? '',
    elementKind: elementKindLabel(entry.hypothesis.elementKind),
    scope: scopeLabelArabic(entry.hypothesis.scope, entry.lastRun.surahName),
    coordinateMode: coordinateModeLabel(entry.hypothesis.coordinateMode),
    onlyPrimePositioned: entry.hypothesis.onlyPrimePositioned,
    logicalOperator: entry.hypothesis.logicalOperator,
    conditionsCount: entry.hypothesis.conditions.length,
    integrityStatus: status,
    integrityLabel: entry.lastRun.integrityLabel ?? integrityClassificationLabel(status),
    isIndependentDiscovery: isIndependent,
    totalEvaluated: entry.lastRun.totalEvaluated,
    matchedCount: entry.lastRun.matchedCount,
    failedCount: entry.lastRun.failedCount,
    matchRatePercent: Number(entry.lastRun.matchRate.toFixed(4)),
    mushafType: entry.lastRun.mushafType,
    profileName: entry.lastRun.profileName,
    savedAt: entry.savedAt,
    executedAt: entry.lastRun.executedAt,
  };
}

const SAVED_HYPOTHESIS_COLUMNS: ExportColumn[] = [
  { key: 'rank', label: 'م', type: 'integer' },
  { key: 'title', label: 'عنوان الفرضية', type: 'text' },
  { key: 'statementText', label: 'الصياغة', type: 'text' },
  { key: 'elementKind', label: 'مستوى العنصر', type: 'text' },
  { key: 'scope', label: 'النطاق', type: 'text' },
  { key: 'coordinateMode', label: 'نظام الترقيم', type: 'text' },
  { key: 'onlyPrimePositioned', label: 'مواضع أولية فقط', type: 'boolean' },
  { key: 'logicalOperator', label: 'الربط المنطقي', type: 'text' },
  { key: 'conditionsCount', label: 'عدد الشروط', type: 'integer' },
  { key: 'integrityStatus', label: 'رمز الاستقلال', type: 'text' },
  { key: 'integrityLabel', label: 'التصنيف المنطقي', type: 'text' },
  { key: 'isIndependentDiscovery', label: 'نتيجة مستقلة', type: 'boolean' },
  { key: 'totalEvaluated', label: 'المقام المفحوص', type: 'integer' },
  { key: 'matchedCount', label: 'المحققة', type: 'integer' },
  { key: 'failedCount', label: 'المخالفة', type: 'integer' },
  { key: 'matchRatePercent', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
  { key: 'mushafType', label: 'المصحف', type: 'text' },
  { key: 'profileName', label: 'المعيار الإحصائي', type: 'text' },
  { key: 'savedAt', label: 'تاريخ الحفظ', type: 'date' },
  { key: 'executedAt', label: 'آخر تنفيذ', type: 'date' },
];

function capBucketWithNotice<T>(
  items: readonly T[],
  label: string,
  notes: string[]
): { slice: readonly T[]; truncated: boolean } {
  if (items.length <= MAX_PRIME_BUCKET_EXPORT_ROWS) {
    return { slice: items, truncated: false };
  }
  notes.push(
    `تنبيه حجم: يحتوي جدول «${label}» على ${items.length.toLocaleString('en-US')} سجل، فتم تصدير أول ${MAX_PRIME_BUCKET_EXPORT_ROWS.toLocaleString('en-US')} سجل لتفادي تجاوز ذاكرة المتصفح. الإحصاءات والمقامات الكلية تعكس كامل المجتمع دون أي اقتطاع.`
  );
  return {
    slice: items.slice(0, MAX_PRIME_BUCKET_EXPORT_ROWS),
    truncated: true,
  };
}

export function buildPrimePositionsExportPayload(
  input: PrimePositionsExportInput
): AnalyticsExportPayload {
  const { activeSection, scope, mushaf, statisticalStandard, index } = input;
  const scriptHint = getScriptHint(mushaf);

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'mushaf', label: 'المصحف النشط', value: mushaf.name, type: 'text' },
    { key: 'standard', label: 'المعيار الإحصائي', value: statisticalStandard.name, type: 'text' },
    { key: 'active_section', label: 'القسم', value: activeSection, type: 'text' },
  ];
  const seriesTables: ExportSectionTable[] = [];
  const exclusions: Array<{ type: string; label: string; detail?: string }> = [];
  const filters: Record<string, string | number | boolean | string[] | null> = {
    activeSection,
  };
  const settings: Record<string, string | number | boolean | null> = {
    mushafId: mushaf.id,
    standardId: statisticalStandard.id,
    standardHash: statisticalStandard.hash ?? null,
    totalVersesInIndex: index.totalVerses,
    totalWordsInIndex: index.totalWords,
    totalCharsInIndex: index.totalChars,
  };
  const notes: string[] = [
    'يحافظ التصدير على النصوص القرآنية حرفياً وفق الرسم المعتمد في المصحف النشط، ويحفظ جميع الأرقام والنسب بأنواعها الأصلية دون اقتطاع صفحات.',
  ];

  let reportTitle = 'تقرير فهرس المواضع الأولية';
  let reportSubtitle = `${mushaf.name} · ${statisticalStandard.name}`;
  let exportedCount = 0;
  let totalAvailableCount = 0;

  if (activeSection === 'surahs' && input.surahsState) {
    const st = input.surahsState;
    const isFiltered = scope === 'filtered';
    const items = isFiltered ? st.filteredItems : st.allItems;

    reportTitle = 'فهرس المواضع الأولية — السور ذات الأرقام الأولية';
    filters.searchText = st.searchText.trim() || null;
    filters.revelationFilter = st.revelationFilter;
    filters.quickSurahNumber = st.quickSurahNumber;
    filters.sortBy = st.sortBy;
    filters.sortDir = st.sortDir;

    if (st.revelationFilter !== 'all') {
      exclusions.push({
        type: 'revelation_filter',
        label: 'تصفية حسب مكان النزول',
        detail: st.revelationFilter === 'meccan' ? 'عرض السور المكية فقط' : 'عرض السور المدنية فقط',
      });
    }
    if (st.quickSurahNumber !== null) {
      exclusions.push({
        type: 'quick_surah_filter',
        label: 'تصفية سريعة لسورة محددة',
        detail: `السورة رقم ${st.quickSurahNumber}`,
      });
    }
    if (st.searchText.trim()) {
      exclusions.push({
        type: 'search_filter',
        label: 'تصفية نصية',
        detail: st.searchText.trim(),
      });
    }

    const totalVerses = items.reduce((s, it) => s + it.bounds.totalVerses, 0);
    const totalWords = items.reduce((s, it) => s + it.bounds.totalWords, 0);
    const totalChars = items.reduce((s, it) => s + it.bounds.totalChars, 0);
    const meccanCount = items.filter((it) => it.bounds.isMeccan).length;
    const medinanCount = items.length - meccanCount;

    summaryMetrics.push(
      { key: 'prime_surahs_total', label: 'إجمالي السور الأولية', value: st.allItems.length, type: 'integer' },
      { key: 'exported_surahs', label: 'السور المصدّرة', value: items.length, type: 'integer' },
      { key: 'share_of_114', label: 'نسبتها من الـ 114 سورة (%)', value: Number(((st.allItems.length / 114) * 100).toFixed(2)), type: 'percent' },
      { key: 'total_verses', label: 'مجموع الآيات', value: totalVerses, type: 'integer' },
      { key: 'total_words', label: 'مجموع الكلمات', value: totalWords, type: 'integer' },
      { key: 'total_chars', label: 'مجموع الحروف/الوحدات', value: totalChars, type: 'integer' }
    );

    seriesTables.push({
      id: 'prime_surahs',
      title: isFiltered ? `السور الأولية المصفّاة (${items.length})` : `جميع السور الأولية (${items.length})`,
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'revelationType', label: 'النزول', type: 'text' },
        { key: 'totalVerses', label: 'عدد الآيات', type: 'integer' },
        { key: 'totalWords', label: 'عدد الكلمات', type: 'integer' },
        { key: 'totalChars', label: 'عدد الحروف/الوحدات', type: 'integer' },
        { key: 'startVerse', label: 'أول آية (عام)', type: 'integer' },
        { key: 'endVerse', label: 'آخر آية (عام)', type: 'integer' },
        { key: 'startWord', label: 'أول كلمة (عام)', type: 'integer' },
        { key: 'endWord', label: 'آخر كلمة (عام)', type: 'integer' },
        { key: 'reasonText', label: 'سبب الإدراج', type: 'text' },
      ],
      rows: items.map((it, idx) => ({
        rank: idx + 1,
        surahNumber: it.surahNumber,
        surahName: formatSurahName(it.bounds.surahName),
        revelationType: it.bounds.isMeccan ? 'مكية' : 'مدنية',
        totalVerses: it.bounds.totalVerses,
        totalWords: it.bounds.totalWords,
        totalChars: it.bounds.totalChars,
        startVerse: it.bounds.startVerse,
        endVerse: it.bounds.endVerse,
        startWord: it.bounds.startWord,
        endWord: it.bounds.endWord,
        reasonText: it.reasonText,
      })),
      totalAvailableRows: st.allItems.length,
    });

    seriesTables.push({
      id: 'prime_surahs_breakdown',
      title: 'ملخص النزول للسور الأولية المصدّرة',
      columns: [
        { key: 'category', label: 'التصنيف', type: 'text' },
        { key: 'count', label: 'عدد السور', type: 'integer' },
        { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: [
        {
          category: 'مكية',
          count: meccanCount,
          percentage: items.length > 0 ? Number(((meccanCount / items.length) * 100).toFixed(2)) : 0,
        },
        {
          category: 'مدنية',
          count: medinanCount,
          percentage: items.length > 0 ? Number(((medinanCount / items.length) * 100).toFixed(2)) : 0,
        },
      ],
      totalAvailableRows: 2,
    });

    exportedCount = items.length;
    totalAvailableCount = st.allItems.length;
  } else if (activeSection === 'verses' && input.versesState) {
    const st = input.versesState;
    const isFiltered = scope === 'filtered';
    const sourceItems = isFiltered ? st.filteredItems : st.allItems;
    const { slice: items } = capBucketWithNotice(sourceItems, 'الآيات الأولية', notes);
    const bounds = st.scope === 'surah' ? index.getSurahBounds(st.surahNumber) : undefined;

    reportTitle = `فهرس المواضع الأولية — الآيات (${scopeLabelArabic(st.scope, bounds?.surahName)})`;
    filters.scope = st.scope;
    filters.surahNumber = st.scope === 'surah' ? st.surahNumber : null;
    filters.coordinateMode = st.coordinateMode;
    filters.viewMode = st.viewMode;
    filters.filterText = st.filterText.trim() || null;

    if (isFiltered && st.filterText.trim()) {
      exclusions.push({ type: 'verse_filter', label: 'تصفية الآيات', detail: st.filterText.trim() });
    }

    const denom = bounds ? bounds.totalVerses : index.totalVerses;
    summaryMetrics.push(
      { key: 'scope_label', label: 'النطاق', value: scopeLabelArabic(st.scope, bounds?.surahName), type: 'text' },
      { key: 'coordinate_mode', label: 'نظام الترقيم', value: coordinateModeLabel(st.coordinateMode), type: 'text' },
      { key: 'prime_verses_total', label: 'إجمالي الآيات الأولية', value: st.allItems.length, type: 'integer' },
      { key: 'exported_verses', label: 'الآيات المصدّرة', value: items.length, type: 'integer' },
      { key: 'denominator', label: 'إجمالي آيات النطاق', value: denom, type: 'integer' },
      { key: 'percentage', label: 'النسبة (%)', value: denom > 0 ? Number(((st.allItems.length / denom) * 100).toFixed(2)) : 0, type: 'percent' }
    );

    seriesTables.push({
      id: 'prime_verses',
      title: isFiltered ? `الآيات الأولية المصفّاة (${items.length})` : `جميع الآيات الأولية (${items.length})`,
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'localPosition', label: 'رقم الآية المحلي', type: 'integer' },
        { key: 'globalPosition', label: 'الموضع العام بالمصحف', type: 'integer' },
        { key: 'matchedPosition', label: 'الموضع الأولي المختبر', type: 'integer' },
        { key: 'wordCount', label: 'عدد الكلمات', type: 'integer' },
        { key: 'charCount', label: 'عدد الحروف/الوحدات', type: 'integer' },
        { key: 'textUthmani', label: 'نص الآية (حرفي)', type: 'quran_text', scriptHint },
        { key: 'reasonText', label: 'التعليل', type: 'text' },
      ],
      rows: items.map((it, idx) => ({
        rank: idx + 1,
        surahNumber: it.verse.surahNumber,
        surahName: formatSurahName(it.verse.surahName),
        localPosition: it.localPosition,
        globalPosition: it.globalPosition,
        matchedPosition: it.matchedPosition,
        wordCount: it.verse.wordCount,
        charCount: it.verse.charCount,
        textUthmani: it.verse.textUthmani,
        reasonText: it.reasonText,
      })),
      totalAvailableRows: st.allItems.length,
      ...largeTablePrintConfig(items.length, 'الآيات الأولية'),
    });

    exportedCount = items.length;
    totalAvailableCount = st.allItems.length;
  } else if (activeSection === 'words' && input.wordsState) {
    const st = input.wordsState;
    const isFiltered = scope === 'filtered';
    const sourceItems = isFiltered ? st.filteredItems : st.allItems;
    const { slice: items } = capBucketWithNotice(sourceItems, 'الكلمات الأولية', notes);
    const bounds = st.scope === 'surah' ? index.getSurahBounds(st.surahNumber) : undefined;

    reportTitle = `فهرس المواضع الأولية — الكلمات (${scopeLabelArabic(st.scope, bounds?.surahName)})`;
    filters.scope = st.scope;
    filters.surahNumber = st.scope === 'surah' ? st.surahNumber : null;
    filters.coordinateMode = st.coordinateMode;
    filters.viewMode = st.viewMode;
    filters.filterText = st.filterText.trim() || null;
    filters.surahFilter = st.surahFilter > 0 ? st.surahFilter : null;

    if (st.surahFilter > 0) {
      exclusions.push({
        type: 'surah_filter',
        label: 'تصفية سورة محددة داخل نطاق المصحف',
        detail: `السورة رقم ${st.surahFilter}`,
      });
    }
    if (isFiltered && st.filterText.trim()) {
      exclusions.push({ type: 'word_filter', label: 'تصفية الكلمات', detail: st.filterText.trim() });
    }

    const denom = bounds ? bounds.totalWords : index.totalWords;
    summaryMetrics.push(
      { key: 'scope_label', label: 'النطاق', value: scopeLabelArabic(st.scope, bounds?.surahName), type: 'text' },
      { key: 'coordinate_mode', label: 'نظام الترقيم', value: coordinateModeLabel(st.coordinateMode), type: 'text' },
      { key: 'prime_words_total', label: 'إجمالي الكلمات الأولية', value: st.allItems.length, type: 'integer' },
      { key: 'exported_words', label: 'الكلمات المصدّرة', value: items.length, type: 'integer' },
      { key: 'denominator', label: 'إجمالي كلمات النطاق', value: denom, type: 'integer' },
      { key: 'percentage', label: 'النسبة (%)', value: denom > 0 ? Number(((st.allItems.length / denom) * 100).toFixed(2)) : 0, type: 'percent' }
    );

    seriesTables.push({
      id: 'prime_words',
      title: isFiltered ? `الكلمات الأولية المصفّاة (${items.length})` : `جميع الكلمات الأولية (${items.length})`,
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'indexInVerse', label: 'ترتيب الكلمة بالآية', type: 'integer' },
        { key: 'localPosition', label: 'الموضع المحلي بالسورة', type: 'integer' },
        { key: 'globalPosition', label: 'الموضع العام بالمصحف', type: 'integer' },
        { key: 'matchedPosition', label: 'الموضع الأولي المختبر', type: 'integer' },
        { key: 'charCount', label: 'عدد حروف الكلمة', type: 'integer' },
        { key: 'token', label: 'الكلمة (رسم حرفي)', type: 'quran_text', scriptHint },
        { key: 'canonicalText', label: 'النص القياسي', type: 'quran_text', scriptHint },
        { key: 'reasonText', label: 'التعليل', type: 'text' },
      ],
      rows: items.map((it, idx) => ({
        rank: idx + 1,
        surahNumber: it.word.surahNumber,
        surahName: formatSurahName(it.verse.surahName),
        verseNumber: it.verse.verseNumberInSurah,
        indexInVerse: it.word.indexInVerse,
        localPosition: it.localPosition,
        globalPosition: it.globalPosition,
        matchedPosition: it.matchedPosition,
        charCount: it.word.charCount,
        token: it.word.token,
        canonicalText: it.word.canonicalText,
        reasonText: it.reasonText,
      })),
      totalAvailableRows: st.allItems.length,
      ...largeTablePrintConfig(items.length, 'الكلمات الأولية'),
    });

    const formMap = new Map<string, { sampleToken: string; count: number; surahs: Set<number> }>();
    for (const it of sourceItems) {
      const key = it.word.normalizedText || it.word.canonicalText || it.word.token;
      const existing = formMap.get(key);
      if (existing) {
        existing.count++;
        existing.surahs.add(it.word.surahNumber);
      } else {
        formMap.set(key, { sampleToken: it.word.token, count: 1, surahs: new Set([it.word.surahNumber]) });
      }
    }
    const groupedForms = Array.from(formMap.entries())
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => b.count - a.count);
    const { slice: groupedSlice } = capBucketWithNotice(groupedForms, 'ملخص الصيغ اللفظية', notes);

    seriesTables.push({
      id: 'prime_words_forms_summary',
      title: `ملخص تكرار الصيغ اللفظية (${groupedForms.length})`,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer' },
        { key: 'key', label: 'المفتاح الإملائي', type: 'quran_text', scriptHint },
        { key: 'sampleToken', label: 'عينة الرسم القرآني', type: 'quran_text', scriptHint },
        { key: 'occurrences', label: 'تكرارها بمواضع أولية', type: 'integer' },
        { key: 'surahsCount', label: 'عدد السور', type: 'integer' },
        { key: 'sharePercent', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: groupedSlice.map((g, idx) => ({
        rank: idx + 1,
        key: g.key,
        sampleToken: g.sampleToken,
        occurrences: g.count,
        surahsCount: g.surahs.size,
        sharePercent: sourceItems.length > 0 ? Number(((g.count / sourceItems.length) * 100).toFixed(2)) : 0,
      })),
      totalAvailableRows: groupedForms.length,
      ...largeTablePrintConfig(groupedSlice.length, 'ملخص الصيغ اللفظية'),
    });

    exportedCount = items.length;
    totalAvailableCount = st.allItems.length;
  } else if (activeSection === 'letters' && input.lettersState) {
    const st = input.lettersState;
    const isFiltered = scope === 'filtered';
    const sourceItems = isFiltered ? st.filteredItems : st.allItems;
    const { slice: items } = capBucketWithNotice(sourceItems, 'الوحدات الحرفية الأولية', notes);
    const bounds = st.scope === 'surah' ? index.getSurahBounds(st.surahNumber) : undefined;

    reportTitle = `فهرس المواضع الأولية — الحروف (${scopeLabelArabic(st.scope, bounds?.surahName)})`;
    filters.scope = st.scope;
    filters.surahNumber = st.scope === 'surah' ? st.surahNumber : null;
    filters.coordinateMode = st.coordinateMode;
    filters.selectedCanonical = st.selectedCanonical;
    filters.filterText = st.filterText.trim() || null;

    if (st.selectedCanonical !== 'all') {
      exclusions.push({
        type: 'canonical_letter_filter',
        label: 'تصفية حرف معياري',
        detail: `الحرف: ${st.selectedCanonical}`,
      });
    }
    if (isFiltered && st.filterText.trim()) {
      exclusions.push({ type: 'letter_filter', label: 'تصفية نصية', detail: st.filterText.trim() });
    }

    const denom = bounds ? bounds.totalChars : index.totalChars;
    summaryMetrics.push(
      { key: 'scope_label', label: 'النطاق', value: scopeLabelArabic(st.scope, bounds?.surahName), type: 'text' },
      { key: 'coordinate_mode', label: 'نظام الترقيم', value: coordinateModeLabel(st.coordinateMode), type: 'text' },
      { key: 'prime_letters_total', label: 'إجمالي الحروف الأولية', value: st.allItems.length, type: 'integer' },
      { key: 'exported_letters', label: 'الحروف المصدّرة', value: items.length, type: 'integer' },
      { key: 'denominator', label: 'إجمالي حروف النطاق', value: denom, type: 'integer' },
      { key: 'percentage', label: 'النسبة (%)', value: denom > 0 ? Number(((st.allItems.length / denom) * 100).toFixed(2)) : 0, type: 'percent' }
    );

    const countsMap = new Map<string, { letterName: string; count: number }>();
    for (const it of sourceItems) {
      const c = it.letter.canonical;
      const ex = countsMap.get(c);
      if (ex) ex.count++;
      else countsMap.set(c, { letterName: it.letter.letterName, count: 1 });
    }
    const letterDistRows = Array.from(countsMap.entries())
      .map(([canonical, info]) => ({ canonical, ...info }))
      .sort((a, b) => b.count - a.count);

    seriesTables.push({
      id: 'prime_letters_distribution',
      title: `توزيع الحروف المعيارية في المواضع الأولية (${letterDistRows.length})`,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer' },
        { key: 'canonical', label: 'الحرف المعياري', type: 'text' },
        { key: 'letterName', label: 'اسم الحرف', type: 'text' },
        { key: 'count', label: 'التكرار', type: 'integer' },
        { key: 'sharePercent', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: letterDistRows.map((r, idx) => ({
        rank: idx + 1,
        canonical: r.canonical,
        letterName: r.letterName,
        count: r.count,
        sharePercent: sourceItems.length > 0 ? Number(((r.count / sourceItems.length) * 100).toFixed(2)) : 0,
      })),
      totalAvailableRows: letterDistRows.length,
    });

    seriesTables.push({
      id: 'prime_letters',
      title: isFiltered ? `سجل الوحدات الحرفية المصفّاة (${items.length})` : `سجل الوحدات الحرفية الأولية (${items.length})`,
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'localPosition', label: 'الموضع المحلي بالسورة', type: 'integer' },
        { key: 'globalPosition', label: 'الموضع العام بالمصحف', type: 'integer' },
        { key: 'matchedPosition', label: 'الموضع الأولي المختبر', type: 'integer' },
        { key: 'grapheme', label: 'الرسم الحرفي', type: 'quran_text', scriptHint },
        { key: 'canonical', label: 'الحرف المعياري', type: 'text' },
        { key: 'letterName', label: 'اسم الحرف', type: 'text' },
        { key: 'wordToken', label: 'الكلمة الحاضنة', type: 'quran_text', scriptHint },
        { key: 'reasonText', label: 'التعليل', type: 'text' },
      ],
      rows: items.map((it, idx) => ({
        rank: idx + 1,
        surahNumber: it.verse.surahNumber,
        surahName: formatSurahName(it.verse.surahName),
        verseNumber: it.verse.verseNumberInSurah,
        localPosition: it.localPosition,
        globalPosition: it.globalPosition,
        matchedPosition: it.matchedPosition,
        grapheme: it.letter.grapheme,
        canonical: it.letter.canonical,
        letterName: it.letter.letterName,
        wordToken: it.word.token,
        reasonText: it.reasonText,
      })),
      totalAvailableRows: st.allItems.length,
      ...largeTablePrintConfig(items.length, 'الوحدات الحرفية الأولية'),
    });

    exportedCount = items.length;
    totalAvailableCount = st.allItems.length;
  } else if (activeSection === 'distribution' && input.distributionState) {
    const st = input.distributionState;
    const isFiltered = scope === 'filtered';
    const rowsSource = isFiltered ? st.filteredRows : st.summary.rows;
    const tierLabels = st.tierLabels ?? DEFAULT_TIER_LABELS;

    reportTitle = `خريطة التوزيع الأولي — ${elementKindLabel(st.elementKind)}`;
    filters.elementKind = st.elementKind;
    filters.coordinateMode = st.coordinateMode;
    filters.filterMode = st.filterMode;
    filters.tierFilter = st.tierFilter;
    filters.sortBy = st.sortBy;
    filters.sortDir = st.sortDir;
    settings.smallSampleThreshold = st.smallSampleThreshold;

    if (st.filterMode !== 'all') {
      exclusions.push({
        type: 'distribution_filter',
        label: 'تصفية السور في خريطة التوزيع',
        detail: st.filterMode,
      });
    }
    if (st.tierFilter !== null) {
      exclusions.push({
        type: 'heatmap_tier_filter',
        label: 'تصفية شريحة الكثافة',
        detail: tierLabels[st.tierFilter] ?? `شريحة ${st.tierFilter}`,
      });
    }

    summaryMetrics.push(
      { key: 'element_kind', label: 'العنصر', value: elementKindLabel(st.elementKind), type: 'text' },
      { key: 'coordinate_mode', label: 'نظام الترقيم', value: coordinateModeLabel(st.coordinateMode), type: 'text' },
      { key: 'total_primes', label: 'إجمالي المواضع الأولية', value: st.summary.totalPrimes, type: 'integer' },
      { key: 'total_elements', label: 'إجمالي العناصر بالمصحف', value: st.summary.totalElements, type: 'integer' },
      { key: 'overall_pct', label: 'النسبة العامة (%)', value: Number(st.summary.overallPercentage.toFixed(2)), type: 'percent' },
      { key: 'exported_surahs', label: 'السور المصدّرة', value: rowsSource.length, type: 'integer' }
    );

    const tierCounts = tierLabels.map(() => 0);
    const distRows: ExportRow[] = rowsSource.map((r, idx) => {
      const level = st.resolveTierLevel ? st.resolveTierLevel(r.percentage) : 0;
      if (level >= 0 && level < tierCounts.length) tierCounts[level]++;
      return {
        rank: idx + 1,
        surahNumber: r.surahNumber,
        surahName: formatSurahName(r.surahName),
        revelationType: r.isMeccan ? 'مكية' : 'مدنية',
        isSurahNumberPrime: r.isSurahNumberPrime,
        totalInSurah: r.totalInSurah,
        primeCount: r.primeCount,
        percentage: Number(r.percentage.toFixed(4)),
        tierLevel: level,
        tierLabel: tierLabels[level] ?? '',
        isSmallSample: r.totalInSurah <= st.smallSampleThreshold,
      };
    });

    seriesTables.push({
      id: 'prime_distribution_surahs',
      title: isFiltered ? `توزيع السور المصفّى (${distRows.length})` : `توزيع الـ 114 سورة (${distRows.length})`,
      columns: [
        { key: 'rank', label: 'م', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'revelationType', label: 'النزول', type: 'text' },
        { key: 'isSurahNumberPrime', label: 'رقم السورة أولي', type: 'boolean' },
        { key: 'totalInSurah', label: 'إجمالي العناصر بالسورة', type: 'integer' },
        { key: 'primeCount', label: 'المواضع الأولية', type: 'integer' },
        { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'tierLevel', label: 'مستوى الكثافة', type: 'integer' },
        { key: 'tierLabel', label: 'فئة الكثافة', type: 'text' },
        { key: 'isSmallSample', label: `عينة صغيرة (≤${st.smallSampleThreshold})`, type: 'boolean' },
      ],
      rows: distRows,
      totalAvailableRows: st.summary.rows.length,
    });

    seriesTables.push({
      id: 'prime_distribution_tiers',
      title: 'ملخص شرائح الكثافة الحرارية',
      columns: [
        { key: 'level', label: 'المستوى', type: 'integer' },
        { key: 'label', label: 'وصف الشريحة', type: 'text' },
        { key: 'surahsCount', label: 'عدد السور', type: 'integer' },
        { key: 'sharePercent', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: tierLabels.map((lbl, lvl) => ({
        level: lvl,
        label: lbl,
        surahsCount: tierCounts[lvl],
        sharePercent: distRows.length > 0 ? Number(((tierCounts[lvl] / distRows.length) * 100).toFixed(2)) : 0,
      })),
      totalAvailableRows: tierLabels.length,
    });

    exportedCount = distRows.length;
    totalAvailableCount = st.summary.rows.length;
  } else if (activeSection === 'relations' && input.relationsState) {
    const st = input.relationsState;
    const ev = st.evaluation;
    const isIndependent = ev.integrity.isIndependentDiscovery;
    const classification = integrityClassificationLabel(ev.integrity.status);
    const bounds =
      st.committedConfig.scope === 'surah'
        ? index.getSurahBounds(st.committedConfig.surahNumber ?? 1)
        : undefined;

    reportTitle = isIndependent
      ? 'كاشف العلاقات العددية — نتيجة مستقلة منطقياً'
      : `كاشف العلاقات العددية — ${ev.integrity.label} (غير مستقلة)`;
    reportSubtitle = st.formulationSentence;

    filters.elementKind = st.committedConfig.elementKind;
    filters.scope = st.committedConfig.scope;
    filters.surahNumber = st.committedConfig.surahNumber ?? null;
    filters.coordinateMode = st.committedConfig.coordinateMode;
    filters.onlyPrimePositioned = st.committedConfig.onlyPrimePositioned;
    filters.propertyA = st.committedConfig.propertyA;
    filters.propertyB = st.committedConfig.propertyB;
    filters.operator = st.committedConfig.operator;
    filters.resultTab = st.resultTab;
    filters.hasPendingDraftChanges = st.hasPendingDraftChanges;
    filters.draftPropertyA = st.draftConfig.propertyA;
    filters.draftPropertyB = st.draftConfig.propertyB;
    filters.draftOperator = st.draftConfig.operator;

    settings.showBaselineComparison = st.showBaselineComparison;
    settings.smallSampleThreshold = st.smallSampleThreshold;
    settings.integrityStatus = ev.integrity.status;
    settings.isIndependentDiscovery = isIndependent;
    settings.mathFormula = st.mathFormula;
    settings.denominatorLabel = st.denominatorLabel;

    if (st.committedConfig.onlyPrimePositioned) {
      exclusions.push({
        type: 'prime_prefilter',
        label: 'التصفية المسبقة على المواضع الأولية فقط',
        detail: 'المواضع غير الأولية مستبعدة من المقام الرئيسي وتظهر فقط في جدول المقارنة المرجعية بخط الأساس.',
      });
    }
    if (!isIndependent) {
      notes.push(
        `تحذير منهجي حرج: هذه النتيجة مصنّفة كـ «${classification}» ولا يجوز دمجها أو معاملتها كاكتشاف مستقل. السبب: ${ev.integrity.summary}`
      );
    }
    if (st.hasPendingDraftChanges) {
      notes.push('توجد تعديلات غير منفّذة في المسودة؛ هذا التصدير يعكس نتائج الفحص المنفّذ (Committed) الموضّح في الإعدادات.');
    }

    summaryMetrics.push(
      { key: 'integrity_status', label: 'التصنيف المنطقي', value: classification, type: 'text' },
      { key: 'is_independent', label: 'علاقة مستقلة منطقياً', value: isIndependent ? 'نعم' : 'لا', type: 'text' },
      { key: 'scope_label', label: 'النطاق', value: scopeLabelArabic(st.committedConfig.scope, bounds?.surahName), type: 'text' },
      { key: 'total_evaluated', label: 'العناصر المفحوصة', value: ev.totalCount, type: 'integer' },
      { key: 'matched_count', label: 'الحالات المتطابقة', value: ev.matchedCount, type: 'integer' },
      { key: 'unmatched_count', label: 'غير المتطابقة', value: ev.unmatchedCount, type: 'integer' },
      {
        key: isIndependent ? 'independent_match_rate' : 'raw_non_independent_rate',
        label: isIndependent ? 'نسبة التطابق المستقلة (%)' : 'نسبة التطابق الخام (غير مستقلة) (%)',
        value: ev.totalCount > 0 ? Number(ev.matchPercentage.toFixed(4)) : null,
        type: 'percent',
      }
    );

    const safeguardRows: ExportRow[] = [
      {
        category: 'التحقق المنطقي',
        code: ev.integrity.status,
        status: classification,
        isIndependentDiscovery: isIndependent,
        detail: ev.integrity.summary,
      },
      ...ev.integrity.issues.map((iss) => ({
        category: 'سبب التصنيف',
        code: iss.code,
        status: ev.integrity.label,
        isIndependentDiscovery: isIndependent,
        detail: iss.message,
      })),
    ];
    if (st.smallSampleAssessments) {
      for (const sm of st.smallSampleAssessments) {
        if (sm.isSmallSample) {
          safeguardRows.push({
            category: 'حساسية العينة الصغيرة',
            code: 'small_sample',
            status: `عينة صغيرة (≤${sm.threshold})`,
            isIndependentDiscovery: isIndependent,
            detail: sm.warningMessage ?? `حجم العينة ${sm.sampleSize}`,
          });
        }
      }
    }
    if (st.hierarchyAssessment?.hasInheritedProperties) {
      safeguardRows.push({
        category: 'تكرار هرمي موروث',
        code: 'hierarchical_repetition',
        status: 'خصائص موروثة من مستوى أعلى',
        isIndependentDiscovery: isIndependent,
        detail: st.hierarchyAssessment.warningMessage ?? '',
      });
    }
    seriesTables.push({
      id: 'relation_integrity_audit',
      title: 'تدقيق الاستقلال المنطقي والضوابط التفسيرية',
      columns: [
        { key: 'category', label: 'الفئة', type: 'text' },
        { key: 'code', label: 'الرمز', type: 'text' },
        { key: 'status', label: 'الحالة', type: 'text' },
        { key: 'isIndependentDiscovery', label: 'مستقلة منطقياً', type: 'boolean' },
        { key: 'detail', label: 'التوضيح المنهجي', type: 'text' },
      ],
      rows: safeguardRows,
      totalAvailableRows: safeguardRows.length,
    });

    const baselineTbl = buildBaselineComparisonTable(
      'relation_baseline_comparison',
      isIndependent
        ? 'المقارنة المرجعية بخط الأساس (نتيجة مستقلة)'
        : 'المقارنة المرجعية بخط الأساس (محجوبة / غير مستقلة)',
      st.baselineComparison,
      isIndependent
    );
    if (baselineTbl) seriesTables.push(baselineTbl);

    const caseColumns: ExportColumn[] = [
      { key: 'rank', label: 'م', type: 'integer' },
      { key: 'integrityStatus', label: 'رمز الاستقلال', type: 'text' },
      { key: 'isIndependentDiscovery', label: 'مستقلة منطقياً', type: 'boolean' },
      { key: 'matched', label: 'متطابقة', type: 'boolean' },
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'السورة', type: 'text' },
      { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
      { key: 'localPosition', label: 'الموضع المحلي', type: 'integer' },
      { key: 'globalPosition', label: 'الموضع العام', type: 'integer' },
      { key: 'valueA', label: 'القيمة الأولى (A)', type: 'number', precision: 4 },
      { key: 'valueB', label: 'القيمة الثانية (B)', type: 'number', precision: 4 },
      { key: 'displayText', label: 'النص القرآني (حرفي)', type: 'quran_text', scriptHint },
      { key: 'contextSnippet', label: 'السياق', type: 'quran_text', scriptHint },
      { key: 'detailText', label: 'التفصيل', type: 'text' },
    ];

    const mapCase = (c: RelationCaseItem, idx: number): ExportRow => ({
      rank: idx + 1,
      integrityStatus: ev.integrity.status,
      isIndependentDiscovery: isIndependent,
      matched: c.matched,
      surahNumber: c.surahNumber,
      surahName: formatSurahName(c.surahName),
      verseNumber: c.verseNumber ?? null,
      localPosition: c.localPosition,
      globalPosition: c.globalPosition,
      valueA: c.valueA,
      valueB: c.valueB,
      displayText: c.displayText,
      contextSnippet: c.contextSnippet,
      detailText: c.detailText,
    });

    const includeMatched = scope === 'all' || st.resultTab === 'matched';
    const includeUnmatched = scope === 'all' || st.resultTab === 'unmatched';
    const prefix = isIndependent ? 'indep' : 'non_indep';
    const tagSuffix = isIndependent ? 'مستقلة' : `غير مستقلة — ${ev.integrity.label}`;

    if (includeMatched) {
      const { slice } = capBucketWithNotice(ev.matchedItems, `الحالات المتطابقة (${tagSuffix})`, notes);
      seriesTables.push({
        id: `rel_matched_${prefix}`,
        title: `الحالات المتطابقة — ${tagSuffix} (${slice.length})`,
        columns: caseColumns,
        rows: slice.map(mapCase),
        totalAvailableRows: ev.matchedCount,
        ...largeTablePrintConfig(slice.length, 'الحالات المتطابقة'),
      });
      exportedCount += slice.length;
    }
    if (includeUnmatched) {
      const { slice } = capBucketWithNotice(ev.unmatchedItems, `غير المتطابقة (${tagSuffix})`, notes);
      seriesTables.push({
        id: `rel_unmatched_${prefix}`,
        title: `الحالات غير المتطابقة — ${tagSuffix} (${slice.length})`,
        columns: caseColumns,
        rows: slice.map(mapCase),
        totalAvailableRows: ev.unmatchedCount,
        ...largeTablePrintConfig(slice.length, 'الحالات غير المتطابقة'),
      });
      exportedCount += slice.length;
    }

    totalAvailableCount = ev.totalCount;
  } else if (activeSection === 'hypotheses' && input.hypothesesState) {
    const st = input.hypothesesState;
    const ev = st.evaluation;
    const isIndependent = ev.integrity.isIndependentDiscovery;
    const classification = integrityClassificationLabel(ev.integrity.status);
    const bounds =
      st.committed.scope === 'surah'
        ? index.getSurahBounds(st.committed.surahNumber ?? 1)
        : undefined;

    reportTitle = isIndependent
      ? `مختبر الفرضيات — ${st.committed.title || 'فرضية مستقلة'}`
      : `مختبر الفرضيات — ${st.committed.title || 'فرضية'} (${ev.integrity.label})`;
    reportSubtitle = st.statementText;

    filters.hypothesisId = st.committed.id;
    filters.hypothesisTitle = st.committed.title;
    filters.elementKind = st.committed.elementKind;
    filters.scope = st.committed.scope;
    filters.surahNumber = st.committed.surahNumber ?? null;
    filters.coordinateMode = st.committed.coordinateMode;
    filters.onlyPrimePositioned = st.committed.onlyPrimePositioned;
    filters.logicalOperator = st.committed.logicalOperator;
    filters.caseTab = st.caseTab;
    filters.hasPendingDraftChanges = st.hasPendingDraftChanges;
    filters.draftTitle = st.draft.title;
    filters.draftConditionsCount = st.draft.conditions.length;

    settings.showBaselineComparison = st.showBaselineComparison;
    settings.smallSampleThreshold = st.smallSampleThreshold;
    settings.integrityStatus = ev.integrity.status;
    settings.isIndependentDiscovery = isIndependent;
    settings.denominatorLabel = st.denominatorLabel;

    if (st.committed.onlyPrimePositioned) {
      exclusions.push({
        type: 'prime_prefilter',
        label: 'التصفية المسبقة على المواضع الأولية فقط',
        detail: 'العناصر غير الأولية مستبعدة من المقام الرئيسي ومقارَنة كخط أساس وصفي.',
      });
    }
    if (st.savedLoadNotice) {
      exclusions.push({
        type: 'saved_hypotheses_notice',
        label: 'ملاحظة تحميل السجل المحفوظ',
        detail: st.savedLoadNotice,
      });
    }
    if (!isIndependent) {
      notes.push(
        `تحذير منهجي حرج: هذه الفرضية مصنّفة كـ «${classification}» وتم فصل نتائجها عن الفرضيات المستقلة منطقياً.`
      );
    }
    if (st.hasPendingDraftChanges) {
      notes.push('توجد تعديلات غير منفّذة في مسودة الفرضية؛ هذا التصدير يعكس نتائج الفرضية المنفّذة (Committed).');
    }

    summaryMetrics.push(
      { key: 'integrity_status', label: 'التصنيف المنطقي', value: classification, type: 'text' },
      { key: 'is_independent', label: 'فرضية مستقلة منطقياً', value: isIndependent ? 'نعم' : 'لا', type: 'text' },
      { key: 'scope_label', label: 'النطاق', value: scopeLabelArabic(st.committed.scope, bounds?.surahName), type: 'text' },
      { key: 'total_evaluated', label: 'المفحوص', value: ev.totalEvaluated, type: 'integer' },
      { key: 'matched_count', label: 'الحالات المحققة', value: ev.matchedCount, type: 'integer' },
      { key: 'failed_count', label: 'الحالات المخالفة', value: ev.failedCount, type: 'integer' },
      {
        key: isIndependent ? 'independent_match_rate' : 'raw_non_independent_rate',
        label: isIndependent ? 'نسبة المطابقة المستقلة (%)' : 'نسبة المطابقة الخام (غير مستقلة) (%)',
        value: ev.totalEvaluated > 0 ? Number(ev.matchRate.toFixed(4)) : null,
        type: 'percent',
      },
      { key: 'saved_total', label: 'الفرضيات المحفوظة', value: st.savedHypotheses.length, type: 'integer' }
    );

    seriesTables.push({
      id: 'hypothesis_conditions',
      title: `شروط الفرضية المنفّذة (${st.committed.conditions.length})`,
      columns: [
        { key: 'order', label: 'م', type: 'integer' },
        { key: 'id', label: 'معرّف الشرط', type: 'text' },
        { key: 'property', label: 'الخاصية', type: 'text' },
        { key: 'operator', label: 'المعامل', type: 'text' },
        { key: 'targetValue', label: 'القيمة المستهدفة', type: 'number', precision: 4 },
        { key: 'divisor', label: 'المقسوم عليه', type: 'integer' },
        { key: 'targetProperty', label: 'الخاصية المقابلة', type: 'text' },
        { key: 'isAffectedByIntegrity', label: 'متأثر بتحذير منطقي', type: 'boolean' },
      ],
      rows: st.committed.conditions.map((c, idx) => ({
        order: idx + 1,
        id: c.id,
        property: c.property,
        operator: c.operator,
        targetValue: c.targetValue ?? null,
        divisor: c.divisor ?? null,
        targetProperty: c.targetProperty ?? null,
        isAffectedByIntegrity: ev.integrity.affectedConditionIds.includes(c.id),
      })),
      totalAvailableRows: st.committed.conditions.length,
    });

    const hypSafeguardRows: ExportRow[] = [
      {
        category: 'التحقق المنطقي',
        code: ev.integrity.status,
        status: classification,
        isIndependentDiscovery: isIndependent,
        detail: ev.integrity.summary,
      },
      ...ev.integrity.issues.map((iss) => ({
        category: 'سبب التصنيف',
        code: iss.code,
        status: ev.integrity.label,
        isIndependentDiscovery: isIndependent,
        detail: iss.message,
      })),
    ];
    if (st.smallSampleAssessment?.isSmallSample) {
      hypSafeguardRows.push({
        category: 'حساسية العينة الصغيرة',
        code: 'small_sample',
        status: `عينة صغيرة (≤${st.smallSampleAssessment.threshold})`,
        isIndependentDiscovery: isIndependent,
        detail: st.smallSampleAssessment.warningMessage ?? `حجم العينة ${st.smallSampleAssessment.sampleSize}`,
      });
    }
    if (st.hierarchyAssessment?.hasInheritedProperties) {
      hypSafeguardRows.push({
        category: 'تكرار هرمي موروث',
        code: 'hierarchical_repetition',
        status: 'خصائص موروثة من مستوى أعلى',
        isIndependentDiscovery: isIndependent,
        detail: st.hierarchyAssessment.warningMessage ?? '',
      });
    }
    seriesTables.push({
      id: 'hypothesis_integrity_audit',
      title: 'تدقيق الاستقلال المنطقي للفرضية والضوابط التفسيرية',
      columns: [
        { key: 'category', label: 'الفئة', type: 'text' },
        { key: 'code', label: 'الرمز', type: 'text' },
        { key: 'status', label: 'الحالة', type: 'text' },
        { key: 'isIndependentDiscovery', label: 'مستقلة منطقياً', type: 'boolean' },
        { key: 'detail', label: 'التوضيح المنهجي', type: 'text' },
      ],
      rows: hypSafeguardRows,
      totalAvailableRows: hypSafeguardRows.length,
    });

    const baselineTbl = buildBaselineComparisonTable(
      'hypothesis_baseline_comparison',
      isIndependent
        ? 'المقارنة المرجعية بخط الأساس (فرضية مستقلة)'
        : 'المقارنة المرجعية بخط الأساس (فرضية غير مستقلة)',
      st.baselineComparison,
      isIndependent
    );
    if (baselineTbl) seriesTables.push(baselineTbl);

    const hypCaseColumns: ExportColumn[] = [
      { key: 'rank', label: 'م', type: 'integer' },
      { key: 'integrityStatus', label: 'رمز الاستقلال', type: 'text' },
      { key: 'isIndependentDiscovery', label: 'مستقلة منطقياً', type: 'boolean' },
      { key: 'passed', label: 'محققة', type: 'boolean' },
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'السورة', type: 'text' },
      { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
      { key: 'localPosition', label: 'الموضع المحلي', type: 'integer' },
      { key: 'globalPosition', label: 'الموضع العام', type: 'integer' },
      { key: 'displayText', label: 'النص القرآني (حرفي)', type: 'quran_text', scriptHint },
      { key: 'contextSnippet', label: 'السياق', type: 'quran_text', scriptHint },
      { key: 'conditionDetails', label: 'تقييم الشروط', type: 'text' },
    ];
    const mapHypCase = (c: HypothesisCaseRecord, idx: number): ExportRow => ({
      rank: idx + 1,
      integrityStatus: ev.integrity.status,
      isIndependentDiscovery: isIndependent,
      passed: c.passed,
      surahNumber: c.surahNumber,
      surahName: formatSurahName(c.surahName),
      verseNumber: c.verseNumber ?? null,
      localPosition: c.localPosition,
      globalPosition: c.globalPosition,
      displayText: c.displayText,
      contextSnippet: c.contextSnippet,
      conditionDetails: c.conditionEvaluations
        .map((ce) => `${ce.propertyLabel}=${ce.actualValue} [${ce.passed ? 'تحقق' : 'لم يتحقق'}] (${ce.detailText})`)
        .join(' | '),
    });

    const includeMatched = scope === 'all' || st.caseTab === 'matched';
    const includeFailed = scope === 'all' || st.caseTab === 'failed';
    const prefix = isIndependent ? 'indep' : 'non_indep';
    const tagSuffix = isIndependent ? 'مستقلة' : `غير مستقلة — ${ev.integrity.label}`;

    if (includeMatched) {
      const { slice } = capBucketWithNotice(ev.matchedCases, `الحالات المحققة (${tagSuffix})`, notes);
      seriesTables.push({
        id: `hyp_matched_${prefix}`,
        title: `الحالات المحققة — ${tagSuffix} (${slice.length})`,
        columns: hypCaseColumns,
        rows: slice.map(mapHypCase),
        totalAvailableRows: ev.matchedCount,
        ...largeTablePrintConfig(slice.length, 'الحالات المحققة'),
      });
      exportedCount += slice.length;
    }
    if (includeFailed) {
      const { slice } = capBucketWithNotice(ev.failedCases, `الحالات المخالفة (${tagSuffix})`, notes);
      seriesTables.push({
        id: `hyp_failed_${prefix}`,
        title: `الحالات المخالفة — ${tagSuffix} (${slice.length})`,
        columns: hypCaseColumns,
        rows: slice.map(mapHypCase),
        totalAvailableRows: ev.failedCount,
        ...largeTablePrintConfig(slice.length, 'الحالات المخالفة'),
      });
      exportedCount += slice.length;
    }

    const savedIndep = st.savedHypotheses.filter(
      (e) => (e.lastRun.integrityStatus ?? 'independent') === 'independent'
    );
    const savedNonIndep = st.savedHypotheses.filter(
      (e) => (e.lastRun.integrityStatus ?? 'independent') !== 'independent'
    );

    if (savedIndep.length > 0) {
      seriesTables.push({
        id: 'saved_hyp_independent',
        title: `الفرضيات المحفوظة — المستقلة (${savedIndep.length})`,
        columns: SAVED_HYPOTHESIS_COLUMNS,
        rows: savedIndep.map(formatPrimeSavedHypothesisRow),
        totalAvailableRows: savedIndep.length,
      });
    }
    if (savedNonIndep.length > 0) {
      seriesTables.push({
        id: 'saved_hyp_non_indep',
        title: `الفرضيات المحفوظة — الدائرية والتحصيلية (${savedNonIndep.length})`,
        columns: SAVED_HYPOTHESIS_COLUMNS,
        rows: savedNonIndep.map(formatPrimeSavedHypothesisRow),
        totalAvailableRows: savedNonIndep.length,
      });
    }

    totalAvailableCount = ev.totalEvaluated;
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'prime-positions',
      labName: 'فهرس المواضع الأولية',
      subView: activeSection,
      reportTitle,
      reportSubtitle,
      mushaf,
      statisticalStandard,
      settings,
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

// ============================================================================
// 2. Dashboard
// ============================================================================

export interface DashboardExportInput {
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  activeProfile: StatisticalStandardProfile;
  isBaselineActive: boolean;
  countSystem: string;
  surahs: readonly SurahData[];
  letterStats: LetterStatsData;
  macroStats: MacroStatsData;
  corpus?: readonly QuranSurahCorpus[];
  topLettersLimit: number;
}

const CANONICAL_HISTOGRAM_BINS: Array<{ range: string; min: number; max: number }> = [
  { range: '1-5', min: 1, max: 5 },
  { range: '6-10', min: 6, max: 10 },
  { range: '11-15', min: 11, max: 15 },
  { range: '16-20', min: 16, max: 20 },
  { range: '21-30', min: 21, max: 30 },
  { range: '31-50', min: 31, max: 50 },
  { range: '51+', min: 51, max: 9999 },
];

export function buildDashboardExportPayload(
  input: DashboardExportInput
): AnalyticsExportPayload {
  const {
    scope,
    mushaf,
    statisticalStandard,
    activeProfile,
    isBaselineActive,
    countSystem,
    surahs,
    letterStats,
    macroStats,
    corpus,
    topLettersLimit,
  } = input;

  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const wordUnitLabel = isSplitActive ? 'وحدة كلامية' : 'كلمة';
  const effectiveTotalChars = surahs.reduce((sum, s) => sum + (s.totalChars || 0), 0);
  const totalAllChars = effectiveTotalChars || macroStats.totalQuranChars || 1;

  const effectiveTotalQuranWords = isSplitActive
    ? macroStats.totalQuranAnalyticalUnits ?? macroStats.totalQuranWords
    : macroStats.totalQuranWords;
  const effectiveMeccanWords = isSplitActive
    ? macroStats.meccan.totalAnalyticalUnits ?? macroStats.meccan.totalWords
    : macroStats.meccan.totalWords;
  const effectiveMedinanWords = isSplitActive
    ? macroStats.medinan.totalAnalyticalUnits ?? macroStats.medinan.totalWords
    : macroStats.medinan.totalWords;
  const effectiveMeccanAvgWords = isSplitActive
    ? macroStats.meccan.avgAyahLengthAnalyticalUnits ?? macroStats.meccan.avgAyahLengthWords
    : macroStats.meccan.avgAyahLengthWords;
  const effectiveMedinanAvgWords = isSplitActive
    ? macroStats.medinan.avgAyahLengthAnalyticalUnits ?? macroStats.medinan.avgAyahLengthWords
    : macroStats.medinan.avgAyahLengthWords;

  const meccanPctSurahs = Number(((macroStats.meccan.surahsCount / (macroStats.totalSurahs || 1)) * 100).toFixed(2));
  const medinanPctSurahs = Number(((macroStats.medinan.surahsCount / (macroStats.totalSurahs || 1)) * 100).toFixed(2));
  const meccanPctWords = Number(((effectiveMeccanWords / (effectiveTotalQuranWords || 1)) * 100).toFixed(2));
  const medinanPctWords = Number(((effectiveMedinanWords / (effectiveTotalQuranWords || 1)) * 100).toFixed(2));

  const sortedLetters = (Object.entries(letterStats.globalStats) as [string, GlobalLetterStat][])
    .map(([letter, data]) => {
      const count = data.totalOccurrences || 0;
      const pct = Number(((count / totalAllChars) * 100).toFixed(2));
      return {
        letter,
        name: data.name || letterStats.letterNames[letter] || letter,
        count,
        percentage: pct,
        maxSurah: data.maxSurah,
        minSurah: data.minSurah,
        surahsWithZeroCount: data.surahsWithZeroCount ?? 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  const totalLettersCategories = letterStats.letters?.length || sortedLetters.length;
  const useTopLimit = scope === 'filtered' && topLettersLimit > 0 && topLettersLimit < totalLettersCategories;
  const lettersToExport = useTopLimit ? sortedLetters.slice(0, topLettersLimit) : sortedLetters;

  const getSurahWordValue = (s: SurahData) =>
    isSplitActive ? s.totalAnalyticalUnits ?? s.totalWords : s.totalWords;
  const longestSurahs = [...surahs].sort((a, b) => getSurahWordValue(b) - getSurahWordValue(a)).slice(0, 5);
  const shortestSurahs = [...surahs].sort((a, b) => getSurahWordValue(a) - getSurahWordValue(b)).slice(0, 5);

  const binCounts = CANONICAL_HISTOGRAM_BINS.map(() => 0);
  let verseLengthSum = 0;
  let verseCountTotal = 0;
  const verseLengthValuesForStats: number[] = [];
  const charBinCounts = CANONICAL_HISTOGRAM_BINS.map(() => 0);
  let charLengthSum = 0;
  let histogramSourceNote = 'مُجمّع من توزيع histogramBins للسور الـ 114.';

  if (corpus && corpus.length > 0) {
    histogramSourceNote = isSplitActive
      ? `محسوب مباشرة من متن آيات ${mushaf.name} وفق ${getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy)}.`
      : `محسوب مباشرة من متن آيات ${mushaf.name} وفق التقطيع الإملائي القياسي.`;
    const charRanges = [
      [1, 25],
      [26, 50],
      [51, 75],
      [76, 100],
      [101, 150],
      [151, 250],
      [251, 99999],
    ];
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const raw = a.textUthmani || a.textSimple || '';
        const wLen = isSplitActive
          ? tokenizeStatisticalUnits(raw, activeProfile).length
          : tokenizeOriginalQuranWords(raw).length;
        const cLen = analyzeTextWithStandard(raw, activeProfile).totalUnits;
        verseLengthSum += wLen;
        charLengthSum += cLen;
        verseCountTotal++;
        verseLengthValuesForStats.push(wLen);

        for (let bi = 0; bi < CANONICAL_HISTOGRAM_BINS.length; bi++) {
          const b = CANONICAL_HISTOGRAM_BINS[bi];
          if (wLen >= b.min && wLen <= b.max) {
            binCounts[bi]++;
            break;
          }
        }
        for (let bi = 0; bi < charRanges.length; bi++) {
          if (cLen >= charRanges[bi][0] && cLen <= charRanges[bi][1]) {
            charBinCounts[bi]++;
            break;
          }
        }
      }
    }
  } else {
    for (const s of surahs) {
      for (const b of s.ayahs?.histogramBins ?? []) {
        const idx = CANONICAL_HISTOGRAM_BINS.findIndex((cb) => cb.range === b.range);
        if (idx >= 0) {
          binCounts[idx] += b.count;
          verseCountTotal += b.count;
        }
      }
    }
    verseLengthSum = effectiveTotalQuranWords;
    charLengthSum = effectiveTotalChars;
  }

  let cumulativeCount = 0;
  const verseLengthHistRows: ExportRow[] = CANONICAL_HISTOGRAM_BINS.map((b, idx) => {
    const count = binCounts[idx];
    cumulativeCount += count;
    const pct = verseCountTotal > 0 ? Number(((count / verseCountTotal) * 100).toFixed(2)) : 0;
    const cumPct = verseCountTotal > 0 ? Number(((cumulativeCount / verseCountTotal) * 100).toFixed(2)) : 0;
    return {
      order: idx + 1,
      range: b.range,
      min: b.min,
      max: b.max === 9999 ? null : b.max,
      count,
      percentage: pct,
      cumulativeCount,
      cumulativePercent: cumPct,
    };
  });

  const globalMeanWords = verseCountTotal > 0 ? Number((verseLengthSum / verseCountTotal).toFixed(2)) : 0;
  let globalMedianWords: number | null = null;
  if (verseLengthValuesForStats.length > 0) {
    const sorted = [...verseLengthValuesForStats].sort((a, b) => a - b);
    const n = sorted.length;
    globalMedianWords = n % 2 === 0 ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2 : sorted[Math.floor(n / 2)];
  }

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'mushaf', label: 'المصحف النشط', value: mushaf.name, type: 'text' },
    { key: 'count_system', label: 'نظام العد', value: countSystem, type: 'text' },
    { key: 'standard', label: 'المعيار الإحصائي', value: statisticalStandard.name, type: 'text' },
    { key: 'total_surahs', label: 'إجمالي السور', value: macroStats.totalSurahs, type: 'integer' },
    { key: 'total_verses', label: 'إجمالي الآيات', value: macroStats.totalQuranVerses, type: 'integer' },
    { key: 'total_words', label: `إجمالي ${wordUnitLabel}`, value: effectiveTotalQuranWords, type: 'integer' },
    { key: 'total_chars', label: isBaselineActive ? 'إجمالي الحروف (الرسم الكانوني)' : `إجمالي الوحدات (${statisticalStandard.name})`, value: effectiveTotalChars, type: 'integer' },
    { key: 'avg_words_per_ayah', label: `متوسط طول الآية (${wordUnitLabel})`, value: globalMeanWords, type: 'number' },
    { key: 'median_words_per_ayah', label: `وسيط طول الآية (${wordUnitLabel})`, value: globalMedianWords, type: 'number' },
  ];

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'macro_indicators',
      title: 'المؤشرات الإحصائية العامة للقرآن الكريم',
      columns: [
        { key: 'indicator', label: 'المؤشر', type: 'text' },
        { key: 'value', label: 'القيمة', type: 'number', precision: 2 },
        { key: 'unit', label: 'الوحدة', type: 'text' },
        { key: 'note', label: 'ملاحظة', type: 'text' },
      ],
      rows: [
        { indicator: 'إجمالي السور', value: macroStats.totalSurahs, unit: 'سورة', note: `${macroStats.meccan.surahsCount} مكية · ${macroStats.medinan.surahsCount} مدنية` },
        { indicator: 'إجمالي الآيات', value: macroStats.totalQuranVerses, unit: 'آية', note: `وفق عد ${countSystem}` },
        {
          indicator: isSplitActive ? `إجمالي الوحدات (${getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy)})` : 'إجمالي الكلمات',
          value: effectiveTotalQuranWords,
          unit: wordUnitLabel,
          note: isSplitActive ? `الأصل بالفراغات: ${macroStats.totalQuranWords.toLocaleString('en-US')} كلمة` : 'التقطيع الرسمي بالفراغات',
        },
        ...(isSplitActive
          ? [{ indicator: 'إجمالي الكلمات الأصلية بالفراغات', value: macroStats.totalQuranWords, unit: 'كلمة', note: 'مرجع للمقارنة' }]
          : []),
        {
          indicator: isBaselineActive ? 'إجمالي الحروف الكانونية' : `إجمالي الوحدات (${activeProfile.name})`,
          value: effectiveTotalChars,
          unit: isBaselineActive ? 'حرف' : 'وحدة إحصائية',
          note: `${totalLettersCategories} فئة إحصائية`,
        },
        {
          indicator: `معدل ${wordUnitLabel} لكل آية`,
          value: Number((effectiveTotalQuranWords / (macroStats.totalQuranVerses || 1)).toFixed(2)),
          unit: `${wordUnitLabel}/آية`,
          note: '',
        },
        {
          indicator: `معدل الحروف لكل ${isSplitActive ? 'وحدة' : 'كلمة'}`,
          value: Number((effectiveTotalChars / (effectiveTotalQuranWords || 1)).toFixed(2)),
          unit: isSplitActive ? 'حرف/وحدة' : 'حرف/كلمة',
          note: '',
        },
        ...(globalMedianWords !== null
          ? [{ indicator: `وسيط طول الآية (${wordUnitLabel})`, value: globalMedianWords, unit: wordUnitLabel, note: 'القيمة المنصفة لأطوال الآيات' }]
          : []),
      ],
      totalAvailableRows: isSplitActive ? 8 : 7,
    },
    {
      id: 'meccan_medinan_stats',
      title: 'توزيع السور المكية والمدنية ومقارنة المؤشرات',
      columns: [
        { key: 'metric', label: 'المؤشر', type: 'text' },
        { key: 'meccan', label: 'المكي', type: 'number', precision: 2 },
        { key: 'medinan', label: 'المدني', type: 'number', precision: 2 },
        { key: 'unit', label: 'الوحدة', type: 'text' },
      ],
      rows: [
        { metric: 'عدد السور', meccan: macroStats.meccan.surahsCount, medinan: macroStats.medinan.surahsCount, unit: 'سورة' },
        { metric: 'نسبة السور (%)', meccan: meccanPctSurahs, medinan: medinanPctSurahs, unit: '%' },
        { metric: 'عدد الآيات', meccan: macroStats.meccan.totalVerses, medinan: macroStats.medinan.totalVerses, unit: 'آية' },
        { metric: `عدد ${wordUnitLabel}`, meccan: effectiveMeccanWords, medinan: effectiveMedinanWords, unit: wordUnitLabel },
        { metric: `نسبة ${wordUnitLabel} (%)`, meccan: meccanPctWords, medinan: medinanPctWords, unit: '%' },
        { metric: 'متوسط طول الآية', meccan: Number(effectiveMeccanAvgWords.toFixed(2)), medinan: Number(effectiveMedinanAvgWords.toFixed(2)), unit: wordUnitLabel },
        { metric: 'متوسط آيات السورة', meccan: Number(macroStats.meccan.avgVersesPerSurah.toFixed(2)), medinan: Number(macroStats.medinan.avgVersesPerSurah.toFixed(2)), unit: 'آية' },
        { metric: 'إجمالي الحروف/الوحدات', meccan: macroStats.meccan.totalChars, medinan: macroStats.medinan.totalChars, unit: 'حرف' },
      ],
      totalAvailableRows: 8,
    },
    {
      id: 'frequent_letters',
      title: useTopLimit
        ? `أعلى ${lettersToExport.length} حروف/فئات تكراراً`
        : `تواتر جميع الحروف/الفئات (${lettersToExport.length})`,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer' },
        { key: 'letter', label: 'الحرف / الفئة', type: 'text' },
        { key: 'name', label: 'الاسم', type: 'text' },
        { key: 'count', label: 'التكرار الكلي', type: 'integer' },
        { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'maxSurahName', label: 'أعلى سورة تركيزاً', type: 'text' },
        { key: 'maxSurahPct', label: 'نسبة أعلى سورة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'surahsWithZeroCount', label: 'سور غاب عنها الحرف', type: 'integer' },
      ],
      rows: lettersToExport.map((l, idx) => ({
        rank: idx + 1,
        letter: l.letter,
        name: l.name,
        count: l.count,
        percentage: l.percentage,
        maxSurahName: l.maxSurah ? formatSurahName(l.maxSurah.name) : '',
        maxSurahPct: l.maxSurah ? l.maxSurah.percentage : null,
        surahsWithZeroCount: l.surahsWithZeroCount,
      })),
      totalAvailableRows: sortedLetters.length,
    },
    {
      id: 'longest_surahs',
      title: `أطول 5 سور (حسب ${wordUnitLabel})`,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer' },
        { key: 'number', label: 'رقم السورة', type: 'integer' },
        { key: 'name', label: 'السورة', type: 'text' },
        { key: 'revelationType', label: 'النزول', type: 'text' },
        { key: 'totalAyahs', label: 'الآيات', type: 'integer' },
        { key: 'words', label: wordUnitLabel, type: 'integer' },
        { key: 'totalChars', label: 'الحروف/الوحدات', type: 'integer' },
      ],
      rows: longestSurahs.map((s, idx) => ({
        rank: idx + 1,
        number: s.number,
        name: formatSurahName(s.name),
        revelationType: s.isMeccan ? 'مكية' : 'مدنية',
        totalAyahs: s.totalAyahs,
        words: getSurahWordValue(s),
        totalChars: s.totalChars,
      })),
      totalAvailableRows: longestSurahs.length,
    },
    {
      id: 'shortest_surahs',
      title: `أوجز 5 سور (حسب ${wordUnitLabel})`,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer' },
        { key: 'number', label: 'رقم السورة', type: 'integer' },
        { key: 'name', label: 'السورة', type: 'text' },
        { key: 'revelationType', label: 'النزول', type: 'text' },
        { key: 'totalAyahs', label: 'الآيات', type: 'integer' },
        { key: 'words', label: wordUnitLabel, type: 'integer' },
        { key: 'totalChars', label: 'الحروف/الوحدات', type: 'integer' },
      ],
      rows: shortestSurahs.map((s, idx) => ({
        rank: idx + 1,
        number: s.number,
        name: formatSurahName(s.name),
        revelationType: s.isMeccan ? 'مكية' : 'مدنية',
        totalAyahs: s.totalAyahs,
        words: getSurahWordValue(s),
        totalChars: s.totalChars,
      })),
      totalAvailableRows: shortestSurahs.length,
    },
    {
      id: 'verse_length_histogram',
      title: `مخطط توزيع أطوال الآيات (${wordUnitLabel})`,
      description: histogramSourceNote,
      columns: [
        { key: 'order', label: 'م', type: 'integer' },
        { key: 'range', label: `فئة الطول (${wordUnitLabel})`, type: 'text' },
        { key: 'min', label: 'الحد الأدنى', type: 'integer' },
        { key: 'max', label: 'الحد الأقصى', type: 'integer' },
        { key: 'count', label: 'عدد الآيات', type: 'integer' },
        { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'cumulativeCount', label: 'المجموع التراكمي', type: 'integer' },
        { key: 'cumulativePercent', label: 'النسبة التراكمية (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: verseLengthHistRows,
      totalAvailableRows: verseLengthHistRows.length,
    },
  ];

  if (corpus && corpus.length > 0) {
    const charLabels = ['1-25', '26-50', '51-75', '76-100', '101-150', '151-250', '251+'];
    let cumChars = 0;
    seriesTables.push({
      id: 'verse_length_chars_hist',
      title: 'مخطط توزيع أطوال الآيات (بالحروف/الوحدات)',
      description: `محسوب مباشرة من متن آيات ${mushaf.name} بمتوسط ${(charLengthSum / Math.max(1, verseCountTotal)).toFixed(2)} وحدة حرفية لكل آية.`,
      columns: [
        { key: 'order', label: 'م', type: 'integer' },
        { key: 'range', label: 'فئة الطول (حرف/وحدة)', type: 'text' },
        { key: 'count', label: 'عدد الآيات', type: 'integer' },
        { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'cumulativeCount', label: 'المجموع التراكمي', type: 'integer' },
        { key: 'cumulativePercent', label: 'النسبة التراكمية (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: charLabels.map((range, idx) => {
        const count = charBinCounts[idx];
        cumChars += count;
        return {
          order: idx + 1,
          range,
          count,
          percentage: verseCountTotal > 0 ? Number(((count / verseCountTotal) * 100).toFixed(2)) : 0,
          cumulativeCount: cumChars,
          cumulativePercent: verseCountTotal > 0 ? Number(((cumChars / verseCountTotal) * 100).toFixed(2)) : 0,
        };
      }),
      totalAvailableRows: charLabels.length,
    });
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'dashboard',
      labName: 'لوحة المؤشرات الإحصائية العامة',
      reportTitle: 'تقرير لوحة المؤشرات الإحصائية العامة للقرآن الكريم',
      reportSubtitle: `${mushaf.name} · ${statisticalStandard.name}`,
      mushaf,
      statisticalStandard,
      settings: {
        countSystem,
        isBaselineActive,
        isAnalyticalSplitActive: isSplitActive,
        tokenizationStrategy: activeProfile.wordRules.tokenizationStrategy,
      },
      filters: {
        topLettersLimit: useTopLimit ? topLettersLimit : 'الكل',
      },
      scope,
      exportedCount: lettersToExport.length,
      totalAvailableCount: sortedLetters.length,
      notes: [
        `تم تضمين بيانات المصحف (${mushaf.name} — عد ${countSystem}) والمعيار الإحصائي النشط (${statisticalStandard.name}).`,
        histogramSourceNote,
      ],
    }),
    summaryMetrics,
    seriesTables,
  };
}

// ============================================================================
// 3. SurahExplorer
// ============================================================================

export interface SurahExplorerExportInput {
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  isSplitActive: boolean;
  allSurahs: readonly SurahData[];
  filteredSurahs: readonly SurahData[];
  searchTerm: string;
  filterType: 'all' | 'Meccan' | 'Medinan';
  lengthFilter: 'all' | 'short' | 'medium' | 'long';
  featureFilter: 'all' | 'absent' | 'complete' | 'uniform' | 'high-diversity';
  filterCluster: number | 'fatihah' | 'all';
  sortBy: string;
  spectrumMetric: string;
}

export function buildSurahExplorerExportPayload(
  input: SurahExplorerExportInput
): AnalyticsExportPayload {
  const {
    scope,
    mushaf,
    statisticalStandard,
    isSplitActive,
    allSurahs,
    filteredSurahs,
    searchTerm,
    filterType,
    lengthFilter,
    featureFilter,
    filterCluster,
    sortBy,
    spectrumMetric,
  } = input;

  const isFiltered = scope === 'filtered';
  const targetSurahs = isFiltered ? filteredSurahs : allSurahs;
  const scriptHint = getScriptHint(mushaf);

  const getWords = (s: SurahData) =>
    isSplitActive ? s.totalAnalyticalUnits ?? s.totalWords : s.totalWords;
  const getTTR = (s: SurahData) =>
    isSplitActive ? s.analyticalVocabularyDiversity ?? s.vocabularyDiversity : s.vocabularyDiversity;
  const getAvgWords = (s: SurahData) =>
    isSplitActive ? s.avgAyahLengthAnalyticalUnits ?? s.avgAyahLengthWords : s.avgAyahLengthWords;
  const wordLabel = isSplitActive ? 'الوحدات الكلامية' : 'الكلمات';

  const exclusions: Array<{ type: string; label: string; detail?: string }> = [];
  if (isFiltered) {
    if (searchTerm.trim()) {
      exclusions.push({ type: 'search', label: 'بحث نصي نشط', detail: searchTerm.trim() });
    }
    if (filterType !== 'all') {
      exclusions.push({
        type: 'revelation_type',
        label: 'تصفية نوع النزول',
        detail: filterType === 'Meccan' ? 'مكية فقط' : 'مدنية فقط',
      });
    }
    if (lengthFilter !== 'all') {
      exclusions.push({ type: 'length_filter', label: 'تصفية طول السورة', detail: lengthFilter });
    }
    if (featureFilter !== 'all') {
      exclusions.push({ type: 'feature_filter', label: 'تصفية الخصائص البنيوية', detail: featureFilter });
    }
    if (filterCluster !== 'all') {
      exclusions.push({
        type: 'cluster_filter',
        label: 'تصفية عنقود تحزيب الصحابة',
        detail: filterCluster === 'fatihah' ? 'الفاتحة (مستقلة)' : `عنقود ${filterCluster}`,
      });
    }
  }

  let grandAyahs = 0;
  let grandWords = 0;
  let grandChars = 0;
  let meccanCount = 0;
  let medinanCount = 0;
  let completeCount = 0;
  let absentCount = 0;
  let uniformCount = 0;
  for (const s of targetSurahs) {
    grandAyahs += s.totalAyahs;
    grandWords += getWords(s);
    grandChars += s.totalChars;
    if (s.isMeccan) meccanCount++;
    else medinanCount++;
    if (s.letters.absentCount === 0) completeCount++;
    else absentCount++;
    if (s.isUniform) uniformCount++;
  }

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'mushaf', label: 'المصحف النشط', value: mushaf.name, type: 'text' },
    { key: 'standard', label: 'المعيار الإحصائي', value: statisticalStandard.name, type: 'text' },
    { key: 'exported_surahs', label: 'عدد السور المصدّرة', value: targetSurahs.length, type: 'integer' },
    { key: 'grand_ayahs', label: 'إجمالي الآيات', value: grandAyahs, type: 'integer' },
    { key: 'grand_words', label: `إجمالي ${wordLabel}`, value: grandWords, type: 'integer' },
    { key: 'grand_chars', label: 'إجمالي الحروف/الوحدات', value: grandChars, type: 'integer' },
    { key: 'meccan_count', label: 'السور المكية', value: meccanCount, type: 'integer' },
    { key: 'medinan_count', label: 'السور المدنية', value: medinanCount, type: 'integer' },
    { key: 'complete_letters', label: 'كاملة الحروف', value: completeCount, type: 'integer' },
  ];

  const directoryRows: ExportRow[] = targetSurahs.map((s, idx) => {
    const clusterInfo = getSurahClusterDisplayInfo(s.number);
    const top3 = Object.entries(s.letters.plainPercentages)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 3)
      .map(([ltr, pct]) => `${ltr} (${Number(pct).toFixed(2)}%)`)
      .join('، ');

    return {
      order: idx + 1,
      number: s.number,
      name: formatSurahName(s.name),
      englishName: s.englishName,
      revelationType: s.isMeccan ? 'مكية' : 'مدنية',
      revelationOrder: s.revelationOrder ?? null,
      cluster: clusterInfo.shortLabel,
      totalAyahs: s.totalAyahs,
      totalWords: getWords(s),
      totalChars: s.totalChars,
      uniqueWordsCount: isSplitActive
        ? s.uniqueAnalyticalUnitsCount ?? s.uniqueWordsCount
        : s.uniqueWordsCount,
      vocabularyDiversity: Number(getTTR(s).toFixed(2)),
      avgWordLength: Number(
        (isSplitActive ? s.avgAnalyticalUnitLength ?? s.avgWordLength : s.avgWordLength).toFixed(2)
      ),
      avgAyahLengthWords: Number(getAvgWords(s).toFixed(2)),
      avgAyahLengthChars: Number(s.avgAyahLengthChars.toFixed(2)),
      verseLengthStdDev: Number(s.verseLengthStdDev.toFixed(2)),
      isUniform: s.isUniform,
      absentCount: s.letters.absentCount,
      absentLetters: (s.letters.absentLetters || []).join('، '),
      top3Letters: top3,
    };
  });

  const extremesRows: ExportRow[] = targetSurahs.map((s) => ({
    number: s.number,
    name: formatSurahName(s.name),
    shortestAyahNumber: s.ayahs?.shortestAyah?.numberInSurah ?? null,
    shortestAyahWords: s.ayahs?.shortestAyah?.wordCount ?? null,
    shortestAyahText: s.ayahs?.shortestAyah?.textUthmani ?? '',
    longestAyahNumber: s.ayahs?.longestAyah?.numberInSurah ?? null,
    longestAyahWords: s.ayahs?.longestAyah?.wordCount ?? null,
    longestAyahText: s.ayahs?.longestAyah?.textUthmani ?? '',
  }));

  const exportedNumbers = new Set(targetSurahs.map((s) => s.number));
  const clusterRows: ExportRow[] = [
    {
      clusterId: 'fatihah',
      label: 'سورة الفاتحة (مستقلة)',
      surahsCount: exportedNumbers.has(1) ? 1 : 0,
      totalAyahs: targetSurahs.filter((s) => s.number === 1).reduce((a, b) => a + b.totalAyahs, 0),
      totalWords: targetSurahs.filter((s) => s.number === 1).reduce((a, b) => a + getWords(b), 0),
    },
    ...SAHABA_CLUSTERS.map((c) => {
      const inCluster = targetSurahs.filter((s) => c.surahNumbers.includes(s.number));
      return {
        clusterId: String(c.id),
        label: `عنقود ${c.id} (${c.traditionalLabel})`,
        surahsCount: inCluster.length,
        totalAyahs: inCluster.reduce((a, b) => a + b.totalAyahs, 0),
        totalWords: inCluster.reduce((a, b) => a + getWords(b), 0),
      };
    }),
  ];

  const macroSummaryRows: ExportRow[] = [
    { metric: 'عدد السور', value: targetSurahs.length, unit: 'سورة' },
    { metric: 'عدد السور المكية', value: meccanCount, unit: 'سورة' },
    { metric: 'عدد السور المدنية', value: medinanCount, unit: 'سورة' },
    { metric: 'إجمالي الآيات', value: grandAyahs, unit: 'آية' },
    { metric: `إجمالي ${wordLabel}`, value: grandWords, unit: isSplitActive ? 'وحدة' : 'كلمة' },
    { metric: 'إجمالي الحروف/الوحدات', value: grandChars, unit: 'حرف' },
    { metric: 'سور كاملة الحروف', value: completeCount, unit: 'سورة' },
    { metric: 'سور ذات حروف غائبة', value: absentCount, unit: 'سورة' },
    { metric: 'سور منتظمة الإيقاع', value: uniformCount, unit: 'سورة' },
  ];

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'surahs_directory',
      title: isFiltered
        ? `فهرس السور المصفّاة (${targetSurahs.length} من ${allSurahs.length})`
        : `فهرس جميع السور (${targetSurahs.length})`,
      columns: [
        { key: 'order', label: 'الترتيب المعروض', type: 'integer' },
        { key: 'number', label: 'رقم السورة', type: 'integer' },
        { key: 'name', label: 'اسم السورة', type: 'text' },
        { key: 'englishName', label: 'الاسم الإنجليزي', type: 'text' },
        { key: 'revelationType', label: 'مكان النزول', type: 'text' },
        { key: 'revelationOrder', label: 'ترتيب النزول', type: 'integer' },
        { key: 'cluster', label: 'عنقود التحزيب', type: 'text' },
        { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
        { key: 'totalWords', label: wordLabel, type: 'integer' },
        { key: 'totalChars', label: 'الحروف/الوحدات', type: 'integer' },
        { key: 'uniqueWordsCount', label: 'الكلمات الفريدة', type: 'integer' },
        { key: 'vocabularyDiversity', label: 'التنوع المعجمي TTR (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'avgWordLength', label: 'متوسط طول الكلمة', type: 'number', precision: 2 },
        { key: 'avgAyahLengthWords', label: 'متوسط طول الآية (كلمات)', type: 'number', precision: 2 },
        { key: 'avgAyahLengthChars', label: 'متوسط طول الآية (حروف)', type: 'number', precision: 2 },
        { key: 'verseLengthStdDev', label: 'انحراف أطوال الآيات (σ)', type: 'number', precision: 2 },
        { key: 'isUniform', label: 'إيقاع منتظم', type: 'boolean' },
        { key: 'absentCount', label: 'عدد الحروف الغائبة', type: 'integer' },
        { key: 'absentLetters', label: 'الحروف الغائبة', type: 'text' },
        { key: 'top3Letters', label: 'أعلى 3 حروف', type: 'text' },
      ],
      rows: directoryRows,
      totalAvailableRows: allSurahs.length,
    },
    {
      id: 'surah_ayah_extremes',
      title: `أقصر وأطول آية في السور المصدّرة (${extremesRows.length})`,
      columns: [
        { key: 'number', label: 'رقم السورة', type: 'integer' },
        { key: 'name', label: 'السورة', type: 'text' },
        { key: 'shortestAyahNumber', label: 'رقم أقصر آية', type: 'integer' },
        { key: 'shortestAyahWords', label: 'كلمات أقصر آية', type: 'integer' },
        { key: 'shortestAyahText', label: 'نص أقصر آية (حرفي)', type: 'quran_text', scriptHint },
        { key: 'longestAyahNumber', label: 'رقم أطول آية', type: 'integer' },
        { key: 'longestAyahWords', label: 'كلمات أطول آية', type: 'integer' },
        { key: 'longestAyahText', label: 'نص أطول آية (حرفي)', type: 'quran_text', scriptHint },
      ],
      rows: extremesRows,
      totalAvailableRows: allSurahs.length,
    },
    {
      id: 'sahaba_clusters_summary',
      title: 'توزيع السور المصدّرة عبر تحزيب الصحابة',
      columns: [
        { key: 'clusterId', label: 'رمز العنقود', type: 'text' },
        { key: 'label', label: 'العنقود النبوي', type: 'text' },
        { key: 'surahsCount', label: 'عدد السور', type: 'integer' },
        { key: 'totalAyahs', label: 'إجمالي الآيات', type: 'integer' },
        { key: 'totalWords', label: `إجمالي ${wordLabel}`, type: 'integer' },
      ],
      rows: clusterRows,
      totalAvailableRows: clusterRows.length,
    },
    {
      id: 'explorer_macro_summary',
      title: 'ملخص المؤشرات الكلية لنطاق التصدير',
      columns: [
        { key: 'metric', label: 'المؤشر', type: 'text' },
        { key: 'value', label: 'القيمة', type: 'integer' },
        { key: 'unit', label: 'الوحدة', type: 'text' },
      ],
      rows: macroSummaryRows,
      totalAvailableRows: macroSummaryRows.length,
    },
  ];

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'surah-explorer',
      labName: 'فهرس السور الـ 114',
      reportTitle: isFiltered
        ? `تقرير فهرس السور (النتائج المصفّاة: ${targetSurahs.length} سورة)`
        : 'تقرير فهرس السور الكامل (114 سورة)',
      reportSubtitle: `${mushaf.name} · ${statisticalStandard.name}`,
      mushaf,
      statisticalStandard,
      query: isFiltered && searchTerm.trim() ? searchTerm.trim() : undefined,
      settings: {
        isAnalyticalSplitActive: isSplitActive,
        spectrumMetric,
      },
      filters: {
        searchTerm: searchTerm.trim() || null,
        filterType,
        lengthFilter,
        featureFilter,
        filterCluster: String(filterCluster),
        sortBy,
      },
      exclusions: exclusions.length > 0 ? exclusions : undefined,
      scope,
      exportedCount: targetSurahs.length,
      totalAvailableCount: allSurahs.length,
      notes: [
        isFiltered
          ? `يعكس هذا التصدير النتائج المصفّاة والترتيب النشط (${sortBy}).`
          : 'يشمل هذا التصدير جميع السور الـ 114 بالترتيب المصحفي الكانوني دون تصفية.',
        'النصوص القرآنية لأقصر وأطول آية محفوظة حرفياً في ورقة مستقلة دون أي تعديل.',
      ],
    }),
    summaryMetrics,
    seriesTables,
  };
}
