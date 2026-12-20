/**
 * phase5Adapters.ts
 * Pure, DOM-free ExportPayload builders for Phase 5 migrated labs:
 * 1. PhoneticRadarAnalysis (AnalyticsExportPayload — strictly separated tables for radar axes,
 *    exclusive makharij, contextual tajweed summary, and filtered tajweed event evidences)
 * 2. MushafComparisonLab (ComparisonExportPayload — separated summary, aligned ayah diffs,
 *    detailed V2 DifferenceUnits, full Quranic evidences, excluded non-substantive units,
 *    and 114-surah comparison table)
 * 3. MushafGlobalDiffModal (ComparisonExportPayload — full unfiltered/filtered global diff corpus,
 *    summary breakdown, and full Quranic evidences with zero truncation)
 */

import type { QuranSurahCorpus } from '../types';
import type { SurahTajweedAnalysis, TajweedEvent, TajweedPauseMode } from '../utils/phonetics';
import type { PhoneticRadarAndMakharijViewModel } from '../utils/phoneticRadarAdapter';
import {
  getCategoryVisualMeta,
  getVerificationStatusLabelAr,
  type DiffCategory,
  type DifferenceUnit,
  type SurahDivergenceAnalysis,
  type VerificationStatus,
} from '../utils/mushafVerseDiff';
import { formatSurahName } from '../utils/arabic';
import { createExportMetadata } from './exportMetadata';
import type {
  AnalyticsExportPayload,
  AnalyticsSummaryMetric,
  ComparisonExportPayload,
  ExportMushafMeta,
  ExportRow,
  ExportScope,
  ExportSectionTable,
  ExportStandardMeta,
} from './exportTypes';

// ============================================================================
// 1. PhoneticRadarAnalysis Adapter
// ============================================================================

export interface PhoneticRadarExportInput {
  surahNumber: number;
  surahName: string;
  radarAnalysis: PhoneticRadarAndMakharijViewModel;
  tajweedAnalysis: SurahTajweedAnalysis;
  tajweedEvents: TajweedEvent[];
  totalTajweedEventsCount: number;
  scope: ExportScope;
  pauseMode: TajweedPauseMode;
  activeTab: 'traits' | 'tajweed';
  mushaf?: ExportMushafMeta;
  riwayahLabel: string;
  selectedEventCategory?: string;
  eventSearchQuery?: string;
  searchMode?: string;
  unsupportedMessage?: string;
}

const TAJWEED_CATEGORY_LABELS_AR: Record<string, string> = {
  qalqalah: 'القلقلة',
  noon_tanween: 'النون الساكنة والتنوين',
  meem_sakinah: 'الميم الساكنة',
  mushaddad_ghunnah: 'الغنة المشددة',
  madd: 'المدود',
};

export function buildPhoneticRadarExportPayload(
  input: PhoneticRadarExportInput
): AnalyticsExportPayload {
  const { radarAnalysis, tajweedAnalysis } = input;
  const pauseLabel =
    radarAnalysis.isSupported || tajweedAnalysis.isSupported
      ? input.pauseMode === 'verse_endings'
        ? 'الوقف على رؤوس الآي'
        : 'الوصل التام'
      : 'غير مطبق (الرواية غير مدعومة)';

  const summaryMetrics: AnalyticsSummaryMetric[] = [];
  const seriesTables: ExportSectionTable[] = [];
  const notes: string[] = [
    'فصل منهجي بين الصفات الذاتية للحروف ومخارجها (محرك الوحدات الصوتية) وبين الأحداث التجويدية السياقية المستخرجة من النص المشكول.',
    'التحليل الصوتي والتجويدي معزول عن المعايير الإحصائية الكتابية ويُطبّق على رواية حفص عن عاصم فقط حالياً.',
  ];

  if (radarAnalysis.isSupported && radarAnalysis.surah) {
    const s = radarAnalysis.surah;
    const q = radarAnalysis.quranAverage;
    const qAvail = radarAnalysis.corpusStatus.isAvailable && q !== null;

    summaryMetrics.push(
      {
        key: 'totalUnitsEmitted',
        label: 'إجمالي الوحدات المصدرة',
        value: s.coverage.totalUnitsEmitted,
        type: 'integer',
        unit: 'وحدة',
        description: qAvail && q ? `إجمالي المصحف: ${q.coverage.totalUnitsEmitted.toLocaleString('en-US')}` : 'مرجع المصحف غير متاح',
      },
      {
        key: 'consonantUnits',
        label: 'مقام الصفات الذاتية (الصوامت المحققة)',
        value: s.denominators.consonantUnits,
        type: 'integer',
        unit: 'وحدة',
      },
      {
        key: 'makharijUnits',
        label: 'مقام المخارج الحصرية الأربعة',
        value: s.denominators.makharijUnits,
        type: 'integer',
        unit: 'وحدة',
      },
      {
        key: 'unresolvedCount',
        label: 'الوحدات غير المحسومة',
        value: s.coverage.unresolvedCount,
        type: 'integer',
        unit: 'وحدة',
        description: `نسبتها من المصدرة: ${s.coverage.unresolvedPctOfEmitted}%`,
      },
      {
        key: 'excludedCount',
        label: 'الوحدات المستبعدة',
        value: s.coverage.excludedCount,
        type: 'integer',
        unit: 'وحدة',
      },
      {
        key: 'leenCount',
        label: 'حروف اللين (مؤشر مستقل)',
        value: s.separateIndicators.leen.total,
        type: 'integer',
        unit: 'وحدة',
        description: `نسبتها لمقام المخارج: ${s.separateIndicators.leen.percentageOfMakharij}%`,
      },
      {
        key: 'khayshoomCount',
        label: 'الخيشوم / الغنة (متداخل غير حصري)',
        value: s.separateIndicators.khayshoom.realizedUnitsCount,
        type: 'integer',
        unit: 'وحدة',
        description: `تداخلها مع الصوامت: ${s.separateIndicators.khayshoom.overlapPctOfConsonants}%`,
      }
    );

    // Table 1: Radar axes (صفات ذاتية)
    seriesTables.push({
      id: 'radar_axes',
      title: 'محاور الصفات الذاتية للحروف',
      description: 'مقارنة نسب وتكرارات الصفات الذاتية بالسورة مع المتوسط العام للمصحف (حفص).',
      columns: [
        { key: 'trait', label: 'الصفة', type: 'text', align: 'start' },
        { key: 'sublabel', label: 'الوصف الفرعي', type: 'text', align: 'start' },
        { key: 'lettersSummary', label: 'الحروف الممثلة', type: 'text', align: 'start' },
        { key: 'surahCount', label: 'التكرار بالسورة', type: 'integer' },
        { key: 'surahDenominator', label: 'المقام بالسورة', type: 'integer' },
        { key: 'surahPct', label: 'النسبة بالسورة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'quranCount', label: 'التكرار بالمصحف', type: 'integer' },
        { key: 'quranDenominator', label: 'المقام بالمصحف', type: 'integer' },
        { key: 'quranPct', label: 'متوسط المصحف (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'deltaPct', label: 'الفارق (نقطة مئوية)', type: 'number', precision: 2 },
      ],
      rows: radarAnalysis.radarAxes.map((axis) => ({
        trait: axis.labelArabic,
        sublabel: axis.sublabelArabic,
        lettersSummary: axis.lettersSummaryArabic,
        surahCount: axis.surahCount,
        surahDenominator: axis.surahDenominator,
        surahPct: axis.surahPct,
        quranCount: qAvail ? axis.quranCount : null,
        quranDenominator: qAvail ? axis.quranDenominator : null,
        quranPct: qAvail ? axis.quranPct : null,
        deltaPct: qAvail ? axis.deltaPct : null,
      })),
    });

    // Table 2: Exclusive Makharij (المخارج الأربعة + مؤشرات مستقلة)
    const makharijRows: ExportRow[] = radarAnalysis.makharijBars.map((bar) => ({
      category: 'مخرج حصري',
      label: bar.labelArabic,
      sublabel: bar.sublabelArabic,
      surahCount: bar.surahCount,
      surahDenominator: bar.surahDenominator,
      surahPct: bar.surahPct,
      quranCount: qAvail ? bar.quranCount : null,
      quranDenominator: qAvail ? bar.quranDenominator : null,
      quranPct: qAvail ? bar.quranPct : null,
      deltaPct:
        qAvail && bar.quranPct !== null && bar.quranPct !== undefined
          ? Number((bar.surahPct - bar.quranPct).toFixed(2))
          : null,
    }));
    makharijRows.push(
      {
        category: 'مؤشر مستقل',
        label: 'حروف اللين',
        sublabel: 'الواو والياء الساكنتان المفتوح ما قبلهما',
        surahCount: s.separateIndicators.leen.total,
        surahDenominator: s.separateIndicators.leen.denominatorMakharij,
        surahPct: s.separateIndicators.leen.percentageOfMakharij,
        quranCount: qAvail && q ? q.separateIndicators.leen.total : null,
        quranDenominator: qAvail && q ? q.separateIndicators.leen.denominatorMakharij : null,
        quranPct: qAvail && q ? q.separateIndicators.leen.percentageOfMakharij : null,
        deltaPct:
          qAvail && q
            ? Number((s.separateIndicators.leen.percentageOfMakharij - q.separateIndicators.leen.percentageOfMakharij).toFixed(2))
            : null,
      },
      {
        category: 'متداخل غير حصري',
        label: 'الخيشوم / الغنة',
        sublabel: 'مقاس على مقام الصوامت المحققة',
        surahCount: s.separateIndicators.khayshoom.realizedUnitsCount,
        surahDenominator: s.separateIndicators.khayshoom.denominatorConsonants,
        surahPct: s.separateIndicators.khayshoom.overlapPctOfConsonants,
        quranCount: qAvail && q ? q.separateIndicators.khayshoom.realizedUnitsCount : null,
        quranDenominator: qAvail && q ? q.separateIndicators.khayshoom.denominatorConsonants : null,
        quranPct: qAvail && q ? q.separateIndicators.khayshoom.overlapPctOfConsonants : null,
        deltaPct:
          qAvail && q
            ? Number((s.separateIndicators.khayshoom.overlapPctOfConsonants - q.separateIndicators.khayshoom.overlapPctOfConsonants).toFixed(2))
            : null,
      }
    );

    seriesTables.push({
      id: 'makharij_bars',
      title: 'توزيع المخارج الحصرية والمؤشرات المستقلة',
      description: 'المخارج الأربعة الحصرية (اللسان، الجوف، الشفتان، الحلق) مع فصل مؤشري اللين والخيشوم.',
      columns: [
        { key: 'category', label: 'التصنيف المنهجي', type: 'text', align: 'center' },
        { key: 'label', label: 'المخرج / المؤشر', type: 'text', align: 'start' },
        { key: 'sublabel', label: 'الوصف', type: 'text', align: 'start' },
        { key: 'surahCount', label: 'التكرار بالسورة', type: 'integer' },
        { key: 'surahDenominator', label: 'المقام بالسورة', type: 'integer' },
        { key: 'surahPct', label: 'النسبة بالسورة (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'quranCount', label: 'التكرار بالمصحف', type: 'integer' },
        { key: 'quranDenominator', label: 'المقام بالمصحف', type: 'integer' },
        { key: 'quranPct', label: 'متوسط المصحف (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'deltaPct', label: 'الفارق (نقطة مئوية)', type: 'number', precision: 2 },
      ],
      rows: makharijRows,
    });
  } else {
    notes.push(
      radarAnalysis.unsupportedReason ||
        input.unsupportedMessage ||
        'تحليل الصفات الذاتية والمخارج غير متاح للرواية النشطة حالياً (حفص عن عاصم فقط).'
    );
  }

  // Table 3: Contextual Tajweed Summary (20 أحكام)
  if (tajweedAnalysis.isSupported) {
    const tajweedSummaryRows: ExportRow[] = [
      { chapter: 'القلقلة', rule: 'قلقلة صغرى (سكون أصلي موصول)', count: tajweedAnalysis.qalqalah.sughra.count, pctInChapter: tajweedAnalysis.qalqalah.sughra.percentage, note: 'في وسط الكلمة أو وصل الكلام' },
      { chapter: 'القلقلة', rule: 'قلقلة كبرى (موقوف عليه غير مشدد)', count: tajweedAnalysis.qalqalah.kubra.count, pctInChapter: tajweedAnalysis.qalqalah.kubra.percentage, note: 'عند الوقف على رأس الآية' },
      { chapter: 'القلقلة', rule: 'قلقلة أكبر (مشدد موقوف عليه)', count: tajweedAnalysis.qalqalah.akbar.count, pctInChapter: tajweedAnalysis.qalqalah.akbar.percentage, note: 'عند الوقف على مشدد' },
      { chapter: 'النون الساكنة والتنوين', rule: 'إظهار حلقي', count: tajweedAnalysis.noonTanween.izharHalqi.count, pctInChapter: tajweedAnalysis.noonTanween.izharHalqi.percentage, note: 'قبل حروف الحلق الستة' },
      { chapter: 'النون الساكنة والتنوين', rule: 'إدغام بغنة', count: tajweedAnalysis.noonTanween.idghamWithGhunnah.count, pctInChapter: tajweedAnalysis.noonTanween.idghamWithGhunnah.percentage, note: 'في حروف ينمو' },
      { chapter: 'النون الساكنة والتنوين', rule: 'إدغام بغير غنة', count: tajweedAnalysis.noonTanween.idghamWithoutGhunnah.count, pctInChapter: tajweedAnalysis.noonTanween.idghamWithoutGhunnah.percentage, note: 'في اللام والراء' },
      { chapter: 'النون الساكنة والتنوين', rule: 'إقلاب', count: tajweedAnalysis.noonTanween.iqlab.count, pctInChapter: tajweedAnalysis.noonTanween.iqlab.percentage, note: 'قبل الباء' },
      { chapter: 'النون الساكنة والتنوين', rule: 'إخفاء حقيقي', count: tajweedAnalysis.noonTanween.ikhfaHaqiqi.count, pctInChapter: tajweedAnalysis.noonTanween.ikhfaHaqiqi.percentage, note: 'في حروف الإخفاء الـ 15' },
      { chapter: 'الميم الساكنة', rule: 'إخفاء شفوي', count: tajweedAnalysis.meemSakinah.ikhfaShafawi.count, pctInChapter: tajweedAnalysis.meemSakinah.ikhfaShafawi.percentage, note: 'قبل الباء' },
      { chapter: 'الميم الساكنة', rule: 'إدغام متماثلين شفوي', count: tajweedAnalysis.meemSakinah.idghamShafawi.count, pctInChapter: tajweedAnalysis.meemSakinah.idghamShafawi.percentage, note: 'في ميم مثلها' },
      { chapter: 'الميم الساكنة', rule: 'إظهار شفوي', count: tajweedAnalysis.meemSakinah.izharShafawi.count, pctInChapter: tajweedAnalysis.meemSakinah.izharShafawi.percentage, note: 'قبل باقي الحروف' },
      { chapter: 'الغنة المشددة', rule: 'نون مشددة (أكمل غنة)', count: tajweedAnalysis.mushaddadGhunnah.noon.count, pctInChapter: null, note: 'غنة حركتان لازمة' },
      { chapter: 'الغنة المشددة', rule: 'ميم مشددة (أكمل غنة)', count: tajweedAnalysis.mushaddadGhunnah.meem.count, pctInChapter: null, note: 'غنة حركتان لازمة' },
      { chapter: 'المدود', rule: 'مد طبيعي أصلي', count: tajweedAnalysis.madd.maddTabii.count, pctInChapter: null, note: 'حركتان دون همز أو سكون' },
      { chapter: 'المدود', rule: 'مد متصل واجب', count: tajweedAnalysis.madd.maddMuttasil.count, pctInChapter: null, note: 'همز في نفس الكلمة' },
      { chapter: 'المدود', rule: 'مد منفصل جائز', count: tajweedAnalysis.madd.maddMunfasil.count, pctInChapter: null, note: 'همز في الكلمة التالية' },
      { chapter: 'المدود', rule: 'مد لازم', count: tajweedAnalysis.madd.maddLazim.count, pctInChapter: null, note: 'سكون أصلي أو شدة بعد المد' },
      { chapter: 'المدود', rule: 'مد عارض للسكون', count: tajweedAnalysis.madd.maddAarid.count, pctInChapter: null, note: 'عند الوقف على رأس الآية' },
      { chapter: 'المدود', rule: 'مد البدل', count: tajweedAnalysis.madd.maddBadal.count, pctInChapter: null, note: 'تقدم الهمز على حرف المد (حركتان)' },
      { chapter: 'المدود', rule: 'مد العوض', count: tajweedAnalysis.madd.maddIwad.count, pctInChapter: null, note: 'عند الوقف على تنوين الفتح بألف مدية' },
    ];

    seriesTables.push({
      id: 'tajweed_summary',
      title: 'ملخص الأحداث التجويدية السياقية',
      description: 'إحصاءات الأبواب التجويدية الخمسة المستخرجة من النص المشكول في السورة.',
      columns: [
        { key: 'chapter', label: 'الباب التجويدي', type: 'text', align: 'start' },
        { key: 'rule', label: 'الحكم التجويدي', type: 'text', align: 'start' },
        { key: 'count', label: 'العدد بالسورة', type: 'integer' },
        { key: 'pctInChapter', label: 'النسبة ضمن بابه (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'note', label: 'ملاحظات وتفصيل', type: 'text', align: 'start' },
      ],
      rows: tajweedSummaryRows,
    });

    // Table 4: Full Tajweed Event Evidences (respecting active category/search filters)
    seriesTables.push({
      id: 'tajweed_events',
      title:
        input.scope === 'filtered'
          ? 'شواهد الأحداث التجويدية المطابقة للتصفية'
          : 'جميع شواهد الأحداث التجويدية بالسورة',
      description: 'كامل المواضع النصية المستخرجة دون اقتطاع، مع الحفاظ على النص العثماني والتشكيل.',
      totalAvailableRows: input.totalTajweedEventsCount,
      columns: [
        { key: 'index', label: '#', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'chapter', label: 'الباب', type: 'text', align: 'start' },
        { key: 'nameArabic', label: 'الحكم التجويدي', type: 'text', align: 'start' },
        { key: 'letter', label: 'الحرف المعني', type: 'text', align: 'center' },
        { key: 'word', label: 'الكلمة القرآنية', type: 'quran_text', scriptHint: 'hafs' },
        { key: 'snippet', label: 'المقطع القرآني', type: 'quran_text', scriptHint: 'hafs' },
        { key: 'description', label: 'الوصف التفصيلي', type: 'text', align: 'start' },
      ],
      rows: input.tajweedEvents.map((e, idx) => ({
        index: idx + 1,
        surahNumber: input.surahNumber,
        verseNumber: e.verseNumber,
        chapter: TAJWEED_CATEGORY_LABELS_AR[e.category] || e.category,
        nameArabic: e.nameArabic,
        letter: e.letter || '',
        word: e.word,
        snippet: e.snippet || '',
        description: e.description,
      })),
    });
  } else {
    notes.push(
      tajweedAnalysis.unsupportedReason ||
        'التحليل التجويدي السياقي يدعم رواية حفص عن عاصم فقط حالياً.'
    );
  }

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  filters['التبويب النشط'] =
    input.activeTab === 'tajweed' ? 'الأحداث التجويدية السياقية' : 'رادار الصفات والمخارج';
  if (input.selectedEventCategory && input.selectedEventCategory !== 'all') {
    filters['فئة التجويد'] =
      TAJWEED_CATEGORY_LABELS_AR[input.selectedEventCategory] || input.selectedEventCategory;
  }
  if (input.searchMode && input.eventSearchQuery?.trim()) {
    filters['نمط البحث'] = input.searchMode;
  }

  return {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'phonetic-radar',
      labName: 'مختبر مخارج وأصوات الحروف ورادار الصفات',
      subView: `surah-${input.surahNumber}-${input.activeTab}`,
      reportTitle: `التقرير الصوتي والتجويدي — سورة ${input.surahName} (${input.surahNumber})`,
      reportSubtitle: `${input.riwayahLabel} · ${pauseLabel}`,
      mushaf: input.mushaf,
      query: input.eventSearchQuery?.trim() ? input.eventSearchQuery.trim() : undefined,
      settings: {
        'وضع القراءة': pauseLabel,
        'معزول عن المعايير الإحصائية الكتابية': radarAnalysis.appliedContext.isolatedFromStatisticalStandards,
        'الرواية': input.riwayahLabel,
      },
      filters,
      scope: input.scope,
      exportedCount:
        input.activeTab === 'tajweed'
          ? input.tajweedEvents.length
          : radarAnalysis.isSupported
          ? radarAnalysis.radarAxes.length + radarAnalysis.makharijBars.length + input.tajweedEvents.length
          : 0,
      totalAvailableCount:
        input.activeTab === 'tajweed'
          ? input.totalTajweedEventsCount
          : radarAnalysis.isSupported
          ? radarAnalysis.radarAxes.length + radarAnalysis.makharijBars.length + input.totalTajweedEventsCount
          : 0,
      notes,
    }),
    summaryMetrics,
    seriesTables,
  };
}

// ============================================================================
// 2. MushafComparisonLab Adapter
// ============================================================================

export interface MushafSurahSummaryRow {
  number: number;
  name: string;
  englishName: string;
  isMeccan: boolean;
  revelationType: string;
  kufi: { ayahs: number; words: number; chars: number; diversity: number };
  madani: { ayahs: number; words: number; chars: number; diversity: number };
  diff: { ayahs: number; words: number; chars: number; isDifferent: boolean };
}

export interface MushafComparisonExportInput {
  surahNumber: number;
  surahName: string;
  currentComparison: MushafSurahSummaryRow;
  divergenceAnalysis: SurahDivergenceAnalysis;
  kufiCorpusSurah?: QuranSurahCorpus;
  madaniCorpusSurah?: QuranSurahCorpus;
  filteredKufiAyahNumbers: number[];
  comparisonList: MushafSurahSummaryRow[];
  totalSurahsAvailable: number;
  scope: ExportScope;
  kufiMushafName: string;
  madaniMushafName: string;
  statisticalStandard?: ExportStandardMeta;
  comparisonStandardLabel?: string;
  ayahFilter?: string;
  isRangeActive?: boolean;
  rangeStartAyah?: number;
  rangeEndAyah?: number;
  wordDiffDepth?: string;
  coloringMode?: string;
  searchQuery?: string;
  surahFilterMode?: string;
}

const AYAH_FILTER_LABELS_AR: Record<string, string> = {
  all: 'جميع الآيات',
  diff_only: 'الآيات المختلفة فقط',
  words_only: 'فروق الكلمات فقط',
  lexical_only: 'الفروق المعجمية فقط',
  farsh_only: 'فروق الفرش فقط',
};

function describeExclusionReason(u: DifferenceUnit): string {
  const reasons: string[] = [];
  if (u.primaryCategory === 'verse_boundary') {
    reasons.push('فاصلة آية / ترقيم');
  }
  if (u.facets.isPerformanceOnly) {
    if (u.facets.performanceType === 'madd_badal') reasons.push('أدائي فقط (مد البدل)');
    else if (u.facets.performanceType === 'silat_meem_jam') reasons.push('أدائي فقط (صلة ميم الجمع)');
    else if (u.facets.performanceType === 'tajweed_mark') reasons.push('أدائي فقط (علامة تجويد)');
    else reasons.push('أدائي فقط');
  }
  if (u.verificationStatus === 'non_substantive') {
    reasons.push('غير جوهري (رسم/ترميز/علامات وقف)');
  }
  if (reasons.length === 0) {
    reasons.push(getCategoryVisualMeta(u.primaryCategory, u.verificationStatus).labelAr);
  }
  return reasons.join(' + ');
}

export function buildMushafComparisonExportPayload(
  input: MushafComparisonExportInput
): ComparisonExportPayload {
  const { currentComparison, divergenceAnalysis, kufiCorpusSurah, madaniCorpusSurah } = input;
  const targetAyahSet = new Set(input.filteredKufiAyahNumbers);
  const useAllAyahs = input.scope === 'all';

  // Deduplicate V2 DifferenceUnits rigorously (no double counting)
  const seenIds = new Set<string>();
  const uniqueUnits: DifferenceUnit[] = [];
  for (const u of divergenceAnalysis.v2Analysis.differenceUnits) {
    if (seenIds.has(u.unitId)) continue;
    seenIds.add(u.unitId);
    if (!useAllAyahs && !targetAyahSet.has(u.kufiAyahNumber)) continue;
    uniqueUnits.push(u);
  }

  const substantiveUnits = uniqueUnits.filter(
    (u) =>
      !u.facets.isPerformanceOnly &&
      u.verificationStatus !== 'non_substantive' &&
      u.primaryCategory !== 'verse_boundary'
  );
  const excludedUnits = uniqueUnits.filter(
    (u) =>
      u.facets.isPerformanceOnly ||
      u.verificationStatus === 'non_substantive' ||
      u.primaryCategory === 'verse_boundary'
  );

  // Build aligned ayah diff rows & full evidences
  const ayahDiffRows: ExportRow[] = [];
  const evidenceRows: ExportRow[] = [];

  const kufiAyahNums = Array.from(divergenceAnalysis.kufiShiftMap.keys()).sort((a, b) => a - b);
  for (const ayahNum of kufiAyahNums) {
    if (!useAllAyahs && !targetAyahSet.has(ayahNum)) continue;
    const shift = divergenceAnalysis.kufiShiftMap.get(ayahNum)!;
    const unitsForAyah = substantiveUnits.filter((u) => u.kufiAyahNumber === ayahNum);
    if (unitsForAyah.length === 0 && shift.type === 'exact') continue;

    const mAyahNums = shift.mappedNumbers || [ayahNum];
    const kText = kufiCorpusSurah?.ayahs[ayahNum - 1]?.textUthmani || '';
    const mText = mAyahNums
      .map((n) => madaniCorpusSurah?.ayahs[n - 1]?.textUthmani || '')
      .filter(Boolean)
      .join(' ');

    const diffTypeLabel =
      shift.type === 'split'
        ? 'انقسام فواصل'
        : shift.type === 'merged'
        ? 'دمج فواصل'
        : shift.type === 'shifted'
        ? 'زحزحة ترقيم'
        : 'فروق قراءات ورسم';

    ayahDiffRows.push({
      surahNumber: input.surahNumber,
      surahName: input.surahName,
      kufiAyah: ayahNum,
      madaniAyahs: mAyahNums.join('، '),
      diffType: diffTypeLabel,
      substantiveCount: unitsForAyah.length,
      kufiSnippet: unitsForAyah.map((u) => u.kufiText || '—').join(' | ') || kText,
      madaniSnippet: unitsForAyah.map((u) => u.madaniText || '—').join(' | ') || mText,
      details:
        unitsForAyah
          .map((u) => `${u.kufiText || '—'} ⟵ ${u.madaniText || '—'} (${u.verificationMeta.explanationAr})`)
          .join(' ؛ ') ||
        shift.description ||
        '',
    });

    evidenceRows.push({
      surahNumber: input.surahNumber,
      surahName: input.surahName,
      kufiAyah: ayahNum,
      kufiFullText: kText,
      madaniAyahs: mAyahNums.join('، '),
      madaniFullText: mText,
      diffType: diffTypeLabel,
    });
  }

  // Summary table
  const formattedSurahTitle = formatSurahName(input.surahName);
  const summaryTable: ExportSectionTable = {
    id: 'comparison_summary',
    title: `ملخص مقارنة ${formattedSurahTitle}`,
    columns: [
      { key: 'metric', label: 'المؤشر', type: 'text', align: 'start' },
      { key: 'kufiValue', label: 'الكوفي (حفص)', type: 'number', precision: 3 },
      { key: 'madaniValue', label: 'المدني (ورش)', type: 'number', precision: 3 },
      { key: 'delta', label: 'الفارق (المدني - الكوفي)', type: 'number', precision: 3 },
    ],
    rows: [
      { metric: 'عدد الآيات', kufiValue: currentComparison.kufi.ayahs, madaniValue: currentComparison.madani.ayahs, delta: currentComparison.diff.ayahs },
      { metric: 'عدد الكلمات (وفق المعيار النشط)', kufiValue: currentComparison.kufi.words, madaniValue: currentComparison.madani.words, delta: currentComparison.diff.words },
      { metric: 'عدد الحروف', kufiValue: currentComparison.kufi.chars, madaniValue: currentComparison.madani.chars, delta: currentComparison.diff.chars },
      { metric: 'التنوع المعجمي', kufiValue: currentComparison.kufi.diversity, madaniValue: currentComparison.madani.diversity, delta: Number((currentComparison.madani.diversity - currentComparison.kufi.diversity).toFixed(4)) },
      { metric: 'الآيات المختلفة في النطاق المصدّر', kufiValue: ayahDiffRows.length, madaniValue: ayahDiffRows.length, delta: 0 },
      { metric: 'وحدات الفروق الجوهرية الفريدة (V2)', kufiValue: substantiveUnits.length, madaniValue: substantiveUnits.length, delta: 0 },
      { metric: 'الوحدات المستبعدة (أداء/وقف/ترميز/فاصلة)', kufiValue: excludedUnits.length, madaniValue: excludedUnits.length, delta: 0 },
    ],
  };

  // Aligned ayah differences table
  const differentTable: ExportSectionTable = {
    id: 'ayah_differences',
    title: 'فروق الآيات ومحاذاة الفواصل',
    description: 'مواضع الاختلاف على مستوى الآية مع أرقامها المقابلة بين حفص وورش.',
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
      { key: 'kufiAyah', label: 'آية حفص', type: 'integer' },
      { key: 'madaniAyahs', label: 'آيات ورش المقابلة', type: 'text', align: 'center' },
      { key: 'diffType', label: 'نوع الاختلاف', type: 'text', align: 'center' },
      { key: 'substantiveCount', label: 'عدد الوحدات الجوهرية', type: 'integer' },
      { key: 'kufiSnippet', label: 'موضع الاختلاف (حفص)', type: 'quran_text', scriptHint: 'hafs' },
      { key: 'madaniSnippet', label: 'موضع الاختلاف (ورش)', type: 'quran_text', scriptHint: 'warsh' },
      { key: 'details', label: 'البيان والإيضاح', type: 'text', align: 'start' },
    ],
    rows: ayahDiffRows,
  };

  // Detailed V2 DifferenceUnits table (substantive only, no double counting)
  const diffsTable: ExportSectionTable = {
    id: 'substantive_diff_units',
    title: 'الوحدات التفصيلية للفروق الجوهرية',
    description: 'كل وحدة اختلاف فريدة مصنفة ومحققة (مع استبعاد تكرار الوحدات أو ضجيج الأداء).',
    columns: [
      { key: 'unitId', label: 'معرف الوحدة', type: 'text', align: 'start' },
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'kufiAyah', label: 'آية حفص', type: 'integer' },
      { key: 'madaniAyahs', label: 'آيات ورش', type: 'text', align: 'center' },
      { key: 'primaryCategory', label: 'التصنيف الرئيسي', type: 'text', align: 'start' },
      { key: 'secondaryTags', label: 'الوسوم الثانوية', type: 'text', align: 'start' },
      { key: 'verificationStatus', label: 'حالة التحقق', type: 'text', align: 'center' },
      { key: 'kufiText', label: 'لفظ حفص', type: 'quran_text', scriptHint: 'hafs' },
      { key: 'madaniText', label: 'لفظ ورش', type: 'quran_text', scriptHint: 'warsh' },
      { key: 'sourceRef', label: 'المرجع', type: 'text', align: 'start' },
      { key: 'explanation', label: 'البيان', type: 'text', align: 'start' },
    ],
    rows: substantiveUnits.map((u) => ({
      unitId: u.unitId,
      surahNumber: u.surahNumber,
      kufiAyah: u.kufiAyahNumber,
      madaniAyahs: u.madaniAyahNumbers.join('، '),
      primaryCategory: getCategoryVisualMeta(u.primaryCategory, u.verificationStatus).labelAr,
      secondaryTags: u.secondaryTags.map((t) => getCategoryVisualMeta(t, u.verificationStatus).labelAr).join('، '),
      verificationStatus: getVerificationStatusLabelAr(u.verificationStatus),
      kufiText: u.kufiText || '',
      madaniText: u.madaniText || '',
      sourceRef: u.verificationMeta.sourceRef || '',
      explanation: u.verificationMeta.explanationAr || '',
    })),
  };

  // Full Quranic evidence verses
  const evidencesTable: ExportSectionTable = {
    id: 'full_ayah_evidences',
    title: 'شواهد الآيات الكاملة',
    description: 'النص القرآني الكامل حرفياً لكل آية فيها اختلاف بين حفص وورش ضمن النطاق.',
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
      { key: 'kufiAyah', label: 'آية حفص', type: 'integer' },
      { key: 'kufiFullText', label: 'نص حفص الكامل', type: 'quran_text', scriptHint: 'hafs' },
      { key: 'madaniAyahs', label: 'آيات ورش', type: 'text', align: 'center' },
      { key: 'madaniFullText', label: 'نص ورش الكامل', type: 'quran_text', scriptHint: 'warsh' },
      { key: 'diffType', label: 'نوع الاختلاف', type: 'text', align: 'center' },
    ],
    rows: evidenceRows,
  };

  // Extra tables: Exclusions + 114-surah summary comparison
  const extraTables: ExportSectionTable[] = [];

  if (excludedUnits.length > 0) {
    extraTables.push({
      id: 'exclusions',
      title: 'الاستبعادات (فروق أداء وترميز وفواصل)',
      description: 'الوحدات المستبعدة من عدّ الفروق الجوهرية حفظاً للشفافية البحثية.',
      columns: [
        { key: 'unitId', label: 'معرف الوحدة', type: 'text', align: 'start' },
        { key: 'kufiAyah', label: 'آية حفص', type: 'integer' },
        { key: 'madaniAyahs', label: 'آيات ورش', type: 'text', align: 'center' },
        { key: 'reason', label: 'سبب الاستبعاد', type: 'text', align: 'start' },
        { key: 'kufiText', label: 'نص حفص', type: 'quran_text', scriptHint: 'hafs' },
        { key: 'madaniText', label: 'نص ورش', type: 'quran_text', scriptHint: 'warsh' },
        { key: 'explanation', label: 'التفصيل', type: 'text', align: 'start' },
      ],
      rows: excludedUnits.map((u) => ({
        unitId: u.unitId,
        kufiAyah: u.kufiAyahNumber,
        madaniAyahs: u.madaniAyahNumbers.join('، '),
        reason: describeExclusionReason(u),
        kufiText: u.kufiText || '',
        madaniText: u.madaniText || '',
        explanation: u.verificationMeta.explanationAr || '',
      })),
    });
  }

  if (input.comparisonList.length > 0) {
    extraTables.push({
      id: 'surahs_overview',
      title: 'مقارنة إحصاءات السور بين المصحفين',
      description: 'جدول إجمالي مستقل لمقارنة الآيات والكلمات والحروف بين الكوفي والمدني.',
      totalAvailableRows: input.totalSurahsAvailable,
      columns: [
        { key: 'number', label: 'رقم السورة', type: 'integer' },
        { key: 'name', label: 'اسم السورة', type: 'text', align: 'start' },
        { key: 'revelationType', label: 'النزول', type: 'text', align: 'center' },
        { key: 'kufiAyahs', label: 'آيات حفص', type: 'integer' },
        { key: 'madaniAyahs', label: 'آيات ورش', type: 'integer' },
        { key: 'diffAyahs', label: 'فارق الآيات', type: 'integer' },
        { key: 'kufiWords', label: 'كلمات حفص', type: 'integer' },
        { key: 'madaniWords', label: 'كلمات ورش', type: 'integer' },
        { key: 'diffWords', label: 'فارق الكلمات', type: 'integer' },
        { key: 'kufiChars', label: 'حروف حفص', type: 'integer' },
        { key: 'madaniChars', label: 'حروف ورش', type: 'integer' },
        { key: 'diffChars', label: 'فارق الحروف', type: 'integer' },
        { key: 'status', label: 'حالة الفواصل', type: 'text', align: 'center' },
      ],
      rows: input.comparisonList.map((s) => ({
        number: s.number,
        name: s.name,
        revelationType: s.isMeccan ? 'مكية' : 'مدنية',
        kufiAyahs: s.kufi.ayahs,
        madaniAyahs: s.madani.ayahs,
        diffAyahs: s.diff.ayahs,
        kufiWords: s.kufi.words,
        madaniWords: s.madani.words,
        diffWords: s.diff.words,
        kufiChars: s.kufi.chars,
        madaniChars: s.madani.chars,
        diffChars: s.diff.chars,
        status: s.diff.isDifferent ? 'مختلفة في عدد الآيات' : 'متطابقة في عدد الآيات',
      })),
    });
  }

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  if (input.ayahFilter && input.ayahFilter !== 'all') {
    filters['تصفية الآيات'] = AYAH_FILTER_LABELS_AR[input.ayahFilter] || input.ayahFilter;
  }
  if (input.isRangeActive && input.rangeStartAyah !== undefined && input.rangeEndAyah !== undefined) {
    filters['نطاق الآيات'] = `${input.rangeStartAyah} إلى ${input.rangeEndAyah}`;
  }
  if (input.wordDiffDepth) {
    filters['عمق مقارنة الكلمات'] = input.wordDiffDepth === 'all' ? 'الكل (شامل الترميز)' : 'القراءات والرسم الجوهري';
  }
  if (input.coloringMode) {
    filters['وضع العرض'] = input.coloringMode;
  }
  if (input.surahFilterMode && input.surahFilterMode !== 'all') {
    filters['تصفية قائمة السور'] = input.surahFilterMode === 'diff' ? 'المختلفة فقط' : 'المتطابقة فقط';
  }

  return {
    kind: 'comparison',
    comparisonCriterion: `مقارنة ${input.kufiMushafName} مقابل ${input.madaniMushafName} — ${formattedSurahTitle} (${input.surahNumber})`,
    parties: [
      {
        id: 'kufi',
        label: input.kufiMushafName,
        counts: {
          الآيات: currentComparison.kufi.ayahs,
          الكلمات: currentComparison.kufi.words,
          الحروف: currentComparison.kufi.chars,
        },
      },
      {
        id: 'madani',
        label: input.madaniMushafName,
        counts: {
          الآيات: currentComparison.madani.ayahs,
          الكلمات: currentComparison.madani.words,
          الحروف: currentComparison.madani.chars,
        },
      },
    ],
    metadata: createExportMetadata({
      labId: 'mushaf-comparison',
      labName: 'مختبر مقارنة المصحفين (الكوفي والمدني)',
      subView: `surah-${input.surahNumber}`,
      reportTitle: `مقارنة ${formattedSurahTitle} بين الكوفي (حفص) والمدني (ورش)`,
      reportSubtitle: input.comparisonStandardLabel
        ? `تطبيق المعيار: ${input.comparisonStandardLabel}`
        : undefined,
      mushaf: {
        id: 'kufi-vs-madani',
        name: `${input.kufiMushafName} مقابل ${input.madaniMushafName}`,
        riwayah: 'حفص عن عاصم مقابل ورش عن نافع',
      },
      statisticalStandard: input.statisticalStandard,
      query: input.searchQuery?.trim() ? input.searchQuery.trim() : undefined,
      settings: {
        'نمط تطبيق المعيار': input.comparisonStandardLabel || 'موحّد',
        'النطاق المصدّر': useAllAyahs ? 'كامل السورة' : 'وفق التصفية والنطاق المحدد',
      },
      filters: Object.keys(filters).length > 0 ? filters : undefined,
      scope: input.scope,
      exportedCount: ayahDiffRows.length,
      totalAvailableCount: divergenceAnalysis.divergentAyahNumbers.length,
      notes: [
        'تُفصل الفروق الجوهرية (V2 DifferenceUnits) عن الاستبعادات الأدائية والترميزية وفواصل الآي دون ازدواجية في العد.',
        ...(ayahDiffRows.length === 0
          ? ['لا توجد مواضع اختلاف في النطاق المصدّر؛ تم تضمين ملخص المقارنة والإحصاءات الكلية دون اختلاق صفوف اختلاف.']
          : []),
      ],
    }),
    summaryTable,
    differentTable,
    diffsTable,
    evidencesTable,
    extraTables,
  };
}

// ============================================================================
// 3. MushafGlobalDiffModal Adapter
// ============================================================================

export interface GlobalDiffExportItem {
  id: string;
  surahNumber: number;
  surahName: string;
  kufiAyahNumber: number;
  madaniAyahNumbers: number[];
  type: 'lexical' | 'reading' | 'shifted' | 'split' | 'merged';
  typeLabel: string;
  primaryCategory?: DiffCategory;
  secondaryTags?: DiffCategory[];
  verificationStatus?: VerificationStatus;
  sourceRef?: string;
  kufiSnippet: string;
  madaniSnippet: string;
  kufiFullText: string;
  madaniFullText: string;
  explanation: string;
}

export interface MushafGlobalDiffExportInput {
  items: GlobalDiffExportItem[];
  totalAvailableCount: number;
  scope: ExportScope;
  kufiMushafName?: string;
  madaniMushafName?: string;
  selectedType?: string;
  selectedVerificationFilter?: VerificationStatus | 'all';
  selectedSurahFilter?: number | 'all';
  searchQuery?: string;
  searchMode?: string;
}

const GLOBAL_TYPE_LABELS_AR: Record<string, string> = {
  all: 'الكل',
  lexical: 'فروق معجمية ولفظية',
  reading: 'فروق قراءات ورسم',
  shifted: 'زحزحة ترقيم',
  split: 'انقسام فواصل',
  merged: 'دمج فواصل',
};

export function buildMushafGlobalDiffExportPayload(
  input: MushafGlobalDiffExportInput
): ComparisonExportPayload {
  const kufiName = input.kufiMushafName || 'المصحف الكوفي (حفص عن عاصم)';
  const madaniName = input.madaniMushafName || 'المصحف المدني (ورش عن نافع)';

  const countByType = {
    lexical: 0,
    reading: 0,
    split: 0,
    merged: 0,
    shifted: 0,
  };
  const affectedSurahs = new Set<number>();
  for (const item of input.items) {
    affectedSurahs.add(item.surahNumber);
    if (item.type in countByType) {
      countByType[item.type] += 1;
    }
  }

  const summaryTable: ExportSectionTable = {
    id: 'global_diff_summary',
    title: 'ملخص سجل الفروق الشامل',
    columns: [
      { key: 'metric', label: 'المؤشر', type: 'text', align: 'start' },
      { key: 'value', label: 'القيمة', type: 'integer' },
    ],
    rows: [
      { metric: 'إجمالي المواضع المصدّرة', value: input.items.length },
      { metric: 'الإجمالي الكلي المتاح بالقرآن', value: input.totalAvailableCount },
      { metric: 'عدد السور المتأثرة ضمن النتائج', value: affectedSurahs.size },
      { metric: 'فروق معجمية ولفظية', value: countByType.lexical },
      { metric: 'فروق قراءات ورسم', value: countByType.reading },
      { metric: 'انقسام فواصل الآي', value: countByType.split },
      { metric: 'دمج فواصل الآي', value: countByType.merged },
      { metric: 'زحزحة ترقيم', value: countByType.shifted },
    ],
  };

  const diffsTable: ExportSectionTable = {
    id: 'global_diff_items',
    title: 'جميع مواضع الاختلاف المطابقة للتصفية',
    description: 'سجل كامل دون أي اقتطاع (تمت إزالة حد 300 سجل السابق في الطباعة).',
    totalAvailableRows: input.totalAvailableCount,
    columns: [
      { key: 'index', label: '#', type: 'integer' },
      { key: 'id', label: 'المعرف', type: 'text', align: 'start' },
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
      { key: 'kufiAyahNumber', label: 'آية حفص', type: 'integer' },
      { key: 'madaniAyahNumbers', label: 'آيات ورش المقابلة', type: 'text', align: 'center' },
      { key: 'typeLabel', label: 'نوع الاختلاف', type: 'text', align: 'start' },
      { key: 'primaryCategory', label: 'التصنيف الأساسي', type: 'text', align: 'start' },
      { key: 'verificationStatus', label: 'حالة التحقق', type: 'text', align: 'center' },
      { key: 'kufiSnippet', label: 'موضع الاختلاف (حفص)', type: 'quran_text', scriptHint: 'hafs' },
      { key: 'madaniSnippet', label: 'موضع الاختلاف (ورش)', type: 'quran_text', scriptHint: 'warsh' },
      { key: 'sourceRef', label: 'المرجع', type: 'text', align: 'start' },
      { key: 'explanation', label: 'البيان والإيضاح', type: 'text', align: 'start' },
    ],
    rows: input.items.map((item, idx) => ({
      index: idx + 1,
      id: item.id,
      surahNumber: item.surahNumber,
      surahName: item.surahName,
      kufiAyahNumber: item.kufiAyahNumber,
      madaniAyahNumbers: item.madaniAyahNumbers.join('، '),
      typeLabel: item.typeLabel,
      primaryCategory: item.primaryCategory
        ? getCategoryVisualMeta(item.primaryCategory, item.verificationStatus ?? 'unresolved').labelAr
        : '',
      verificationStatus: item.verificationStatus
        ? getVerificationStatusLabelAr(item.verificationStatus)
        : '',
      kufiSnippet: item.kufiSnippet || '',
      madaniSnippet: item.madaniSnippet || '',
      sourceRef: item.sourceRef || '',
      explanation: item.explanation || '',
    })),
  };

  const evidencesTable: ExportSectionTable = {
    id: 'global_diff_evidences',
    title: 'النصوص القرآنية الكاملة للشواهد',
    description: 'نص الآية كاملاً في مصحف الكوفة ومصحف المدينة دون اختصار أو حذف للتشكيل.',
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
      { key: 'kufiAyahNumber', label: 'آية حفص', type: 'integer' },
      { key: 'kufiFullText', label: 'النص الكامل (حفص)', type: 'quran_text', scriptHint: 'hafs' },
      { key: 'madaniAyahNumbers', label: 'آيات ورش', type: 'text', align: 'center' },
      { key: 'madaniFullText', label: 'النص الكامل (ورش)', type: 'quran_text', scriptHint: 'warsh' },
      { key: 'typeLabel', label: 'نوع الاختلاف', type: 'text', align: 'start' },
    ],
    rows: input.items.map((item) => ({
      surahNumber: item.surahNumber,
      surahName: item.surahName,
      kufiAyahNumber: item.kufiAyahNumber,
      kufiFullText: item.kufiFullText || '',
      madaniAyahNumbers: item.madaniAyahNumbers.join('، '),
      madaniFullText: item.madaniFullText || '',
      typeLabel: item.typeLabel,
    })),
  };

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  if (input.selectedType && input.selectedType !== 'all') {
    filters['نوع الاختلاف'] = GLOBAL_TYPE_LABELS_AR[input.selectedType] || input.selectedType;
  }
  if (input.selectedVerificationFilter && input.selectedVerificationFilter !== 'all') {
    filters['حالة التحقق'] = getVerificationStatusLabelAr(input.selectedVerificationFilter);
  }
  if (input.selectedSurahFilter && input.selectedSurahFilter !== 'all') {
    filters['السورة المحددة'] = input.selectedSurahFilter;
  }
  if (input.searchMode && input.searchQuery?.trim()) {
    filters['نمط البحث'] = input.searchMode;
  }

  return {
    kind: 'comparison',
    comparisonCriterion: `معجم فروق المصاحف الشامل: ${kufiName} مقابل ${madaniName}`,
    parties: [
      {
        id: 'kufi',
        label: kufiName,
        counts: { المواضع: input.items.length },
      },
      {
        id: 'madani',
        label: madaniName,
        counts: { المواضع: input.items.length },
      },
    ],
    metadata: createExportMetadata({
      labId: 'mushaf-global-diff',
      labName: 'معجم فروق المصاحف الشامل',
      subView: 'global-search',
      reportTitle: 'معجم فروق المصاحف الشامل (حفص عن عاصم - ورش عن نافع)',
      reportSubtitle: `عدد النتائج المصدّرة: ${input.items.length} من ${input.totalAvailableCount}`,
      mushaf: {
        id: 'kufi-vs-madani',
        name: `${kufiName} مقابل ${madaniName}`,
        riwayah: 'حفص عن عاصم مقابل ورش عن نافع',
      },
      query: input.searchQuery?.trim() ? input.searchQuery.trim() : undefined,
      filters: Object.keys(filters).length > 0 ? filters : undefined,
      scope: input.scope,
      exportedCount: input.items.length,
      totalAvailableCount: input.totalAvailableCount,
      notes: [
        'التصدير يشمل كامل النتائج المطابقة للتصفية والبحث دون أي اقتطاع في CSV أو XLSX أو JSON أو الطباعة.',
      ],
    }),
    summaryTable,
    diffsTable,
    evidencesTable,
  };
}
