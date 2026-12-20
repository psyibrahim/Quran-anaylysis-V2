/**
 * phase11Adapters.ts
 * Pure, DOM-free ExportPayload builders for Phase 11 export gap closures:
 * 1. LettersLab — comparator (exact live two-surah comparison, counts, %, differences, cosine similarity, highlights)
 * 2. LettersLab — cumulative (exact live Pareto/cumulative curve, P50/P80 concentration, and 114-surah accumulation)
 * Zero recomputation divergence: consumes the exact snapshots rendered by the UI components.
 */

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

// ============================================================================
// 1. LettersLab — comparator (LetterComparisonBarChart)
// ============================================================================

export type LettersComparatorMetric = 'percentage' | 'count' | 'difference';
export type LettersComparatorSort = 'hijai' | 'abjadi' | 'diff_desc' | 'surahA_desc' | 'surahB_desc';

export interface LettersComparatorRowSnapshot {
  letter: string;
  letterName: string;
  countA: number;
  pctA: number;
  countB: number;
  pctB: number;
  countDiff: number;
  pctDiff: number;
  absPctDiff: number;
  favorsSurahA: boolean;
  favorsSurahB: boolean;
  isEqual: boolean;
}

export interface LettersComparatorSurahMeta {
  number: number;
  name: string;
  revelationType: string;
  totalAyahs: number;
  totalWords: number;
  totalChars: number;
}

export interface LettersComparatorHighlightsSnapshot {
  topA: LettersComparatorRowSnapshot | null;
  topB: LettersComparatorRowSnapshot | null;
  absentInA: string[];
  absentInB: string[];
  sharedAbsent: string[];
}

export interface LettersComparatorExportSnapshot {
  surahA: LettersComparatorSurahMeta;
  surahB: LettersComparatorSurahMeta;
  metric: LettersComparatorMetric;
  sortOrder: LettersComparatorSort;
  similarityScore: number;
  lettersCount: number;
  rows: LettersComparatorRowSnapshot[];
  highlights: LettersComparatorHighlightsSnapshot | null;
}

export interface LettersComparatorExportInput {
  snapshot: LettersComparatorExportSnapshot;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
}

const COMPARATOR_METRIC_LABELS: Record<LettersComparatorMetric, string> = {
  percentage: 'النسبة المئوية (%)',
  count: 'العدد الخام (التكرار)',
  difference: 'الفارق بين السورتين',
};

const COMPARATOR_SORT_LABELS: Record<LettersComparatorSort, string> = {
  hijai: 'الهجائي (أ - ي)',
  abjadi: 'أبجد هوز',
  diff_desc: 'الأكبر فرقاً (تنازلي)',
  surahA_desc: 'الأعلى في السورة الأولى',
  surahB_desc: 'الأعلى في السورة الثانية',
};

export function buildLettersComparatorExportPayload(
  input: LettersComparatorExportInput
): AnalyticsExportPayload {
  const { snapshot, mushaf, statisticalStandard } = input;
  const { surahA, surahB, metric, sortOrder, similarityScore, rows, highlights } = snapshot;

  const labelA = formatSurahName(surahA.name);
  const labelB = formatSurahName(surahB.name);
  const totalCountA = rows.reduce((s, r) => s + r.countA, 0);
  const totalCountB = rows.reduce((s, r) => s + r.countB, 0);
  const similarityPct = Number((similarityScore * 100).toFixed(2));

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'mushaf', label: 'المصحف النشط', value: mushaf.name, type: 'text' },
    { key: 'standard', label: 'المعيار الإحصائي', value: statisticalStandard.name, type: 'text' },
    { key: 'surah_a', label: 'السورة الأولى (أ)', value: `${labelA} (#${surahA.number})`, type: 'text' },
    { key: 'surah_b', label: 'السورة الثانية (ب)', value: `${labelB} (#${surahB.number})`, type: 'text' },
    { key: 'cosine_similarity', label: 'تشابه جيب التمام (Cosine)', value: similarityScore, type: 'number' },
    { key: 'cosine_similarity_pct', label: 'نسبة التشابه (%)', value: similarityPct, type: 'percent' },
    { key: 'categories_count', label: 'عدد فئات الحروف', value: rows.length, type: 'integer' },
    { key: 'metric_mode', label: 'المقياس النشط في الواجهة', value: COMPARATOR_METRIC_LABELS[metric], type: 'text' },
    { key: 'sort_order', label: 'الترتيب النشط', value: COMPARATOR_SORT_LABELS[sortOrder], type: 'text' },
  ];

  const surahSummaryTable: ExportSectionTable = {
    id: 'comparator_surah_summary',
    title: `ملخص السورتين المقارنتين (${labelA} مقابل ${labelB})`,
    columns: [
      { key: 'party', label: 'الطرف', type: 'text' },
      { key: 'number', label: 'رقم السورة', type: 'integer' },
      { key: 'name', label: 'اسم السورة', type: 'text' },
      { key: 'revelationType', label: 'النزول', type: 'text' },
      { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
      { key: 'totalWords', label: 'عدد الكلمات', type: 'integer' },
      { key: 'totalChars', label: 'إجمالي الحروف', type: 'integer' },
      { key: 'vectorLettersSum', label: 'مجموع الفئات المقارنة', type: 'integer' },
      { key: 'absentLettersCount', label: 'عدد الفئات الغائبة', type: 'integer' },
      { key: 'cosineSimilarity', label: 'تشابه جيب التمام', type: 'number', precision: 4 },
    ],
    rows: [
      {
        party: 'السورة الأولى (أ)',
        number: surahA.number,
        name: labelA,
        revelationType: surahA.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
        totalAyahs: surahA.totalAyahs,
        totalWords: surahA.totalWords,
        totalChars: surahA.totalChars,
        vectorLettersSum: totalCountA,
        absentLettersCount: highlights?.absentInA.length ?? rows.filter((r) => r.countA === 0).length,
        cosineSimilarity: similarityScore,
      },
      {
        party: 'السورة الثانية (ب)',
        number: surahB.number,
        name: labelB,
        revelationType: surahB.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
        totalAyahs: surahB.totalAyahs,
        totalWords: surahB.totalWords,
        totalChars: surahB.totalChars,
        vectorLettersSum: totalCountB,
        absentLettersCount: highlights?.absentInB.length ?? rows.filter((r) => r.countB === 0).length,
        cosineSimilarity: similarityScore,
      },
    ],
    totalAvailableRows: 2,
  };

  const lettersDiffTable: ExportSectionTable = {
    id: 'comparator_letters_diff',
    title: `مقارنة فئات الحروف (${rows.length} فئة) — مرتبة حسب: ${COMPARATOR_SORT_LABELS[sortOrder]}`,
    columns: [
      { key: 'order', label: 'الترتيب المعروض', type: 'integer' },
      { key: 'letter', label: 'الحرف / الفئة', type: 'text' },
      { key: 'letterName', label: 'اسم الحرف', type: 'text' },
      { key: 'countA', label: `تكرار ${labelA}`, type: 'integer' },
      { key: 'pctA', label: `نسبة ${labelA} (%)`, type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'countB', label: `تكرار ${labelB}`, type: 'integer' },
      { key: 'pctB', label: `نسبة ${labelB} (%)`, type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'countDiff', label: 'فرق التكرار (أ − ب)', type: 'integer' },
      { key: 'pctDiff', label: 'فرق النسبة (نقطة مئوية)', type: 'number', precision: 2 },
      { key: 'absPctDiff', label: 'القيمة المطلقة للفرق (ن.م)', type: 'number', precision: 2 },
      { key: 'direction', label: 'الترجيح', type: 'text' },
    ],
    rows: rows.map((r, idx) => ({
      order: idx + 1,
      letter: r.letter,
      letterName: r.letterName,
      countA: r.countA,
      pctA: r.pctA,
      countB: r.countB,
      pctB: r.pctB,
      countDiff: r.countDiff,
      pctDiff: r.pctDiff,
      absPctDiff: r.absPctDiff,
      direction: r.isEqual ? 'متساوٍ' : r.favorsSurahA ? labelA : labelB,
    })),
    totalAvailableRows: rows.length,
  };

  const highlightRows: ExportRow[] = [];
  if (highlights?.topA) {
    highlightRows.push({
      indicator: `أكبر تفوق نسبي لصالح ${labelA}`,
      letter: highlights.topA.letter,
      letterName: highlights.topA.letterName,
      valuePctPoints: highlights.topA.pctDiff,
      details: `${labelA}: ${highlights.topA.pctA}% مقابل ${labelB}: ${highlights.topA.pctB}%`,
    });
  }
  if (highlights?.topB) {
    highlightRows.push({
      indicator: `أكبر تفوق نسبي لصالح ${labelB}`,
      letter: highlights.topB.letter,
      letterName: highlights.topB.letterName,
      valuePctPoints: highlights.topB.pctDiff,
      details: `${labelB}: ${highlights.topB.pctB}% مقابل ${labelA}: ${highlights.topB.pctA}%`,
    });
  }
  highlightRows.push({
    indicator: `الحروف الغائبة في ${labelA}`,
    letter: highlights ? `${highlights.absentInA.length}` : '0',
    letterName: 'فئة غائبة',
    valuePctPoints: null,
    details: highlights && highlights.absentInA.length > 0 ? highlights.absentInA.join('، ') : 'لا يوجد',
  });
  highlightRows.push({
    indicator: `الحروف الغائبة في ${labelB}`,
    letter: highlights ? `${highlights.absentInB.length}` : '0',
    letterName: 'فئة غائبة',
    valuePctPoints: null,
    details: highlights && highlights.absentInB.length > 0 ? highlights.absentInB.join('، ') : 'لا يوجد',
  });
  highlightRows.push({
    indicator: 'الحروف الغائبة المشتركة بين السورتين',
    letter: highlights ? `${highlights.sharedAbsent.length}` : '0',
    letterName: 'فئة غائبة مشتركة',
    valuePctPoints: null,
    details: highlights && highlights.sharedAbsent.length > 0 ? highlights.sharedAbsent.join('، ') : 'لا يوجد',
  });

  const highlightsTable: ExportSectionTable = {
    id: 'comparator_highlights',
    title: 'أبرز الفروقات والغيابات الحرفية',
    columns: [
      { key: 'indicator', label: 'المؤشر', type: 'text' },
      { key: 'letter', label: 'الحرف / العدد', type: 'text' },
      { key: 'letterName', label: 'البيان', type: 'text' },
      { key: 'valuePctPoints', label: 'الفارق (نقطة مئوية)', type: 'number', precision: 2 },
      { key: 'details', label: 'التفاصيل', type: 'text' },
    ],
    rows: highlightRows,
    totalAvailableRows: highlightRows.length,
  };

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'letters-lab',
      labName: 'مختبر الحروف',
      subView: 'comparator',
      reportTitle: `مقارنة تكرار الحروف: ${labelA} مقابل ${labelB}`,
      reportSubtitle: `${mushaf.name} · ${statisticalStandard.name} · تشابه جيب التمام: ${similarityScore}`,
      mushaf,
      statisticalStandard,
      settings: {
        surahANumber: surahA.number,
        surahBNumber: surahB.number,
        metric,
        sortOrder,
        cosineSimilarity: similarityScore,
      },
      filters: {
        pair: `${surahA.number} vs ${surahB.number}`,
        metric: COMPARATOR_METRIC_LABELS[metric],
        sortOrder: COMPARATOR_SORT_LABELS[sortOrder],
      },
      scope: 'all',
      exportedCount: rows.length,
      totalAvailableCount: rows.length,
      notes: [
        'البيانات مُصدَّرة مباشرة من نفس مصفوفة المقارنة والترتيب الظاهرين في مخطط المقارنة الشريطي.',
        'أعمدة فروق النسب معبَّر عنها بالنقطة المئوية كأرقام حقيقية موجبة أو سالبة دون تحويلها إلى صيغة نسبة مئوية.',
      ],
    }),
    summaryMetrics,
    seriesTables: [surahSummaryTable, lettersDiffTable, highlightsTable],
  };
}

// ============================================================================
// 2. LettersLab — cumulative (CumulativeLetterDistribution)
// ============================================================================

export type CumulativeChartMode = 'surahs-curve' | 'mushaf-accumulation';
export type CumulativeMetricMode = 'percentage' | 'count';
export type CumulativeOrderMode = 'surah-freq' | 'quran-freq' | 'abjad' | 'alphabet';
export type CumulativeSurahCategoryFilter = 'all' | 'top' | 'zero' | 'meccan' | 'medinan';

export interface CumulativeSurahMeta {
  number: number;
  name: string;
  revelationType: string;
  totalChars: number;
}

export interface CumulativeConcentrationSnapshot {
  surahNumber: number;
  surahName: string;
  totalLetters: number;
  distinctCount: number;
  p50Letters: number;
  p50Chars: string[];
  p80Letters: number;
  p80Chars: string[];
}

export interface MushafAccumulationRowSnapshot {
  number: number;
  rawName: string;
  type: string;
  countInSurah: number;
  pctInSurah: number;
  cumulativeTotal: number;
}

export interface LettersCumulativeExportSnapshot {
  chartMode: CumulativeChartMode;
  metricMode: CumulativeMetricMode;
  orderMode: CumulativeOrderMode;
  activeSurahs: CumulativeSurahMeta[];
  activeLetters: string[];
  cumulativeAlphabetData: Array<Record<string, any>>;
  concentrationStats: CumulativeConcentrationSnapshot[];
  accumulationLetter: string;
  accumulationLetterName: string;
  accumulationLetterSummary: {
    totalCount: number;
    surahsWithLetter: number;
    maxSurahName: string;
    maxCount: number;
  };
  midpointSurah: {
    number: number;
    rawName: string;
    cumulativeTotal: number;
  } | null;
  mushafAccumulationData: MushafAccumulationRowSnapshot[];
  filteredMushafSurahs: MushafAccumulationRowSnapshot[];
  surahSearchQuery: string;
  surahCategoryFilter: CumulativeSurahCategoryFilter;
  inspectedSurahNumber: number;
  inspectedRankIndex: number;
}

export interface LettersCumulativeExportInput {
  snapshot: LettersCumulativeExportSnapshot;
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
}

const CUMULATIVE_ORDER_LABELS: Record<CumulativeOrderMode, string> = {
  'surah-freq': 'رتبة التواتر الذاتية (باريتو)',
  'quran-freq': 'التواتر القرآني العام',
  abjad: 'أبجد هوز',
  alphabet: 'الهجائي (أ - ي)',
};

const CUMULATIVE_CATEGORY_FILTER_LABELS: Record<CumulativeSurahCategoryFilter, string> = {
  all: 'الكل (114 سورة)',
  top: 'السور التي يرد فيها الحرف',
  zero: 'السور الخالية من الحرف',
  meccan: 'السور المكية فقط',
  medinan: 'السور المدنية فقط',
};

export function buildLettersCumulativeExportPayload(
  input: LettersCumulativeExportInput
): AnalyticsExportPayload {
  const { snapshot, scope, mushaf, statisticalStandard } = input;
  const {
    chartMode,
    metricMode,
    orderMode,
    activeSurahs,
    activeLetters,
    cumulativeAlphabetData,
    concentrationStats,
    accumulationLetter,
    accumulationLetterName,
    accumulationLetterSummary,
    midpointSurah,
    mushafAccumulationData,
    filteredMushafSurahs,
    surahSearchQuery,
    surahCategoryFilter,
    inspectedSurahNumber,
    inspectedRankIndex,
  } = snapshot;

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'mushaf', label: 'المصحف النشط', value: mushaf.name, type: 'text' },
    { key: 'standard', label: 'المعيار الإحصائي', value: statisticalStandard.name, type: 'text' },
    {
      key: 'chart_mode',
      label: 'الوضع النشط',
      value: chartMode === 'surahs-curve' ? 'منحنى باريتو والتركز' : 'التراكم التصاعدي (1-114 سورة)',
      type: 'text',
    },
    { key: 'categories_count', label: 'عدد الفئات الإحصائية', value: activeLetters.length, type: 'integer' },
  ];

  const seriesTables: ExportSectionTable[] = [];
  const exclusions: Array<{ type: string; label: string; detail?: string }> = [];
  let reportTitle = 'التوزيع التراكمي للحروف';
  let reportSubtitle = `${mushaf.name} · ${statisticalStandard.name}`;
  let exportedCount = 0;
  let totalAvailableCount = 0;

  if (chartMode === 'surahs-curve') {
    const surahNamesJoined = activeSurahs.map((s) => formatSurahName(s.name)).join('، ');
    reportTitle = `منحنى التوزيع التراكمي وباريتو (${activeLetters.length} فئة)`;
    reportSubtitle = `${surahNamesJoined} · الترتيب: ${CUMULATIVE_ORDER_LABELS[orderMode]}`;

    summaryMetrics.push(
      { key: 'selected_surahs', label: 'السور المختارة', value: activeSurahs.length, type: 'integer' },
      { key: 'order_mode', label: 'ترتيب المحور', value: CUMULATIVE_ORDER_LABELS[orderMode], type: 'text' },
      {
        key: 'metric_mode',
        label: 'مقياس المنحنى',
        value: metricMode === 'percentage' ? 'النسبة التراكمية (%)' : 'العدد التراكمي الخام',
        type: 'text',
      },
      { key: 'inspected_rank', label: 'الرتبة المفحوصة', value: inspectedRankIndex + 1, type: 'integer' }
    );

    seriesTables.push({
      id: 'cumulative_concentration_summary',
      title: `ملخص مؤشرات التركز الصوتي (P50 / P80) للسور المختارة (${concentrationStats.length})`,
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'totalLetters', label: 'مجموع الحروف/الفئات', type: 'integer' },
        { key: 'distinctCount', label: 'الفئات الواردة', type: 'integer' },
        { key: 'p50Letters', label: 'حروف تغطية 50% (P50)', type: 'integer' },
        { key: 'p50Chars', label: 'مجموعة P50', type: 'text' },
        { key: 'p80Letters', label: 'حروف تغطية 80% (P80)', type: 'integer' },
        { key: 'p80Chars', label: 'مجموعة P80', type: 'text' },
      ],
      rows: concentrationStats.map((st) => ({
        surahNumber: st.surahNumber,
        surahName: formatSurahName(st.surahName),
        totalLetters: st.totalLetters,
        distinctCount: st.distinctCount,
        p50Letters: st.p50Letters,
        p50Chars: st.p50Chars.join('، '),
        p80Letters: st.p80Letters,
        p80Chars: st.p80Chars.join('، '),
      })),
      totalAvailableRows: concentrationStats.length,
    });

    const curveColumns: ExportColumn[] = [
      { key: 'rank', label: 'الرتبة', type: 'integer' },
      ...(orderMode !== 'surah-freq' || activeSurahs.length === 1
        ? [{ key: 'axisLetter', label: 'الحرف عند الرتبة', type: 'text' as const }]
        : []),
    ];

    for (const s of activeSurahs) {
      const sLabel = formatSurahName(s.name);
      const pfx = `s${s.number}`;
      if (orderMode === 'surah-freq' && activeSurahs.length > 1) {
        curveColumns.push({ key: `${pfx}_letter`, label: `حرف ${sLabel}`, type: 'text' });
      }
      curveColumns.push(
        { key: `${pfx}_count`, label: `تكرار ${sLabel}`, type: 'integer' },
        { key: `${pfx}_pct`, label: `نسبة ${sLabel} (%)`, type: 'percent', percentScale: '0-100', precision: 2 },
        { key: `${pfx}_cumCount`, label: `تراكم ${sLabel} (عدد)`, type: 'integer' },
        { key: `${pfx}_cumPct`, label: `تراكم ${sLabel} (%)`, type: 'percent', percentScale: '0-100', precision: 2 }
      );
    }

    const curveRows: ExportRow[] = cumulativeAlphabetData.map((entry) => {
      const row: ExportRow = {
        rank: Number(entry.rank ?? 0),
      };
      if (orderMode !== 'surah-freq' || activeSurahs.length === 1) {
        const singleLetter =
          orderMode === 'surah-freq' && activeSurahs.length === 1
            ? entry[`${activeSurahs[0].name}_letter`] ?? entry.letter
            : entry.letter;
        row.axisLetter = String(singleLetter ?? '');
      }
      for (const s of activeSurahs) {
        const pfx = `s${s.number}`;
        if (orderMode === 'surah-freq' && activeSurahs.length > 1) {
          row[`${pfx}_letter`] = String(entry[`${s.name}_letter`] ?? '');
        }
        row[`${pfx}_count`] = Number(entry[`${s.name}_count`] ?? 0);
        row[`${pfx}_pct`] = Number(entry[`${s.name}_pct`] ?? 0);
        row[`${pfx}_cumCount`] = Number(entry[`${s.name}_cum_count`] ?? 0);
        row[`${pfx}_cumPct`] = Number(entry[`${s.name}_cum_pct`] ?? 0);
      }
      return row;
    });

    seriesTables.push({
      id: 'cumulative_pareto_curve',
      title: `سلسلة منحنى التراكم وباريتو (${curveRows.length} رتبة — ${CUMULATIVE_ORDER_LABELS[orderMode]})`,
      columns: curveColumns,
      rows: curveRows,
      totalAvailableRows: curveRows.length,
    });

    exportedCount = curveRows.length;
    totalAvailableCount = curveRows.length;
  } else {
    // mushaf-accumulation mode (1..114 surahs for the chosen accumulationLetter)
    const isFiltered = scope === 'filtered';
    const targetRows = isFiltered ? filteredMushafSurahs : mushafAccumulationData;
    const totalOcc = accumulationLetterSummary.totalCount;
    const zeroCount = mushafAccumulationData.filter((d) => d.countInSurah === 0).length;

    reportTitle = `التراكم التصاعدي لحرف «${accumulationLetter}» (${accumulationLetterName}) عبر المصحف`;
    reportSubtitle = `${mushaf.name} · ${statisticalStandard.name} · الإجمالي: ${totalOcc.toLocaleString('en-US')}`;

    if (isFiltered) {
      if (surahSearchQuery.trim()) {
        exclusions.push({
          type: 'search_filter',
          label: 'بحث نصي في قائمة السور',
          detail: surahSearchQuery.trim(),
        });
      }
      if (surahCategoryFilter !== 'all') {
        exclusions.push({
          type: 'category_filter',
          label: 'تصفية فئة السور',
          detail: CUMULATIVE_CATEGORY_FILTER_LABELS[surahCategoryFilter],
        });
      }
    }

    summaryMetrics.push(
      { key: 'accumulation_letter', label: 'الحرف المختار', value: `${accumulationLetter} (${accumulationLetterName})`, type: 'text' },
      { key: 'total_occurrences', label: 'إجمالي التكرار في المصحف', value: totalOcc, type: 'integer' },
      { key: 'surahs_with_letter', label: 'السور التي يرد فيها', value: accumulationLetterSummary.surahsWithLetter, type: 'integer' },
      { key: 'surahs_without_letter', label: 'السور الخالية منه', value: zeroCount, type: 'integer' },
      {
        key: 'midpoint_surah',
        label: 'سورة المنتصف (50%)',
        value: midpointSurah ? `${formatSurahName(midpointSurah.rawName)} (#${midpointSurah.number})` : '—',
        type: 'text',
      },
      { key: 'inspected_surah', label: 'السورة المفحوصة', value: inspectedSurahNumber, type: 'integer' },
      { key: 'exported_surahs', label: 'السور المصدّرة', value: targetRows.length, type: 'integer' }
    );

    seriesTables.push({
      id: 'accumulation_letter_summary',
      title: `ملخص التراكم الكلي لحرف «${accumulationLetter}» (${accumulationLetterName})`,
      columns: [
        { key: 'metric', label: 'المؤشر', type: 'text' },
        { key: 'value', label: 'القيمة', type: 'text' },
      ],
      rows: [
        { metric: 'الحرف / الفئة', value: `${accumulationLetter} (${accumulationLetterName})` },
        { metric: 'إجمالي التكرار في المصحف', value: String(totalOcc) },
        { metric: 'عدد السور التي يرد فيها الحرف', value: String(accumulationLetterSummary.surahsWithLetter) },
        { metric: 'عدد السور الخالية من الحرف', value: String(zeroCount) },
        {
          metric: 'أعلى سورة تكراراً للحرف',
          value: accumulationLetterSummary.maxSurahName
            ? `${formatSurahName(accumulationLetterSummary.maxSurahName)} (${accumulationLetterSummary.maxCount})`
            : '—',
        },
        {
          metric: 'سورة بلوغ المنتصف (50%)',
          value: midpointSurah
            ? `${formatSurahName(midpointSurah.rawName)} (#${midpointSurah.number}) — تراكم ${midpointSurah.cumulativeTotal}`
            : '—',
        },
      ],
      totalAvailableRows: 6,
    });

    const accumRows: ExportRow[] = targetRows.map((d) => ({
      number: d.number,
      surahName: formatSurahName(d.rawName),
      revelationType: d.type,
      countInSurah: d.countInSurah,
      pctInSurah: Number(d.pctInSurah.toFixed(2)),
      cumulativeTotal: d.cumulativeTotal,
      cumulativeSharePct:
        totalOcc > 0 ? Number(((d.cumulativeTotal / totalOcc) * 100).toFixed(2)) : 0,
    }));

    seriesTables.push({
      id: 'accumulation_mushaf_114',
      title: isFiltered
        ? `السور المصفّاة لتراكم حرف «${accumulationLetter}» (${accumRows.length} من ${mushafAccumulationData.length})`
        : `التراكم التصاعدي لحرف «${accumulationLetter}» عبر الـ 114 سورة`,
      columns: [
        { key: 'number', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'revelationType', label: 'النزول', type: 'text' },
        { key: 'countInSurah', label: 'تكرار الحرف بالسورة', type: 'integer' },
        { key: 'pctInSurah', label: 'نسبة الحرف بالسورة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'cumulativeTotal', label: 'المجموع التراكمي بالمصحف', type: 'integer' },
        { key: 'cumulativeSharePct', label: 'نسبة الإنجاز التراكمي (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: accumRows,
      totalAvailableRows: mushafAccumulationData.length,
    });

    exportedCount = accumRows.length;
    totalAvailableCount = mushafAccumulationData.length;
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'letters-lab',
      labName: 'مختبر الحروف',
      subView: `cumulative-${chartMode}`,
      reportTitle,
      reportSubtitle,
      mushaf,
      statisticalStandard,
      settings: {
        chartMode,
        metricMode,
        orderMode,
        selectedSurahNumbers: activeSurahs.map((s) => s.number).join(','),
        accumulationLetter,
        inspectedSurahNumber,
        inspectedRank: inspectedRankIndex + 1,
      },
      filters: {
        chartMode,
        orderMode: CUMULATIVE_ORDER_LABELS[orderMode],
        surahSearchQuery: surahSearchQuery.trim() || null,
        surahCategoryFilter: CUMULATIVE_CATEGORY_FILTER_LABELS[surahCategoryFilter],
      },
      exclusions: exclusions.length > 0 ? exclusions : undefined,
      scope,
      exportedCount,
      totalAvailableCount,
      notes: [
        'البيانات مُصدَّرة حرفياً من نفس السلسلة الزمنية/التراكمية المحسوبة داخل مكوّن التوزيع التراكمي دون إعادة حساب مختلفة.',
      ],
    }),
    summaryMetrics,
    seriesTables,
  };
}
