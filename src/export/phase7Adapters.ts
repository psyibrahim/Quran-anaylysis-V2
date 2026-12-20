/**
 * phase7Adapters.ts
 * Pure, DOM-free ExportPayload builders for Phase 7 migrated labs:
 * 1. MeccanMedinanLab (ComparisonExportPayload — macro Meccan vs Medinan metrics,
 *    separate top-rhymes tables for each group, and full active-category letter comparison)
 * 2. SurahComparator (ComparisonExportPayload — selected 2..7 surahs summary, pairwise
 *    cosine similarity matrix, radar/letters comparison with filtered/all scopes, lexical
 *    top words & shared vocabulary, exclusions, and full verse endings per surah)
 * 3. VerseEndingsLab (AnalyticsExportPayload / ComparisonExportPayload — full support for
 *    BOTH Level 2 fixed phonetic endings and Level 1 configurable Rawiy standards across all
 *    6 sub-tabs: ribbon, distribution, corpus-index, atlas, level1-compare, level1-similarity,
 *    preserving verbatim Quranic text and never dropping unclassified ayahs)
 */

import type {
  LetterStatsData,
  MacroStatsData,
  QuranSurahCorpus,
  SurahData,
} from '../types';
import type {
  LexicalAnalysisResult,
  LexicalFilterOptions,
  LexicalNormalizationLevel,
  computeSharedVocabulary,
} from '../utils/lexicalFilters';
import type { LetterComparisonRow } from '../utils/comparatorHelpers';
import type {
  CorpusVerseEndingsAnalysis,
  SurahVerseEndingsAnalysis,
  VerseEndingItem,
  VerseEndingLevel,
} from '../utils/verseEndings';
import {
  LEVEL1_GROUPING_LABELS,
  type Level1ClassifiedItem,
  type Level1CorpusAnalysis,
  type Level1CorpusCategory,
  type Level1CriteriaComparison,
  type Level1StandardConfig,
  type Level1SurahAnalysis,
} from '../types/verseEndingsStandards';
import type {
  computeLevel1SimilarityMatrix,
  getTopLevel1SimilarSurahs,
} from '../utils/verseEndingsLevel1Engine';

type SharedWordItem = ReturnType<typeof computeSharedVocabulary>[number];
type SurahLexicalAnalysis = LexicalAnalysisResult;
type ComparatorLetterRow = LetterComparisonRow;
type Level1SimilarSurahItem = ReturnType<typeof getTopLevel1SimilarSurahs>[number];
type Level1SimilarityMatrixResult = ReturnType<typeof computeLevel1SimilarityMatrix>;
import { ARABIC_LETTER_NAMES, formatSurahName } from '../utils/arabic';
import { createExportMetadata } from './exportMetadata';
import type {
  AnalyticsExportPayload,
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
// 1. MeccanMedinanLab Adapter
// ============================================================================

export interface MeccanMedinanExportInput {
  macroStats: MacroStatsData;
  letterStats: LetterStatsData;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  isSplitActive: boolean;
  tokenizationLabel: string;
}

export function buildMeccanMedinanExportPayload(
  input: MeccanMedinanExportInput
): ComparisonExportPayload {
  const { macroStats, letterStats, mushaf, statisticalStandard, isSplitActive, tokenizationLabel } = input;
  const { meccan, medinan } = macroStats;

  const mecWords = isSplitActive ? (meccan.totalAnalyticalUnits ?? meccan.totalWords) : meccan.totalWords;
  const medWords = isSplitActive ? (medinan.totalAnalyticalUnits ?? medinan.totalWords) : medinan.totalWords;
  const mecAvgAyah = isSplitActive
    ? (meccan.avgAyahLengthAnalyticalUnits ?? meccan.avgAyahLengthWords)
    : meccan.avgAyahLengthWords;
  const medAvgAyah = isSplitActive
    ? (medinan.avgAyahLengthAnalyticalUnits ?? medinan.avgAyahLengthWords)
    : medinan.avgAyahLengthWords;
  const mecTTR = isSplitActive
    ? (meccan.avgAnalyticalVocabDiversity ?? meccan.avgVocabDiversity)
    : meccan.avgVocabDiversity;
  const medTTR = isSplitActive
    ? (medinan.avgAnalyticalVocabDiversity ?? medinan.avgVocabDiversity)
    : medinan.avgVocabDiversity;

  const mecAvgVerses = meccan.surahsCount > 0 ? Number((meccan.totalVerses / meccan.surahsCount).toFixed(2)) : 0;
  const medAvgVerses = medinan.surahsCount > 0 ? Number((medinan.totalVerses / medinan.surahsCount).toFixed(2)) : 0;
  const totalSurahs = macroStats.totalSurahs || meccan.surahsCount + medinan.surahsCount;
  const mecSharePct = totalSurahs > 0 ? Number(((meccan.surahsCount / totalSurahs) * 100).toFixed(2)) : 0;
  const medSharePct = totalSurahs > 0 ? Number(((medinan.surahsCount / totalSurahs) * 100).toFixed(2)) : 0;

  const parties: ComparisonPartySummary[] = [
    {
      id: 'meccan',
      label: 'القرآن المكي',
      counts: {
        surahCount: meccan.surahsCount,
        ayahCount: meccan.totalVerses,
        words: mecWords,
      },
      details: {
        sharePct: `${mecSharePct}%`,
        avgVersesPerSurah: mecAvgVerses,
      },
    },
    {
      id: 'medinan',
      label: 'القرآن المدني',
      counts: {
        surahCount: medinan.surahsCount,
        ayahCount: medinan.totalVerses,
        words: medWords,
      },
      details: {
        sharePct: `${medSharePct}%`,
        avgVersesPerSurah: medAvgVerses,
      },
    },
  ];

  const ratioOf = (mec: number, med: number) => (mec > 0 ? Number((med / mec).toFixed(4)) : null);
  const diffOf = (mec: number, med: number) => Number((mec - med).toFixed(4));

  const summaryTable: ExportSectionTable = {
    id: 'macro_summary',
    title: 'المقارنة الإحصائية الكلية (المكي مقابل المدني)',
    description: 'المؤشرات البنيوية والمعجمية الكلية بين السور المكية والسور المدنية مع الفارق والنسبة.',
    columns: [
      { key: 'metric', label: 'المؤشر الإحصائي', type: 'text', align: 'start' },
      { key: 'meccan', label: 'المكي', type: 'number', precision: 2 },
      { key: 'medinan', label: 'المدني', type: 'number', precision: 2 },
      { key: 'diff', label: 'الفرق (المكي − المدني)', type: 'number', precision: 2 },
      { key: 'ratioMedToMec', label: 'نسبة المدني / المكي', type: 'number', precision: 4 },
      { key: 'unit', label: 'الوحدة', type: 'text', align: 'center' },
    ],
    rows: [
      {
        metric: 'عدد السور',
        meccan: meccan.surahsCount,
        medinan: medinan.surahsCount,
        diff: meccan.surahsCount - medinan.surahsCount,
        ratioMedToMec: ratioOf(meccan.surahsCount, medinan.surahsCount),
        unit: 'سورة',
      },
      {
        metric: 'نسبة السور من المصحف',
        meccan: mecSharePct,
        medinan: medSharePct,
        diff: diffOf(mecSharePct, medSharePct),
        ratioMedToMec: ratioOf(mecSharePct, medSharePct),
        unit: '%',
      },
      {
        metric: 'إجمالي الآيات',
        meccan: meccan.totalVerses,
        medinan: medinan.totalVerses,
        diff: meccan.totalVerses - medinan.totalVerses,
        ratioMedToMec: ratioOf(meccan.totalVerses, medinan.totalVerses),
        unit: 'آية',
      },
      {
        metric: 'متوسط عدد الآيات في السورة',
        meccan: mecAvgVerses,
        medinan: medAvgVerses,
        diff: diffOf(mecAvgVerses, medAvgVerses),
        ratioMedToMec: ratioOf(mecAvgVerses, medAvgVerses),
        unit: 'آية/سورة',
      },
      {
        metric: isSplitActive ? `إجمالي الوحدات التحليلية (${tokenizationLabel})` : 'إجمالي الكلمات',
        meccan: mecWords,
        medinan: medWords,
        diff: mecWords - medWords,
        ratioMedToMec: ratioOf(mecWords, medWords),
        unit: isSplitActive ? 'وحدة' : 'كلمة',
      },
      {
        metric: isSplitActive ? 'متوسط طول الآية (بالوحدات)' : 'متوسط طول الآية (بالكلمات)',
        meccan: mecAvgAyah,
        medinan: medAvgAyah,
        diff: diffOf(mecAvgAyah, medAvgAyah),
        ratioMedToMec: ratioOf(mecAvgAyah, medAvgAyah),
        unit: isSplitActive ? 'وحدة/آية' : 'كلمة/آية',
      },
      {
        metric: 'متوسط طول الآية (بالحروف)',
        meccan: meccan.avgAyahLengthChars,
        medinan: medinan.avgAyahLengthChars,
        diff: diffOf(meccan.avgAyahLengthChars, medinan.avgAyahLengthChars),
        ratioMedToMec: ratioOf(meccan.avgAyahLengthChars, medinan.avgAyahLengthChars),
        unit: 'حرف/آية',
      },
      {
        metric: 'مؤشر تنوع المفردات (TTR)',
        meccan: mecTTR,
        medinan: medTTR,
        diff: diffOf(mecTTR, medTTR),
        ratioMedToMec: ratioOf(mecTTR, medTTR),
        unit: '%',
      },
    ],
    totalAvailableRows: 8,
  };

  // Full active-category letter comparison table
  const letterRows: ExportRow[] = letterStats.letters.map((letter) => {
    const pMec = meccan.letterPercentages[letter] ?? 0;
    const pMed = medinan.letterPercentages[letter] ?? 0;
    const diff = Number((pMec - pMed).toFixed(4));
    const dominantGroup =
      Math.abs(diff) < 0.0001 ? 'متساوٍ' : diff > 0 ? 'المكي' : 'المدني';
    return {
      letter,
      letterName: letterStats.letterNames[letter] ?? ARABIC_LETTER_NAMES[letter] ?? letter,
      meccanPct: Number(pMec.toFixed(4)),
      medinanPct: Number(pMed.toFixed(4)),
      diffPct: diff,
      absDiffPct: Number(Math.abs(diff).toFixed(4)),
      dominantGroup,
    };
  });

  const diffsTable: ExportSectionTable = {
    id: 'letters_comparison',
    title: 'مقارنة تردد الفئات الحرفية/الصوتية (المكي مقابل المدني)',
    description: 'متوسط النسبة المئوية لتكرار كل حرف/فئة صوتية في القرآن المكي والمدني مع الفرق الموقّع (المكي − المدني).',
    columns: [
      { key: 'letter', label: 'الحرف / الرمز', type: 'text', align: 'center' },
      { key: 'letterName', label: 'اسم الحرف', type: 'text', align: 'start' },
      { key: 'meccanPct', label: 'النسبة في المكي', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'medinanPct', label: 'النسبة في المدني', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'diffPct', label: 'الفرق (المكي − المدني)', type: 'number', precision: 2 },
      { key: 'absDiffPct', label: 'القيمة المطلقة للفرق', type: 'number', precision: 2 },
      { key: 'dominantGroup', label: 'المجموعة الأعلى', type: 'text', align: 'center' },
    ],
    rows: letterRows,
    totalAvailableRows: letterRows.length,
  };

  const meccanRhymes = meccan.topRhymes || [];
  const medinanRhymes = medinan.topRhymes || [];

  const rhymeColumns: ExportColumn[] = [
    { key: 'rank', label: 'الرتبة', type: 'integer', align: 'center' },
    { key: 'pattern', label: 'نمط الفاصلة / القافية', type: 'text', align: 'center' },
    { key: 'count', label: 'عدد الآيات', type: 'integer' },
    { key: 'percentage', label: 'النسبة المئوية', type: 'percent', percentScale: '0-100', precision: 2 },
  ];

  const extraTables: ExportSectionTable[] = [
    {
      id: 'meccan_top_rhymes',
      title: 'أكثر القوافي وفواصل الآيات في القرآن المكي',
      description: 'توزيع الفواصل الأبرز في السور المكية كما يظهر في المختبر دون دمج مع المدني.',
      columns: rhymeColumns,
      rows: meccanRhymes.map((r, i) => ({
        rank: i + 1,
        pattern: r.pattern,
        count: r.count,
        percentage: r.percentage,
      })),
      totalAvailableRows: meccanRhymes.length,
    },
    {
      id: 'medinan_top_rhymes',
      title: 'أكثر القوافي وفواصل الآيات في القرآن المدني',
      description: 'توزيع الفواصل الأبرز في السور المدنية كما يظهر في المختبر دون دمج مع المكي.',
      columns: rhymeColumns,
      rows: medinanRhymes.map((r, i) => ({
        rank: i + 1,
        pattern: r.pattern,
        count: r.count,
        percentage: r.percentage,
      })),
      totalAvailableRows: medinanRhymes.length,
    },
  ];

  const totalRowsExported =
    summaryTable.rows.length +
    diffsTable.rows.length +
    meccanRhymes.length +
    medinanRhymes.length;

  const metadata = createExportMetadata({
    labId: 'meccan_medinan_lab',
    labName: 'المختبر الإحصائي الكلي: المكي والمدني',
    reportTitle: 'تقرير المقارنة الإحصائية الكلية بين القرآن المكي والمدني',
    reportSubtitle: `${meccan.surahsCount} سورة مكية مقابل ${medinan.surahsCount} سورة مدنية — ${letterStats.letters.length} فئة حرفية/صوتية`,
    mushaf,
    statisticalStandard,
    settings: {
      'استراتيجية تجزئة الكلمات': isSplitActive ? `وحدات تحليلية (${tokenizationLabel})` : 'كلمات المصحف (المسافات البيضاء)',
      'عدد الفئات الحرفية النشطة': letterStats.letters.length,
      'إجمالي السور المقارنة': totalSurahs,
    },
    scope: 'all',
    scopeLabel: 'كامل المقارنة المكية / المدنية (جميع المؤشرات والقوافي والفئات)',
    exportedCount: totalRowsExported,
    totalAvailableCount: totalRowsExported,
    notes: [
      'القيم الرقمية محفوظة كأرقام حقيقية دون تحويل لنص، والنسب المئوية تمثّل قيماً من 0 إلى 100.',
      'فُصلت جداول القوافي المكية والمدنية ومقارنة الحروف إلى أوراق/جداول مستقلة لضمان سلامة البنية والفرز.',
    ],
  });

  return {
    kind: 'comparison',
    metadata,
    comparisonCriterion: 'التصنيف المكي والمدني للسور (مقارنة إجمالية لمؤشرات السور والقوافي وتوزيع الفئات الحرفية)',
    parties,
    summaryTable,
    diffsTable,
    extraTables,
  };
}

// ============================================================================
// 2. SurahComparator Adapter
// ============================================================================

export interface SurahComparatorPairwiseItem {
  s1: SurahData;
  s2: SurahData;
  similarity: number;
}

export interface SurahComparatorExportInput {
  selectedSurahs: SurahData[];
  pairwiseSimilarities: SurahComparatorPairwiseItem[];
  averageSimilarity: number;
  activeLetters: string[];
  allLetterRows: ComparatorLetterRow[];
  filteredLetterRows: ComparatorLetterRow[];
  surahLexicalResults: SurahLexicalAnalysis[];
  sharedWords: SharedWordItem[];
  activeView: 'overview-radar' | 'letters' | 'words' | 'ayahs';
  letterViewMode: 'table' | 'bar-chart';
  letterSearch: string;
  sortOption: 'variance' | 'frequency' | 'alphabet';
  radarMetric: 'percentage' | 'count';
  radarLetterOrder: 'alphabet' | 'abjad' | 'quran-freq';
  lexicalOptions: LexicalFilterOptions;
  effectiveNormLevel: LexicalNormalizationLevel;
  isSplitActive: boolean;
  tokenizationLabel: string;
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  activeRadarSequence: string[];
}

const COMPARATOR_VIEW_LABELS_AR: Record<string, string> = {
  'overview-radar': 'الملخص ومخطط الرادار',
  letters: 'تباين وتكرار الحروف',
  words: 'الألفاظ والمعجم المشترك',
  ayahs: 'الآيات وفواصل القوافي',
};

const COMPARATOR_SORT_LABELS_AR: Record<string, string> = {
  variance: 'أعلى تباين (Δ)',
  frequency: 'أعلى تكرار',
  alphabet: 'هجائي',
};

const RADAR_ORDER_LABELS_AR: Record<string, string> = {
  alphabet: 'الهجائي القياسي',
  abjad: 'الأبجدي التاريخي (أبجد هوز)',
  'quran-freq': 'التواتر القرآني العام',
};

export function buildSurahComparatorExportPayload(
  input: SurahComparatorExportInput
): ComparisonExportPayload {
  const {
    selectedSurahs,
    pairwiseSimilarities,
    averageSimilarity,
    activeLetters,
    allLetterRows,
    filteredLetterRows,
    surahLexicalResults,
    sharedWords,
    activeView,
    letterViewMode,
    letterSearch,
    sortOption,
    radarMetric,
    radarLetterOrder,
    lexicalOptions,
    effectiveNormLevel,
    isSplitActive,
    tokenizationLabel,
    scope,
    mushaf,
    statisticalStandard,
    activeRadarSequence,
  } = input;

  const getSurahWords = (s: SurahData) =>
    isSplitActive ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;
  const getSurahTTR = (s: SurahData) =>
    isSplitActive ? (s.analyticalVocabularyDiversity ?? s.vocabularyDiversity) : s.vocabularyDiversity;
  const getSurahAvgAyahWords = (s: SurahData) =>
    isSplitActive
      ? (s.avgAyahLengthAnalyticalUnits ?? (s.totalAyahs > 0 ? Number((getSurahWords(s) / s.totalAyahs).toFixed(1)) : 0))
      : s.avgAyahLengthWords;

  const letterRowsToExport = scope === 'filtered' ? filteredLetterRows : allLetterRows;
  const totalAvailableLetterRows = allLetterRows.length;

  const parties: ComparisonPartySummary[] = selectedSurahs.map((s) => ({
    id: `surah_${s.number}`,
    label: formatSurahName(s.name),
    counts: {
      ayahCount: s.totalAyahs,
      words: getSurahWords(s),
      chars: s.totalChars,
    },
    details: {
      revelation: s.isMeccan ? 'مكية' : 'مدنية',
      surahNumber: s.number,
    },
  }));

  // 1. Summary table of selected surahs (homogeneous)
  const summaryTable: ExportSectionTable = {
    id: 'surahs_summary',
    title: 'ملخص السور المقارنة',
    description: 'الخصائص الإحصائية الأساسية للسور المختارة في المقارنة المتجهية.',
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
      { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
      { key: 'revelation', label: 'العهد', type: 'text', align: 'center' },
      { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
      { key: 'words', label: isSplitActive ? 'عدد الوحدات التحليلية' : 'عدد الكلمات', type: 'integer' },
      { key: 'totalChars', label: 'عدد الحروف', type: 'integer' },
      { key: 'ttr', label: 'تنوع المفردات (TTR)', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'avgAyahWords', label: isSplitActive ? 'متوسط الآية (وحدات)' : 'متوسط الآية (كلمات)', type: 'number', precision: 2 },
      { key: 'absentLetters', label: 'الحروف الغائبة', type: 'integer' },
    ],
    rows: selectedSurahs.map((s) => ({
      surahNumber: s.number,
      surahName: formatSurahName(s.name),
      revelation: s.isMeccan ? 'مكية' : 'مدنية',
      totalAyahs: s.totalAyahs,
      words: getSurahWords(s),
      totalChars: s.totalChars,
      ttr: getSurahTTR(s),
      avgAyahWords: getSurahAvgAyahWords(s),
      absentLetters: s.letters.absentCount,
    })),
    totalAvailableRows: selectedSurahs.length,
  };

  // 2. Pairwise cosine similarity table
  const diffsTable: ExportSectionTable = {
    id: 'pairwise_similarity',
    title: 'مصفوفة التشابه الكوزيني الثنائي بين السور',
    description: `التشابه الكوزيني لتوزيع الفئات الـ ${activeLetters.length} بين كل زوج من السور المختارة (المتوسط الإجمالي: ${averageSimilarity}%).`,
    columns: [
      { key: 'pairLabel', label: 'الزوج المقارن', type: 'text', align: 'start' },
      { key: 'surahANum', label: 'رقم الأولى', type: 'integer', align: 'center' },
      { key: 'surahAName', label: 'السورة الأولى', type: 'text', align: 'start' },
      { key: 'surahBNum', label: 'رقم الثانية', type: 'integer', align: 'center' },
      { key: 'surahBName', label: 'السورة الثانية', type: 'text', align: 'start' },
      { key: 'cosineSimilarity', label: 'التشابه الكوزيني', type: 'percent', percentScale: '0-100', precision: 1 },
    ],
    rows: pairwiseSimilarities.map((p) => ({
      pairLabel: `${formatSurahName(p.s1.name)} ↔ ${formatSurahName(p.s2.name)}`,
      surahANum: p.s1.number,
      surahAName: formatSurahName(p.s1.name),
      surahBNum: p.s2.number,
      surahBName: formatSurahName(p.s2.name),
      cosineSimilarity: p.similarity,
    })),
    totalAvailableRows: pairwiseSimilarities.length,
  };

  // 3. Letters comparison table (explicit pct + count columns per selected surah)
  const letterColumns: ExportColumn[] = [
    { key: 'letter', label: 'الحرف', type: 'text', align: 'center' },
    { key: 'letterName', label: 'اسم الحرف', type: 'text', align: 'start' },
    ...selectedSurahs.flatMap((s) => [
      {
        key: `s${s.number}_pct`,
        label: `${formatSurahName(s.name)} (%)`,
        type: 'percent' as const,
        percentScale: '0-100' as const,
        precision: 2,
      },
      {
        key: `s${s.number}_cnt`,
        label: `${formatSurahName(s.name)} (تكرار)`,
        type: 'integer' as const,
      },
    ]),
    { key: 'variance', label: 'التباين الأقصى (Δ)', type: 'percent', percentScale: '0-100', precision: 2 },
    { key: 'dominantSurah', label: 'السورة المتصدرة', type: 'text', align: 'start' },
  ];

  // Respect radar ordering when on overview-radar and scope === 'all'
  const orderedLetterRows =
    activeView === 'overview-radar' && scope === 'all'
      ? [...letterRowsToExport].sort((a, b) => {
          const ia = activeRadarSequence.indexOf(a.letter);
          const ib = activeRadarSequence.indexOf(b.letter);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        })
      : letterRowsToExport;

  const lettersTable: ExportSectionTable = {
    id: 'letters_comparison',
    title: 'تباين وتكرار الحروف عبر السور المقارنة',
    description:
      scope === 'filtered' && letterSearch.trim()
        ? `النتائج المطابقة لتصفية الحروف «${letterSearch.trim()}» (${orderedLetterRows.length} من ${totalAvailableLetterRows}).`
        : `جميع الحروف/الفئات النشطة (${orderedLetterRows.length}) بترتيب ${activeView === 'overview-radar' ? RADAR_ORDER_LABELS_AR[radarLetterOrder] : COMPARATOR_SORT_LABELS_AR[sortOption]}.`,
    columns: letterColumns,
    rows: orderedLetterRows.map((row) => {
      const r: ExportRow = {
        letter: row.letter,
        letterName: ARABIC_LETTER_NAMES[row.letter] ?? row.letter,
        variance: Number((row.variance ?? 0).toFixed(4)),
        dominantSurah: row.dominantSurah ? formatSurahName(row.dominantSurah.name) : 'متقارب',
      };
      selectedSurahs.forEach((s, idx) => {
        r[`s${s.number}_pct`] = Number((row.values[idx] ?? 0).toFixed(4));
        r[`s${s.number}_cnt`] = row.counts[idx] ?? 0;
      });
      return r;
    }),
    totalAvailableRows: totalAvailableLetterRows,
  };

  // 4. Shared vocabulary table (if lexical results computed)
  let sharedTable: ExportSectionTable | undefined;
  if (sharedWords.length > 0) {
    sharedTable = {
      id: 'shared_vocabulary',
      title: 'الألفاظ المشتركة بين السور المختارة',
      description: 'الألفاظ الظاهرة في جميع السور المختارة وفق ضوابط التوحيد والاستبعاد المعجمية النشطة.',
      columns: [
        { key: 'word', label: 'اللفظ المشترك', type: 'text', align: 'start' },
        ...selectedSurahs.map((s) => ({
          key: `s${s.number}_cnt`,
          label: `تكرار ${formatSurahName(s.name)}`,
          type: 'integer' as const,
        })),
        { key: 'totalCount', label: 'المجموع', type: 'integer' },
        { key: 'variantsSummary', label: 'الصيغ المدمجة', type: 'text', align: 'start' },
      ],
      rows: sharedWords.map((item) => {
        const r: ExportRow = {
          word: item.word,
          totalCount: item.counts.reduce((sum, c) => sum + c, 0),
          variantsSummary: item.variantsSummary ?? '',
        };
        selectedSurahs.forEach((s, idx) => {
          r[`s${s.number}_cnt`] = item.counts[idx] ?? 0;
        });
        return r;
      }),
      totalAvailableRows: sharedWords.length,
    };
  }

  const extraTables: ExportSectionTable[] = [lettersTable];

  // 5. Lexical summary & top words per surah (kept in homogeneous tables)
  if (surahLexicalResults.length > 0) {
    extraTables.push({
      id: 'lexical_summary',
      title: 'ملخص التحليل المعجمي (TTR والاستبعادات)',
      description: 'مقارنة إجمالي الوحدات والمفردات الفريدة وعدد الوحدات المستبعدة وفق الفلاتر المعجمية النشطة.',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
        { key: 'activeTTR', label: 'مؤشر TTR النشط', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'totalOriginalTokens', label: 'إجمالي الرموز الأصلية (N)', type: 'integer' },
        { key: 'uniqueOriginalWords', label: 'المفردات الأصلية الفريدة (V)', type: 'integer' },
        { key: 'totalFilteredTokens', label: 'الرموز المُصفّاة', type: 'integer' },
        { key: 'uniqueFilteredWords', label: 'المفردات المُصفّاة', type: 'integer' },
        { key: 'excludedTokensCount', label: 'الرموز المستبعدة', type: 'integer' },
      ],
      rows: selectedSurahs.map((s, idx) => {
        const lex = surahLexicalResults[idx];
        return {
          surahNumber: s.number,
          surahName: formatSurahName(s.name),
          activeTTR: lex?.activeTTR ?? getSurahTTR(s),
          totalOriginalTokens: lex?.totalOriginalTokens ?? getSurahWords(s),
          uniqueOriginalWords: lex?.uniqueOriginalWords ?? 0,
          totalFilteredTokens: lex?.totalFilteredTokens ?? getSurahWords(s),
          uniqueFilteredWords: lex?.uniqueFilteredWords ?? 0,
          excludedTokensCount: lex?.excludedTokensCount ?? 0,
        };
      }),
      totalAvailableRows: selectedSurahs.length,
    });

    const topWordRows: ExportRow[] = [];
    selectedSurahs.forEach((s, idx) => {
      const lex = surahLexicalResults[idx];
      if (!lex) return;
      lex.topWords.forEach((w, rank) => {
        topWordRows.push({
          surahNumber: s.number,
          surahName: formatSurahName(s.name),
          rank: rank + 1,
          word: w.word,
          count: w.count,
          percentage: w.percentage,
          variants:
            w.mergedVariants && w.mergedVariants.length > 0
              ? w.mergedVariants.map((v) => `${v.variant} (${v.count})`).join(' · ')
              : '',
        });
      });
    });

    extraTables.push({
      id: 'top_words_per_surah',
      title: `أكثر الألفاظ تكراراً في كل سورة (أعلى ${lexicalOptions.topWordsCount})`,
      description: 'قوائم المفردات الأبرز لكل سورة مقارنة مع الصيغ المدمجة تحت كل لفظ.',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
        { key: 'rank', label: 'الرتبة', type: 'integer', align: 'center' },
        { key: 'word', label: 'اللفظ', type: 'text', align: 'start' },
        { key: 'count', label: 'التكرار', type: 'integer' },
        { key: 'percentage', label: 'النسبة', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'variants', label: 'الصيغ المدمجة', type: 'text', align: 'start' },
      ],
      rows: topWordRows,
      totalAvailableRows: topWordRows.length,
    });
  }

  // 6. Full verse endings per selected surah (no truncation!)
  const rhymeRows: ExportRow[] = [];
  selectedSurahs.forEach((s) => {
    const endings = s.ayahs?.verseEndings || [];
    endings.forEach((r, idx) => {
      rhymeRows.push({
        surahNumber: s.number,
        surahName: formatSurahName(s.name),
        rank: idx + 1,
        pattern: r.pattern,
        count: r.count,
        percentage: r.percentage,
      });
    });
  });

  if (rhymeRows.length > 0) {
    extraTables.push({
      id: 'surah_verse_endings',
      title: 'توزيع الفواصل والقوافي لجميع السور المقارنة',
      description: 'كامل أنماط الفواصل المسجّلة لكل سورة مقارنة دون اقتطاع.',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
        { key: 'rank', label: 'الرتبة', type: 'integer', align: 'center' },
        { key: 'pattern', label: 'نمط الفاصلة', type: 'text', align: 'center' },
        { key: 'count', label: 'عدد الآيات', type: 'integer' },
        { key: 'percentage', label: 'النسبة', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: rhymeRows,
      totalAvailableRows: rhymeRows.length,
    });
  }

  // 7. Explicit exclusions table if custom excluded words exist
  if (lexicalOptions.customExcludedWords.length > 0) {
    extraTables.push({
      id: 'excluded_words',
      title: 'الكلمات المستبعدة يدوياً من التحليل المعجمي',
      description: 'الكلمات التي استبعدها الباحث صراحةً ضمن فلاتر المفردات النشطة.',
      columns: [
        { key: 'index', label: 'م', type: 'integer', align: 'center' },
        { key: 'word', label: 'الكلمة المستبعدة', type: 'text', align: 'start' },
      ],
      rows: lexicalOptions.customExcludedWords.map((w, i) => ({ index: i + 1, word: w })),
      totalAvailableRows: lexicalOptions.customExcludedWords.length,
    });
  }

  const filters: Record<string, string | number | boolean> = {
    'القسم النشط': COMPARATOR_VIEW_LABELS_AR[activeView] ?? activeView,
    'ترتيب جدول الحروف': COMPARATOR_SORT_LABELS_AR[sortOption] ?? sortOption,
    'مقياس الرادار': radarMetric === 'count' ? 'التعداد الحقيقي (العدد الخام)' : 'النسبة المئوية (%)',
    'ترتيب محاور الرادار': RADAR_ORDER_LABELS_AR[radarLetterOrder] ?? radarLetterOrder,
    'مستوى التوحيد المعجمي': effectiveNormLevel,
    'وضع حساب TTR': lexicalOptions.ttrCalculationMode === 'filtered' ? 'مُصفّى' : 'شامل — قبل الاستبعاد',
    'استبعاد حروف الجر': lexicalOptions.excludePrepositions,
    'استبعاد حروف العطف': lexicalOptions.excludeConjunctions,
    'استبعاد أدوات التوكيد والشرط والنفي': lexicalOptions.excludeParticles,
    'استبعاد الضمائر وأسماء الإشارة والموصول': lexicalOptions.excludePronounsAndNouns,
  };
  if (letterSearch.trim()) {
    filters['تصفية الحروف'] = letterSearch.trim();
  }
  if (lexicalOptions.customExcludedWords.length > 0) {
    filters['عدد الكلمات المستبعدة يدوياً'] = lexicalOptions.customExcludedWords.length;
  }

  const exportedCount =
    scope === 'filtered' ? orderedLetterRows.length : summaryTable.rows.length + orderedLetterRows.length + rhymeRows.length;
  const totalAvailableCount =
    scope === 'filtered' ? totalAvailableLetterRows : summaryTable.rows.length + totalAvailableLetterRows + rhymeRows.length;

  const metadata = createExportMetadata({
    labId: 'surah_comparator',
    labName: 'المقارنة المتجهية المرنة للسور',
    reportTitle: `تقرير مقارنة السور: ${selectedSurahs.map((s) => formatSurahName(s.name)).join(' · ')}`,
    reportSubtitle: `${selectedSurahs.length} سور مقارنة — متوسط التشابه الكوزيني ${averageSimilarity}%`,
    mushaf,
    statisticalStandard,
    settings: {
      'عدد السور المختارة': selectedSurahs.length,
      'السور المختارة': selectedSurahs.map((s) => `${s.number}. ${formatSurahName(s.name)}`).join('، '),
      'القسم النشط': COMPARATOR_VIEW_LABELS_AR[activeView] ?? activeView,
      'عرض الحروف': letterViewMode === 'bar-chart' ? 'مخطط الأعمدة المقارن' : 'جدول التباين المتوازي',
      'التقطيع اللفظي': isSplitActive ? `وحدات تحليلية (${tokenizationLabel})` : 'كلمات المصحف',
      'عدد الألفاظ العليا': lexicalOptions.topWordsCount,
    },
    filters,
    scope,
    scopeLabel:
      scope === 'filtered'
        ? `النتائج المطابقة لتصفية الحروف «${letterSearch.trim()}»`
        : 'كامل بيانات المقارنة للسور المختارة',
    exportedCount,
    totalAvailableCount,
    notes: [
      'فُصلت بيانات السور والتشابه الكوزيني والحروف والمعجم والفواصل والاستبعادات إلى جداول/أوراق مستقلة دون دمج.',
      'تُصدَّر جميع فواصل السور المختارة كاملة وليس أول 6 فواصل معروضة فقط.',
    ],
  });

  return {
    kind: 'comparison',
    metadata,
    comparisonCriterion: `مقارنة متجهية متعددة الأبعاد لـ ${selectedSurahs.length} سور عبر ${activeLetters.length} فئة حرفية/صوتية والتحليل المعجمي والفواصل`,
    parties,
    summaryTable,
    sharedTable,
    diffsTable,
    extraTables,
  };
}

// ============================================================================
// 3. VerseEndingsLab Adapter
// ============================================================================

export type VerseEndingsSubTabId =
  | 'ribbon'
  | 'distribution'
  | 'corpus-index'
  | 'atlas'
  | 'level1-similarity'
  | 'level1-compare';

export interface VerseEndingsAtlasRow {
  surahNumber: number;
  surahName: string;
  totalVerses: number;
  dominantLabel: string;
  dominantKey: string;
  dominantRuleBadge?: string;
  dominantCount: number;
  dominantPct: number;
  categoriesCount: number;
  uniformity: number;
  rhymeType: 'monorhyme' | 'birhyme' | 'multirhyme';
}

export interface VerseEndingsExportInput {
  activeSubTab: VerseEndingsSubTabId;
  analysisLevel: VerseEndingLevel;
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  selectedSurahNumber: number;
  level1Config: Level1StandardConfig;
  level1ProfileName: string;
  level1ConfigHash: string;
  // Core computed datasets
  surahPhoneticAnalysis: SurahVerseEndingsAnalysis;
  level1SurahAnalysis: Level1SurahAnalysis | null;
  corpusPhoneticAnalysis: CorpusVerseEndingsAnalysis;
  level1CorpusAnalysis: Level1CorpusAnalysis;
  // Active tab filtered lists
  filteredSurahVerses: (VerseEndingItem | Level1ClassifiedItem)[];
  filteredPhoneticCorpusCategories: CorpusVerseEndingsAnalysis['categories'];
  filteredLevel1CorpusCategories: Level1CorpusCategory[];
  atlasBaseRows: VerseEndingsAtlasRow[];
  filteredAtlasRows: VerseEndingsAtlasRow[];
  // Optional tab-specific panel data (level1-compare / level1-similarity)
  level1ComparisonData?: {
    profileAName: string;
    profileBName: string;
    comparison: Level1CriteriaComparison;
    isCrossStream: boolean;
  };
  level1SimilarityData?: {
    limit: 10 | 20;
    topSimilar: Level1SimilarSurahItem[];
    matrixBundle: Level1SimilarityMatrixResult;
  };
  // Active filters & search
  searchMode: 'orthographic' | 'mushaf_rasm';
  ribbonTierFilter: number | null;
  ribbonCategoryFilter: string | null;
  ribbonVerseSearch: string;
  corpusTierFilter: number | null;
  corpusSearch: string;
  corpusSort: 'count_desc' | 'count_asc' | 'pattern_asc';
  atlasTierFilter: number | null;
  atlasFilter: 'all' | 'monorhyme' | 'birhyme' | 'multirhyme';
  atlasSearch: string;
  atlasSort: 'surah' | 'dominant_pct' | 'uniformity' | 'ayahs';
  /** Full Quran ayah text lookup helper for verbatim Quranic text preservation */
  corpusSurahs: QuranSurahCorpus[];
}

const VE_TAB_LABELS_AR: Record<VerseEndingsSubTabId, string> = {
  ribbon: 'شريط الآيات والفواصل',
  distribution: 'توزيع السورة والمخطط',
  'corpus-index': 'فهرس المصحف الشامل',
  atlas: 'أطلس فواصل السور الـ 114',
  'level1-compare': 'مقارنة المعايير (أ مقابل ب)',
  'level1-similarity': 'تشابه السور بالمستوى الأول',
};

const RHYME_TYPE_AR: Record<string, string> = {
  monorhyme: 'أحادية الفاصلة',
  birhyme: 'ثنائية الفاصلة',
  multirhyme: 'متعددة الأنماط',
};

const CORPUS_SORT_AR: Record<string, string> = {
  count_desc: 'الأكثر تكراراً',
  count_asc: 'الأقل تكراراً',
  pattern_asc: 'هجائي',
};

const ATLAS_SORT_AR: Record<string, string> = {
  surah: 'الترتيب المصحفي (1 ← 114)',
  dominant_pct: 'الأعلى نسبة هيمنة',
  uniformity: 'الأعلى تجانساً',
  ayahs: 'الأكثر آيات',
};

function getAyahText(
  corpusSurahs: QuranSurahCorpus[],
  surahNumber: number,
  verseNumber: number
): string {
  const s = corpusSurahs.find((c) => c.number === surahNumber);
  const ayah = s?.ayahs.find((a) => a.numberInSurah === verseNumber);
  return ayah?.textUthmani ?? '';
}

export function buildVerseEndingsExportPayload(
  input: VerseEndingsExportInput
): AnalyticsExportPayload {
  const {
    activeSubTab,
    analysisLevel,
    scope,
    mushaf,
    statisticalStandard,
    selectedSurahNumber,
    level1Config,
    level1ProfileName,
    level1ConfigHash,
    surahPhoneticAnalysis,
    level1SurahAnalysis,
    corpusPhoneticAnalysis,
    level1CorpusAnalysis,
    corpusSurahs,
  } = input;

  const isRawiy = analysisLevel === 'rawiy';
  const scriptHint: ExportScriptHint = mushaf.id === 'madani' ? 'warsh' : 'hafs';
  const groupingMeta = LEVEL1_GROUPING_LABELS[level1Config.groupingCriterion];
  const levelLabel = isRawiy
    ? `المستوى الأول (${groupingMeta.title} — ${level1ProfileName})`
    : 'المستوى الثاني (النهايات الصوتية الدقيقة الثابتة)';

  const filters: Record<string, string | number | boolean> = {
    'وضع البحث': input.searchMode === 'mushaf_rasm' ? 'رسم المصحف العثماني' : 'البحث الإملائي',
  };
  if (isRawiy) {
    filters['درجة التفصيل'] = level1Config.granularity === 'subdivided' ? 'مقسّم فرعياً' : 'عام';
  }

  const summaryMetrics: AnalyticsSummaryMetric[] = [];
  const seriesTables: ExportSectionTable[] = [];
  let exportedCount = 0;
  let totalAvailableCount = 0;
  let scopeLabel = VE_TAB_LABELS_AR[activeSubTab];

  // Unclassified table helper (never silently dropped)
  const addSurahUnclassifiedIfAny = () => {
    const unclassified = surahPhoneticAnalysis.unclassifiedAyahs || [];
    if (unclassified.length > 0) {
      seriesTables.push({
        id: 'unclassified_ayahs',
        title: `الآيات غير المصنفة في ${formatSurahName(surahPhoneticAnalysis.surahName)}`,
        description: 'تُعرض الآيات التي تعذّر تصنيفها آلياً صراحةً دون إسقاط.',
        columns: [
          { key: 'verseNumber', label: 'رقم الآية', type: 'integer', align: 'center' },
          { key: 'rawText', label: 'النص القرآني', type: 'quran_text', scriptHint, align: 'start' },
          { key: 'reason', label: 'سبب عدم التصنيف', type: 'text', align: 'start' },
        ],
        rows: unclassified.map((u) => ({
          verseNumber: u.verseNumber,
          rawText: u.rawText,
          reason: u.reason,
        })),
        totalAvailableRows: unclassified.length,
      });
    }
  };

  if (activeSubTab === 'ribbon') {
    const fullList: (VerseEndingItem | Level1ClassifiedItem)[] =
      isRawiy && level1SurahAnalysis
        ? level1SurahAnalysis.items
        : surahPhoneticAnalysis.verseEndings;
    const rowsSource = scope === 'filtered' ? input.filteredSurahVerses : fullList;
    exportedCount = rowsSource.length;
    totalAvailableCount = fullList.length;

    if (input.ribbonTierFilter !== null) filters['تصفية المستوى اللوني'] = input.ribbonTierFilter;
    if (input.ribbonCategoryFilter) filters['تصفية الفئة'] = input.ribbonCategoryFilter;
    if (input.ribbonVerseSearch.trim()) filters['بحث الآيات'] = input.ribbonVerseSearch.trim();

    scopeLabel =
      scope === 'filtered'
        ? `الآيات المطابقة للتصفية في ${formatSurahName(surahPhoneticAnalysis.surahName)}`
        : `جميع آيات ${formatSurahName(surahPhoneticAnalysis.surahName)}`;

    summaryMetrics.push(
      { key: 'surahNumber', label: 'رقم السورة', value: surahPhoneticAnalysis.surahNumber, type: 'integer' },
      { key: 'totalVerses', label: 'إجمالي آيات السورة', value: surahPhoneticAnalysis.totalVerses, type: 'integer', unit: 'آية' },
      {
        key: 'classifiedVerses',
        label: 'الآيات المصنّفة',
        value: isRawiy && level1SurahAnalysis ? level1SurahAnalysis.totalClassified : surahPhoneticAnalysis.totalClassified,
        type: 'integer',
        unit: 'آية',
      },
      {
        key: 'unclassifiedVerses',
        label: 'الآيات غير المصنّفة',
        value: isRawiy && level1SurahAnalysis ? level1SurahAnalysis.totalUnclassified : surahPhoneticAnalysis.totalUnclassified,
        type: 'integer',
        unit: 'آية',
      },
      {
        key: 'uniformityScore',
        label: 'مؤشر التجانس',
        value: isRawiy && level1SurahAnalysis ? level1SurahAnalysis.uniformityScore : surahPhoneticAnalysis.uniformityScore,
        type: 'percent',
        unit: '%',
      },
      {
        key: 'shiftPointsCount',
        label: 'نقاط التحول',
        value: isRawiy && level1SurahAnalysis ? level1SurahAnalysis.shiftPoints.length : surahPhoneticAnalysis.shiftPoints.length,
        type: 'integer',
      }
    );

    const shiftSet = new Set(
      (isRawiy && level1SurahAnalysis ? level1SurahAnalysis.shiftPoints : surahPhoneticAnalysis.shiftPoints).map(
        (p) => p.verseNumber
      )
    );

    seriesTables.push({
      id: 'surah_verses',
      title: `فواصل آيات ${formatSurahName(surahPhoneticAnalysis.surahName)}`,
      description: 'جميع الآيات المطابقة للعرض النشط مع النص القرآني الحرفي وآخر كلمة وتصنيف الفاصلة.',
      columns: isRawiy
        ? [
            { key: 'verseNumber', label: 'رقم الآية', type: 'integer', align: 'center' },
            { key: 'lastWord', label: 'خاتمة الآية', type: 'quran_text', scriptHint, align: 'center' },
            { key: 'categoryLabel', label: 'فئة المستوى الأول', type: 'text', align: 'center' },
            { key: 'ruleBadge', label: 'شارة القاعدة', type: 'text', align: 'center' },
            { key: 'subKey', label: 'التفريع الفرعي', type: 'text', align: 'center' },
            { key: 'canonicalRawiy', label: 'حرف الروي', type: 'text', align: 'center' },
            { key: 'level2Pattern', label: 'النهاية الصوتية المرجعية', type: 'text', align: 'center' },
            { key: 'harakah', label: 'الضبط', type: 'text', align: 'center' },
            { key: 'isShift', label: 'نقطة تحول', type: 'boolean', align: 'center' },
            { key: 'isUnclassified', label: 'غير مصنف', type: 'boolean', align: 'center' },
            { key: 'unclassifiedReason', label: 'سبب عدم التصنيف', type: 'text', align: 'start' },
            { key: 'fullText', label: 'نص الآية الكامل', type: 'quran_text', scriptHint, align: 'start' },
          ]
        : [
            { key: 'verseNumber', label: 'رقم الآية', type: 'integer', align: 'center' },
            { key: 'lastWord', label: 'خاتمة الآية', type: 'quran_text', scriptHint, align: 'center' },
            { key: 'pattern', label: 'النهاية الصوتية الدقيقة', type: 'text', align: 'center' },
            { key: 'rhymeLetter', label: 'حرف الروي', type: 'text', align: 'center' },
            { key: 'harakah', label: 'الضبط', type: 'text', align: 'center' },
            { key: 'isShift', label: 'نقطة تحول', type: 'boolean', align: 'center' },
            { key: 'isUnclassified', label: 'غير مصنف', type: 'boolean', align: 'center' },
            { key: 'unclassifiedReason', label: 'سبب عدم التصنيف', type: 'text', align: 'start' },
            { key: 'fullText', label: 'نص الآية الكامل', type: 'quran_text', scriptHint, align: 'start' },
          ],
      rows: rowsSource.map((item) => {
        const fullText = getAyahText(corpusSurahs, selectedSurahNumber, item.verseNumber);
        if (isRawiy) {
          const l1 = item as Level1ClassifiedItem;
          return {
            verseNumber: l1.verseNumber,
            lastWord: l1.rawLastWord || l1.lastWord,
            categoryLabel: l1.label,
            ruleBadge: l1.ruleBadge ?? '',
            subKey: l1.subKey,
            canonicalRawiy: l1.canonicalRawiy,
            level2Pattern: l1.level2Pattern,
            harakah: l1.harakah,
            isShift: shiftSet.has(l1.verseNumber),
            isUnclassified: l1.isUnclassified,
            unclassifiedReason: l1.unclassifiedReason ?? '',
            fullText,
          };
        }
        const ph = item as VerseEndingItem;
        return {
          verseNumber: ph.verseNumber,
          lastWord: ph.rawLastWord || ph.lastWord,
          pattern: ph.pattern,
          rhymeLetter: ph.rhymeLetter,
          harakah: ph.harakah,
          isShift: shiftSet.has(ph.verseNumber),
          isUnclassified: ph.isUnclassified,
          unclassifiedReason: ph.unclassifiedReason ?? '',
          fullText,
        };
      }),
      totalAvailableRows: fullList.length,
    });

    addSurahUnclassifiedIfAny();
  } else if (activeSubTab === 'distribution') {
    if (isRawiy && level1SurahAnalysis) {
      exportedCount = level1SurahAnalysis.categories.length;
      totalAvailableCount = level1SurahAnalysis.categories.length;
      summaryMetrics.push(
        { key: 'totalVerses', label: 'إجمالي آيات السورة', value: level1SurahAnalysis.totalVerses, type: 'integer', unit: 'آية' },
        { key: 'categoriesCount', label: 'عدد الفئات', value: level1SurahAnalysis.categories.length, type: 'integer' },
        { key: 'dominantPct', label: 'نسبة الفئة السائدة', value: level1SurahAnalysis.dominantPercentage, type: 'percent', unit: '%' },
        { key: 'uniformityScore', label: 'مؤشر التجانس', value: level1SurahAnalysis.uniformityScore, type: 'percent', unit: '%' },
        { key: 'exactPctSum', label: 'المجموع الرياضي الدقيق للنسب', value: Number(level1SurahAnalysis.percentagesSum.toFixed(4)), type: 'percent', unit: '%' },
        { key: 'shiftPointsCount', label: 'نقاط التحول', value: level1SurahAnalysis.shiftPoints.length, type: 'integer' }
      );
      seriesTables.push({
        id: 'surah_distribution',
        title: `توزيع فئات المستوى الأول في ${formatSurahName(level1SurahAnalysis.surahName)}`,
        description: 'كل فئة مستقلة دون حد أدنى للتكرار، بما يشمل التفريعات الفرعية إن وجدت.',
        columns: [
          { key: 'key', label: 'المفتاح', type: 'text', align: 'center' },
          { key: 'label', label: 'الفئة', type: 'text', align: 'center' },
          { key: 'ruleBadge', label: 'شارة القاعدة', type: 'text', align: 'center' },
          { key: 'count', label: 'عدد الآيات', type: 'integer' },
          { key: 'percentage', label: 'النسبة المعروضة', type: 'percent', percentScale: '0-100', precision: 1 },
          { key: 'exactPercentage', label: 'النسبة الدقيقة', type: 'percent', percentScale: '0-100', precision: 4 },
          { key: 'subSegments', label: 'التفريعات الفرعية', type: 'text', align: 'start' },
          { key: 'isUnclassified', label: 'غير مصنف', type: 'boolean', align: 'center' },
        ],
        rows: level1SurahAnalysis.categories.map((cat) => ({
          key: cat.key,
          label: cat.label,
          ruleBadge: cat.ruleBadge ?? '',
          count: cat.count,
          percentage: cat.percentage,
          exactPercentage: Number(cat.exactPercentage.toFixed(4)),
          subSegments: cat.subSegments.map((s) => `${s.subKey} (${s.count})`).join(' · '),
          isUnclassified: Boolean(cat.isUnclassified),
        })),
        totalAvailableRows: level1SurahAnalysis.categories.length,
      });
      if (level1SurahAnalysis.shiftPoints.length > 0) {
        seriesTables.push({
          id: 'shift_points',
          title: 'نقاط تحول الفاصلة داخل السورة',
          columns: [
            { key: 'verseNumber', label: 'رقم الآية', type: 'integer', align: 'center' },
            { key: 'fromKey', label: 'من الفئة', type: 'text', align: 'center' },
            { key: 'toKey', label: 'إلى الفئة', type: 'text', align: 'center' },
          ],
          rows: level1SurahAnalysis.shiftPoints.map((p) => ({
            verseNumber: p.verseNumber,
            fromKey: p.fromKey,
            toKey: p.toKey,
          })),
          totalAvailableRows: level1SurahAnalysis.shiftPoints.length,
        });
      }
    } else {
      exportedCount = surahPhoneticAnalysis.exactEndings.length;
      totalAvailableCount = surahPhoneticAnalysis.exactEndings.length;
      summaryMetrics.push(
        { key: 'totalVerses', label: 'إجمالي آيات السورة', value: surahPhoneticAnalysis.totalVerses, type: 'integer', unit: 'آية' },
        { key: 'categoriesCount', label: 'عدد النهايات الصوتية', value: surahPhoneticAnalysis.exactEndings.length, type: 'integer' },
        { key: 'dominantPct', label: 'نسبة النهاية السائدة', value: surahPhoneticAnalysis.dominantEndingPercentage, type: 'percent', unit: '%' },
        { key: 'uniformityScore', label: 'مؤشر التجانس', value: surahPhoneticAnalysis.uniformityScore, type: 'percent', unit: '%' },
        { key: 'exactPctSum', label: 'المجموع الرياضي الدقيق للنسب', value: Number(surahPhoneticAnalysis.percentagesSum.toFixed(4)), type: 'percent', unit: '%' },
        { key: 'shiftPointsCount', label: 'نقاط التحول', value: surahPhoneticAnalysis.shiftPoints.length, type: 'integer' }
      );
      seriesTables.push({
        id: 'surah_distribution',
        title: `توزيع النهايات الصوتية الدقيقة في ${formatSurahName(surahPhoneticAnalysis.surahName)}`,
        description: 'جميع النهايات الصوتية الدقيقة المكتشفة في السورة دون حد أدنى للتكرار.',
        columns: [
          { key: 'ending', label: 'النهاية الصوتية', type: 'text', align: 'center' },
          { key: 'rawiy', label: 'حرف الروي', type: 'text', align: 'center' },
          { key: 'count', label: 'عدد الآيات', type: 'integer' },
          { key: 'percentage', label: 'النسبة المعروضة', type: 'percent', percentScale: '0-100', precision: 1 },
          { key: 'exactPercentage', label: 'النسبة الدقيقة', type: 'percent', percentScale: '0-100', precision: 4 },
          { key: 'isUnclassified', label: 'غير مصنف', type: 'boolean', align: 'center' },
          { key: 'unclassifiedReason', label: 'السبب', type: 'text', align: 'start' },
        ],
        rows: surahPhoneticAnalysis.exactEndings.map((ef) => ({
          ending: ef.ending,
          rawiy: ef.rawiy ?? '',
          count: ef.count,
          percentage: ef.percentage,
          exactPercentage: Number(ef.exactPercentage.toFixed(4)),
          isUnclassified: Boolean(ef.isUnclassified),
          unclassifiedReason: ef.unclassifiedReason ?? '',
        })),
        totalAvailableRows: surahPhoneticAnalysis.exactEndings.length,
      });
      if (surahPhoneticAnalysis.shiftPoints.length > 0) {
        seriesTables.push({
          id: 'shift_points',
          title: 'نقاط تحول النهاية الصوتية داخل السورة',
          columns: [
            { key: 'verseNumber', label: 'رقم الآية', type: 'integer', align: 'center' },
            { key: 'fromEnding', label: 'من النهاية', type: 'text', align: 'center' },
            { key: 'toEnding', label: 'إلى النهاية', type: 'text', align: 'center' },
            { key: 'fromLetter', label: 'من الروي', type: 'text', align: 'center' },
            { key: 'toLetter', label: 'إلى الروي', type: 'text', align: 'center' },
          ],
          rows: surahPhoneticAnalysis.shiftPoints.map((p) => ({
            verseNumber: p.verseNumber,
            fromEnding: p.fromEnding,
            toEnding: p.toEnding,
            fromLetter: p.fromLetter,
            toLetter: p.toLetter,
          })),
          totalAvailableRows: surahPhoneticAnalysis.shiftPoints.length,
        });
      }
    }
    addSurahUnclassifiedIfAny();
  } else if (activeSubTab === 'corpus-index') {
    if (input.corpusTierFilter !== null) filters['تصفية المستوى اللوني'] = input.corpusTierFilter;
    if (input.corpusSearch.trim()) filters['بحث الفهرس'] = input.corpusSearch.trim();
    filters['ترتيب الفهرس'] = CORPUS_SORT_AR[input.corpusSort] ?? input.corpusSort;

    if (isRawiy) {
      const list = scope === 'filtered' ? input.filteredLevel1CorpusCategories : level1CorpusAnalysis.categories;
      exportedCount = list.length;
      totalAvailableCount = level1CorpusAnalysis.totalCategories;
      scopeLabel = scope === 'filtered' ? 'الفئات المطابقة للتصفية في فهرس المصحف' : 'جميع فئات المستوى الأول في المصحف';
      summaryMetrics.push(
        { key: 'totalVerses', label: 'إجمالي آيات المصحف', value: level1CorpusAnalysis.totalVerses, type: 'integer', unit: 'آية' },
        { key: 'totalClassified', label: 'الآيات المصنّفة', value: level1CorpusAnalysis.totalClassified, type: 'integer', unit: 'آية' },
        { key: 'totalUnclassified', label: 'الآيات غير المصنّفة', value: level1CorpusAnalysis.totalUnclassified, type: 'integer', unit: 'آية' },
        { key: 'totalCategories', label: 'إجمالي الفئات', value: level1CorpusAnalysis.totalCategories, type: 'integer' }
      );
      seriesTables.push({
        id: 'corpus_categories',
        title: 'فهرس فئات المستوى الأول في المصحف الشامل',
        columns: [
          { key: 'key', label: 'المفتاح', type: 'text', align: 'center' },
          { key: 'label', label: 'الفئة', type: 'text', align: 'center' },
          { key: 'parentGroup', label: 'المجموعة الأم', type: 'text', align: 'center' },
          { key: 'ruleBadge', label: 'شارة القاعدة', type: 'text', align: 'center' },
          { key: 'count', label: 'عدد الآيات', type: 'integer' },
          { key: 'percentage', label: 'النسبة المعروضة', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'exactPercentage', label: 'النسبة الدقيقة', type: 'percent', percentScale: '0-100', precision: 4 },
          { key: 'surahsCount', label: 'عدد السور', type: 'integer' },
          { key: 'subSegments', label: 'التفريعات الفرعية', type: 'text', align: 'start' },
          { key: 'isUnclassified', label: 'غير مصنف', type: 'boolean', align: 'center' },
        ],
        rows: list.map((c) => ({
          key: c.key,
          label: c.label,
          parentGroup: c.parentGroup,
          ruleBadge: c.ruleBadge ?? '',
          count: c.count,
          percentage: c.percentage,
          exactPercentage: Number(c.exactPercentage.toFixed(4)),
          surahsCount: c.surahsCount,
          subSegments: c.subSegments.map((s) => `${s.subKey} (${s.count})`).join(' · '),
          isUnclassified: c.isUnclassified,
        })),
        totalAvailableRows: level1CorpusAnalysis.totalCategories,
      });
    } else {
      const list = scope === 'filtered' ? input.filteredPhoneticCorpusCategories : corpusPhoneticAnalysis.categories;
      exportedCount = list.length;
      totalAvailableCount = corpusPhoneticAnalysis.totalCategories;
      scopeLabel = scope === 'filtered' ? 'النهايات الصوتية المطابقة للتصفية في المصحف' : 'جميع النهايات الصوتية في المصحف';
      summaryMetrics.push(
        { key: 'totalVerses', label: 'إجمالي آيات المصحف', value: corpusPhoneticAnalysis.totalVerses, type: 'integer', unit: 'آية' },
        { key: 'totalClassified', label: 'الآيات المصنّفة', value: corpusPhoneticAnalysis.totalClassified, type: 'integer', unit: 'آية' },
        { key: 'totalUnclassified', label: 'الآيات غير المصنّفة', value: corpusPhoneticAnalysis.totalUnclassified, type: 'integer', unit: 'آية' },
        { key: 'totalCategories', label: 'إجمالي النهايات الصوتية', value: corpusPhoneticAnalysis.totalCategories, type: 'integer' }
      );
      seriesTables.push({
        id: 'corpus_categories',
        title: 'فهرس النهايات الصوتية الدقيقة في المصحف الشامل',
        columns: [
          { key: 'pattern', label: 'النهاية الصوتية', type: 'text', align: 'center' },
          { key: 'rawiy', label: 'حرف الروي', type: 'text', align: 'center' },
          { key: 'count', label: 'عدد الآيات', type: 'integer' },
          { key: 'percentage', label: 'النسبة المعروضة', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'exactPercentage', label: 'النسبة الدقيقة', type: 'percent', percentScale: '0-100', precision: 4 },
          { key: 'surahsCount', label: 'عدد السور', type: 'integer' },
          { key: 'isUnclassified', label: 'غير مصنف', type: 'boolean', align: 'center' },
          { key: 'unclassifiedReason', label: 'السبب', type: 'text', align: 'start' },
        ],
        rows: list.map((c) => ({
          pattern: c.pattern,
          rawiy: c.rawiy,
          count: c.count,
          percentage: c.percentage,
          exactPercentage: Number(c.exactPercentage.toFixed(4)),
          surahsCount: c.surahsCount,
          isUnclassified: c.isUnclassified,
          unclassifiedReason: c.unclassifiedReason ?? '',
        })),
        totalAvailableRows: corpusPhoneticAnalysis.totalCategories,
      });
    }

    if (corpusPhoneticAnalysis.unclassifiedOccurrences.length > 0) {
      seriesTables.push({
        id: 'corpus_unclassified_ayahs',
        title: 'الآيات غير المصنّفة في المصحف',
        columns: [
          { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
          { key: 'surahName', label: 'السورة', type: 'text', align: 'start' },
          { key: 'verseNumber', label: 'رقم الآية', type: 'integer', align: 'center' },
          { key: 'rawText', label: 'النص القرآني', type: 'quran_text', scriptHint, align: 'start' },
          { key: 'reason', label: 'السبب', type: 'text', align: 'start' },
        ],
        rows: corpusPhoneticAnalysis.unclassifiedOccurrences.map((u) => ({
          surahNumber: u.surahNumber,
          surahName: formatSurahName(u.surahName),
          verseNumber: u.verseNumber,
          rawText: u.rawText,
          reason: u.reason,
        })),
        totalAvailableRows: corpusPhoneticAnalysis.unclassifiedOccurrences.length,
      });
    }
  } else if (activeSubTab === 'atlas') {
    const rowsSource = scope === 'filtered' ? input.filteredAtlasRows : input.atlasBaseRows;
    exportedCount = rowsSource.length;
    totalAvailableCount = input.atlasBaseRows.length;

    if (input.atlasTierFilter !== null) filters['تصفية المستوى اللوني'] = input.atlasTierFilter;
    if (input.atlasFilter !== 'all') filters['تصفية نوع الفاصلة'] = RHYME_TYPE_AR[input.atlasFilter] ?? input.atlasFilter;
    if (input.atlasSearch.trim()) filters['بحث الأطلس'] = input.atlasSearch.trim();
    filters['ترتيب الأطلس'] = ATLAS_SORT_AR[input.atlasSort] ?? input.atlasSort;
    scopeLabel = scope === 'filtered' ? 'السور المطابقة للتصفية في أطلس الفواصل' : 'جميع سور المصحف الـ 114 في أطلس الفواصل';

    summaryMetrics.push(
      { key: 'totalSurahs', label: 'السور المصدّرة', value: rowsSource.length, type: 'integer', unit: 'سورة' },
      { key: 'monorhyme', label: 'أحادية الفاصلة', value: rowsSource.filter((r) => r.rhymeType === 'monorhyme').length, type: 'integer', unit: 'سورة' },
      { key: 'birhyme', label: 'ثنائية الفاصلة', value: rowsSource.filter((r) => r.rhymeType === 'birhyme').length, type: 'integer', unit: 'سورة' },
      { key: 'multirhyme', label: 'متعددة الأنماط', value: rowsSource.filter((r) => r.rhymeType === 'multirhyme').length, type: 'integer', unit: 'سورة' }
    );

    seriesTables.push({
      id: 'atlas_114_surahs',
      title: 'أطلس فواصل سور القرآن الكريم',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
        { key: 'totalVerses', label: 'عدد الآيات', type: 'integer' },
        { key: 'dominantLabel', label: isRawiy ? 'الفئة السائدة' : 'النمط السائد', type: 'text', align: 'center' },
        { key: 'dominantRuleBadge', label: 'شارة القاعدة', type: 'text', align: 'center' },
        { key: 'dominantCount', label: 'تكرار السائد', type: 'integer' },
        { key: 'dominantPct', label: 'نسبة الهيمنة', type: 'percent', percentScale: '0-100', precision: 1 },
        { key: 'categoriesCount', label: 'عدد الفئات', type: 'integer' },
        { key: 'uniformity', label: 'التجانس', type: 'percent', percentScale: '0-100', precision: 1 },
        { key: 'rhymeType', label: 'التصنيف', type: 'text', align: 'center' },
      ],
      rows: rowsSource.map((item) => ({
        surahNumber: item.surahNumber,
        surahName: formatSurahName(item.surahName),
        totalVerses: item.totalVerses,
        dominantLabel: item.dominantLabel,
        dominantRuleBadge: item.dominantRuleBadge ?? '',
        dominantCount: item.dominantCount,
        dominantPct: item.dominantPct,
        categoriesCount: item.categoriesCount,
        uniformity: item.uniformity,
        rhymeType: RHYME_TYPE_AR[item.rhymeType] ?? item.rhymeType,
      })),
      totalAvailableRows: input.atlasBaseRows.length,
    });
  } else if (activeSubTab === 'level1-compare' && input.level1ComparisonData) {
    const { profileAName, profileBName, comparison, isCrossStream } = input.level1ComparisonData;
    filters['المعيار (أ)'] = profileAName;
    filters['المعيار (ب)'] = profileBName;
    if (isCrossStream) filters['مقارنة عابرة للمسار الصوتي/الحرفي'] = true;

    exportedCount = comparison.splitBreakdown.length;
    totalAvailableCount = comparison.splitBreakdown.length;
    scopeLabel = `مقارنة معيارين (${profileAName} مقابل ${profileBName})`;

    summaryMetrics.push(
      { key: 'totalVerses', label: 'الآيات المحفوظة', value: comparison.totalVerses, type: 'integer', unit: 'آية' },
      { key: 'catA', label: 'فئات المعيار (أ)', value: comparison.configACategoriesCount, type: 'integer' },
      { key: 'catB', label: 'فئات المعيار (ب)', value: comparison.configBCategoriesCount, type: 'integer' },
      { key: 'delta', label: 'فارق التفريع (ب − أ)', value: comparison.deltaCategories, type: 'integer' }
    );

    seriesTables.push({
      id: 'level1_criteria_comparison',
      title: `جدول انقسام الفئات: ${profileAName} مقابل ${profileBName}`,
      columns: [
        { key: 'categoryA', label: 'فئة المعيار (أ)', type: 'text', align: 'center' },
        { key: 'countA', label: 'عدد الآيات (أ)', type: 'integer' },
        { key: 'pctA', label: 'النسبة من المصحف (أ)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'splitsCount', label: 'عدد التفريعات في (ب)', type: 'integer' },
        { key: 'splitsDetail', label: 'التوزيع التفصيلي الكامل في (ب)', type: 'text', align: 'start' },
      ],
      rows: comparison.splitBreakdown.map((row) => ({
        categoryA: row.categoryA,
        countA: row.countA,
        pctA: row.pctA,
        splitsCount: row.splitsInto.length,
        splitsDetail: row.splitsInto
          .map((sp) => `${sp.categoryB}: ${sp.count} (${sp.pctOfA}%)`)
          .join(' · '),
      })),
      totalAvailableRows: comparison.splitBreakdown.length,
    });
  } else if (activeSubTab === 'level1-similarity' && input.level1SimilarityData) {
    const { limit, topSimilar, matrixBundle } = input.level1SimilarityData;
    filters['عدد أقرب السور المعروضة'] = limit;
    exportedCount = topSimilar.length;
    totalAvailableCount = matrixBundle.surahNumbers.length - 1;
    scopeLabel = `أقرب ${limit} سور إلى ${formatSurahName(surahPhoneticAnalysis.surahName)} مع أعلى الأزواج في المصحف`;

    summaryMetrics.push(
      { key: 'surahCount', label: 'إجمالي السور بالمصفوفة', value: matrixBundle.surahNumbers.length, type: 'integer', unit: 'سورة' },
      { key: 'topLimit', label: 'أقرب السور المصدرة', value: topSimilar.length, type: 'integer', unit: 'سورة' }
    );

    seriesTables.push({
      id: 'top_similar_surahs',
      title: `السور الأقرب إلى ${formatSurahName(surahPhoneticAnalysis.surahName)} (جاكارد الموزون)`,
      columns: [
        { key: 'rank', label: 'الترتيب', type: 'integer', align: 'center' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
        { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
        { key: 'dominantKey', label: 'الفئة السائدة', type: 'text', align: 'center' },
        { key: 'similarity', label: 'التشابه', type: 'percent', percentScale: '0-100', precision: 1 },
        { key: 'sharedCategories', label: 'الفئات المشتركة', type: 'text', align: 'start' },
      ],
      rows: topSimilar.map((item, idx) => ({
        rank: idx + 1,
        surahNumber: item.surahNumber,
        surahName: formatSurahName(item.surahName),
        dominantKey: item.dominantKey,
        similarity: item.similarity,
        sharedCategories: item.sharedCategories
          .map((sc) => `${sc.key} (${sc.pctBase}% / ${sc.pctTarget}%)`)
          .join(' · '),
      })),
      totalAvailableRows: topSimilar.length,
    });

    // Highest global pairs (>= 50%)
    const pairs: ExportRow[] = [];
    const { matrix, surahNumbers, surahNames, dominantKeys } = matrixBundle;
    for (let i = 0; i < surahNumbers.length; i++) {
      for (let j = i + 1; j < surahNumbers.length; j++) {
        const sim = matrix[i][j];
        if (sim >= 50) {
          pairs.push({
            s1Num: surahNumbers[i],
            s1Name: formatSurahName(surahNames[i]),
            s2Num: surahNumbers[j],
            s2Name: formatSurahName(surahNames[j]),
            dom1: dominantKeys[i],
            dom2: dominantKeys[j],
            similarity: sim,
          });
        }
      }
    }
    pairs.sort((a, b) => Number(b.similarity) - Number(a.similarity) || Number(a.s1Num) - Number(b.s1Num));

    seriesTables.push({
      id: 'top_global_pairs',
      title: 'أعلى أزواج السور تشابهاً في المصحف (≥ 50%)',
      description: 'جميع أزواج السور التي بلغ تشابهها 50% فأكثر تحت المعيار النشط دون اقتطاع.',
      columns: [
        { key: 's1Num', label: 'رقم الأولى', type: 'integer', align: 'center' },
        { key: 's1Name', label: 'السورة الأولى', type: 'text', align: 'start' },
        { key: 'dom1', label: 'سائد الأولى', type: 'text', align: 'center' },
        { key: 's2Num', label: 'رقم الثانية', type: 'integer', align: 'center' },
        { key: 's2Name', label: 'السورة الثانية', type: 'text', align: 'start' },
        { key: 'dom2', label: 'سائد الثانية', type: 'text', align: 'center' },
        { key: 'similarity', label: 'التشابه', type: 'percent', percentScale: '0-100', precision: 1 },
      ],
      rows: pairs,
      totalAvailableRows: pairs.length,
    });
  }

  const metadata = createExportMetadata({
    labId: 'verse_endings_lab',
    labName: 'مختبر فواصل الآيات',
    reportTitle: `تقرير مختبر فواصل الآيات — ${VE_TAB_LABELS_AR[activeSubTab]}`,
    reportSubtitle:
      activeSubTab === 'ribbon' || activeSubTab === 'distribution' || activeSubTab === 'level1-similarity'
        ? `${formatSurahName(surahPhoneticAnalysis.surahName)} · ${levelLabel}`
        : levelLabel,
    mushaf,
    statisticalStandard: isRawiy
      ? {
          ...statisticalStandard,
          name: `${statisticalStandard.name} | المستوى 1: ${level1ProfileName} (${level1ConfigHash})`,
        }
      : {
          ...statisticalStandard,
          name: `${statisticalStandard.name} | المستوى 2: النهايات الصوتية الدقيقة الثابتة`,
        },
    settings: {
      'عدسة التحليل': levelLabel,
      'القسم النشط': VE_TAB_LABELS_AR[activeSubTab],
      'السورة المحددة': `${surahPhoneticAnalysis.surahNumber}. ${formatSurahName(surahPhoneticAnalysis.surahName)}`,
      ...(isRawiy
        ? {
            'معيار التجميع': groupingMeta.title,
            'المسار المنهجي': groupingMeta.streamLabel,
            'بصمة الإعداد': level1ConfigHash,
            'توحيد التاء المربوطة': level1Config.normalization.unifyTaaMarbutah,
            'توحيد الألف المقصورة': level1Config.normalization.unifyAlifMaqsurah,
            'دمج المد واللين': level1Config.normalization.collapseMaddAndLeen,
            'تجريد الضمائر المتصلة': level1Config.normalization.stripAttachedPronouns,
          }
        : {}),
    },
    filters,
    scope,
    scopeLabel,
    exportedCount,
    totalAvailableCount,
    notes: [
      'النص القرآني محفوظ حرفياً بالتشكيل دون تعديل، وجميع القيم العددية محفوظة كأرقام حقيقية.',
      'الآيات غير المصنّفة (إن وجدت) تُدرج في جدول مستقل ولا تُحذف بصمت.',
    ],
  });

  return {
    kind: 'analytics',
    metadata,
    summaryMetrics,
    seriesTables,
  };
}
