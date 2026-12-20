/**
 * Phase 13 Export Adapters
 * - WordComparatorLab:
 *     • LexicalSurahSimulator (114-surah curves, word profiles, pairwise comparisons, optional inspected surah ayahs)
 *     • LexicalHizbSimulator (60-hizb distribution, word profiles, pairwise comparisons, per-hizb surah breakdown & variants)
 * - DiacriticsLab:
 *     • Spectrum tab (4 KPI cards + 9 diacritics spectrum distribution)
 *     • Chart tab (sorted bar chart series respecting active count/percentage view)
 *   (Matrix tab continues using buildDiacriticsSurahsExportPayload; Verses tab stays strictly unchanged.)
 */

import type {
  ExcludedWordInstance,
  WordAyahMatch,
  WordComparisonReport,
} from '../types';
import type { SurahComparisonSummary } from '../utils/surahFrequencyCalculator';
import type { HizbComparisonSummary } from '../utils/hizbFrequencyCalculator';
import type { SearchMode } from '../search';
import { createExportMetadata } from './exportMetadata';
import type {
  AnalyticsExportPayload,
  AnalyticsSummaryMetric,
  ExportColumn,
  ExportMetadata,
  ExportMushafMeta,
  ExportRow,
  ExportScope,
  ExportScriptHint,
  ExportSectionTable,
  ExportStandardMeta,
} from './exportTypes';

function getScriptHint(mushaf?: ExportMushafMeta): ExportScriptHint {
  if (!mushaf) return 'generic';
  return mushaf.id === 'madani' ? 'warsh' : 'hafs';
}

function getSlotLabel(words: string[], slotIndex: number): string {
  const word = words[slotIndex] ?? `مجموعة ${slotIndex + 1}`;
  const isDuplicate = words.filter((w) => w === word).length > 1;
  return isDuplicate ? `${word} (ك${slotIndex + 1})` : word;
}

function formatReportScopeAr(scope: WordComparisonReport['scope']): string {
  if (scope === 'meccan') return 'المكي فقط';
  if (scope === 'medinan') return 'المدني فقط';
  return 'المتن كاملاً';
}

function formatSearchModeAr(mode?: SearchMode): string {
  if (mode === 'mushaf_rasm') return 'رسم المصحف العثماني';
  if (mode === 'orthographic') return 'البحث الإملائي';
  return 'غير محدد';
}

function buildExclusionsList(
  excludedVariants?: string[],
  excludedInstances?: Record<string, ExcludedWordInstance>
): ExportMetadata['exclusions'] | undefined {
  const exclusions: NonNullable<ExportMetadata['exclusions']> = [];
  if (excludedVariants && excludedVariants.length > 0) {
    for (const v of excludedVariants) {
      exclusions.push({
        type: 'variant',
        label: v,
        detail: 'استبعاد صيغة لفظية كاملة من المحاكاة',
      });
    }
  }
  if (excludedInstances) {
    const entries = Object.values(excludedInstances);
    for (const inst of entries) {
      exclusions.push({
        type: 'instance',
        label: inst.tokenRaw || inst.instanceKey,
        detail: `استبعاد موضع مفرد (سورة ${inst.surahNumber}: آية ${inst.verseNumber})`,
      });
    }
  }
  return exclusions.length > 0 ? exclusions : undefined;
}

/* ──────────────────────────────────────────────────────────────────────────────
 * 1. WordComparatorLab — LexicalSurahSimulator (114 Surahs)
 * ────────────────────────────────────────────────────────────────────────────── */

export interface LexicalSurahInspectedAyahsInput {
  surahNumber: number;
  surahName: string;
  ayahs: WordAyahMatch[];
  totalAyahsInSurahModal: number;
  modalWordFilter?: string;
  modalSearchQuery?: string;
}

export interface LexicalSurahSimulatorExportInput {
  report: WordComparisonReport;
  summary: SurahComparisonSummary;
  chartViewMode: 'sequential' | 'halves';
  yCeiling: number;
  visibleWords: Record<number, boolean>;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  searchMode?: SearchMode;
  excludedVariants?: string[];
  excludedInstances?: Record<string, ExcludedWordInstance>;
  inspectedSurah?: LexicalSurahInspectedAyahsInput | null;
}

export function buildLexicalSurahSimulatorExportPayload(
  input: LexicalSurahSimulatorExportInput
): AnalyticsExportPayload {
  const { report, summary, chartViewMode, yCeiling, visibleWords, scope } = input;
  const scriptHint = getScriptHint(input.mushaf);

  const allSlots = summary.wordProfiles.map((prof, idx) => ({
    idx,
    prof,
    label: getSlotLabel(summary.activeWords, idx),
    isVisible: visibleWords[idx] !== false,
  }));

  const activeSlots =
    scope === 'filtered'
      ? allSlots.filter((s) => s.isVisible)
      : allSlots;

  const includedSlots = activeSlots.length > 0 ? activeSlots : allSlots;
  const visibleCount = allSlots.filter((s) => s.isVisible).length;
  const hiddenLabels = allSlots.filter((s) => !s.isVisible).map((s) => s.label);

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    {
      key: 'wordsCount',
      label: 'عدد الألفاظ المقارنة',
      value: allSlots.length,
      type: 'integer',
    },
    {
      key: 'visibleWordsCount',
      label: 'المنحنيات الظاهرة',
      value: visibleCount,
      type: 'integer',
    },
    {
      key: 'exportedWordsCount',
      label: 'المنحنيات المصدّرة',
      value: includedSlots.length,
      type: 'integer',
    },
    {
      key: 'surahsCount',
      label: 'عدد السور في المنحنى',
      value: 114,
      type: 'integer',
    },
    {
      key: 'totalMatchingAyahs',
      label: 'إجمالي آيات الشواهد',
      value: report.matchingAyahs.length,
      type: 'integer',
    },
    {
      key: 'maxFrequencyAcrossAllWords',
      label: 'أعلى تكرار في سورة واحدة',
      value: summary.maxFrequencyAcrossAllWords,
      type: 'integer',
    },
    {
      key: 'unifiedYMax',
      label: 'الحد الأقصى للمقياس الموحد',
      value: summary.unifiedYMax,
      type: 'integer',
    },
    {
      key: 'yCeiling',
      label: 'سقف المحور الرأسي المعروض',
      value: yCeiling,
      type: 'integer',
    },
    {
      key: 'firstHalfRange',
      label: 'نطاق النصف الأول',
      value: `${summary.firstHalfRange.start}–${summary.firstHalfRange.end}`,
      type: 'text',
    },
    {
      key: 'secondHalfRange',
      label: 'نطاق النصف الثاني',
      value: `${summary.secondHalfRange.start}–${summary.secondHalfRange.end}`,
      type: 'text',
    },
  ];

  // Table 1: Word profiles summary
  const profilesColumns: ExportColumn[] = [
    { key: 'slotNumber', label: 'رقم الخانة', type: 'integer' },
    { key: 'word', label: 'اللفظ / الاستعلام', type: 'quran_text', scriptHint },
    { key: 'isVisible', label: 'ظاهر في المنحنى', type: 'boolean' },
    { key: 'totalOccurrences', label: 'إجمالي التكرارات', type: 'integer' },
    { key: 'surahsPresentCount', label: 'السور الحاضرة', type: 'integer' },
    { key: 'avgPerSurah', label: 'المتوسط لكل سورة', type: 'number', precision: 3 },
    { key: 'meccanTotal', label: 'تكرار المكي', type: 'integer' },
    { key: 'medinanTotal', label: 'تكرار المدني', type: 'integer' },
    { key: 'peakSurahNumber', label: 'رقم سورة الذروة', type: 'integer' },
    { key: 'peakSurahName', label: 'سورة الذروة', type: 'text' },
    { key: 'peakCount', label: 'تكرار الذروة', type: 'integer' },
    { key: 'minNonZeroSurahName', label: 'أدنى سورة غير صفرية', type: 'text' },
    { key: 'minNonZeroCount', label: 'تكرار الأدنى غير الصفري', type: 'integer' },
  ];

  const profilesRows: ExportRow[] = includedSlots.map(({ idx, prof, label, isVisible }) => {
    const peak = prof.peakSurahs[0];
    const minNonZero = prof.minNonZeroSurahs[0];
    return {
      slotNumber: idx + 1,
      word: label,
      isVisible,
      totalOccurrences: prof.totalOccurrences,
      surahsPresentCount: prof.surahsPresentCount,
      avgPerSurah: Number(prof.avgPerSurah.toFixed(4)),
      meccanTotal: prof.meccanTotal,
      medinanTotal: prof.medinanTotal,
      peakSurahNumber: peak ? peak.surahNumber : null,
      peakSurahName: peak ? peak.surahName : '',
      peakCount: peak ? peak.count : 0,
      minNonZeroSurahName: minNonZero ? minNonZero.surahName : '',
      minNonZeroCount: minNonZero ? minNonZero.count : 0,
    };
  });

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'word_profiles',
      title: 'ملخص الألفاظ ومنحنياتها',
      columns: profilesColumns,
      rows: profilesRows,
      totalAvailableRows: allSlots.length,
    },
  ];

  // Table 2: Pairwise comparisons (when 2+ words)
  if (summary.pairwiseComparisons.length > 0) {
    const pairColumns: ExportColumn[] = [
      { key: 'wordA', label: 'اللفظ الأول', type: 'quran_text', scriptHint },
      { key: 'wordB', label: 'اللفظ الثاني', type: 'quran_text', scriptHint },
      { key: 'diff', label: 'الفارق (الأول − الثاني)', type: 'integer' },
      { key: 'absDiff', label: 'الفارق المطلق', type: 'integer' },
      { key: 'ratio', label: 'النسبة (الأول ÷ الثاني)', type: 'number', precision: 4 },
      { key: 'aDominantSurahs', label: 'سور تفوّق الأول', type: 'integer' },
      { key: 'bDominantSurahs', label: 'سور تفوّق الثاني', type: 'integer' },
      { key: 'equalSurahs', label: 'سور التساوي', type: 'integer' },
      { key: 'cooccurringSurahs', label: 'سور التزامن', type: 'integer' },
    ];
    const pairRows: ExportRow[] = summary.pairwiseComparisons.map((p) => ({
      wordA: p.wordA,
      wordB: p.wordB,
      diff: p.diff,
      absDiff: Math.abs(p.diff),
      ratio: Number.isFinite(p.ratio) ? Number(p.ratio.toFixed(4)) : null,
      aDominantSurahs: p.aDominantSurahs,
      bDominantSurahs: p.bDominantSurahs,
      equalSurahs: p.equalSurahs,
      cooccurringSurahs: p.cooccurringSurahs,
    }));
    seriesTables.push({
      id: 'pairwise_comparisons',
      title: 'المقارنات الثنائية عبر السور الـ114',
      columns: pairColumns,
      rows: pairRows,
      totalAvailableRows: pairRows.length,
    });
  }

  // Table 3: Complete 114-surah curves
  const curveColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
    { key: 'surahName', label: 'اسم السورة', type: 'text' },
    { key: 'englishName', label: 'الاسم الإنجليزي', type: 'text' },
    { key: 'revelationType', label: 'النزول', type: 'text', align: 'center' },
    { key: 'half', label: 'النصف', type: 'text', align: 'center' },
    { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
  ];

  for (const s of includedSlots) {
    curveColumns.push({
      key: `slot_${s.idx}_count`,
      label: `${s.label} (عدد)`,
      type: 'integer',
    });
    curveColumns.push({
      key: `slot_${s.idx}_pct`,
      label: `${s.label} (%)`,
      type: 'percent',
      percentScale: '0-100',
      precision: 2,
    });
  }
  curveColumns.push(
    { key: 'totalCount', label: 'مجموع التكرارات في السورة', type: 'integer' },
    { key: 'presentWordsCount', label: 'عدد الألفاظ الحاضرة', type: 'integer' }
  );

  const curveRows: ExportRow[] = [];
  for (let i = 0; i < 114; i++) {
    const basePt =
      includedSlots[0]?.prof.points[i] ?? allSlots[0]?.prof.points[i];
    if (!basePt) continue;

    let totalCount = 0;
    let presentWordsCount = 0;
    const row: ExportRow = {
      surahNumber: basePt.surahNumber,
      surahName: basePt.surahName,
      englishName: basePt.englishName,
      revelationType: basePt.isMeccan ? 'مكية' : 'مدنية',
      half:
        basePt.surahNumber <= summary.firstHalfRange.end
          ? `النصف الأول (${summary.firstHalfRange.start}–${summary.firstHalfRange.end})`
          : `النصف الثاني (${summary.secondHalfRange.start}–${summary.secondHalfRange.end})`,
      totalAyahs: basePt.totalAyahs,
    };

    for (const s of includedSlots) {
      const pt = s.prof.points[i];
      const count = pt?.totalCount ?? 0;
      const denom = s.prof.totalOccurrences;
      row[`slot_${s.idx}_count`] = count;
      row[`slot_${s.idx}_pct`] = denom > 0 ? Number(((count / denom) * 100).toFixed(4)) : 0;
      totalCount += count;
      if (count > 0) presentWordsCount++;
    }

    row.totalCount = totalCount;
    row.presentWordsCount = presentWordsCount;
    curveRows.push(row);
  }

  seriesTables.push({
    id: 'surahs_114_curves',
    title: 'منحنيات التكرار عبر السور الـ114',
    columns: curveColumns,
    rows: curveRows,
    totalAvailableRows: 114,
  });

  // Table 4 (optional): Inspected surah modal ayahs (preserves exact Quranic text verbatim)
  if (input.inspectedSurah) {
    const insp = input.inspectedSurah;
    const ayahCols: ExportColumn[] = [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'اسم السورة', type: 'text' },
      { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
      { key: 'textUthmani', label: 'نص الآية', type: 'quran_text', scriptHint },
      { key: 'matchedWords', label: 'الألفاظ المطابقة', type: 'quran_text', scriptHint },
    ];
    const ayahRows: ExportRow[] = insp.ayahs.map((ay) => {
      const matchedList = ay.matchedSlots
        ? ay.matchedSlots
            .map((items, sIdx) =>
              items.length > 0 ? getSlotLabel(summary.activeWords, sIdx) : null
            )
            .filter((x): x is string => Boolean(x))
        : Object.keys(ay.matchedWords || {});
      return {
        surahNumber: ay.surahNumber,
        surahName: ay.surahName,
        verseNumber: ay.verseNumber,
        textUthmani: ay.textUthmani,
        matchedWords: matchedList.join(' | '),
      };
    });
    seriesTables.push({
      id: 'inspected_surah_ayahs',
      title: `شواهد سورة ${insp.surahName} (${insp.surahNumber})`,
      columns: ayahCols,
      rows: ayahRows,
      totalAvailableRows: insp.totalAyahsInSurahModal,
    });
  }

  const filters: Record<string, string | number | boolean | string[] | null> = {
    'نطاق التقرير': formatReportScopeAr(report.scope),
    'نمط عرض المنحنى':
      chartViewMode === 'halves'
        ? `عرض النصفين (${summary.firstHalfRange.start}–${summary.firstHalfRange.end} | ${summary.secondHalfRange.start}–${summary.secondHalfRange.end})`
        : 'العرض المتسلسل (1–114)',
  };
  if (scope === 'filtered' && hiddenLabels.length > 0) {
    filters['المنحنيات المخفية'] = hiddenLabels;
  }
  if (input.inspectedSurah) {
    filters['السورة المفحوصة'] = `${input.inspectedSurah.surahName} (${input.inspectedSurah.surahNumber})`;
    if (input.inspectedSurah.modalWordFilter && input.inspectedSurah.modalWordFilter !== 'all') {
      filters['تصفية لفظ الشواهد'] = input.inspectedSurah.modalWordFilter;
    }
    if (input.inspectedSurah.modalSearchQuery?.trim()) {
      filters['بحث داخل الشواهد'] = input.inspectedSurah.modalSearchQuery.trim();
    }
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'word-comparator-lab',
      labName: 'مختبر مقارنة الكلمات',
      subView: 'lexical-surah-simulator',
      reportTitle: 'محاكي التردد المعجمي عبر السور الـ114',
      reportSubtitle: input.mushaf ? `${input.mushaf.name} · ${formatReportScopeAr(report.scope)}` : formatReportScopeAr(report.scope),
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: summary.activeWords,
      settings: {
        chartViewMode,
        yCeiling,
        unifiedYMax: summary.unifiedYMax,
        reportScope: report.scope,
        searchMode: formatSearchModeAr(input.searchMode),
      },
      filters,
      exclusions: buildExclusionsList(input.excludedVariants, input.excludedInstances),
      scope,
      exportedCount: curveRows.length,
      totalAvailableCount: 114,
    }),
    summaryMetrics,
    seriesTables,
    referenceLines: [
      {
        label: 'سقف المحور الرأسي الموحد',
        value: yCeiling,
        axis: 'y',
        description: 'السقف الموحد لمقارنة منحنيات جميع الألفاظ بنفس المقياس.',
      },
    ],
  };
}

/* ──────────────────────────────────────────────────────────────────────────────
 * 2. WordComparatorLab — LexicalHizbSimulator (60 Ahzab)
 * ────────────────────────────────────────────────────────────────────────────── */

export interface LexicalHizbSimulatorExportInput {
  report: WordComparisonReport;
  summary: HizbComparisonSummary;
  yCeiling: number;
  scope?: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  searchMode?: SearchMode;
  excludedVariants?: string[];
  excludedInstances?: Record<string, ExcludedWordInstance>;
}

export function buildLexicalHizbSimulatorExportPayload(
  input: LexicalHizbSimulatorExportInput
): AnalyticsExportPayload {
  const { report, summary, yCeiling } = input;
  const scope: ExportScope = input.scope ?? 'all';
  const scriptHint = getScriptHint(input.mushaf);

  const slots = summary.wordProfiles.map((prof, idx) => ({
    idx,
    prof,
    label: getSlotLabel(summary.activeWords, idx),
  }));

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    {
      key: 'wordsCount',
      label: 'عدد الألفاظ المقارنة',
      value: slots.length,
      type: 'integer',
    },
    {
      key: 'ahzabCount',
      label: 'عدد الأحزاب',
      value: 60,
      type: 'integer',
    },
    {
      key: 'totalMatchingAyahs',
      label: 'إجمالي آيات الشواهد',
      value: report.matchingAyahs.length,
      type: 'integer',
    },
    {
      key: 'maxFrequencyAcrossAllWords',
      label: 'أعلى تكرار في حزب واحد',
      value: summary.maxFrequencyAcrossAllWords,
      type: 'integer',
    },
    {
      key: 'unifiedYMax',
      label: 'الحد الأقصى للمقياس الموحد',
      value: summary.unifiedYMax,
      type: 'integer',
    },
    {
      key: 'yCeiling',
      label: 'سقف المحور الرأسي المعروض',
      value: yCeiling,
      type: 'integer',
    },
  ];

  // Table 1: Word profiles across 60 Ahzab
  const profilesColumns: ExportColumn[] = [
    { key: 'slotNumber', label: 'رقم الخانة', type: 'integer' },
    { key: 'word', label: 'اللفظ / الاستعلام', type: 'quran_text', scriptHint },
    { key: 'totalOccurrences', label: 'إجمالي التكرارات', type: 'integer' },
    { key: 'ahzabPresentCount', label: 'الأحزاب الحاضرة', type: 'integer' },
    { key: 'avgPerHizb', label: 'المتوسط لكل حزب', type: 'number', precision: 3 },
    { key: 'meccanTotal', label: 'تكرار المكي', type: 'integer' },
    { key: 'medinanTotal', label: 'تكرار المدني', type: 'integer' },
    { key: 'peakHizbNumber', label: 'حزب الذروة', type: 'integer' },
    { key: 'peakHizbJuz', label: 'الجزء', type: 'integer' },
    { key: 'peakHizbSurah', label: 'سورة بداية حزب الذروة', type: 'text' },
    { key: 'peakHizbCount', label: 'تكرار الذروة', type: 'integer' },
  ];

  const profilesRows: ExportRow[] = slots.map(({ idx, prof, label }) => ({
    slotNumber: idx + 1,
    word: label,
    totalOccurrences: prof.totalOccurrences,
    ahzabPresentCount: prof.ahzabPresentCount,
    avgPerHizb: Number(prof.avgPerHizb.toFixed(4)),
    meccanTotal: prof.meccanTotal,
    medinanTotal: prof.medinanTotal,
    peakHizbNumber: prof.peakHizb.hizbNumber,
    peakHizbJuz: prof.peakHizb.definition?.juz ?? null,
    peakHizbSurah: prof.peakHizb.definition?.surahName ?? '',
    peakHizbCount: prof.peakHizb.count,
  }));

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'word_profiles',
      title: 'ملخص الألفاظ عبر الأحزاب الستين',
      columns: profilesColumns,
      rows: profilesRows,
      totalAvailableRows: slots.length,
    },
  ];

  // Table 2: Pairwise comparisons
  if (summary.pairwiseComparisons.length > 0) {
    const pairColumns: ExportColumn[] = [
      { key: 'wordA', label: 'اللفظ الأول', type: 'quran_text', scriptHint },
      { key: 'wordB', label: 'اللفظ الثاني', type: 'quran_text', scriptHint },
      { key: 'diff', label: 'الفارق (الأول − الثاني)', type: 'integer' },
      { key: 'absDiff', label: 'الفارق المطلق', type: 'integer' },
      { key: 'ratio', label: 'النسبة (الأول ÷ الثاني)', type: 'number', precision: 4 },
      { key: 'aDominantAhzab', label: 'أحزاب تفوّق الأول', type: 'integer' },
      { key: 'bDominantAhzab', label: 'أحزاب تفوّق الثاني', type: 'integer' },
      { key: 'equalAhzab', label: 'أحزاب التساوي', type: 'integer' },
      { key: 'cooccurringAhzab', label: 'أحزاب التزامن', type: 'integer' },
    ];
    const pairRows: ExportRow[] = summary.pairwiseComparisons.map((p) => ({
      wordA: p.wordA,
      wordB: p.wordB,
      diff: p.diff,
      absDiff: Math.abs(p.diff),
      ratio: Number.isFinite(p.ratio) ? Number(p.ratio.toFixed(4)) : null,
      aDominantAhzab: p.aDominantAhzab,
      bDominantAhzab: p.bDominantAhzab,
      equalAhzab: p.equalAhzab,
      cooccurringAhzab: p.cooccurringAhzab,
    }));
    seriesTables.push({
      id: 'pairwise_comparisons',
      title: 'المقارنات الثنائية عبر الأحزاب الستين',
      columns: pairColumns,
      rows: pairRows,
      totalAvailableRows: pairRows.length,
    });
  }

  // Table 3: Complete 60-hizb distribution
  const hizbColumns: ExportColumn[] = [
    { key: 'hizbNumber', label: 'رقم الحزب', type: 'integer' },
    { key: 'juzNumber', label: 'رقم الجزء', type: 'integer' },
    { key: 'startSurahNumber', label: 'رقم سورة البداية', type: 'integer' },
    { key: 'startSurahName', label: 'سورة البداية', type: 'text' },
    { key: 'startAyah', label: 'آية البداية', type: 'integer' },
    { key: 'firstWords', label: 'مطلع الحزب', type: 'quran_text', scriptHint },
  ];

  for (const s of slots) {
    hizbColumns.push(
      { key: `slot_${s.idx}_total`, label: `${s.label} (الإجمالي)`, type: 'integer' },
      { key: `slot_${s.idx}_meccan`, label: `${s.label} (مكي)`, type: 'integer' },
      { key: `slot_${s.idx}_medinan`, label: `${s.label} (مدني)`, type: 'integer' },
      {
        key: `slot_${s.idx}_pct`,
        label: `${s.label} (%)`,
        type: 'percent',
        percentScale: '0-100',
        precision: 2,
      }
    );
  }
  hizbColumns.push({ key: 'totalAcrossWords', label: 'مجموع الألفاظ في الحزب', type: 'integer' });

  const hizbRows: ExportRow[] = [];
  for (let i = 0; i < 60; i++) {
    const basePt = slots[0]?.prof.points[i];
    if (!basePt) continue;

    let totalAcrossWords = 0;
    const row: ExportRow = {
      hizbNumber: basePt.hizbNumber,
      juzNumber: basePt.juzNumber,
      startSurahNumber: basePt.definition.surahNumber,
      startSurahName: basePt.definition.surahName,
      startAyah: basePt.definition.startAyah,
      firstWords: basePt.definition.firstWords,
    };

    for (const s of slots) {
      const pt = s.prof.points[i];
      const total = pt?.totalCount ?? 0;
      const denom = s.prof.totalOccurrences;
      row[`slot_${s.idx}_total`] = total;
      row[`slot_${s.idx}_meccan`] = pt?.meccanCount ?? 0;
      row[`slot_${s.idx}_medinan`] = pt?.medinanCount ?? 0;
      row[`slot_${s.idx}_pct`] = denom > 0 ? Number(((total / denom) * 100).toFixed(4)) : 0;
      totalAcrossWords += total;
    }

    row.totalAcrossWords = totalAcrossWords;
    hizbRows.push(row);
  }

  seriesTables.push({
    id: 'ahzab_60_distribution',
    title: 'توزيع التكرار عبر الأحزاب الستين',
    columns: hizbColumns,
    rows: hizbRows,
    totalAvailableRows: 60,
  });

  // Table 4: Per-(word, hizb, surah) breakdown
  const breakdownColumns: ExportColumn[] = [
    { key: 'slotNumber', label: 'رقم الخانة', type: 'integer' },
    { key: 'word', label: 'اللفظ', type: 'quran_text', scriptHint },
    { key: 'hizbNumber', label: 'رقم الحزب', type: 'integer' },
    { key: 'juzNumber', label: 'رقم الجزء', type: 'integer' },
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
    { key: 'surahName', label: 'اسم السورة', type: 'text' },
    { key: 'revelationType', label: 'النزول', type: 'text', align: 'center' },
    { key: 'count', label: 'التكرارات', type: 'integer' },
    { key: 'versesCount', label: 'عدد الآيات الحاضرة', type: 'integer' },
  ];
  const breakdownRows: ExportRow[] = [];
  for (const s of slots) {
    for (const pt of s.prof.points) {
      for (const sb of pt.surahBreakdown) {
        breakdownRows.push({
          slotNumber: s.idx + 1,
          word: s.label,
          hizbNumber: pt.hizbNumber,
          juzNumber: pt.juzNumber,
          surahNumber: sb.surahNumber,
          surahName: sb.surahName,
          revelationType: sb.isMeccan ? 'مكية' : 'مدنية',
          count: sb.count,
          versesCount: sb.verses.length,
        });
      }
    }
  }
  seriesTables.push({
    id: 'hizb_surah_breakdown',
    title: 'تفصيل مساهمة السور داخل كل حزب',
    columns: breakdownColumns,
    rows: breakdownRows,
    totalAvailableRows: breakdownRows.length,
    printMode: breakdownRows.length > 250 ? 'summary-only' : 'full',
    printSummaryNotice:
      breakdownRows.length > 250
        ? `يحتوي جدول تفصيل السور داخل الأحزاب على ${breakdownRows.length} سجلًا؛ تتوفر البيانات الكاملة في XLSX وCSV وJSON.`
        : undefined,
  });

  // Table 5: Matched variants per (word, hizb)
  const variantColumns: ExportColumn[] = [
    { key: 'slotNumber', label: 'رقم الخانة', type: 'integer' },
    { key: 'word', label: 'اللفظ', type: 'quran_text', scriptHint },
    { key: 'hizbNumber', label: 'رقم الحزب', type: 'integer' },
    { key: 'variant', label: 'الصيغة القرآنية المطابقة', type: 'quran_text', scriptHint },
    { key: 'count', label: 'التكرار', type: 'integer' },
  ];
  const variantRows: ExportRow[] = [];
  for (const s of slots) {
    for (const pt of s.prof.points) {
      for (const [variant, count] of Object.entries(pt.matchedVariants)) {
        variantRows.push({
          slotNumber: s.idx + 1,
          word: s.label,
          hizbNumber: pt.hizbNumber,
          variant,
          count,
        });
      }
    }
  }
  seriesTables.push({
    id: 'hizb_variants',
    title: 'الصيغ المطابقة داخل كل حزب',
    columns: variantColumns,
    rows: variantRows,
    totalAvailableRows: variantRows.length,
    printMode: variantRows.length > 250 ? 'summary-only' : 'full',
    printSummaryNotice:
      variantRows.length > 250
        ? `يحتوي جدول الصيغ المطابقة داخل الأحزاب على ${variantRows.length} سجلًا؛ تتوفر البيانات الكاملة في XLSX وCSV وJSON.`
        : undefined,
  });

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'word-comparator-lab',
      labName: 'مختبر مقارنة الكلمات',
      subView: 'lexical-hizb-simulator',
      reportTitle: 'محاكي التردد المعجمي عبر الأحزاب الستين',
      reportSubtitle: input.mushaf ? `${input.mushaf.name} · ${formatReportScopeAr(report.scope)}` : formatReportScopeAr(report.scope),
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: summary.activeWords,
      settings: {
        yCeiling,
        unifiedYMax: summary.unifiedYMax,
        reportScope: report.scope,
        searchMode: formatSearchModeAr(input.searchMode),
      },
      filters: {
        'نطاق التقرير': formatReportScopeAr(report.scope),
      },
      exclusions: buildExclusionsList(input.excludedVariants, input.excludedInstances),
      scope,
      exportedCount: hizbRows.length,
      totalAvailableCount: 60,
    }),
    summaryMetrics,
    seriesTables,
    referenceLines: [
      {
        label: 'سقف المحور الرأسي الموحد',
        value: yCeiling,
        axis: 'y',
        description: 'السقف الموحد لمقارنة منحنيات جميع الألفاظ عبر الأحزاب الـ60.',
      },
    ],
  };
}

/* ──────────────────────────────────────────────────────────────────────────────
 * 3. DiacriticsLab — Spectrum Tab (طيف الحركات والضبط)
 * ────────────────────────────────────────────────────────────────────────────── */

export interface DiacriticsSpectrumItemInput {
  key: string;
  name: string;
  symbol: string;
  badge: string;
  desc: string;
  color: string;
  count: number;
  percentage: number;
}

export interface DiacriticsSpectrumExportInput {
  items: DiacriticsSpectrumItemInput[];
  totalDiacritics: number;
  totalChars: number;
  totalWords: number;
  densityChar: number;
  densityWord: number;
  mostFrequentName: string;
  mostFrequentSymbol: string;
  mostFrequentCount: number;
  mostFrequentPct: number;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  scope?: ExportScope;
}

export function buildDiacriticsSpectrumExportPayload(
  input: DiacriticsSpectrumExportInput
): AnalyticsExportPayload {
  const scope: ExportScope = input.scope ?? 'all';
  const charDenom = input.totalChars > 0 ? input.totalChars : 1;
  const wordDenom = input.totalWords > 0 ? input.totalWords : 1;

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    {
      key: 'totalDiacritics',
      label: 'إجمالي الحركات وعلامات الضبط بالمصحف',
      value: input.totalDiacritics,
      type: 'integer',
    },
    {
      key: 'totalChars',
      label: 'إجمالي الحروف الهجائية',
      value: input.totalChars,
      type: 'integer',
    },
    {
      key: 'totalWords',
      label: 'إجمالي الكلمات القرآنية',
      value: input.totalWords,
      type: 'integer',
    },
    {
      key: 'densityChar',
      label: 'كثافة التشكيل للحرف',
      value: Number(input.densityChar.toFixed(4)),
      type: 'number',
      unit: 'حركة/حرف',
    },
    {
      key: 'densityWord',
      label: 'كثافة التشكيل للكلمة',
      value: Number(input.densityWord.toFixed(4)),
      type: 'number',
      unit: 'حركة/كلمة',
    },
    {
      key: 'mostFrequent',
      label: 'الحركة الأكثر شيوعًا',
      value: `${input.mostFrequentName} (${input.mostFrequentSymbol})`,
      type: 'text',
    },
    {
      key: 'mostFrequentCount',
      label: 'تكرار الحركة الأكثر شيوعًا',
      value: input.mostFrequentCount,
      type: 'integer',
    },
    {
      key: 'mostFrequentPct',
      label: 'نسبة الحركة الأكثر شيوعًا',
      value: Number(input.mostFrequentPct.toFixed(4)),
      type: 'percent',
      unit: '%',
    },
  ];

  const columns: ExportColumn[] = [
    { key: 'order', label: 'الترتيب', type: 'integer' },
    { key: 'key', label: 'المعرّف', type: 'text' },
    { key: 'name', label: 'الحركة / علامة الضبط', type: 'text' },
    { key: 'symbol', label: 'الرمز', type: 'text', align: 'center' },
    { key: 'badge', label: 'التصنيف', type: 'text' },
    { key: 'description', label: 'الوصف الصوتي والنحوي', type: 'text' },
    { key: 'count', label: 'العدد الإجمالي', type: 'integer' },
    { key: 'percentage', label: 'النسبة من إجمالي الضبط (%)', type: 'percent', percentScale: '0-100', precision: 2 },
    { key: 'densityPerChar', label: 'الكثافة لكل حرف', type: 'number', precision: 4 },
    { key: 'densityPerWord', label: 'الكثافة لكل كلمة', type: 'number', precision: 4 },
  ];

  const rows: ExportRow[] = input.items.map((item, idx) => ({
    order: idx + 1,
    key: item.key,
    name: item.name,
    symbol: item.symbol,
    badge: item.badge,
    description: item.desc,
    count: item.count,
    percentage: Number(item.percentage.toFixed(4)),
    densityPerChar: Number((item.count / charDenom).toFixed(4)),
    densityPerWord: Number((item.count / wordDenom).toFixed(4)),
  }));

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'diacritics-lab',
      labName: 'مختبر حركات التشكيل والضبط',
      subView: 'diacritics-spectrum',
      reportTitle: 'طيف الحركات وعلامات الضبط التسع',
      reportSubtitle: input.mushaf ? input.mushaf.name : undefined,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      scope,
      exportedCount: rows.length,
      totalAvailableCount: rows.length,
    }),
    summaryMetrics,
    seriesTables: [
      {
        id: 'diacritics_spectrum',
        title: 'التوزيع القرآني الشامل لطيف الحركات التسع',
        columns,
        rows,
        totalAvailableRows: rows.length,
      },
    ],
  };
}

/* ──────────────────────────────────────────────────────────────────────────────
 * 4. DiacriticsLab — Chart Tab (الرسم البياني لتدرّج الحركات)
 * ────────────────────────────────────────────────────────────────────────────── */

export interface DiacriticsChartItemInput {
  key: string;
  name: string;
  symbol: string;
  count: number;
  pct: number;
  color: string;
}

export interface DiacriticsChartExportInput {
  items: DiacriticsChartItemInput[];
  chartView: 'count' | 'percentage';
  totalDiacritics: number;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  scope?: ExportScope;
}

export function buildDiacriticsChartExportPayload(
  input: DiacriticsChartExportInput
): AnalyticsExportPayload {
  const scope: ExportScope = input.scope ?? 'all';
  const viewLabel = input.chartView === 'percentage' ? 'النسبة المئوية (%)' : 'التكرار المطلق';

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    {
      key: 'chartView',
      label: 'مقياس المحور النشط',
      value: viewLabel,
      type: 'text',
    },
    {
      key: 'categoriesCount',
      label: 'عدد فئات الضبط المعروضة',
      value: input.items.length,
      type: 'integer',
    },
    {
      key: 'totalDiacritics',
      label: 'إجمالي الحركات وعلامات الضبط',
      value: input.totalDiacritics,
      type: 'integer',
    },
  ];

  const columns: ExportColumn[] = [
    { key: 'rank', label: 'المرتبة (تنازليًا)', type: 'integer' },
    { key: 'key', label: 'المعرّف', type: 'text' },
    { key: 'name', label: 'الحركة / علامة الضبط', type: 'text' },
    { key: 'symbol', label: 'الرمز', type: 'text', align: 'center' },
    { key: 'count', label: 'التكرار المطلق', type: 'integer' },
    { key: 'pct', label: 'النسبة المئوية (%)', type: 'percent', percentScale: '0-100', precision: 2 },
    {
      key: 'activeAxisValue',
      label: input.chartView === 'percentage' ? 'القيمة المعروضة على الرسم (%)' : 'القيمة المعروضة على الرسم (عدد)',
      type: input.chartView === 'percentage' ? 'percent' : 'integer',
      ...(input.chartView === 'percentage' ? { percentScale: '0-100' as const, precision: 2 } : {}),
    },
  ];

  const rows: ExportRow[] = input.items.map((item, idx) => ({
    rank: idx + 1,
    key: item.key,
    name: item.name,
    symbol: item.symbol,
    count: item.count,
    pct: Number(item.pct.toFixed(4)),
    activeAxisValue: input.chartView === 'percentage' ? Number(item.pct.toFixed(4)) : item.count,
  }));

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'diacritics-lab',
      labName: 'مختبر حركات التشكيل والضبط',
      subView: 'diacritics-chart',
      reportTitle: 'الرسم البياني لتدرج الحركات وعلامات الضبط',
      reportSubtitle: input.mushaf ? `${input.mushaf.name} · ${viewLabel}` : viewLabel,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      settings: {
        chartView: input.chartView,
        chartViewLabel: viewLabel,
        order: 'descending_by_count',
      },
      scope,
      exportedCount: rows.length,
      totalAvailableCount: rows.length,
    }),
    summaryMetrics,
    seriesTables: [
      {
        id: 'diacritics_chart_series',
        title: `سلسلة الرسم البياني التنازلية (${viewLabel})`,
        columns,
        rows,
        totalAvailableRows: rows.length,
      },
    ],
  };
}
