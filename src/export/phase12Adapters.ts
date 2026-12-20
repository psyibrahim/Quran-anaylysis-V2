/**
 * phase12Adapters.ts
 * Pure, DOM-free export payload builders for Phase 12:
 * - LetterRankingModal
 * - WordVersesModal (default & rhyme-reference)
 * - RhymeVersesModal
 * - VerseWordBreakdownModal
 * - FormOccurrencesModal
 * - SurahDetailModal (all 7 tabs: letters, verse-letters, verse-heatmap, words, ayahs, golden; similarity reuses SurahSimilarityExplorer)
 *
 * Strictly preserves verbatim Quranic text, native numeric types, active filters/sorts/exclusions,
 * and never recalculates research metrics differently from the UI.
 */

import { formatSurahName } from '../utils/arabic';
import { createExportMetadata } from './exportMetadata';
import type {
  AnalyticsExportPayload,
  ExportMushafMeta,
  ExportScope,
  ExportScriptHint,
  ExportSectionTable,
  ExportStandardMeta,
} from './exportTypes';

function resolveScriptHint(mushaf?: ExportMushafMeta): ExportScriptHint {
  if (!mushaf) return 'hafs';
  if (mushaf.riwayah === 'warsh' || mushaf.id === 'madani') return 'warsh';
  return 'hafs';
}

/* ============================================================================
 * 1. LetterRankingModal
 * ========================================================================== */

export interface LetterRankingExportItem {
  surahNumber: number;
  surahName: string;
  revelationType: 'مكية' | 'مدنية';
  count: number;
  percentage: number;
  totalLettersDenom: number;
  totalWords: number;
  totalAnalyticalUnits?: number;
}

export interface LetterRankingExportInput {
  letter: string;
  letterName: string;
  metric: 'count' | 'percentage';
  sortOrder: 'desc' | 'asc';
  typeFilter: 'all' | 'Meccan' | 'Medinan';
  excludeZeroCount: boolean;
  searchQuery: string;
  categoriesCount: number;
  isSplitActive: boolean;
  totalOccurrences: number;
  presentCount: number;
  zeroCount: number;
  maxCount?: { surahName: string; count: number; pct: number } | null;
  minCount?: { surahName: string; count: number; pct: number; tiedCount: number } | null;
  maxPct?: { surahName: string; count: number; pct: number } | null;
  minPct?: { surahName: string; count: number; pct: number; tiedCount: number } | null;
  zeroSurahs: Array<{ number: number; name: string; revelationType: 'مكية' | 'مدنية' }>;
  rankedSurahs: LetterRankingExportItem[];
  totalAvailableCount: number;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}

export function buildLetterRankingExportPayload(input: LetterRankingExportInput): AnalyticsExportPayload {
  const activeFilters: Record<string, string | number | boolean | string[] | null> = {
    metric: input.metric === 'count' ? 'التعداد الحقيقي' : 'النسبة المئوية (%)',
    sortOrder: input.sortOrder === 'desc' ? 'تنازلي' : 'تصاعدي',
    typeFilter: input.typeFilter === 'all' ? 'الكل' : input.typeFilter === 'Meccan' ? 'مكية' : 'مدنية',
    excludeZeroCount: input.excludeZeroCount,
    searchQuery: input.searchQuery.trim() || null,
  };

  const exclusions: Array<{ type: string; label: string; detail?: string }> = [];
  if (input.excludeZeroCount && input.zeroCount > 0) {
    exclusions.push({
      type: 'zero_count',
      label: 'استبعاد السور الخالية (تكرار = 0)',
      detail: `${input.zeroCount} سورة`,
    });
  }
  if (input.typeFilter !== 'all') {
    exclusions.push({
      type: 'revelation_type',
      label: input.typeFilter === 'Meccan' ? 'عرض السور المكية فقط' : 'عرض السور المدنية فقط',
    });
  }

  const extremesTable: ExportSectionTable = {
    id: 'letter_ranking_extremes',
    title: `الحدود القصوى والدنيا لحرف «${input.letter}» (${input.letterName})`,
    columns: [
      { key: 'metricLabel', label: 'المؤشر', type: 'text' },
      { key: 'surahName', label: 'السورة', type: 'text' },
      { key: 'count', label: 'التكرار', type: 'integer' },
      { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'tiedCount', label: 'عدد السور المتعادلة', type: 'integer' },
    ],
    rows: [
      input.maxCount
        ? {
            metricLabel: 'الأكثر تكراراً (بالتعداد الفعلي)',
            surahName: formatSurahName(input.maxCount.surahName),
            count: input.maxCount.count,
            percentage: input.maxCount.pct,
            tiedCount: 1,
          }
        : null,
      input.minCount
        ? {
            metricLabel: 'الأقل تكراراً (غير صفرية > 0)',
            surahName: formatSurahName(input.minCount.surahName),
            count: input.minCount.count,
            percentage: input.minCount.pct,
            tiedCount: input.minCount.tiedCount,
          }
        : null,
      input.maxPct
        ? {
            metricLabel: 'الأعلى نسبة مئوية (%)',
            surahName: formatSurahName(input.maxPct.surahName),
            count: input.maxPct.count,
            percentage: input.maxPct.pct,
            tiedCount: 1,
          }
        : null,
      input.minPct
        ? {
            metricLabel: 'الأدنى نسبة (غير صفرية > 0)',
            surahName: formatSurahName(input.minPct.surahName),
            count: input.minPct.count,
            percentage: input.minPct.pct,
            tiedCount: input.minPct.tiedCount,
          }
        : null,
    ].filter((r): r is NonNullable<typeof r> => r !== null),
  };

  const rankingColumns = [
    { key: 'rank', label: 'الترتيب', type: 'integer' as const },
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' as const },
    { key: 'surahName', label: 'اسم السورة', type: 'text' as const },
    { key: 'revelationType', label: 'النزول', type: 'text' as const },
    { key: 'count', label: 'تكرار الحرف', type: 'integer' as const },
    { key: 'percentage', label: 'النسبة المئوية (%)', type: 'percent' as const, percentScale: '0-100' as const, precision: 2 },
    { key: 'totalLettersDenom', label: 'مقام النسبة (حروف/وحدات السورة)', type: 'integer' as const },
    { key: 'totalWords', label: 'الكلمات الإملائية', type: 'integer' as const },
    ...(input.isSplitActive
      ? [{ key: 'totalAnalyticalUnits', label: 'الوحدات التحليلية', type: 'integer' as const }]
      : []),
  ];

  const rankingTable: ExportSectionTable = {
    id: 'letter_ranking_surahs',
    title: `ترتيب السور بحسب حرف «${input.letter}» (${input.rankedSurahs.length} سورة)`,
    totalAvailableRows: input.totalAvailableCount,
    columns: rankingColumns,
    rows: input.rankedSurahs.map((item, idx) => ({
      rank: idx + 1,
      surahNumber: item.surahNumber,
      surahName: formatSurahName(item.surahName),
      revelationType: item.revelationType,
      count: item.count,
      percentage: item.percentage,
      totalLettersDenom: item.totalLettersDenom,
      totalWords: item.totalWords,
      ...(input.isSplitActive ? { totalAnalyticalUnits: item.totalAnalyticalUnits ?? item.totalWords } : {}),
    })),
  };

  const seriesTables: ExportSectionTable[] = [extremesTable, rankingTable];

  if (input.zeroSurahs.length > 0) {
    seriesTables.push({
      id: 'letter_ranking_zero_surahs',
      title: `السور الخالية من حرف «${input.letter}» (${input.zeroSurahs.length} سورة)`,
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'revelationType', label: 'النزول', type: 'text' },
      ],
      rows: input.zeroSurahs.map((s) => ({
        surahNumber: s.number,
        surahName: formatSurahName(s.name),
        revelationType: s.revelationType,
      })),
    });
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'letter-ranking-modal',
      labName: 'ترتيب السور حسب الحرف',
      subView: `letter-${input.letter}`,
      reportTitle: `ترتيب سور القرآن الكريم بحسب حرف «${input.letter}» (${input.letterName})`,
      reportSubtitle: `${input.metric === 'count' ? 'مُرتب بالتعداد الفعلي' : 'مُرتب بالنسبة المئوية'} · ${input.sortOrder === 'desc' ? 'تنازلي' : 'تصاعدي'} · ${input.categoriesCount} فئة`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: input.searchQuery.trim() || input.letter,
      settings: {
        letter: input.letter,
        metric: input.metric,
        sortOrder: input.sortOrder,
        categoriesCount: input.categoriesCount,
        excludeZeroCount: input.excludeZeroCount,
      },
      filters: activeFilters,
      exclusions,
      scope: input.scope,
      exportedCount: input.rankedSurahs.length,
      totalAvailableCount: input.totalAvailableCount,
    }),
    summaryMetrics: [
      { key: 'letter', label: 'الحرف', value: `${input.letter} (${input.letterName})`, type: 'text' },
      { key: 'total_occurrences', label: 'إجمالي التكرار', value: input.totalOccurrences, type: 'integer' },
      { key: 'present_surahs', label: 'السور الوارد فيها', value: input.presentCount, type: 'integer' },
      { key: 'zero_surahs', label: 'السور الخالية منه', value: input.zeroCount, type: 'integer' },
      { key: 'metric', label: 'معيار الترتيب', value: input.metric === 'count' ? 'التعداد الفعلي' : 'النسبة المئوية (%)', type: 'text' },
      { key: 'sort_order', label: 'اتجاه الترتيب', value: input.sortOrder === 'desc' ? 'تنازلي' : 'تصاعدي', type: 'text' },
      { key: 'exported_count', label: 'السور المصدّرة', value: input.rankedSurahs.length, type: 'integer' },
    ],
    seriesTables,
  };
}

/* ============================================================================
 * 2. WordVersesModal
 * ========================================================================== */

export interface WordVersesExportItem {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  juz: number;
  page: number;
  occurrencesCount: number;
  matchedForms: string;
  textUthmani: string;
}

export interface WordVersesExportInput {
  word: string;
  surahName: string;
  surahNumber: number;
  totalSurahAyahs: number;
  totalOccurrences: number;
  matchingAyahsCount: number;
  coveragePercentage: number;
  excludedNonMatchingCount: number;
  normalizationLevel: string;
  searchMode: string;
  internalSearch: string;
  selectedVariantFilter: string | null;
  mergedVariants: Array<{ variant: string; count: number }>;
  rows: WordVersesExportItem[];
  totalAvailableCount: number;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}

export function buildWordVersesExportPayload(input: WordVersesExportInput): AnalyticsExportPayload {
  const scriptHint = resolveScriptHint(input.mushaf);
  const formattedScope = input.surahName.includes('العنقود')
    ? input.surahName
    : formatSurahName(input.surahName);

  const exclusions: Array<{ type: string; label: string; detail?: string }> = [];
  if (input.excludedNonMatchingCount > 0) {
    exclusions.push({
      type: 'non_matching_ayahs',
      label: 'حصر حصري: استبعاد الآيات غير الحاوية للفظ',
      detail: `${input.excludedNonMatchingCount} آية مستبعدة`,
    });
  }
  if (input.selectedVariantFilter) {
    exclusions.push({
      type: 'variant_filter',
      label: `تصفية الصيغة المدمجة: ${input.selectedVariantFilter}`,
    });
  }
  if (input.internalSearch.trim()) {
    exclusions.push({
      type: 'internal_search',
      label: `بحث داخلي نشط: ${input.internalSearch.trim()}`,
    });
  }

  const seriesTables: ExportSectionTable[] = [];

  if (input.mergedVariants.length > 0) {
    seriesTables.push({
      id: 'word_merged_variants',
      title: `الصيغ المدمجة للفظ «${input.word}» (${input.mergedVariants.length})`,
      columns: [
        { key: 'variant', label: 'الصيغة', type: 'quran_text', scriptHint },
        { key: 'count', label: 'عدد التكرار', type: 'integer' },
        { key: 'isSelected', label: 'مصفّاة حالياً', type: 'boolean' },
      ],
      rows: input.mergedVariants.map((v) => ({
        variant: v.variant,
        count: v.count,
        isSelected: input.selectedVariantFilter === v.variant,
      })),
    });
  }

  seriesTables.push({
    id: 'word_matching_ayahs',
    title: `الشواهد القرآنية للفظ «${input.word}» (${input.rows.length} آية)`,
    totalAvailableRows: input.totalAvailableCount,
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'السورة', type: 'text' },
      { key: 'ayahNumber', label: 'رقم الآية', type: 'integer' },
      { key: 'juz', label: 'الجزء', type: 'integer' },
      { key: 'page', label: 'الصفحة', type: 'integer' },
      { key: 'occurrencesCount', label: 'مرات الورود بالآية', type: 'integer' },
      { key: 'matchedForms', label: 'الصيغ المطابقة', type: 'quran_text', scriptHint },
      { key: 'textUthmani', label: 'نص الآية (رسم المصحف)', type: 'quran_text', scriptHint },
    ],
    rows: input.rows.map((r) => ({
      surahNumber: r.surahNumber,
      surahName: formatSurahName(r.surahName),
      ayahNumber: r.ayahNumber,
      juz: r.juz,
      page: r.page,
      occurrencesCount: r.occurrencesCount,
      matchedForms: r.matchedForms,
      textUthmani: r.textUthmani,
    })),
  });

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'word-verses-modal',
      labName: 'شواهد اللفظ القرآني',
      subView: `surah-${input.surahNumber}`,
      reportTitle: `شواهد لفظ «${input.word}» في ${formattedScope}`,
      reportSubtitle: `حصر حصري لجميع الآيات المطابقة (دون اقتطاع الصفحات)`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: input.internalSearch.trim() ? [input.word, input.internalSearch.trim()] : input.word,
      settings: {
        normalizationLevel: input.normalizationLevel,
        searchMode: input.searchMode,
      },
      filters: {
        selectedVariantFilter: input.selectedVariantFilter,
        internalSearch: input.internalSearch.trim() || null,
      },
      exclusions,
      scope: input.scope,
      exportedCount: input.rows.length,
      totalAvailableCount: input.totalAvailableCount,
    }),
    summaryMetrics: [
      { key: 'target_word', label: 'اللفظ المستهدف', value: input.word, type: 'text' },
      { key: 'scope_label', label: 'النطاق', value: formattedScope, type: 'text' },
      { key: 'total_occurrences', label: 'مرات التكرار', value: input.totalOccurrences, type: 'integer' },
      { key: 'matching_ayahs', label: 'الآيات الحاوية', value: input.matchingAyahsCount, type: 'integer' },
      { key: 'total_scope_ayahs', label: 'إجمالي آيات النطاق', value: input.totalSurahAyahs, type: 'integer' },
      { key: 'coverage_pct', label: 'نسبة التغطية (%)', value: input.coveragePercentage, type: 'number', unit: '%' },
      { key: 'exported_ayahs', label: 'الآيات المصدّرة', value: input.rows.length, type: 'integer' },
      { key: 'normalization_level', label: 'مستوى التطبيع', value: input.normalizationLevel, type: 'text' },
    ],
    seriesTables,
  };
}

/* ============================================================================
 * 3. RhymeVersesModal
 * ========================================================================== */

export interface RhymeVersesExportItem {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  juz: number;
  page: number;
  lastWord: string;
  rawLastWord: string;
  rhymeEnding: string;
  rhymeLetter: string;
  rhymeLetterName: string;
  harakah: string;
  ruleBadge?: string;
  textUthmani: string;
}

export interface RhymeVersesExportInput {
  rhymeTitle: string;
  rhymeValue: string;
  rhymeType: string;
  levelLabel: string;
  effectiveScope: 'surah' | 'corpus';
  scopeLabel: string;
  surahNumber: number;
  totalScopeVerses: number;
  matchCount: number;
  matchPercentage: number;
  activeSubFilter: string;
  selectedSurahFilter: number | 'all';
  internalSearch: string;
  searchMode: string;
  subVariants: Array<{ label: string; count: number }>;
  corpusSurahCounts: Array<{ surahNumber: number; surahName: string; count: number }>;
  rows: RhymeVersesExportItem[];
  totalAvailableCount: number;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}

export function buildRhymeVersesExportPayload(input: RhymeVersesExportInput): AnalyticsExportPayload {
  const scriptHint = resolveScriptHint(input.mushaf);
  const exclusions: Array<{ type: string; label: string }> = [];
  if (input.activeSubFilter !== 'الكل') {
    exclusions.push({ type: 'sub_variant', label: `التفريع الفرعي النشط: ${input.activeSubFilter}` });
  }
  if (input.effectiveScope === 'corpus' && input.selectedSurahFilter !== 'all') {
    exclusions.push({ type: 'surah_filter', label: `تصفية على السورة رقم ${input.selectedSurahFilter}` });
  }
  if (input.internalSearch.trim()) {
    exclusions.push({ type: 'internal_search', label: `بحث داخلي: ${input.internalSearch.trim()}` });
  }

  const seriesTables: ExportSectionTable[] = [];

  if (input.subVariants.length > 1) {
    seriesTables.push({
      id: 'rhyme_sub_variants',
      title: `التفريعات الفرعية للفاصلة (${input.subVariants.length})`,
      columns: [
        { key: 'label', label: 'التفريع', type: 'text' },
        { key: 'count', label: 'عدد الآيات', type: 'integer' },
        { key: 'isSelected', label: 'محدد حالياً', type: 'boolean' },
      ],
      rows: input.subVariants.map((v) => ({
        label: v.label,
        count: v.count,
        isSelected: input.activeSubFilter === v.label,
      })),
    });
  }

  if (input.effectiveScope === 'corpus' && input.corpusSurahCounts.length > 0) {
    seriesTables.push({
      id: 'rhyme_corpus_surahs',
      title: `توزيع الفاصلة عبر السور (${input.corpusSurahCounts.length} سورة)`,
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'السورة', type: 'text' },
        { key: 'count', label: 'عدد الآيات المطابقة', type: 'integer' },
      ],
      rows: input.corpusSurahCounts.map((s) => ({
        surahNumber: s.surahNumber,
        surahName: formatSurahName(s.surahName),
        count: s.count,
      })),
    });
  }

  seriesTables.push({
    id: 'rhyme_matching_ayahs',
    title: `شواهد الفاصلة «${input.rhymeTitle || input.rhymeValue}» (${input.rows.length} آية)`,
    totalAvailableRows: input.totalAvailableCount,
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'السورة', type: 'text' },
      { key: 'ayahNumber', label: 'رقم الآية', type: 'integer' },
      { key: 'juz', label: 'الجزء', type: 'integer' },
      { key: 'page', label: 'الصفحة', type: 'integer' },
      { key: 'rhymeEnding', label: 'الفاصلة', type: 'text' },
      { key: 'rhymeLetter', label: 'حرف الروي', type: 'text' },
      { key: 'rhymeLetterName', label: 'اسم حرف الروي', type: 'text' },
      { key: 'harakah', label: 'الحركة', type: 'text' },
      { key: 'ruleBadge', label: 'القاعدة', type: 'text' },
      { key: 'rawLastWord', label: 'آخر كلمة (رسم المصحف)', type: 'quran_text', scriptHint },
      { key: 'lastWord', label: 'آخر كلمة (مجرد)', type: 'text' },
      { key: 'textUthmani', label: 'نص الآية (رسم المصحف)', type: 'quran_text', scriptHint },
    ],
    rows: input.rows.map((r) => ({
      surahNumber: r.surahNumber,
      surahName: formatSurahName(r.surahName),
      ayahNumber: r.ayahNumber,
      juz: r.juz,
      page: r.page,
      rhymeEnding: r.rhymeEnding,
      rhymeLetter: r.rhymeLetter,
      rhymeLetterName: r.rhymeLetterName,
      harakah: r.harakah,
      ruleBadge: r.ruleBadge || '',
      rawLastWord: r.rawLastWord,
      lastWord: r.lastWord,
      textUthmani: r.textUthmani,
    })),
  });

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'rhyme-verses-modal',
      labName: 'شواهد الفواصل والقوافي',
      subView: input.effectiveScope === 'corpus' ? 'corpus' : `surah-${input.surahNumber}`,
      reportTitle: `شواهد فاصلة «${input.rhymeTitle || input.rhymeValue}» — ${input.scopeLabel}`,
      reportSubtitle: `${input.levelLabel} · تصدير كامل النتائج المصفّاة دون اقتطاع الصفحات`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: input.internalSearch.trim() ? [input.rhymeValue, input.internalSearch.trim()] : input.rhymeValue,
      settings: {
        rhymeType: input.rhymeType,
        effectiveScope: input.effectiveScope,
        searchMode: input.searchMode,
      },
      filters: {
        activeSubFilter: input.activeSubFilter,
        selectedSurahFilter: input.selectedSurahFilter,
        internalSearch: input.internalSearch.trim() || null,
      },
      exclusions,
      scope: input.scope,
      exportedCount: input.rows.length,
      totalAvailableCount: input.totalAvailableCount,
    }),
    summaryMetrics: [
      { key: 'rhyme_title', label: 'الفاصلة', value: input.rhymeTitle || input.rhymeValue, type: 'text' },
      { key: 'scope_label', label: 'النطاق', value: input.scopeLabel, type: 'text' },
      { key: 'level_label', label: 'المستوى', value: input.levelLabel, type: 'text' },
      { key: 'match_count', label: 'الآيات المطابقة', value: input.matchCount, type: 'integer' },
      { key: 'total_scope_verses', label: 'إجمالي آيات النطاق', value: input.totalScopeVerses, type: 'integer' },
      { key: 'match_pct', label: 'نسبة الحضور (%)', value: input.matchPercentage, type: 'number', unit: '%' },
      { key: 'exported_count', label: 'الآيات المصدّرة', value: input.rows.length, type: 'integer' },
    ],
    seriesTables,
  };
}

/* ============================================================================
 * 4. VerseWordBreakdownModal
 * ========================================================================== */

export interface VerseWordBreakdownExportInput {
  surahNumber: number;
  surahName: string;
  activeQuery: string;
  groupingMode: 'exact' | 'affixes' | 'partial';
  searchMode: string;
  focusedFormKey: string | null;
  activeCount: number;
  totalCount: number;
  activeFormsCount: number;
  totalFormsCount: number;
  activeAyahsCount: number;
  forms: Array<{
    key: string;
    activeCount: number;
    totalCount: number;
    ayahsCount: number;
    isExcluded: boolean;
    isFocused: boolean;
  }>;
  rawForms: Array<{
    rawText: string;
    activeCount: number;
    totalCount: number;
    isExcluded: boolean;
  }>;
  groupedAyahs: Array<{
    ayahNumber: number;
    totalOccs: number;
    activeOccs: number;
    excludedOccs: number;
    status: string;
    matchedRawForms: string;
    ayahText: string;
  }>;
  excludedFormKeys: string[];
  excludedRawForms: string[];
  excludedOccurrenceIds: string[];
  totalAvailableAyahs: number;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}

export function buildVerseWordBreakdownExportPayload(
  input: VerseWordBreakdownExportInput
): AnalyticsExportPayload {
  const scriptHint = resolveScriptHint(input.mushaf);
  const formattedSurah = formatSurahName(input.surahName);
  const groupingLabel =
    input.groupingMode === 'exact'
      ? 'صيغة مطابقة'
      : input.groupingMode === 'affixes'
      ? 'بلواصقها وضمائرها'
      : 'احتواء جزئي';

  const exclusions: Array<{ type: string; label: string; detail?: string }> = [];
  if (input.focusedFormKey) {
    exclusions.push({ type: 'focused_form', label: `تركيز على الصيغة: ${input.focusedFormKey}` });
  }
  if (input.excludedFormKeys.length > 0) {
    exclusions.push({
      type: 'excluded_forms',
      label: `صيغ مُقصاة (${input.excludedFormKeys.length})`,
      detail: input.excludedFormKeys.join('، '),
    });
  }
  if (input.excludedRawForms.length > 0) {
    exclusions.push({
      type: 'excluded_raw_forms',
      label: `رسوم قرآنية مُقصاة (${input.excludedRawForms.length})`,
      detail: input.excludedRawForms.join('، '),
    });
  }
  if (input.excludedOccurrenceIds.length > 0) {
    exclusions.push({
      type: 'excluded_occurrences',
      label: `مواضع فردية مُقصاة (${input.excludedOccurrenceIds.length})`,
    });
  }

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'breakdown_forms',
      title: `الصيغ المطابقة (${input.forms.length})`,
      columns: [
        { key: 'key', label: 'الصيغة', type: 'quran_text', scriptHint },
        { key: 'activeCount', label: 'التكرار النشط', type: 'integer' },
        { key: 'totalCount', label: 'التكرار الإجمالي', type: 'integer' },
        { key: 'ayahsCount', label: 'عدد الآيات', type: 'integer' },
        { key: 'isExcluded', label: 'مُقصاة', type: 'boolean' },
        { key: 'isFocused', label: 'مركّز عليها', type: 'boolean' },
      ],
      rows: input.forms,
    },
    {
      id: 'breakdown_raw_forms',
      title: `الصيغ القرآنية الأصلية بالرسم والتشكيل (${input.rawForms.length})`,
      columns: [
        { key: 'rawText', label: 'الرسم القرآني', type: 'quran_text', scriptHint },
        { key: 'activeCount', label: 'التكرار النشط', type: 'integer' },
        { key: 'totalCount', label: 'التكرار الإجمالي', type: 'integer' },
        { key: 'isExcluded', label: 'مُقصى', type: 'boolean' },
      ],
      rows: input.rawForms,
    },
    {
      id: 'breakdown_ayah_occurrences',
      title: `المواضع في ${formattedSurah} (${input.groupedAyahs.length} آية)`,
      totalAvailableRows: input.totalAvailableAyahs,
      columns: [
        { key: 'ayahNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'activeOccs', label: 'المواضع النشطة', type: 'integer' },
        { key: 'totalOccs', label: 'إجمالي المواضع', type: 'integer' },
        { key: 'excludedOccs', label: 'المواضع المُقصاة', type: 'integer' },
        { key: 'status', label: 'الحالة', type: 'text' },
        { key: 'matchedRawForms', label: 'الألفاظ المطابقة', type: 'quran_text', scriptHint },
        { key: 'ayahText', label: 'نص الآية (رسم المصحف)', type: 'quran_text', scriptHint },
      ],
      rows: input.groupedAyahs,
    },
  ];

  const hasExclusionsList =
    input.excludedFormKeys.length > 0 ||
    input.excludedRawForms.length > 0 ||
    input.excludedOccurrenceIds.length > 0;
  if (hasExclusionsList) {
    seriesTables.push({
      id: 'breakdown_exclusions',
      title: 'سجل الإقصاءات النشطة',
      columns: [
        { key: 'type', label: 'نوع الإقصاء', type: 'text' },
        { key: 'value', label: 'القيمة', type: 'text' },
      ],
      rows: [
        ...input.excludedFormKeys.map((v) => ({ type: 'صيغة مطابقة', value: v })),
        ...input.excludedRawForms.map((v) => ({ type: 'رسم قرآني', value: v })),
        ...input.excludedOccurrenceIds.map((v) => ({ type: 'معرّف موضع', value: v })),
      ],
    });
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'verse-word-breakdown-modal',
      labName: 'تفصيل وإقصاء صيغ الكلمة',
      subView: `surah-${input.surahNumber}`,
      reportTitle: `تفصيل صيغ «${input.activeQuery}» في ${formattedSurah}`,
      reportSubtitle: `طريقة الاحتساب: ${groupingLabel} · نمط البحث: ${input.searchMode}`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: input.activeQuery,
      settings: {
        groupingMode: input.groupingMode,
        searchMode: input.searchMode,
      },
      filters: {
        focusedFormKey: input.focusedFormKey,
      },
      exclusions,
      scope: input.scope,
      exportedCount: input.groupedAyahs.length,
      totalAvailableCount: input.totalAvailableAyahs,
    }),
    summaryMetrics: [
      { key: 'query', label: 'الاستعلام', value: input.activeQuery, type: 'text' },
      { key: 'surah_name', label: 'السورة', value: formattedSurah, type: 'text' },
      { key: 'grouping_mode', label: 'طريقة الاحتساب', value: groupingLabel, type: 'text' },
      { key: 'active_count', label: 'التكرار النشط', value: input.activeCount, type: 'integer' },
      { key: 'total_count', label: 'التكرار الإجمالي', value: input.totalCount, type: 'integer' },
      { key: 'active_forms', label: 'الصيغ النشطة', value: input.activeFormsCount, type: 'integer' },
      { key: 'total_forms', label: 'إجمالي الصيغ', value: input.totalFormsCount, type: 'integer' },
      { key: 'active_ayahs', label: 'الآيات النشطة', value: input.activeAyahsCount, type: 'integer' },
    ],
    seriesTables,
  };
}

/* ============================================================================
 * 5. FormOccurrencesModal (WordFrequenciesLab)
 * ========================================================================== */

export interface FormOccurrencesExportInput {
  title: string;
  riwayah: string;
  isSpanMode: boolean;
  totalItemsCount: number;
  activeOccurrencesCount: number;
  activeAyahsCount: number;
  totalAyahsCount: number;
  breakdownRows: Array<{
    rowType: 'صيغة' | 'لفظ قرآني';
    parentKey: string;
    label: string;
    activeCount: number;
    totalCount: number;
    ayahsCount: number | null;
    sharePercent: number;
    status: string;
  }>;
  ayahRows: Array<{
    surahNumber: number;
    surahName: string;
    ayahNumber: number;
    activeCount: number;
    totalCount: number;
    excludedCount: number;
    status: string;
    textUthmani: string;
  }>;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}

export function buildFormOccurrencesExportPayload(
  input: FormOccurrencesExportInput
): AnalyticsExportPayload {
  const scriptHint: ExportScriptHint = input.riwayah === 'warsh' ? 'warsh' : resolveScriptHint(input.mushaf);
  const hasExcluded = input.activeOccurrencesCount < input.totalItemsCount;
  const seriesTables: ExportSectionTable[] = [];

  if (input.breakdownRows.length > 0) {
    seriesTables.push({
      id: 'form_breakdown_table',
      title: `جدول الصيغ والكلمات (${input.breakdownRows.length} صف)`,
      columns: [
        { key: 'rowType', label: 'المستوى', type: 'text' },
        { key: 'parentKey', label: 'الصيغة الأصلية', type: 'quran_text', scriptHint },
        { key: 'label', label: 'الصيغة / اللفظ القرآني', type: 'quran_text', scriptHint },
        { key: 'activeCount', label: 'التكرار النشط', type: 'integer' },
        { key: 'totalCount', label: 'التكرار الإجمالي', type: 'integer' },
        { key: 'ayahsCount', label: 'عدد الآيات', type: 'integer' },
        { key: 'sharePercent', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 1 },
        { key: 'status', label: 'الحالة', type: 'text' },
      ],
      rows: input.breakdownRows,
    });
  }

  seriesTables.push({
    id: 'form_occurrences_ayahs',
    title: `المواضع القرآنية لـ «${input.title}» (${input.ayahRows.length} آية)`,
    totalAvailableRows: input.totalAyahsCount,
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'السورة', type: 'text' },
      { key: 'ayahNumber', label: 'رقم الآية', type: 'integer' },
      { key: 'activeCount', label: 'المواضع النشطة', type: 'integer' },
      { key: 'totalCount', label: 'إجمالي المواضع', type: 'integer' },
      { key: 'excludedCount', label: 'المواضع المُقصاة', type: 'integer' },
      { key: 'status', label: 'الحالة', type: 'text' },
      { key: 'textUthmani', label: 'نص الآية (رسم المصحف)', type: 'quran_text', scriptHint },
    ],
    rows: input.ayahRows.map((r) => ({
      ...r,
      surahName: formatSurahName(r.surahName),
    })),
  });

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'form-occurrences-modal',
      labName: 'مواضع الصيغة في القرآن الكريم',
      subView: input.isSpanMode ? 'spans' : 'occurrences',
      reportTitle: `مواضع «${input.title}» في القرآن الكريم`,
      reportSubtitle: `${input.riwayah === 'warsh' ? 'رواية ورش عن نافع' : 'رواية حفص عن عاصم'} · تصدير كامل المواضع دون اقتطاع الصفحات`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: input.title,
      settings: {
        riwayah: input.riwayah,
        isSpanMode: input.isSpanMode,
      },
      exclusions: hasExcluded
        ? [
            {
              type: 'session_exclusions',
              label: 'توجد مواضع أو صيغ مُقصاة في الجلسة',
              detail: `${input.activeOccurrencesCount} نشط من أصل ${input.totalItemsCount}`,
            },
          ]
        : [],
      scope: input.scope,
      exportedCount: input.ayahRows.length,
      totalAvailableCount: input.totalAyahsCount,
    }),
    summaryMetrics: [
      { key: 'title', label: 'الصيغة / البحث', value: input.title, type: 'text' },
      { key: 'riwayah', label: 'الرواية', value: input.riwayah === 'warsh' ? 'ورش' : 'حفص', type: 'text' },
      { key: 'active_occurrences', label: 'المواضع النشطة', value: input.activeOccurrencesCount, type: 'integer' },
      { key: 'total_occurrences', label: 'إجمالي المواضع', value: input.totalItemsCount, type: 'integer' },
      { key: 'active_ayahs', label: 'الآيات النشطة', value: input.activeAyahsCount, type: 'integer' },
      { key: 'total_ayahs', label: 'إجمالي الآيات المصدّرة', value: input.ayahRows.length, type: 'integer' },
    ],
    seriesTables,
  };
}

/* ============================================================================
 * 6. SurahDetailModal (6 tabs — Tab 7 'similarity' reuses SurahSimilarityExplorer)
 * ========================================================================== */

// 6a. Tab: letters
export interface SurahDetailLettersExportInput {
  surahNumber: number;
  surahName: string;
  revelationType: 'مكية' | 'مدنية';
  letterSortBy: 'alphabet' | 'frequency';
  totalLettersPlain: number;
  totalLettersVocalized: number;
  absentLetters: string[];
  lettersRows: Array<{
    letter: string;
    plainCount: number;
    plainPercent: number;
    vocalizedCount: number;
    vocalizedPercent: number;
  }>;
  diacriticsTotal: number;
  diacriticsRows: Array<{ label: string; count: number }>;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}

export function buildSurahDetailLettersExportPayload(
  input: SurahDetailLettersExportInput
): AnalyticsExportPayload {
  const formattedSurah = formatSurahName(input.surahName);
  const seriesTables: ExportSectionTable[] = [
    {
      id: 'surah_letters_comparison',
      title: `مقارنة الرسم المجرد بالنص المشكّل — ${formattedSurah} (${input.lettersRows.length} فئة)`,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer' },
        { key: 'letter', label: 'الحرف / الفئة', type: 'text' },
        { key: 'plainCount', label: 'تكرار المجرد', type: 'integer' },
        { key: 'plainPercent', label: 'نسبة المجرد (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'vocalizedCount', label: 'تكرار المشكّل', type: 'integer' },
        { key: 'vocalizedPercent', label: 'نسبة المشكّل (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'isAbsent', label: 'غائب عن السورة', type: 'boolean' },
      ],
      rows: input.lettersRows.map((r, idx) => ({
        rank: idx + 1,
        ...r,
        isAbsent: r.plainCount === 0,
      })),
    },
    {
      id: 'surah_diacritics_layer',
      title: `طبقة التشكيل والحركات (${input.diacriticsRows.length})`,
      columns: [
        { key: 'label', label: 'الحركة / العلامة', type: 'text' },
        { key: 'count', label: 'التكرار', type: 'integer' },
        { key: 'percentage', label: 'النسبة من التشكيل (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: input.diacriticsRows.map((d) => ({
        label: d.label,
        count: d.count,
        percentage: input.diacriticsTotal > 0 ? Number(((d.count / input.diacriticsTotal) * 100).toFixed(2)) : 0,
      })),
    },
  ];

  if (input.absentLetters.length > 0) {
    seriesTables.push({
      id: 'surah_absent_letters',
      title: `الحروف الغائبة عن ${formattedSurah} (${input.absentLetters.length})`,
      columns: [{ key: 'letter', label: 'الحرف الغائب', type: 'text' }],
      rows: input.absentLetters.map((letter) => ({ letter })),
    });
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'surah-detail-modal',
      labName: 'تفاصيل وبصمة السورة',
      subView: 'letters',
      reportTitle: `بصمة الحروف والتشكيل — ${formattedSurah}`,
      reportSubtitle: `الترتيب: ${input.letterSortBy === 'frequency' ? 'حسب التكرار' : 'الترتيب الأبجدي'} · ${input.lettersRows.length} فئة`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      settings: { letterSortBy: input.letterSortBy },
      scope: 'all',
      exportedCount: input.lettersRows.length,
      totalAvailableCount: input.lettersRows.length,
    }),
    summaryMetrics: [
      { key: 'surah', label: 'السورة', value: `${formattedSurah} (#${input.surahNumber})`, type: 'text' },
      { key: 'revelation', label: 'النزول', value: input.revelationType, type: 'text' },
      { key: 'total_plain', label: 'إجمالي الحروف (مجرد)', value: input.totalLettersPlain, type: 'integer' },
      { key: 'total_vocalized', label: 'إجمالي الحروف (مشكّل)', value: input.totalLettersVocalized, type: 'integer' },
      { key: 'diacritics_total', label: 'إجمالي الحركات', value: input.diacriticsTotal, type: 'integer' },
      { key: 'absent_count', label: 'الحروف الغائبة', value: input.absentLetters.length, type: 'integer' },
    ],
    seriesTables,
  };
}

// 6b. Tab: verse-letters
export interface SurahVerseLettersExportSnapshot {
  selectedLetter: string;
  letterLabel: string;
  sortBy: 'verse-order' | 'frequency-desc' | 'frequency-asc';
  totalOccurrences: number;
  versesWithLetter: number;
  versesWithoutLetter: number;
  maxOccurrenceInSingleVerse: number;
  peakVerseNumber: number;
  averagePerVerse: number;
  totalAyahs: number;
  items: Array<{
    verseNumber: number;
    letterCount: number;
    totalLettersInVerse: number;
    wordCount: number;
    analyticalUnitCount: number;
    densityPercentage: number;
    textUthmani: string;
    isPeak: boolean;
  }>;
}

export function buildSurahVerseLettersExportPayload(input: {
  surahNumber: number;
  surahName: string;
  snapshot: SurahVerseLettersExportSnapshot;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}): AnalyticsExportPayload {
  const scriptHint = resolveScriptHint(input.mushaf);
  const formattedSurah = formatSurahName(input.surahName);
  const { snapshot } = input;
  const sortLabel =
    snapshot.sortBy === 'verse-order'
      ? 'تسلسل الآيات'
      : snapshot.sortBy === 'frequency-desc'
      ? 'الأعلى تكراراً'
      : 'الأدنى تكراراً';

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'surah-detail-modal',
      labName: 'تفاصيل وبصمة السورة',
      subView: 'verse-letters',
      reportTitle: `توزيع ${snapshot.letterLabel} عبر آيات ${formattedSurah}`,
      reportSubtitle: `الترتيب: ${sortLabel} · تصدير كامل الآيات (${snapshot.items.length}) دون اقتطاع المقاطع`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      settings: { selectedLetter: snapshot.selectedLetter, sortBy: snapshot.sortBy },
      scope: 'all',
      exportedCount: snapshot.items.length,
      totalAvailableCount: snapshot.totalAyahs,
    }),
    summaryMetrics: [
      { key: 'surah', label: 'السورة', value: `${formattedSurah} (#${input.surahNumber})`, type: 'text' },
      { key: 'letter', label: 'الحرف المختار', value: snapshot.letterLabel, type: 'text' },
      { key: 'total_occ', label: 'إجمالي التكرار', value: snapshot.totalOccurrences, type: 'integer' },
      { key: 'verses_with', label: 'الآيات الحاوية', value: snapshot.versesWithLetter, type: 'integer' },
      { key: 'verses_without', label: 'الآيات الخالية', value: snapshot.versesWithoutLetter, type: 'integer' },
      { key: 'peak_count', label: 'ذروة الكثافة بالآية', value: snapshot.maxOccurrenceInSingleVerse, type: 'integer' },
      { key: 'peak_verse', label: 'آية الذروة', value: snapshot.peakVerseNumber, type: 'integer' },
      { key: 'avg_per_verse', label: 'المعدل لكل آية', value: snapshot.averagePerVerse, type: 'number' },
    ],
    seriesTables: [
      {
        id: 'verse_letter_distribution',
        title: `مسار ${snapshot.letterLabel} في آيات ${formattedSurah} (${snapshot.items.length} آية)`,
        columns: [
          { key: 'rank', label: 'الترتيب المعروض', type: 'integer' },
          { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
          { key: 'letterCount', label: 'تكرار الحرف بالآية', type: 'integer' },
          { key: 'totalLettersInVerse', label: 'إجمالي حروف الآية', type: 'integer' },
          { key: 'densityPercentage', label: 'الكثافة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'wordCount', label: 'الكلمات', type: 'integer' },
          { key: 'analyticalUnitCount', label: 'الوحدات التحليلية', type: 'integer' },
          { key: 'isPeak', label: 'آية الذروة', type: 'boolean' },
          { key: 'textUthmani', label: 'نص الآية (رسم المصحف)', type: 'quran_text', scriptHint },
        ],
        rows: snapshot.items.map((item, idx) => ({
          rank: idx + 1,
          ...item,
        })),
      },
    ],
  };
}

// 6c. Tab: verse-heatmap
export interface SurahVerseHeatmapExportSnapshot {
  metricKey: string;
  metricLabel: string;
  filterTier: 'all' | 'peak' | 'high' | 'moderate' | 'low';
  sortOrder: 'verse-order' | 'intensity-desc' | 'intensity-asc';
  totalVerses: number;
  totalWords: number;
  totalAnalyticalUnits: number;
  uniqueVocabularyCount: number;
  minVal: number;
  maxVal: number;
  avgVal: number;
  stdDev: number;
  peakVerseNumber: number;
  lowestVerseNumber: number;
  topKeywords: Array<{ clean: string; sampleRaw: string; count: number }>;
  allItems: Array<{
    verseNumber: number;
    juz: number;
    page: number;
    metricValue: number;
    normalizedScore: number;
    intensityTier: string;
    rankInSurah: number;
    percentile: number;
    wordCount: number;
    analyticalUnitCount: number;
    charCount: number;
    lexicalDensity: number;
    frequencyScore: number;
    avgFrequencyScore: number;
    uniqueWordsCount: number;
    topKeywordsCount: number;
    rareWordsCount: number;
    textUthmani: string;
  }>;
  displayedItems: Array<{
    verseNumber: number;
    juz: number;
    page: number;
    metricValue: number;
    normalizedScore: number;
    intensityTier: string;
    rankInSurah: number;
    percentile: number;
    wordCount: number;
    analyticalUnitCount: number;
    charCount: number;
    lexicalDensity: number;
    frequencyScore: number;
    avgFrequencyScore: number;
    uniqueWordsCount: number;
    topKeywordsCount: number;
    rareWordsCount: number;
    textUthmani: string;
  }>;
}

export function buildSurahVerseHeatmapExportPayload(input: {
  surahNumber: number;
  surahName: string;
  snapshot: SurahVerseHeatmapExportSnapshot;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}): AnalyticsExportPayload {
  const scriptHint = resolveScriptHint(input.mushaf);
  const formattedSurah = formatSurahName(input.surahName);
  const { snapshot } = input;
  const rows = input.scope === 'all' ? snapshot.allItems : snapshot.displayedItems;

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'surah-detail-modal',
      labName: 'تفاصيل وبصمة السورة',
      subView: 'verse-heatmap',
      reportTitle: `خريطة الكثافة المعجمية — ${formattedSurah}`,
      reportSubtitle: `المقياس: ${snapshot.metricLabel} · التصفية: ${snapshot.filterTier}`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      settings: {
        metricKey: snapshot.metricKey,
        sortOrder: snapshot.sortOrder,
      },
      filters: {
        filterTier: snapshot.filterTier,
      },
      scope: input.scope,
      exportedCount: rows.length,
      totalAvailableCount: snapshot.totalVerses,
    }),
    summaryMetrics: [
      { key: 'surah', label: 'السورة', value: `${formattedSurah} (#${input.surahNumber})`, type: 'text' },
      { key: 'metric', label: 'المقياس النشط', value: snapshot.metricLabel, type: 'text' },
      { key: 'total_verses', label: 'إجمالي الآيات', value: snapshot.totalVerses, type: 'integer' },
      { key: 'total_words', label: 'إجمالي الكلمات', value: snapshot.totalWords, type: 'integer' },
      { key: 'unique_vocab', label: 'المفردات الفريدة', value: snapshot.uniqueVocabularyCount, type: 'integer' },
      { key: 'avg_val', label: 'المتوسط', value: snapshot.avgVal, type: 'number' },
      { key: 'std_dev', label: 'الانحراف المعياري', value: snapshot.stdDev, type: 'number' },
      { key: 'peak_verse', label: 'آية الذروة', value: snapshot.peakVerseNumber, type: 'integer' },
    ],
    seriesTables: [
      {
        id: 'verse_heatmap_items',
        title: `بيانات الآيات — ${snapshot.metricLabel} (${rows.length} آية)`,
        totalAvailableRows: snapshot.totalVerses,
        columns: [
          { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
          { key: 'juz', label: 'الجزء', type: 'integer' },
          { key: 'page', label: 'الصفحة', type: 'integer' },
          { key: 'metricValue', label: 'قيمة المقياس', type: 'number' },
          { key: 'normalizedScore', label: 'المعامل المعياري (0–1)', type: 'number', precision: 3 },
          { key: 'intensityTier', label: 'مستوى الكثافة', type: 'text' },
          { key: 'rankInSurah', label: 'الرتبة بالسورة', type: 'integer' },
          { key: 'percentile', label: 'المئين (%)', type: 'percent', percentScale: '0-100', precision: 1 },
          { key: 'wordCount', label: 'الكلمات', type: 'integer' },
          { key: 'analyticalUnitCount', label: 'الوحدات التحليلية', type: 'integer' },
          { key: 'charCount', label: 'الحروف', type: 'integer' },
          { key: 'lexicalDensity', label: 'الكثافة الحرفية', type: 'number', precision: 2 },
          { key: 'frequencyScore', label: 'ثقل التكرار', type: 'integer' },
          { key: 'avgFrequencyScore', label: 'معدل الشيوع', type: 'number', precision: 2 },
          { key: 'uniqueWordsCount', label: 'المفردات الفريدة', type: 'integer' },
          { key: 'topKeywordsCount', label: 'الألفاظ المحورية', type: 'integer' },
          { key: 'rareWordsCount', label: 'الألفاظ النادرة', type: 'integer' },
          { key: 'textUthmani', label: 'نص الآية (رسم المصحف)', type: 'quran_text', scriptHint },
        ],
        rows,
      },
      ...(snapshot.topKeywords.length > 0
        ? [
            {
              id: 'verse_heatmap_top_keywords',
              title: `الألفاظ المحورية العشرة (${snapshot.topKeywords.length})`,
              columns: [
                { key: 'rank', label: 'الرتبة', type: 'integer' as const },
                { key: 'clean', label: 'اللفظ المعياري', type: 'text' as const },
                { key: 'sampleRaw', label: 'نموذج بالرسم', type: 'quran_text' as const, scriptHint },
                { key: 'count', label: 'التكرار بالسورة', type: 'integer' as const },
              ],
              rows: snapshot.topKeywords.map((kw, i) => ({ rank: i + 1, ...kw })),
            },
          ]
        : []),
    ],
  };
}

// 6d. Tab: words
export interface SurahDetailWordsExportInput {
  surahNumber: number;
  surahName: string;
  normalizationLevel: string;
  ttrCalculationMode: string;
  splitUnitLabel: string;
  displayTotalTokens: number;
  displayUniqueWords: number;
  activeTTR: number;
  guiraudIndex: number;
  herdanC: number;
  avgWordLength: number;
  totalOriginalTokens: number;
  totalFilteredTokens: number;
  uniqueFilteredWords: number;
  excludedTokensCount: number;
  topWordsLimit: number;
  topWords: Array<{
    word: string;
    count: number;
    percentage: number;
    mergedVariants?: Array<{ variant: string; count: number }>;
  }>;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  scope?: ExportScope;
}

export function buildSurahDetailWordsExportPayload(
  input: SurahDetailWordsExportInput
): AnalyticsExportPayload {
  const scriptHint = resolveScriptHint(input.mushaf);
  const formattedSurah = formatSurahName(input.surahName);
  const variantRows = input.topWords.flatMap((item) =>
    (item.mergedVariants || []).length > 1
      ? (item.mergedVariants || []).map((v) => ({
          parentWord: item.word,
          variant: v.variant,
          count: v.count,
        }))
      : []
  );

  const resolvedScope: ExportScope = input.scope ?? 'filtered';
  const seriesTables: ExportSectionTable[] = [
    {
      id: 'surah_top_words',
      title:
        resolvedScope === 'all'
          ? `كامل كلمات معجم ${formattedSurah} (${input.topWords.length})`
          : `الكلمات الأكثر تكراراً في ${formattedSurah} (${input.topWords.length})`,
      totalAvailableRows: input.uniqueFilteredWords,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer' },
        { key: 'word', label: 'الكلمة / الوحدة المعجمية', type: 'quran_text', scriptHint },
        { key: 'count', label: 'التكرار', type: 'integer' },
        { key: 'percentage', label: 'النسبة المئوية (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'wordLength', label: 'طول الكلمة', type: 'integer' },
        { key: 'mergedVariantsCount', label: 'عدد الصيغ المدمجة', type: 'integer' },
        { key: 'mergedVariantsSummary', label: 'ملخص الصيغ المدمجة', type: 'text' },
      ],
      rows: input.topWords.map((item, idx) => ({
        rank: idx + 1,
        word: item.word,
        count: item.count,
        percentage: item.percentage,
        wordLength: item.word.length,
        mergedVariantsCount: item.mergedVariants?.length || 1,
        mergedVariantsSummary:
          item.mergedVariants && item.mergedVariants.length > 1
            ? item.mergedVariants.map((v) => `${v.variant} (${v.count})`).join('، ')
            : '',
      })),
    },
  ];

  if (variantRows.length > 0) {
    seriesTables.push({
      id: 'surah_lexical_merged_variants',
      title: `تفصيل الصيغ المدمجة (${variantRows.length})`,
      columns: [
        { key: 'parentWord', label: 'الوحدة المعجمية', type: 'quran_text', scriptHint },
        { key: 'variant', label: 'الصيغة المدمجة', type: 'quran_text', scriptHint },
        { key: 'count', label: 'التكرار', type: 'integer' },
      ],
      rows: variantRows,
    });
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'surah-detail-modal',
      labName: 'تفاصيل وبصمة السورة',
      subView: 'words',
      reportTitle: `بصمة الكلمات والمعجم — ${formattedSurah}`,
      reportSubtitle: `المستوى ${input.normalizationLevel} · وضع TTR: ${input.ttrCalculationMode} · ${input.splitUnitLabel}`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      settings: {
        normalizationLevel: input.normalizationLevel,
        ttrCalculationMode: input.ttrCalculationMode,
        topWordsLimit: input.topWordsLimit,
      },
      scope: resolvedScope,
      exportedCount: input.topWords.length,
      totalAvailableCount: input.uniqueFilteredWords,
    }),
    summaryMetrics: [
      { key: 'surah', label: 'السورة', value: `${formattedSurah} (#${input.surahNumber})`, type: 'text' },
      { key: 'tokens_n', label: 'الوحدات (N)', value: input.displayTotalTokens, type: 'integer' },
      { key: 'unique_v', label: 'المفردات الفريدة (V)', value: input.displayUniqueWords, type: 'integer' },
      { key: 'ttr', label: 'تنوع TTR (%)', value: input.activeTTR, type: 'number', unit: '%' },
      { key: 'guiraud', label: 'مؤشر جيراود (R)', value: Number(input.guiraudIndex.toFixed(2)), type: 'number' },
      { key: 'herdan', label: 'مؤشر هيردان (C)', value: Number(input.herdanC.toFixed(3)), type: 'number' },
      { key: 'avg_word_len', label: 'متوسط طول الكلمة', value: input.avgWordLength, type: 'number' },
      { key: 'excluded_tokens', label: 'الوحدات المستبعدة', value: input.excludedTokensCount, type: 'integer' },
    ],
    seriesTables,
  };
}

// 6e. Tab: ayahs (extremes + histogram + all verse lengths + verse endings)
export interface SurahVerseLengthsExportSnapshot {
  metricType: 'words' | 'analyticalUnits' | 'chars';
  viewMode: 'histogram' | 'sequence';
  unitLabel: string;
  mean: number | null;
  median: number | null;
  stdDev: number | null;
  cv: number | null;
  min: number | null;
  max: number | null;
  bins: Array<{ range: string; min: number; max: number; count: number; percentage: number }>;
  verseLengths: Array<{
    verseNumber: number;
    words: number;
    analyticalUnits: number;
    chars: number;
    textUthmani: string;
  }>;
}

export interface SurahDetailAyahsExportInput {
  surahNumber: number;
  surahName: string;
  totalAyahs: number;
  shortestAyah: {
    numberInSurah: number;
    textUthmani: string;
    wordCount: number;
    analyticalUnitCount?: number;
    charCount: number;
  };
  longestAyah: {
    numberInSurah: number;
    textUthmani: string;
    wordCount: number;
    analyticalUnitCount?: number;
    charCount: number;
  };
  verseEndings: Array<{ pattern: string; count: number; percentage: number }>;
  histogramSnapshot?: SurahVerseLengthsExportSnapshot | null;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}

export function buildSurahDetailAyahsExportPayload(
  input: SurahDetailAyahsExportInput
): AnalyticsExportPayload {
  const scriptHint = resolveScriptHint(input.mushaf);
  const formattedSurah = formatSurahName(input.surahName);
  const hist = input.histogramSnapshot;

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'surah_ayah_extremes',
      title: `أقصر وأطول آية في ${formattedSurah}`,
      columns: [
        { key: 'kind', label: 'النوع', type: 'text' },
        { key: 'numberInSurah', label: 'رقم الآية', type: 'integer' },
        { key: 'wordCount', label: 'الكلمات', type: 'integer' },
        { key: 'analyticalUnitCount', label: 'الوحدات التحليلية', type: 'integer' },
        { key: 'charCount', label: 'الحروف', type: 'integer' },
        { key: 'textUthmani', label: 'نص الآية (رسم المصحف)', type: 'quran_text', scriptHint },
      ],
      rows: [
        {
          kind: 'أقصر آية',
          numberInSurah: input.shortestAyah.numberInSurah,
          wordCount: input.shortestAyah.wordCount,
          analyticalUnitCount: input.shortestAyah.analyticalUnitCount ?? input.shortestAyah.wordCount,
          charCount: input.shortestAyah.charCount,
          textUthmani: input.shortestAyah.textUthmani,
        },
        {
          kind: 'أطول آية',
          numberInSurah: input.longestAyah.numberInSurah,
          wordCount: input.longestAyah.wordCount,
          analyticalUnitCount: input.longestAyah.analyticalUnitCount ?? input.longestAyah.wordCount,
          charCount: input.longestAyah.charCount,
          textUthmani: input.longestAyah.textUthmani,
        },
      ],
    },
  ];

  if (hist && hist.bins.length > 0) {
    seriesTables.push({
      id: 'surah_verse_length_bins',
      title: `المدرج التكراري لأطوال الآيات (${hist.unitLabel})`,
      columns: [
        { key: 'range', label: 'الفئة', type: 'text' },
        { key: 'min', label: 'الحد الأدنى', type: 'integer' },
        { key: 'max', label: 'الحد الأعلى', type: 'integer' },
        { key: 'count', label: 'عدد الآيات', type: 'integer' },
        { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 1 },
      ],
      rows: hist.bins,
    });
  }

  if (hist && hist.verseLengths.length > 0) {
    seriesTables.push({
      id: 'surah_verse_lengths_all',
      title: `أطوال جميع آيات ${formattedSurah} (${hist.verseLengths.length} آية)`,
      columns: [
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'words', label: 'الكلمات القرآنية', type: 'integer' },
        { key: 'analyticalUnits', label: 'الوحدات التحليلية', type: 'integer' },
        { key: 'chars', label: 'الحروف / الوحدات', type: 'integer' },
        { key: 'textUthmani', label: 'نص الآية (رسم المصحف)', type: 'quran_text', scriptHint },
      ],
      rows: hist.verseLengths,
    });
  }

  if (input.verseEndings.length > 0) {
    seriesTables.push({
      id: 'surah_verse_endings',
      title: `نمط فواصل الآيات والقوافي الصوتية (${input.verseEndings.length})`,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer' },
        { key: 'pattern', label: 'الفاصلة', type: 'text' },
        { key: 'count', label: 'عدد الآيات', type: 'integer' },
        { key: 'percentage', label: 'النسبة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: input.verseEndings.map((r, idx) => ({ rank: idx + 1, ...r })),
    });
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'surah-detail-modal',
      labName: 'تفاصيل وبصمة السورة',
      subView: 'ayahs',
      reportTitle: `بصمة الآيات والقوافي — ${formattedSurah}`,
      reportSubtitle: hist ? `مقياس المدرج: ${hist.unitLabel}` : undefined,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      settings: hist ? { metricType: hist.metricType, viewMode: hist.viewMode } : undefined,
      scope: 'all',
      exportedCount: hist?.verseLengths.length || input.totalAyahs,
      totalAvailableCount: input.totalAyahs,
    }),
    summaryMetrics: [
      { key: 'surah', label: 'السورة', value: `${formattedSurah} (#${input.surahNumber})`, type: 'text' },
      { key: 'total_ayahs', label: 'إجمالي الآيات', value: input.totalAyahs, type: 'integer' },
      { key: 'endings_count', label: 'عدد أنماط الفواصل', value: input.verseEndings.length, type: 'integer' },
      ...(hist?.mean !== null && hist?.mean !== undefined ? [{ key: 'mean', label: 'المتوسط', value: hist.mean, type: 'number' as const }] : []),
      ...(hist?.median !== null && hist?.median !== undefined ? [{ key: 'median', label: 'الوسيط', value: hist.median, type: 'number' as const }] : []),
      ...(hist?.stdDev !== null && hist?.stdDev !== undefined ? [{ key: 'std_dev', label: 'الانحراف المعياري', value: hist.stdDev, type: 'number' as const }] : []),
      ...(hist?.cv !== null && hist?.cv !== undefined ? [{ key: 'cv', label: 'معامل الاختلاف (%)', value: hist.cv, type: 'number' as const, unit: '%' }] : []),
    ],
    seriesTables,
  };
}

// 6f. Tab: golden
export interface SurahDetailGoldenExportInput {
  surahNumber: number;
  surahName: string;
  goldenMetrics: {
    phi: number;
    totalAyahs: number;
    totalWords: number;
    totalChars: number;
    goldenSectionPercentage: number;
    harmonicAlignmentScore: number;
    harmonyLevel: string;
    goldenAyahNumber: number;
    majorAyahsCount: number;
    minorAyahsCount: number;
    ayahRatio: number;
    deltaPhiAyahs: number;
    ayahsPhiConvergencePct: number;
    goldenWordNumber: number;
    majorWordsCount: number;
    minorWordsCount: number;
    wordRatio: number;
    deltaPhiWords: number;
    wordsPhiConvergencePct: number;
    goldenCharIndex: number;
    majorCharsCount: number;
    minorCharsCount: number;
    charRatio: number;
    deltaPhiChars: number;
    charsPhiConvergencePct: number;
    goldenAyahDetail?: {
      ayahNumber: number;
      numberInQuran: number;
      textUthmani: string;
      textSimple: string;
      wordCount: number;
      charCount: number;
      positionPercentage: number;
    };
    goldenWordDetail?: {
      ayahNumber: number;
      globalWordIndex: number;
      wordTextUthmani: string;
      wordTextSimple: string;
      hostAyahTextUthmani: string;
      positionPercentage: number;
    };
    goldenCharDetail?: {
      ayahNumber: number;
      globalCharIndex: number;
      char: string;
      charName: string;
      wordTextUthmani: string;
      hostAyahTextUthmani: string;
      positionPercentage: number;
    };
  };
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
}

export function buildSurahDetailGoldenExportPayload(
  input: SurahDetailGoldenExportInput
): AnalyticsExportPayload {
  const scriptHint = resolveScriptHint(input.mushaf);
  const formattedSurah = formatSurahName(input.surahName);
  const gm = input.goldenMetrics;

  const levelsTable: ExportSectionTable = {
    id: 'golden_alignment_metrics',
    title: `مؤشرات الاتزان الذهبي عبر المستويات الثلاثة — ${formattedSurah}`,
    columns: [
      { key: 'level', label: 'المستوى', type: 'text' },
      { key: 'goldenIndex', label: 'موضع القطع الذهبي', type: 'integer' },
      { key: 'total', label: 'الإجمالي', type: 'integer' },
      { key: 'majorCount', label: 'القسم الأكبر', type: 'integer' },
      { key: 'minorCount', label: 'القسم الأصغر', type: 'integer' },
      { key: 'ratio', label: 'النسبة (أكبر/أصغر)', type: 'number', precision: 4 },
      { key: 'deltaPhi', label: 'الانحراف Δ عن φ', type: 'number', precision: 4 },
      { key: 'convergencePct', label: 'نسبة الاتساق (%)', type: 'percent', percentScale: '0-100', precision: 2 },
    ],
    rows: [
      {
        level: 'الآيات',
        goldenIndex: gm.goldenAyahNumber,
        total: gm.totalAyahs,
        majorCount: gm.majorAyahsCount,
        minorCount: gm.minorAyahsCount,
        ratio: gm.ayahRatio,
        deltaPhi: gm.deltaPhiAyahs,
        convergencePct: gm.ayahsPhiConvergencePct,
      },
      {
        level: 'الكلمات / الوحدات اللفظية',
        goldenIndex: gm.goldenWordNumber,
        total: gm.totalWords,
        majorCount: gm.majorWordsCount,
        minorCount: gm.minorWordsCount,
        ratio: gm.wordRatio,
        deltaPhi: gm.deltaPhiWords,
        convergencePct: gm.wordsPhiConvergencePct,
      },
      {
        level: 'الحروف / الوحدات الإحصائية',
        goldenIndex: gm.goldenCharIndex,
        total: gm.totalChars,
        majorCount: gm.majorCharsCount,
        minorCount: gm.minorCharsCount,
        ratio: gm.charRatio,
        deltaPhi: gm.deltaPhiChars,
        convergencePct: gm.charsPhiConvergencePct,
      },
    ],
  };

  const focalRows = [
    gm.goldenAyahDetail
      ? {
          level: 'الآية الذهبية',
          ayahNumber: gm.goldenAyahDetail.ayahNumber,
          positionPct: gm.goldenAyahDetail.positionPercentage,
          targetElement: `الآية ${gm.goldenAyahDetail.ayahNumber}`,
          hostTextUthmani: gm.goldenAyahDetail.textUthmani,
        }
      : null,
    gm.goldenWordDetail
      ? {
          level: 'الكلمة الذهبية',
          ayahNumber: gm.goldenWordDetail.ayahNumber,
          positionPct: gm.goldenWordDetail.positionPercentage,
          targetElement: gm.goldenWordDetail.wordTextUthmani,
          hostTextUthmani: gm.goldenWordDetail.hostAyahTextUthmani,
        }
      : null,
    gm.goldenCharDetail
      ? {
          level: 'الحرف / الوحدة الذهبية',
          ayahNumber: gm.goldenCharDetail.ayahNumber,
          positionPct: gm.goldenCharDetail.positionPercentage,
          targetElement: `${gm.goldenCharDetail.char} (${gm.goldenCharDetail.charName}) في «${gm.goldenCharDetail.wordTextUthmani}»`,
          hostTextUthmani: gm.goldenCharDetail.hostAyahTextUthmani,
        }
      : null,
  ].filter((r): r is NonNullable<typeof r> => r !== null);

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'surah-detail-modal',
      labName: 'تفاصيل وبصمة السورة',
      subView: 'golden',
      reportTitle: `النسبة الذهبية والاتزان — ${formattedSurah}`,
      reportSubtitle: `φ ≈ ${gm.phi} · التوافق الهارموني العام: ${gm.harmonicAlignmentScore}% (${gm.harmonyLevel})`,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      settings: { phi: gm.phi, goldenSectionPercentage: gm.goldenSectionPercentage },
      scope: 'all',
      exportedCount: focalRows.length,
      totalAvailableCount: focalRows.length,
    }),
    summaryMetrics: [
      { key: 'surah', label: 'السورة', value: `${formattedSurah} (#${input.surahNumber})`, type: 'text' },
      { key: 'harmonic_score', label: 'التوافق الهارموني (%)', value: gm.harmonicAlignmentScore, type: 'number', unit: '%' },
      { key: 'harmony_level', label: 'مستوى الاتساق', value: gm.harmonyLevel, type: 'text' },
      { key: 'golden_ayah', label: 'آية القطع الذهبي', value: gm.goldenAyahNumber, type: 'integer' },
      { key: 'golden_word', label: 'الكلمة الذهبية', value: gm.goldenWordNumber, type: 'integer' },
      { key: 'golden_char', label: 'الوحدة الذهبية', value: gm.goldenCharIndex, type: 'integer' },
    ],
    seriesTables: [
      levelsTable,
      {
        id: 'golden_focal_points',
        title: `نقاط التموضع الذهبي ونصوص الآيات الحاضنة (${focalRows.length})`,
        columns: [
          { key: 'level', label: 'المستوى', type: 'text' },
          { key: 'ayahNumber', label: 'رقم الآية', type: 'integer' },
          { key: 'positionPct', label: 'نسبة الموضع (%)', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'targetElement', label: 'العنصر الذهبي', type: 'quran_text', scriptHint },
          { key: 'hostTextUthmani', label: 'نص الآية الحاضنة (رسم المصحف)', type: 'quran_text', scriptHint },
        ],
        rows: focalRows,
      },
    ],
  };
}
