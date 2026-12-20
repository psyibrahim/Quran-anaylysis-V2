/**
 * phase8Adapters.ts
 * Pure, DOM-free ExportPayload builders for Phase 8 migrated labs:
 * 1. SimilarityClusters:
 *    - D3SimilarityHeatmap (114×114 full matrix in CSV/XLSX/JSON + readable summary in Print HTML)
 *    - SurahSimilarityExplorer (closest & most divergent surahs with 6-dimension breakdown)
 *    - SahabaClustersView (7 clusters + Al-Fatihah, 114-surah map, letter density, lexical & top words)
 * 2. LexicalRichnessLab (Zipf's law tiers, top words, and full 114-surah TTR atlas computed lazily)
 * 3. MushafDiffTable (two clear scopes: all 114 surahs vs differing surahs only, same statistical standard)
 */

import type { LetterStatsData, SurahData } from '../types';
import type { ClusterComputedStats } from '../data/sahabaClusters';
import type { ClusterLexicalAnalysisResult } from '../components/SahabaClusterWordsAnalysis';
import type { LexicalFilterOptions, LexicalNormalizationLevel } from '../utils/lexicalFilters';
import type {
  QuranGlobalLexicalStats,
  SurahLexicalAnalysis,
  ZipfTierPoint,
} from '../utils/lexicalMetrics';
import type { SimilarityCriterionId, SimilarityResult } from '../utils/similarityMetrics';
import { formatSurahName } from '../utils/arabic';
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
  ExportSectionTable,
  ExportStandardMeta,
} from './exportTypes';

// ============================================================================
// 1A. SimilarityClusters — 114×114 Matrix Adapter
// ============================================================================

export interface SimilarityMatrixPairRow {
  surahA: SurahData;
  surahB: SurahData;
  score: number; // 0..1
  percentage: number; // 0..100
}

export interface SimilarityMatrixExportInput {
  surahs: SurahData[];
  activeSurahs: SurahData[];
  activeIndices: number[];
  matrix: number[][];
  criterionId: SimilarityCriterionId;
  criterionLabel: string;
  criterionFormula: string;
  filterType: 'all' | 'Meccan' | 'Medinan';
  minThreshold: number; // 0..1
  activeView: 'matrix' | 'summary';
  pinnedPair?: { surahA: SurahData; surahB: SurahData; percentage: number } | null;
  categoryCount: number;
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  normalizeCell: (raw: number | undefined, criterion: SimilarityCriterionId) => { score: number; isValid: boolean };
}

export function buildSimilarityMatrixExportPayload(
  input: SimilarityMatrixExportInput
): AnalyticsExportPayload {
  const {
    surahs,
    activeSurahs,
    activeIndices,
    matrix,
    criterionId,
    criterionLabel,
    criterionFormula,
    filterType,
    minThreshold,
    activeView,
    pinnedPair,
    categoryCount,
    scope,
    mushaf,
    statisticalStandard,
    normalizeCell,
  } = input;

  const isFiltered = scope === 'filtered' && filterType !== 'all';
  const targetSurahs = isFiltered ? activeSurahs : surahs;
  const targetIndices = isFiltered ? activeIndices : surahs.map((s) => s.number - 1);
  const n = targetSurahs.length;

  // Gather all unique valid pairs (i < j) within targetSurahs
  const allPairs: SimilarityMatrixPairRow[] = [];
  let sumScores = 0;
  let validPairCount = 0;
  let aboveThresholdPairs = 0;
  const binCounts = new Array<number>(10).fill(0); // [0-10), [10-20), ..., [90-100]

  for (let a = 0; a < n; a++) {
    const rowIdx = targetIndices[a];
    const rowArr = matrix[rowIdx];
    for (let b = a + 1; b < n; b++) {
      const colIdx = targetIndices[b];
      const norm = normalizeCell(rowArr?.[colIdx], criterionId);
      if (!norm.isValid) continue;
      const pct = Number((norm.score * 100).toFixed(2));
      allPairs.push({
        surahA: targetSurahs[a],
        surahB: targetSurahs[b],
        score: norm.score,
        percentage: pct,
      });
      sumScores += norm.score;
      validPairCount++;
      if (norm.score >= minThreshold) aboveThresholdPairs++;
      const binIdx = Math.min(9, Math.max(0, Math.floor(pct / 10)));
      binCounts[binIdx]++;
    }
  }

  const sortedDesc = [...allPairs].sort((x, y) => y.score - x.score);
  const topPairs = sortedDesc.slice(0, 25);
  const bottomPairs = [...allPairs].sort((x, y) => x.score - y.score).slice(0, 25);

  const avgPct = validPairCount > 0 ? Number(((sumScores / validPairCount) * 100).toFixed(2)) : 0;
  const maxPair = topPairs[0] ?? null;
  const minPair = bottomPairs[0] ?? null;

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'surahCount', label: 'عدد السور في المصفوفة', value: n, type: 'integer', unit: 'سورة' },
    { key: 'cellCount', label: 'إجمالي الخلايا (N×N)', value: n * n, type: 'integer', unit: 'خلية' },
    { key: 'validPairs', label: 'الأزواج الصالحة المقارنة', value: validPairCount, type: 'integer', unit: 'زوج' },
    { key: 'avgSimilarityPct', label: 'متوسط التشابه الكلي', value: avgPct, type: 'percent', unit: '%' },
    {
      key: 'maxSimilarityPct',
      label: 'أعلى درجة تشابه',
      value: maxPair ? maxPair.percentage : null,
      type: 'percent',
      unit: '%',
      description: maxPair
        ? `${formatSurahName(maxPair.surahA.name)} ↔ ${formatSurahName(maxPair.surahB.name)}`
        : undefined,
    },
    {
      key: 'minSimilarityPct',
      label: 'أدنى درجة تشابه',
      value: minPair ? minPair.percentage : null,
      type: 'percent',
      unit: '%',
      description: minPair
        ? `${formatSurahName(minPair.surahA.name)} ↔ ${formatSurahName(minPair.surahB.name)}`
        : undefined,
    },
    {
      key: 'pairsAboveThreshold',
      label: 'الأزواج فوق عتبة التصفية',
      value: aboveThresholdPairs,
      type: 'integer',
      unit: 'زوج',
      description: `عتبة التصفية النشطة: ${(minThreshold * 100).toFixed(1)}%`,
    },
  ];

  const pairCols: ExportColumn[] = [
    { key: 'rank', label: 'الرتبة', type: 'integer', align: 'center' },
    { key: 'surahANum', label: 'رقم الأولى', type: 'integer', align: 'center' },
    { key: 'surahAName', label: 'السورة الأولى', type: 'text', align: 'start' },
    { key: 'surahBNum', label: 'رقم الثانية', type: 'integer', align: 'center' },
    { key: 'surahBName', label: 'السورة الثانية', type: 'text', align: 'start' },
    { key: 'revelationPair', label: 'العهد', type: 'text', align: 'center' },
    { key: 'similarityPct', label: 'درجة التشابه', type: 'percent', percentScale: '0-100', precision: 2 },
  ];

  const mapPairRows = (list: SimilarityMatrixPairRow[]): ExportRow[] =>
    list.map((p, idx) => ({
      rank: idx + 1,
      surahANum: p.surahA.number,
      surahAName: formatSurahName(p.surahA.name),
      surahBNum: p.surahB.number,
      surahBName: formatSurahName(p.surahB.name),
      revelationPair: `${p.surahA.isMeccan ? 'مكية' : 'مدنية'} ↔ ${p.surahB.isMeccan ? 'مكية' : 'مدنية'}`,
      similarityPct: p.percentage,
    }));

  const distributionRows: ExportRow[] = binCounts.map((count, i) => {
    const start = i * 10;
    const end = (i + 1) * 10;
    const sharePct = validPairCount > 0 ? Number(((count / validPairCount) * 100).toFixed(2)) : 0;
    return {
      rangeLabel: i === 9 ? `من ${start}% إلى ${end}%` : `من ${start}% إلى أقل من ${end}%`,
      pairCount: count,
      sharePct,
    };
  });

  // Complete N×N Matrix Table (NO truncation in CSV / XLSX / JSON; readable summary in Print HTML)
  const matrixColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
    { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
    { key: 'revelation', label: 'العهد', type: 'text', align: 'center' },
    ...targetSurahs.map((s) => ({
      key: `s${s.number}`,
      label: `${s.number}. ${formatSurahName(s.name)}`,
      type: 'percent' as const,
      percentScale: '0-100' as const,
      precision: 2,
    })),
  ];

  const matrixRows: ExportRow[] = targetSurahs.map((rowSurah, a) => {
    const rowIdx = targetIndices[a];
    const rowArr = matrix[rowIdx];
    const row: ExportRow = {
      surahNumber: rowSurah.number,
      surahName: formatSurahName(rowSurah.name),
      revelation: rowSurah.isMeccan ? 'مكية' : 'مدنية',
    };
    for (let b = 0; b < n; b++) {
      const colSurah = targetSurahs[b];
      const colIdx = targetIndices[b];
      if (rowIdx === colIdx) {
        row[`s${colSurah.number}`] = 100;
      } else {
        const norm = normalizeCell(rowArr?.[colIdx], criterionId);
        row[`s${colSurah.number}`] = norm.isValid ? Number((norm.score * 100).toFixed(2)) : null;
      }
    }
    return row;
  });

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'matrix_distribution',
      title: 'توزيع درجات التشابه عبر شرائح 10%',
      description: `ملخص إحصائي لتوزيع ${validPairCount.toLocaleString('en-US')} زوجًا صالحًا في مصفوفة (${n}×${n}).`,
      columns: [
        { key: 'rangeLabel', label: 'الشريحة المئوية', type: 'text', align: 'center' },
        { key: 'pairCount', label: 'عدد الأزواج', type: 'integer' },
        { key: 'sharePct', label: 'النسبة من الأزواج', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: distributionRows,
      totalAvailableRows: distributionRows.length,
    },
    {
      id: 'closest_pairs',
      title: 'أقرب 25 زوجًا من السور (الأعلى تشابهًا)',
      description: 'الأزواج الأكثر تقاربًا وفق المعيار النشط داخل النطاق المصدَّر.',
      columns: pairCols,
      rows: mapPairRows(topPairs),
      totalAvailableRows: validPairCount,
    },
    {
      id: 'divergent_pairs',
      title: 'أكثر 25 زوجًا تباينًا (الأدنى تشابهًا)',
      description: 'الأزواج الأكثر تباعدًا وفق المعيار النشط داخل النطاق المصدَّر.',
      columns: pairCols,
      rows: mapPairRows(bottomPairs),
      totalAvailableRows: validPairCount,
    },
    {
      id: 'similarity_matrix_full',
      title: `مصفوفة التشابه الكاملة (${n}×${n})`,
      description: `جميع قيم التشابه بين كل زوج من السور (${(n * n).toLocaleString('en-US')} تقاطعًا رقميًا بنسبة 0–100%).`,
      columns: matrixColumns,
      rows: matrixRows,
      totalAvailableRows: surahs.length,
      printMode: 'summary-only',
      printSummaryNotice: `تحتوي مصفوفة التشابه الكاملة على ${n} صفًا × ${n} عمودًا رقميًا (${(n * n).toLocaleString('en-US')} خلية)، ولذلك عُرضت في تقرير الطباعة كملخص إحصائي وتوزيع شرائح وأبرز 25 زوجًا متقاربًا و25 زوجًا متباينًا حفاظًا على قابلية القراءة. لتصدير المصفوفة الكاملة دون أي اختصار، استخدم CSV أو XLSX أو JSON.`,
    },
  ];

  const filterLabel =
    filterType === 'Meccan' ? 'السور المكية فقط' : filterType === 'Medinan' ? 'السور المدنية فقط' : 'جميع السور (مكي ومدني)';

  const settings: Record<string, string | number | boolean | null> = {
    'المعيار النشط': criterionLabel,
    'الأبعاد المصدّرة': `${n}×${n}`,
    'المنظور النشط': activeView === 'summary' ? 'ملخص الإحصاءات الكلية' : 'خريطة المصفوفة الحرارية',
    'عدد الفئات (لحساب الحروف)': categoryCount,
  };
  if (pinnedPair) {
    settings['التقاطع المثبّت'] = `${formatSurahName(pinnedPair.surahA.name)} ↔ ${formatSurahName(pinnedPair.surahB.name)} (${pinnedPair.percentage}%)`;
  }

  const metadata = createExportMetadata({
    labId: 'similarity_matrix',
    labName: 'مصفوفة تشابه السور (114×114)',
    subView: activeView,
    reportTitle: `تقرير مصفوفة تشابه السور (${n}×${n}) — ${criterionLabel}`,
    reportSubtitle: `${mushaf.name} · ${validPairCount.toLocaleString('en-US')} زوجًا صالحًا · المتوسط ${avgPct}%`,
    mushaf,
    statisticalStandard,
    settings,
    filters: {
      'تصفية العهد': filterLabel,
      'عتبة التشابه المطبّقة في العرض': `${(minThreshold * 100).toFixed(1)}%`,
    },
    scope,
    scopeLabel: isFiltered ? `${filterLabel} (${n}×${n})` : `كامل المصفوفة (${surahs.length}×${surahs.length})`,
    exportedCount: matrixRows.length,
    totalAvailableCount: surahs.length,
    notes: [
      'القيم داخل مصفوفة التشابه محفوظة كأرقام حقيقية بنسب مئوية (0–100) في CSV وXLSX وJSON دون أي اختصار.',
      'عند الطباعة فقط، يُستبدل الجدول الضخم بملخص إحصائي وتوزيع شرائح وأعلى وأدنى 25 زوجًا لضمان وضوح الصفحات.',
    ],
  });

  return {
    kind: 'analytics',
    metadata,
    summaryMetrics,
    equations: [
      {
        label: `معادلة المعيار النشط (${criterionLabel})`,
        expression: criterionFormula,
      },
    ],
    seriesTables,
  };
}

// ============================================================================
// 1B. SimilarityClusters — Closest & Most Divergent Surahs Adapter
// ============================================================================

export interface ClosestSurahBreakdownRow {
  lettersSim: number;
  phoneticsSim: number;
  endingsSim: number;
  diacriticsSim: number;
  cadenceSim: number;
  vocabSim: number;
  vocabValid: boolean;
  sharedWordsCount: number;
  topEnding: string;
  rawTtrTarget: number;
  guiraudTarget: number;
}

export interface ClosestSurahsExportInput {
  baseSurah: SurahData;
  criterionId: SimilarityCriterionId;
  criterionLabel: string;
  criterionFormula: string;
  filterRevelation: 'all' | 'meccan' | 'medinan';
  displayCount: 5 | 10;
  displayedResults: SimilarityResult[];
  allRankedResults: SimilarityResult[];
  divergentResults: SimilarityResult[];
  getBreakdown: (target: SurahData) => ClosestSurahBreakdownRow;
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
}

export function buildClosestSurahsExportPayload(
  input: ClosestSurahsExportInput
): AnalyticsExportPayload {
  const {
    baseSurah,
    criterionId,
    criterionLabel,
    criterionFormula,
    filterRevelation,
    displayCount,
    displayedResults,
    allRankedResults,
    divergentResults,
    getBreakdown,
    scope,
    mushaf,
    statisticalStandard,
  } = input;

  const isFiltered = scope === 'filtered';
  const rowsSource = isFiltered ? displayedResults : allRankedResults;
  const filterLabel =
    filterRevelation === 'meccan' ? 'مكية فقط' : filterRevelation === 'medinan' ? 'مدنية فقط' : 'الكل (مكية ومدنية)';

  const columns: ExportColumn[] = [
    { key: 'rank', label: 'الترتيب', type: 'integer', align: 'center' },
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
    { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
    { key: 'revelation', label: 'العهد', type: 'text', align: 'center' },
    { key: 'totalAyahs', label: 'الآيات', type: 'integer' },
    { key: 'totalWords', label: 'الكلمات', type: 'integer' },
    { key: 'similarityPct', label: `التشابه (${criterionLabel})`, type: 'percent', percentScale: '0-100', precision: 2 },
    { key: 'detailValue', label: 'تفصيل المعيار', type: 'text', align: 'start' },
    { key: 'lettersSim', label: 'الحروف (%)', type: 'percent', percentScale: '0-100', precision: 1 },
    { key: 'phoneticsSim', label: 'المخارج والصفات (%)', type: 'percent', percentScale: '0-100', precision: 1 },
    { key: 'endingsSim', label: 'الفواصل (%)', type: 'percent', percentScale: '0-100', precision: 1 },
    { key: 'diacriticsSim', label: 'التشكيل (%)', type: 'percent', percentScale: '0-100', precision: 1 },
    { key: 'cadenceSim', label: 'الإيقاع (%)', type: 'percent', percentScale: '0-100', precision: 1 },
    { key: 'vocabSim', label: 'الاشتراك اللفظي (%)', type: 'percent', percentScale: '0-100', precision: 1 },
    { key: 'sharedWordsCount', label: 'المفردات المشتركة', type: 'integer' },
    { key: 'topEnding', label: 'أبرز فاصلة مشتركة', type: 'text', align: 'center' },
  ];

  const mapRows = (list: SimilarityResult[]): ExportRow[] =>
    list.map((res, idx) => {
      const bd = getBreakdown(res.surah);
      return {
        rank: res.rank ?? idx + 1,
        surahNumber: res.surah.number,
        surahName: formatSurahName(res.surah.name),
        revelation: res.surah.isMeccan ? 'مكية' : 'مدنية',
        totalAyahs: res.surah.totalAyahs,
        totalWords: res.surah.totalWords,
        similarityPct: res.isValid === false ? null : Number(res.similarity.toFixed(2)),
        detailValue: res.detailValue ?? '',
        lettersSim: bd.lettersSim,
        phoneticsSim: bd.phoneticsSim,
        endingsSim: bd.endingsSim,
        diacriticsSim: bd.diacriticsSim,
        cadenceSim: bd.cadenceSim,
        vocabSim: bd.vocabValid ? bd.vocabSim : null,
        sharedWordsCount: bd.vocabValid ? bd.sharedWordsCount : null,
        topEnding: bd.topEnding ?? '',
      };
    });

  const validTop = allRankedResults.find((r) => r.isValid !== false);
  const validBottom = divergentResults.find((r) => r.isValid !== false);

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'baseSurahNumber', label: 'رقم السورة المرجعية', value: baseSurah.number, type: 'integer' },
    { key: 'baseAyahs', label: 'آيات السورة المرجعية', value: baseSurah.totalAyahs, type: 'integer', unit: 'آية' },
    { key: 'examinedSurahs', label: 'عدد السور المفحوصة', value: allRankedResults.length, type: 'integer', unit: 'سورة' },
    { key: 'topSimilarity', label: 'أعلى درجة تقارب', value: validTop ? Number(validTop.similarity.toFixed(2)) : null, type: 'percent', unit: '%', description: validTop ? formatSurahName(validTop.surah.name) : undefined },
    { key: 'minSimilarity', label: 'أدنى درجة تقارب', value: validBottom ? Number(validBottom.similarity.toFixed(2)) : null, type: 'percent', unit: '%', description: validBottom ? formatSurahName(validBottom.surah.name) : undefined },
  ];

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'closest_surahs',
      title: isFiltered
        ? `أقرب ${rowsSource.length} سور مع ${formatSurahName(baseSurah.name)}`
        : `ترتيب جميع السور المفحوصة (${rowsSource.length}) مع ${formatSurahName(baseSurah.name)}`,
      description: `مقارنة كاملة عبر معيار (${criterionLabel}) مع تفصيل الأبعاد الستة لكل سورة.`,
      columns,
      rows: mapRows(rowsSource),
      totalAvailableRows: allRankedResults.length,
    },
    {
      id: 'divergent_surahs',
      title: `أكثر ${divergentResults.length} سور تباينًا مع ${formatSurahName(baseSurah.name)}`,
      description: 'السور الأقل تشابهًا مع السورة المرجعية ضمن نفس المعيار والتصفية.',
      columns,
      rows: mapRows(divergentResults),
      totalAvailableRows: allRankedResults.length,
    },
  ];

  const metadata = createExportMetadata({
    labId: 'similarity_closest',
    labName: 'مستكشف أقرب السور وأكثرها تباينًا',
    subView: criterionId,
    reportTitle: `تقرير التقارب والتباين — ${formatSurahName(baseSurah.name)} (${criterionLabel})`,
    reportSubtitle: `${mushaf.name} · ${filterLabel} · السور المفحوصة: ${allRankedResults.length}`,
    mushaf,
    statisticalStandard,
    settings: {
      'السورة المرجعية': `${baseSurah.number}. ${formatSurahName(baseSurah.name)}`,
      'المعيار النشط': criterionLabel,
      'عدد النتائج الظاهرة في العرض': displayCount,
    },
    filters: {
      'تصفية العهد': filterLabel,
    },
    scope,
    scopeLabel: isFiltered ? `أقرب ${displayedResults.length} سور معروضة + أكثر ${divergentResults.length} تباينًا` : `جميع السور المفحوصة (${allRankedResults.length}) + أكثر ${divergentResults.length} تباينًا`,
    exportedCount: rowsSource.length,
    totalAvailableCount: allRankedResults.length,
    notes: [
      'تم فصل جدول السور الأقرب عن جدول السور الأكثر تباينًا في أوراق/جداول مستقلة.',
      'يتضمن التصدير تفصيل الأبعاد الستة (الحروف، المخارج، الفواصل، التشكيل، الإيقاع، الاشتراك اللفظي) لكل سورة.',
    ],
  });

  return {
    kind: 'analytics',
    metadata,
    summaryMetrics,
    equations: [{ label: criterionLabel, expression: criterionFormula }],
    seriesTables,
  };
}

// ============================================================================
// 1C. SimilarityClusters — Sahaba 7-Clusters + Lexical Analysis Adapter
// ============================================================================

export interface SahabaClustersExportInput {
  clustersStats: ClusterComputedStats[];
  fatihahSurah: SurahData;
  allSurahs: SurahData[];
  letterStats: LetterStatsData;
  lexicalResults: ClusterLexicalAnalysisResult[];
  lexicalOptions: LexicalFilterOptions;
  effectiveNormLevel: LexicalNormalizationLevel;
  activeView: string;
  focusedClusterId: number | null;
  useAnalyticalWords: boolean;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
  scope: ExportScope;
}

export function buildSahabaClustersExportPayload(
  input: SahabaClustersExportInput
): ComparisonExportPayload {
  const {
    clustersStats,
    fatihahSurah,
    letterStats,
    lexicalResults,
    lexicalOptions,
    effectiveNormLevel,
    activeView,
    focusedClusterId,
    useAnalyticalWords,
    mushaf,
    statisticalStandard,
    scope,
  } = input;

  const isFocused = scope === 'selected' && focusedClusterId !== null;
  const targetClusters = isFocused
    ? clustersStats.filter((c) => c.clusterDef.id === focusedClusterId)
    : clustersStats;

  const parties: ComparisonPartySummary[] = [
    ...targetClusters.map((c) => ({
      id: c.clusterDef.key,
      label: `${c.clusterDef.name} (${c.clusterDef.traditionalLabel})`,
      counts: {
        surahCount: c.totalSurahs,
        ayahCount: c.totalAyahs,
        words: c.totalWords,
        chars: c.totalChars,
      },
      details: {
        cohesionPct: `${c.intraClusterCohesion}%`,
        avgAyahWords: c.avgAyahWords,
      },
    })),
    ...(!isFocused && fatihahSurah
      ? [
          {
            id: 'al-fatihah',
            label: `${formatSurahName(fatihahSurah.name)} (مستقلة)`,
            counts: {
              surahCount: 1,
              ayahCount: fatihahSurah.totalAyahs,
              words: useAnalyticalWords ? (fatihahSurah.totalAnalyticalUnits ?? fatihahSurah.totalWords) : fatihahSurah.totalWords,
              chars: fatihahSurah.totalChars,
            },
          },
        ]
      : []),
  ];

  // 1. Clusters Summary Table (macro stats + 5D homogeneity + CLR profile)
  const summaryTable: ExportSectionTable = {
    id: 'clusters_summary',
    title: 'ملخص عناقيد السور السبعة (التحزيب والتجانس وCLR)',
    description: 'المؤشرات البنيوية الكلية ومقاييس التجانس متعدد الأبعاد (1-√JSD) وبصمة CLR لكل عنقود.',
    columns: [
      { key: 'clusterId', label: 'رقم العنقود', type: 'integer', align: 'center' },
      { key: 'clusterName', label: 'العنقود', type: 'text', align: 'start' },
      { key: 'traditionalLabel', label: 'التسمية المأثورة', type: 'text', align: 'center' },
      { key: 'totalSurahs', label: 'عدد السور', type: 'integer' },
      { key: 'meccanCount', label: 'مكية', type: 'integer' },
      { key: 'medinanCount', label: 'مدنية', type: 'integer' },
      { key: 'totalAyahs', label: 'الآيات', type: 'integer' },
      { key: 'totalWords', label: useAnalyticalWords ? 'الوحدات التحليلية' : 'الكلمات', type: 'integer' },
      { key: 'totalChars', label: 'الحروف', type: 'integer' },
      { key: 'avgAyahWords', label: 'متوسط الآية (كلمات)', type: 'number', precision: 2 },
      { key: 'wordsPct', label: 'نسبة الكلمات', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'cohesionPct', label: 'تجانس الحروف (1-√JSD)', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'cosineCohesionPct', label: 'كوزيني مرجعي', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'cadenceMean', label: 'تجانس الإيقاع (متوسط)', type: 'number', precision: 2 },
      { key: 'endingsMean', label: 'تجانس الفواصل (متوسط)', type: 'number', precision: 2 },
      { key: 'diacriticsMean', label: 'تجانس التشكيل (متوسط)', type: 'number', precision: 2 },
      { key: 'vocabMean', label: 'الاشتراك اللفظي (متوسط)', type: 'number', precision: 2 },
      { key: 'clrMedianDist', label: 'وسيط مسافة CLR', type: 'number', precision: 3 },
      { key: 'clrMaxDist', label: 'أقصى مسافة CLR', type: 'number', precision: 3 },
      { key: 'clrFurthestSurah', label: 'أبعد سورة (CLR)', type: 'text', align: 'start' },
      { key: 'clrOutliers', label: 'السور الشاذة (CLR)', type: 'integer' },
    ],
    rows: targetClusters.map((c) => ({
      clusterId: c.clusterDef.id,
      clusterName: c.clusterDef.name,
      traditionalLabel: c.clusterDef.traditionalLabel,
      totalSurahs: c.totalSurahs,
      meccanCount: c.meccanCount,
      medinanCount: c.medinanCount,
      totalAyahs: c.totalAyahs,
      totalWords: c.totalWords,
      totalChars: c.totalChars,
      avgAyahWords: c.avgAyahWords,
      wordsPct: c.percentageOfQuranWords,
      cohesionPct: c.intraClusterCohesion,
      cosineCohesionPct: c.lettersCosineCohesion,
      cadenceMean: Number(c.homogeneityDimensions.cadence_3d.mean.toFixed(2)),
      endingsMean: Number(c.homogeneityDimensions.verse_endings.mean.toFixed(2)),
      diacriticsMean: Number(c.homogeneityDimensions.diacritics.mean.toFixed(2)),
      vocabMean: Number(c.homogeneityDimensions.vocabulary.mean.toFixed(2)),
      clrMedianDist: Number(c.clrProfile.medianDistance.toFixed(3)),
      clrMaxDist: Number(c.clrProfile.maxDistance.toFixed(3)),
      clrFurthestSurah: c.clrProfile.furthestSurahName ? formatSurahName(c.clrProfile.furthestSurahName) : '',
      clrOutliers: c.clrProfile.outlierCount,
    })),
    totalAvailableRows: clustersStats.length,
  };

  // 2. All Surahs Mapped to Clusters (114 rows when scope === 'all')
  const surahMapRows: ExportRow[] = [];
  if (!isFocused && fatihahSurah) {
    const fWords = useAnalyticalWords ? (fatihahSurah.totalAnalyticalUnits ?? fatihahSurah.totalWords) : fatihahSurah.totalWords;
    surahMapRows.push({
      surahNumber: fatihahSurah.number,
      surahName: formatSurahName(fatihahSurah.name),
      revelation: fatihahSurah.isMeccan ? 'مكية' : 'مدنية',
      clusterId: 0,
      clusterName: 'الفاتحة (مستقلة)',
      traditionalLabel: 'فاتحة الكتاب',
      totalAyahs: fatihahSurah.totalAyahs,
      words: fWords,
      totalChars: fatihahSurah.totalChars,
      avgAyahWords: fatihahSurah.avgAyahLengthWords,
      ttr: useAnalyticalWords ? (fatihahSurah.analyticalVocabularyDiversity ?? fatihahSurah.vocabularyDiversity) : fatihahSurah.vocabularyDiversity,
    });
  }
  for (const c of targetClusters) {
    for (const s of c.surahs) {
      const sWords = useAnalyticalWords ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;
      surahMapRows.push({
        surahNumber: s.number,
        surahName: formatSurahName(s.name),
        revelation: s.isMeccan ? 'مكية' : 'مدنية',
        clusterId: c.clusterDef.id,
        clusterName: c.clusterDef.name,
        traditionalLabel: c.clusterDef.traditionalLabel,
        totalAyahs: s.totalAyahs,
        words: sWords,
        totalChars: s.totalChars,
        avgAyahWords: useAnalyticalWords && s.totalAyahs > 0 ? Number((sWords / s.totalAyahs).toFixed(2)) : s.avgAyahLengthWords,
        ttr: useAnalyticalWords ? (s.analyticalVocabularyDiversity ?? s.vocabularyDiversity) : s.vocabularyDiversity,
      });
    }
  }
  surahMapRows.sort((a, b) => Number(a.surahNumber) - Number(b.surahNumber));

  const diffsTable: ExportSectionTable = {
    id: 'clusters_surahs_map',
    title: 'خريطة توزيع السور على العناقيد',
    description: 'جميع السور داخل النطاق مع العنقود المنتمية إليه ومؤشراتها البنيوية الأساسية.',
    columns: [
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
      { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
      { key: 'revelation', label: 'العهد', type: 'text', align: 'center' },
      { key: 'clusterId', label: 'رقم العنقود', type: 'integer', align: 'center' },
      { key: 'clusterName', label: 'العنقود', type: 'text', align: 'start' },
      { key: 'traditionalLabel', label: 'التسمية المأثورة', type: 'text', align: 'center' },
      { key: 'totalAyahs', label: 'الآيات', type: 'integer' },
      { key: 'words', label: useAnalyticalWords ? 'الوحدات التحليلية' : 'الكلمات', type: 'integer' },
      { key: 'totalChars', label: 'الحروف', type: 'integer' },
      { key: 'avgAyahWords', label: 'متوسط الآية', type: 'number', precision: 2 },
      { key: 'ttr', label: 'TTR (%)', type: 'percent', percentScale: '0-100', precision: 2 },
    ],
    rows: surahMapRows,
    totalAvailableRows: 114,
  };

  // 3. Letter density matrix per cluster
  const letters = letterStats.letters;
  const letterDensityColumns: ExportColumn[] = [
    { key: 'clusterId', label: 'رقم العنقود', type: 'integer', align: 'center' },
    { key: 'clusterName', label: 'العنقود', type: 'text', align: 'start' },
    ...letters.map((l) => ({
      key: `l_${l}`,
      label: letterStats.letterNames[l] ? `${l} (${letterStats.letterNames[l]})` : l,
      type: 'percent' as const,
      percentScale: '0-100' as const,
      precision: 2,
    })),
  ];

  const letterDensityRows: ExportRow[] = targetClusters.map((c) => {
    const r: ExportRow = {
      clusterId: c.clusterDef.id,
      clusterName: c.clusterDef.name,
    };
    const domMap = new Map(c.dominantLetters.map((d) => [d.letter, d.percentage]));
    for (const l of letters) {
      let pct = domMap.get(l);
      if (pct === undefined) {
        // Compute directly from cluster surahs counts to ensure 0% / exact values for every active letter
        const sumCnt = c.surahs.reduce((acc, s) => acc + (s.letters.plainCounts[l] ?? 0), 0);
        pct = c.totalChars > 0 ? Number(((sumCnt / c.totalChars) * 100).toFixed(4)) : 0;
      }
      r[`l_${l}`] = pct;
    }
    return r;
  });

  const extraTables: ExportSectionTable[] = [
    {
      id: 'cluster_letter_density',
      title: 'كثافة الحروف والفئات عبر العناقيد (%)',
      description: 'النسبة المئوية لكل فئة حرفية نشطة من إجمالي حروف كل عنقود.',
      columns: letterDensityColumns,
      rows: letterDensityRows,
      totalAvailableRows: clustersStats.length,
    },
  ];

  // 4. Lexical analysis summary + top words per cluster
  const filteredLexical = isFocused
    ? lexicalResults.filter((r) => r.clusterDef.id === focusedClusterId)
    : lexicalResults;

  if (filteredLexical.length > 0) {
    extraTables.push({
      id: 'clusters_lexical_summary',
      title: 'ملخص التنوع المعجمي للعناقيد (HD-D / MTLD / Entropy / Hapax)',
      description: 'مؤشرات الغنى المعجمي للعناقيد وفق مستوى التوحيد وفلاتر الاستبعاد المعجمية النشطة.',
      columns: [
        { key: 'clusterId', label: 'رقم العنقود', type: 'integer', align: 'center' },
        { key: 'clusterName', label: 'العنقود', type: 'text', align: 'start' },
        { key: 'totalOriginalTokens', label: 'الرموز الأصلية', type: 'integer' },
        { key: 'totalFilteredTokens', label: 'الرموز المُصفّاة', type: 'integer' },
        { key: 'uniqueOriginalWords', label: 'المفردات الأصلية', type: 'integer' },
        { key: 'uniqueFilteredWords', label: 'المفردات المُصفّاة', type: 'integer' },
        { key: 'excludedTokensCount', label: 'الرموز المستبعدة', type: 'integer' },
        { key: 'activeTTR', label: 'TTR النشط (%)', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'hdd42', label: 'مؤشر HD-D (42)', type: 'number', precision: 2 },
        { key: 'mtldConcat', label: 'MTLD المتصل', type: 'number', precision: 2 },
        { key: 'mtldSurahWeighted', label: 'MTLD الموزون بالسور', type: 'number', precision: 2 },
        { key: 'entropyBits', label: 'الإنتروبيا (بت)', type: 'number', precision: 3 },
        { key: 'hapaxCount', label: 'الكلمات الوحيدة (Hapax)', type: 'integer' },
        { key: 'hapaxOverTypesPct', label: 'نسبة Hapax من المفردات', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: filteredLexical.map((lex) => ({
        clusterId: lex.clusterDef.id,
        clusterName: lex.clusterDef.name,
        totalOriginalTokens: lex.totalOriginalTokens,
        totalFilteredTokens: lex.totalFilteredTokens,
        uniqueOriginalWords: lex.uniqueOriginalWords,
        uniqueFilteredWords: lex.uniqueFilteredWords,
        excludedTokensCount: lex.excludedTokensCount,
        activeTTR: lex.activeTTR,
        hdd42: lex.hdd42,
        mtldConcat: lex.mtldConcat,
        mtldSurahWeighted: lex.mtldSurahWeighted,
        entropyBits: lex.entropyBits,
        hapaxCount: lex.hapaxCount,
        hapaxOverTypesPct: lex.hapaxOverTypesPct,
      })),
      totalAvailableRows: lexicalResults.length,
    });

    const topWordRows: ExportRow[] = [];
    for (const lex of filteredLexical) {
      lex.topWords.forEach((w, idx) => {
        topWordRows.push({
          clusterId: lex.clusterDef.id,
          clusterName: lex.clusterDef.name,
          rank: idx + 1,
          word: w.word,
          count: w.count,
          percentageInCluster: w.percentageInCluster,
          surahOccurrenceCount: w.surahOccurrenceCount,
          variants:
            w.mergedVariants && w.mergedVariants.length > 0
              ? w.mergedVariants.map((v) => `${v.variant} (${v.count})`).join(' · ')
              : '',
        });
      });
    }

    if (topWordRows.length > 0) {
      extraTables.push({
        id: 'clusters_top_words',
        title: `أبرز الألفاظ تكرارًا في كل عنقود (أعلى ${lexicalOptions.topWordsCount})`,
        description: 'الكلمات الأكثر شيوعًا لكل عنقود مع عدد السور الحاضنة والصيغ المدمجة.',
        columns: [
          { key: 'clusterId', label: 'رقم العنقود', type: 'integer', align: 'center' },
          { key: 'clusterName', label: 'العنقود', type: 'text', align: 'start' },
          { key: 'rank', label: 'الرتبة', type: 'integer', align: 'center' },
          { key: 'word', label: 'اللفظ', type: 'text', align: 'start' },
          { key: 'count', label: 'التكرار', type: 'integer' },
          { key: 'percentageInCluster', label: 'النسبة بالعنقود', type: 'percent', percentScale: '0-100', precision: 2 },
          { key: 'surahOccurrenceCount', label: 'عدد السور', type: 'integer' },
          { key: 'variants', label: 'الصيغ المدمجة', type: 'text', align: 'start' },
        ],
        rows: topWordRows,
        totalAvailableRows: topWordRows.length,
      });
    }
  }

  if (lexicalOptions.customExcludedWords.length > 0) {
    extraTables.push({
      id: 'excluded_words',
      title: 'الكلمات المستبعدة يدويًا من تحليل العناقيد',
      columns: [
        { key: 'index', label: 'م', type: 'integer', align: 'center' },
        { key: 'word', label: 'الكلمة المستبعدة', type: 'text', align: 'start' },
      ],
      rows: lexicalOptions.customExcludedWords.map((w, i) => ({ index: i + 1, word: w })),
      totalAvailableRows: lexicalOptions.customExcludedWords.length,
    });
  }

  const metadata = createExportMetadata({
    labId: 'sahaba_clusters',
    labName: 'عناقيد السور السبعة (تحزيب الصحابة)',
    subView: activeView,
    reportTitle: isFocused && targetClusters[0]
      ? `تقرير ${targetClusters[0].clusterDef.name} (${targetClusters[0].clusterDef.traditionalLabel})`
      : 'تقرير عناقيد السور السبعة والفاتحة المستقلة',
    reportSubtitle: `${mushaf.name} · ${surahMapRows.length} سورة · ${letters.length} فئة حرفية`,
    mushaf,
    statisticalStandard,
    settings: {
      'التبويب النشط': activeView,
      'التقطيع اللفظي': useAnalyticalWords ? 'وحدات تحليلية' : 'كلمات المصحف',
      'مستوى التوحيد المعجمي': effectiveNormLevel,
      'عدد الكلمات العليا لكل عنقود': lexicalOptions.topWordsCount,
    },
    filters: {
      'استبعاد حروف الجر': lexicalOptions.excludePrepositions,
      'استبعاد حروف العطف': lexicalOptions.excludeConjunctions,
      'استبعاد أدوات التوكيد والشرط والنفي': lexicalOptions.excludeParticles,
      'استبعاد الضمائر وأسماء الإشارة والموصول': lexicalOptions.excludePronounsAndNouns,
      ...(isFocused && targetClusters[0] ? { 'العنقود المحدد': targetClusters[0].clusterDef.name } : {}),
      ...(lexicalOptions.customExcludedWords.length > 0
        ? { 'عدد الاستبعادات اليدوية': lexicalOptions.customExcludedWords.length }
        : {}),
    },
    scope,
    scopeLabel: isFocused && targetClusters[0]
      ? `${targetClusters[0].clusterDef.name} فقط (${surahMapRows.length} سورة)`
      : `كامل العناقيد السبعة والفاتحة (${surahMapRows.length} سورة)`,
    exportedCount: surahMapRows.length,
    totalAvailableCount: 114,
    notes: [
      'فُصل ملخص العناقيد، وخريطة الـ 114 سورة، وكثافة الحروف، والتحليل المعجمي (HD-D/MTLD)، والكلمات العليا، والاستبعادات في جداول وأوراق مستقلة.',
    ],
  });

  return {
    kind: 'comparison',
    metadata,
    comparisonCriterion: 'التصنيف العنقودي السباعي المأثور (فَمِي بِشَوْقٍ) مع استقلال الفاتحة وإلحاق سورة ق بالعنقود السادس',
    parties,
    summaryTable,
    diffsTable,
    extraTables,
  };
}

// ============================================================================
// 2. LexicalRichnessLab Adapter (Zipf + TTR Atlas + Top Words)
// ============================================================================

export interface LexicalRichnessExportInput {
  analysis: SurahLexicalAnalysis;
  globalLexicon: QuranGlobalLexicalStats;
  distinctTiers: ZipfTierPoint[];
  displayedZipfTiers: ZipfTierPoint[];
  filteredAtlasRankings: QuranGlobalLexicalStats['surahRankings'];
  activeTab: 'zipf' | 'ttr-atlas' | 'top-words';
  excludeStopwords: boolean;
  effectiveUnifyLemmas: boolean;
  effectiveNormLevel: string;
  tokenizationLabel: string;
  zipfScaleMode: 'log-log' | 'linear' | 'log-coords';
  zipfDisplayRange: 'all' | '50' | '100' | '250';
  atlasSearch: string;
  scope: ExportScope;
  mushaf: ExportMushafMeta;
  statisticalStandard: ExportStandardMeta;
}

const LEXICAL_TAB_LABELS_AR: Record<string, string> = {
  zipf: 'منحنى قانون زيف والمؤشرات',
  'ttr-atlas': 'أطلس التنوع المعجمي (TTR) للسور الـ 114',
  'top-words': 'أعلى المفردات تواتراً',
};

export function buildLexicalRichnessExportPayload(
  input: LexicalRichnessExportInput
): AnalyticsExportPayload {
  const {
    analysis,
    globalLexicon,
    distinctTiers,
    displayedZipfTiers,
    filteredAtlasRankings,
    activeTab,
    excludeStopwords,
    effectiveUnifyLemmas,
    effectiveNormLevel,
    tokenizationLabel,
    zipfScaleMode,
    zipfDisplayRange,
    atlasSearch,
    scope,
    mushaf,
    statisticalStandard,
  } = input;

  const isFiltered = scope === 'filtered';
  const zipfRowsSource =
    isFiltered && activeTab === 'zipf' && zipfDisplayRange !== 'all'
      ? displayedZipfTiers
      : distinctTiers;
  const atlasRowsSource =
    isFiltered && activeTab === 'ttr-atlas' && atlasSearch.trim().length > 0
      ? filteredAtlasRankings
      : globalLexicon.surahRankings;

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'surahNumber', label: 'رقم السورة', value: analysis.surahNumber, type: 'integer' },
    { key: 'totalTokens', label: 'إجمالي الرموز (N)', value: analysis.totalTokens, type: 'integer', unit: 'كلمة' },
    { key: 'uniqueTypes', label: 'المفردات الفريدة (V)', value: analysis.uniqueTypes, type: 'integer', unit: 'مفردة' },
    { key: 'ttr', label: 'مؤشر التنوع المعجمي (TTR)', value: analysis.ttr, type: 'percent', unit: '%' },
    { key: 'guiraudIndex', label: 'مؤشر غيرو (V / √N)', value: analysis.guiraudIndex, type: 'number' },
    { key: 'shannonEntropy', label: 'إنتروبيا شانون (H)', value: analysis.shannonEntropy, type: 'number', unit: 'بت' },
    { key: 'normalizedEntropy', label: 'الإنتروبيا المعيارية', value: analysis.normalizedEntropy, type: 'number' },
    { key: 'hapaxCount', label: 'الكلمات الوحيدة (Hapax)', value: analysis.hapaxCount, type: 'integer' },
    { key: 'hapaxPercentage', label: 'نسبة الكلمات الوحيدة', value: analysis.hapaxPercentage, type: 'percent', unit: '%' },
    { key: 'zipfSlope', label: 'ميل الانحدار (OLS β)', value: analysis.zipfSlope, type: 'number' },
    { key: 'zipfIntercept', label: 'تقاطع الانحدار (α)', value: analysis.zipfIntercept ?? null, type: 'number' },
    { key: 'powerLawExponent', label: 'أس قانون القوة (s = -β)', value: analysis.powerLawExponent ?? null, type: 'number' },
    { key: 'zipfR2', label: 'معامل التحديد (R²)', value: analysis.zipfR2, type: 'number' },
    { key: 'stopwordsExcludedCount', label: 'الكلمات الوظيفية المستبعدة', value: analysis.stopwordsExcludedCount ?? 0, type: 'integer' },
    { key: 'globalTokens', label: 'إجمالي كلمات المصحف (الأطلس)', value: globalLexicon.totalTokens, type: 'integer', unit: 'كلمة' },
    { key: 'globalUniqueTypes', label: 'المفردات الفريدة بالمصحف', value: globalLexicon.uniqueTypes, type: 'integer' },
    { key: 'globalTtr', label: 'مؤشر TTR للمصحف كاملًا', value: globalLexicon.ttr, type: 'percent', unit: '%' },
    { key: 'globalEntropy', label: 'الإنتروبيا الكلية للمصحف', value: globalLexicon.globalEntropy, type: 'number', unit: 'بت' },
  ];

  const zipfTable: ExportSectionTable = {
    id: 'zipf_tiers',
    title: `منحنى قانون زيف — ${formatSurahName(analysis.surahName)}`,
    description: 'مستويات التكرار المتميزة (Rank Tiers) مع القيم اللوغاريتمية والنظرية ومنحنى الانحدار الخطي OLS.',
    columns: [
      { key: 'rank', label: 'الرتبة المتوسطة', type: 'number', precision: 2, align: 'center' },
      { key: 'rankPositionStart', label: 'من رتبة', type: 'integer', align: 'center' },
      { key: 'rankPositionEnd', label: 'إلى رتبة', type: 'integer', align: 'center' },
      { key: 'word', label: 'اللفظ الممثّل', type: 'text', align: 'start' },
      { key: 'tiedCount', label: 'عدد الألفاظ المتعادلة', type: 'integer' },
      { key: 'count', label: 'التكرار (f)', type: 'integer' },
      { key: 'logRank', label: 'log₁₀(r)', type: 'number', precision: 4 },
      { key: 'logCount', label: 'log₁₀(f)', type: 'number', precision: 4 },
      { key: 'theoreticalZipf', label: 'زيف النظري (f₁/r)', type: 'number', precision: 3 },
      { key: 'olsZipf', label: 'منحنى OLS', type: 'number', precision: 3 },
      { key: 'tiedWords', label: 'الألفاظ المتعادلة', type: 'text', align: 'start' },
    ],
    rows: zipfRowsSource.map((t) => ({
      rank: t.rank,
      rankPositionStart: t.rankPositionStart,
      rankPositionEnd: t.rankPositionEnd,
      word: t.word,
      tiedCount: t.tiedCount,
      count: t.count,
      logRank: t.logRank,
      logCount: t.logCount,
      theoreticalZipf: t.theoreticalZipf,
      olsZipf: t.olsZipf ?? null,
      tiedWords: (t.tiedWords || []).join(' · '),
    })),
    totalAvailableRows: distinctTiers.length,
  };

  const topWordsTable: ExportSectionTable = {
    id: 'top_words',
    title: `أعلى المفردات تواترًا في ${formatSurahName(analysis.surahName)}`,
    description: 'قائمة المفردات الأكثر تكرارًا في السورة النشطة مع الصيغ اللفظية المدمجة.',
    columns: [
      { key: 'rank', label: 'الرتبة', type: 'integer', align: 'center' },
      { key: 'word', label: 'المفردة', type: 'text', align: 'start' },
      { key: 'count', label: 'التكرار', type: 'integer' },
      { key: 'percentage', label: 'النسبة من السورة', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'variants', label: 'الصيغ المدمجة', type: 'text', align: 'start' },
    ],
    rows: analysis.topWords.map((w) => ({
      rank: w.rank,
      word: w.word,
      count: w.count,
      percentage: w.percentage,
      variants:
        w.variants && w.variants.length > 0
          ? w.variants.map((v) => `${v.variant} (${v.count})`).join(' · ')
          : '',
    })),
    totalAvailableRows: analysis.topWords.length,
  };

  const ttrAtlasTable: ExportSectionTable = {
    id: 'ttr_atlas',
    title: 'أطلس التنوع المعجمي (TTR) للسور الـ 114',
    description: 'ترتيب ومؤشرات التنوع المعجمي وإنتروبيا شانون وغيرو لجميع سور المصحف وفق الإعدادات النشطة.',
    columns: [
      { key: 'rank', label: 'الترتيب', type: 'integer', align: 'center' },
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer', align: 'center' },
      { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
      { key: 'totalTokens', label: 'إجمالي الرموز (N)', type: 'integer' },
      { key: 'uniqueTypes', label: 'المفردات الفريدة (V)', type: 'integer' },
      { key: 'ttr', label: 'TTR (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'guiraudIndex', label: 'مؤشر غيرو', type: 'number', precision: 2 },
      { key: 'entropy', label: 'الإنتروبيا (بت)', type: 'number', precision: 3 },
    ],
    rows: atlasRowsSource.map((r, idx) => ({
      rank: idx + 1,
      surahNumber: r.surahNumber,
      surahName: formatSurahName(r.surahName),
      totalTokens: r.totalTokens,
      uniqueTypes: r.uniqueTypes,
      ttr: r.ttr,
      guiraudIndex: r.guiraudIndex,
      entropy: r.entropy,
    })),
    totalAvailableRows: globalLexicon.surahRankings.length,
  };

  const globalTopWordsTable: ExportSectionTable = {
    id: 'global_top_words',
    title: 'أعلى المفردات تواترًا في كامل المصحف',
    description: 'الألفاظ الأكثر تكرارًا عبر كامل المصحف وفق إعدادات التطبيع والاستبعاد النشطة.',
    columns: [
      { key: 'rank', label: 'الرتبة', type: 'integer', align: 'center' },
      { key: 'word', label: 'المفردة', type: 'text', align: 'start' },
      { key: 'count', label: 'التكرار الكلي', type: 'integer' },
      { key: 'percentage', label: 'النسبة من المصحف', type: 'percent', percentScale: '0-100', precision: 3 },
      { key: 'variants', label: 'الصيغ المدمجة', type: 'text', align: 'start' },
    ],
    rows: globalLexicon.topWords.map((w) => ({
      rank: w.rank,
      word: w.word,
      count: w.count,
      percentage: w.percentage,
      variants:
        w.variants && w.variants.length > 0
          ? w.variants.map((v) => `${v.variant} (${v.count})`).join(' · ')
          : '',
    })),
    totalAvailableRows: globalLexicon.topWords.length,
  };

  // Order tables so the active tab's primary table appears first
  const seriesTables: ExportSectionTable[] =
    activeTab === 'ttr-atlas'
      ? [ttrAtlasTable, globalTopWordsTable, zipfTable, topWordsTable]
      : activeTab === 'top-words'
        ? [topWordsTable, zipfTable, ttrAtlasTable, globalTopWordsTable]
        : [zipfTable, topWordsTable, ttrAtlasTable, globalTopWordsTable];

  const equations: Array<{ label: string; expression: string; description?: string }> = [
    {
      label: 'قانون زيف النظري',
      expression: 'f(r) = f₁ / r',
    },
  ];
  if (analysis.zipfSlope !== null && analysis.zipfIntercept !== undefined && analysis.zipfIntercept !== null) {
    equations.push({
      label: 'خط الانحدار اللوغاريتمي (OLS)',
      expression: `log₁₀(f) = ${analysis.zipfIntercept.toFixed(4)} + (${analysis.zipfSlope.toFixed(4)}) · log₁₀(r)`,
      description: analysis.zipfR2 !== null ? `R² = ${analysis.zipfR2.toFixed(4)}` : undefined,
    });
  }

  const exportedCount =
    activeTab === 'ttr-atlas'
      ? atlasRowsSource.length
      : activeTab === 'top-words'
        ? analysis.topWords.length
        : zipfRowsSource.length;
  const totalAvailableCount =
    activeTab === 'ttr-atlas'
      ? globalLexicon.surahRankings.length
      : activeTab === 'top-words'
        ? analysis.topWords.length
        : distinctTiers.length;

  const metadata = createExportMetadata({
    labId: 'lexical_richness_lab',
    labName: 'مختبر زيف والتنوع المعجمي',
    subView: activeTab,
    reportTitle: `تقرير زيف والتنوع المعجمي — ${formatSurahName(analysis.surahName)}`,
    reportSubtitle: `${mushaf.name} · ${LEXICAL_TAB_LABELS_AR[activeTab]} · أطلس TTR (${globalLexicon.surahRankings.length} سورة)`,
    mushaf,
    statisticalStandard,
    settings: {
      'التبويب النشط': LEXICAL_TAB_LABELS_AR[activeTab],
      'السورة المختارة': `${analysis.surahNumber}. ${formatSurahName(analysis.surahName)}`,
      'استراتيجية تجزئة الكلمات': tokenizationLabel,
      'مستوى التوحيد المعجمي': effectiveNormLevel,
      'مقياس منحنى زيف': zipfScaleMode,
      'نطاق عرض منحنى زيف': zipfDisplayRange === 'all' ? 'كامل المستويات' : `أول ${zipfDisplayRange} رتبة`,
    },
    filters: {
      'استبعاد الكلمات الوظيفية وحروف المعاني': excludeStopwords,
      'توحيد الأصول المعجمية (L5)': effectiveUnifyLemmas,
      ...(atlasSearch.trim() ? { 'بحث أطلس TTR': atlasSearch.trim() } : {}),
    },
    scope,
    scopeLabel: isFiltered
      ? `النطاق المطابق لتصفية العرض النشط (${LEXICAL_TAB_LABELS_AR[activeTab]})`
      : 'كامل بيانات زيف والألفاظ العليا وأطلس TTR للسور الـ 114',
    exportedCount,
    totalAvailableCount,
    notes: [
      'يُحسب أطلس TTR للسور الـ 114 تلقائيًا عند التصدير حتى عند وجود الباحث في تبويب آخر لضمان عدم صدور ملف ناقص أو فارغ.',
    ],
  });

  return {
    kind: 'analytics',
    metadata,
    summaryMetrics,
    equations,
    seriesTables,
  };
}

// ============================================================================
// 3. MushafDiffTable Adapter (All 114 Surahs vs Differing Surahs Only)
// ============================================================================

export interface MushafDiffTableRowItem {
  number: number;
  name: string;
  englishName: string;
  isMeccan: boolean;
  revelationType: string;
  kufi: {
    ayahs: number;
    words: number;
    chars: number;
    diversity: number;
  };
  madani: {
    ayahs: number;
    words: number;
    chars: number;
    diversity: number;
  };
  diff: {
    ayahs: number;
    words: number;
    chars: number;
    isDifferent: boolean;
  };
}

export interface MushafDiffTableExportInput {
  allSurahsComparison: MushafDiffTableRowItem[];
  differingSurahs: MushafDiffTableRowItem[];
  filteredDifferingSurahs: MushafDiffTableRowItem[];
  searchQuery: string;
  scope: ExportScope;
  statisticalStandard: ExportStandardMeta;
}

export function buildMushafDiffTableExportPayload(
  input: MushafDiffTableExportInput
): ComparisonExportPayload {
  const {
    allSurahsComparison,
    differingSurahs,
    filteredDifferingSurahs,
    searchQuery,
    scope,
    statisticalStandard,
  } = input;

  const targetRows =
    scope === 'all'
      ? allSurahsComparison
      : scope === 'filtered' && searchQuery.trim().length > 0
        ? filteredDifferingSurahs
        : differingSurahs;

  const kufiAyahsAll = allSurahsComparison.reduce((s, r) => s + r.kufi.ayahs, 0);
  const madaniAyahsAll = allSurahsComparison.reduce((s, r) => s + r.madani.ayahs, 0);
  const kufiWordsAll = allSurahsComparison.reduce((s, r) => s + r.kufi.words, 0);
  const madaniWordsAll = allSurahsComparison.reduce((s, r) => s + r.madani.words, 0);
  const kufiCharsAll = allSurahsComparison.reduce((s, r) => s + r.kufi.chars, 0);
  const madaniCharsAll = allSurahsComparison.reduce((s, r) => s + r.madani.chars, 0);

  const parties: ComparisonPartySummary[] = [
    {
      id: 'kufi',
      label: 'المصحف الكوفي (رواية حفص)',
      counts: {
        surahCount: allSurahsComparison.length,
        ayahCount: kufiAyahsAll,
        words: kufiWordsAll,
        chars: kufiCharsAll,
      },
    },
    {
      id: 'madani',
      label: 'المصحف المدني (رواية ورش)',
      counts: {
        surahCount: allSurahsComparison.length,
        ayahCount: madaniAyahsAll,
        words: madaniWordsAll,
        chars: madaniCharsAll,
      },
    },
  ];

  const summaryTable: ExportSectionTable = {
    id: 'mushaf_macro_diff',
    title: 'ملخص مقارنة المصحفين الكوفي والمدني (المؤشرات الكلية)',
    description: 'مقارنة المجاميع الكلية عبر السور الـ 114 بتطبيق المعيار الإحصائي النشط نفسه على المصحفين.',
    columns: [
      { key: 'metric', label: 'المؤشر', type: 'text', align: 'start' },
      { key: 'kufiValue', label: 'الكوفي (حفص)', type: 'number', precision: 0 },
      { key: 'madaniValue', label: 'المدني (ورش)', type: 'number', precision: 0 },
      { key: 'diffValue', label: 'الفارق (المدني − الكوفي)', type: 'number', precision: 0 },
      { key: 'unit', label: 'الوحدة', type: 'text', align: 'center' },
    ],
    rows: [
      {
        metric: 'إجمالي السور المقارنة',
        kufiValue: allSurahsComparison.length,
        madaniValue: allSurahsComparison.length,
        diffValue: 0,
        unit: 'سورة',
      },
      {
        metric: 'عدد السور المختلفة في عدد الآيات',
        kufiValue: differingSurahs.length,
        madaniValue: differingSurahs.length,
        diffValue: 0,
        unit: 'سورة',
      },
      {
        metric: 'عدد السور المتطابقة في عدد الآيات',
        kufiValue: allSurahsComparison.length - differingSurahs.length,
        madaniValue: allSurahsComparison.length - differingSurahs.length,
        diffValue: 0,
        unit: 'سورة',
      },
      {
        metric: 'إجمالي الآيات',
        kufiValue: kufiAyahsAll,
        madaniValue: madaniAyahsAll,
        diffValue: madaniAyahsAll - kufiAyahsAll,
        unit: 'آية',
      },
      {
        metric: 'إجمالي الكلمات',
        kufiValue: kufiWordsAll,
        madaniValue: madaniWordsAll,
        diffValue: madaniWordsAll - kufiWordsAll,
        unit: 'كلمة',
      },
      {
        metric: 'إجمالي الحروف',
        kufiValue: kufiCharsAll,
        madaniValue: madaniCharsAll,
        diffValue: madaniCharsAll - kufiCharsAll,
        unit: 'حرف',
      },
    ],
    totalAvailableRows: 6,
  };

  const diffsTable: ExportSectionTable = {
    id: 'mushaf_surah_comparison',
    title:
      scope === 'all'
        ? `مقارنة جميع السور الـ ${allSurahsComparison.length} (الكوفي مقابل المدني)`
        : scope === 'filtered' && searchQuery.trim()
          ? `السور المختلفة المطابقة للبحث «${searchQuery.trim()}»`
          : `السور المختلفة في عدد الآيات فقط (${differingSurahs.length} سورة)`,
    description: 'تفصيل الآيات والكلمات والحروف والتنوع المعجمي لكل سورة مع الفارق الموقّع (المدني − الكوفي).',
    columns: [
      { key: 'number', label: 'رقم السورة', type: 'integer', align: 'center' },
      { key: 'name', label: 'اسم السورة', type: 'text', align: 'start' },
      { key: 'englishName', label: 'الاسم الإنجليزي', type: 'text', align: 'start' },
      { key: 'revelation', label: 'العهد', type: 'text', align: 'center' },
      { key: 'isDifferent', label: 'اختلاف في الآيات', type: 'boolean', align: 'center' },
      { key: 'kufiAyahs', label: 'آيات الكوفي', type: 'integer' },
      { key: 'madaniAyahs', label: 'آيات المدني', type: 'integer' },
      { key: 'diffAyahs', label: 'فارق الآيات', type: 'integer' },
      { key: 'kufiWords', label: 'كلمات الكوفي', type: 'integer' },
      { key: 'madaniWords', label: 'كلمات المدني', type: 'integer' },
      { key: 'diffWords', label: 'فارق الكلمات', type: 'integer' },
      { key: 'kufiChars', label: 'حروف الكوفي', type: 'integer' },
      { key: 'madaniChars', label: 'حروف المدني', type: 'integer' },
      { key: 'diffChars', label: 'فارق الحروف', type: 'integer' },
      { key: 'kufiTtr', label: 'TTR الكوفي (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      { key: 'madaniTtr', label: 'TTR المدني (%)', type: 'percent', percentScale: '0-100', precision: 2 },
    ],
    rows: targetRows.map((item) => ({
      number: item.number,
      name: formatSurahName(item.name),
      englishName: item.englishName,
      revelation: item.isMeccan ? 'مكية' : 'مدنية',
      isDifferent: item.diff.isDifferent,
      kufiAyahs: item.kufi.ayahs,
      madaniAyahs: item.madani.ayahs,
      diffAyahs: item.diff.ayahs,
      kufiWords: item.kufi.words,
      madaniWords: item.madani.words,
      diffWords: item.diff.words,
      kufiChars: item.kufi.chars,
      madaniChars: item.madani.chars,
      diffChars: item.diff.chars,
      kufiTtr: item.kufi.diversity,
      madaniTtr: item.madani.diversity,
    })),
    totalAvailableRows: allSurahsComparison.length,
  };

  const scopeLabel =
    scope === 'all'
      ? `جميع السور (${allSurahsComparison.length} سورة)`
      : scope === 'filtered' && searchQuery.trim()
        ? `السور المختلفة المطابقة للبحث «${searchQuery.trim()}» (${targetRows.length} سورة)`
        : `السور المختلفة في عدد الآيات فقط (${differingSurahs.length} سورة)`;

  const metadata = createExportMetadata({
    labId: 'mushaf_diff_table',
    labName: 'جدول فوارق المصاحف (الكوفي والمدني)',
    reportTitle: `تقرير جدول فوارق المصاحف — ${scopeLabel}`,
    reportSubtitle: `الكوفي (${kufiAyahsAll.toLocaleString('en-US')} آية) مقابل المدني (${madaniAyahsAll.toLocaleString('en-US')} آية) · ${differingSurahs.length} سورة مختلفة`,
    mushaf: {
      id: 'kufi_vs_madani',
      name: 'مقارنة الكوفي (حفص) والمدني (ورش)',
      riwayah: 'المعيار الإحصائي نفسه مطبّق على المصحفين',
    },
    statisticalStandard,
    settings: {
      'المصحف الأول': 'الكوفي (رواية حفص عن عاصم)',
      'المصحف الثاني': 'المدني (رواية ورش عن نافع)',
      'نطاق السور المصدَّرة': scopeLabel,
    },
    filters: {
      'تضمين السور المتطابقة في عدد الآيات': scope === 'all',
      ...(scope === 'filtered' && searchQuery.trim() ? { 'نص البحث': searchQuery.trim() } : {}),
    },
    scope,
    scopeLabel,
    exportedCount: targetRows.length,
    totalAvailableCount: allSurahsComparison.length,
    notes: [
      'طُبّق المعيار الإحصائي النشط نفسه على بيانات الكوفي والمدني قبل حساب الفروق.',
      'فُصل جدول المؤشرات الكلية عن جدول تفاصيل السور للحفاظ على سلامة البنية والفرز.',
    ],
  });

  return {
    kind: 'comparison',
    metadata,
    comparisonCriterion: 'مقارنة عدد الآيات والكلمات والحروف ومؤشر التنوع المعجمي لكل سورة بين المصحف الكوفي (حفص) والمدني (ورش)',
    parties,
    summaryTable,
    diffsTable,
  };
}
