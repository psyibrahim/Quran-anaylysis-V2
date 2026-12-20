import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type {
  LetterStatsData,
  MacroStatsData,
  QuranSurahCorpus,
  SurahData,
} from '../src/types';
import { BASELINE_STANDARD_PROFILE, getTerminalCategories } from '../src/utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../src/utils/statisticalStandardsIntegration';
import {
  calculateCadenceSimilarity,
  calculateDiacriticsSimilarity,
  calculateLettersSimilarity,
  calculatePhoneticSimilarity,
  calculateVerseEndingsSimilarity,
  calculateVocabularySimilarity,
  getClosestSurahsByCriterion,
  normalizeSimilarityValue,
} from '../src/utils/similarityMetrics';
import { SAHABA_CLUSTERS, computeClusterStats } from '../src/data/sahabaClusters';
import {
  buildSurahsTokenizationMap,
  computeSahabaClustersAnalysis,
  resolveEffectiveLexicalOptions,
} from '../src/components/SahabaClusterWordsAnalysis';
import { DEFAULT_LEXICAL_OPTIONS } from '../src/utils/lexicalFilters';
import {
  analyzeSurahLexiconAdvanced,
  computeGlobalQuranLexicon,
  resolveLexicalProfile,
  type ZipfTierPoint,
} from '../src/utils/lexicalMetrics';
import {
  UTF8_BOM,
  buildClosestSurahsExportPayload,
  buildCsvExport,
  buildJsonExport,
  buildLexicalRichnessExportPayload,
  buildMushafDiffTableExportPayload,
  buildPrintableReportHtml,
  buildSahabaClustersExportPayload,
  buildSimilarityMatrixExportPayload,
  buildXlsxExport,
  type MushafDiffTableRowItem,
} from '../src/export';

const rootDir = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const kufiSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/surahs_fatihah.json'), 'utf8')
) as SurahData[];
const kufiLetterStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/letterStats_fatihah.json'), 'utf8')
) as LetterStatsData;
const kufiMacroStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/macroStats_fatihah.json'), 'utf8')
) as MacroStatsData;
const kufiMatrix = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/similarityMatrix_fatihah.json'), 'utf8')
) as number[][];

const madaniCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];
const madaniSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/surahs_madani.json'), 'utf8')
) as SurahData[];
const madaniLetterStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/letterStats_madani.json'), 'utf8')
) as LetterStatsData;
const madaniMacroStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/macroStats_madani.json'), 'utf8')
) as MacroStatsData;

const kufiMushafMeta = {
  id: 'kufi',
  name: 'المصحف الكوفي',
  riwayah: 'رواية حفص عن عاصم',
};

const baselineStandardMeta = {
  id: BASELINE_STANDARD_PROFILE.id,
  name: BASELINE_STANDARD_PROFILE.name,
  hash: BASELINE_STANDARD_PROFILE.hash,
};

async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  await wb.xlsx.load(ab);
  return wb;
}

// ============================================================================
// 1A. SimilarityClusters — Full 114×114 Matrix
// ============================================================================

test('Phase 8: SimilarityMatrix exports full 114×114 in CSV/XLSX/JSON and readable summary in Print HTML', async () => {
  const payload = buildSimilarityMatrixExportPayload({
    surahs: kufiSurahs,
    activeSurahs: kufiSurahs,
    activeIndices: kufiSurahs.map((s) => s.number - 1),
    matrix: kufiMatrix,
    criterionId: 'letters',
    criterionLabel: 'المعيار الكانوني المرجعي (28 حرفاً)',
    criterionFormula: 'Cosine(V_A, V_B)',
    filterType: 'all',
    minThreshold: 0,
    activeView: 'matrix',
    categoryCount: 28,
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    normalizeCell: (raw, crit) => normalizeSimilarityValue(raw, crit, false),
  });

  // CSV: no truncation — 114 rows × (3 metadata + 114 surah) columns
  const csvBundle = buildCsvExport(payload);
  const fullMatrixCsv = csvBundle.files.find((f) => f.id === 'similarity_matrix_full');
  assert.ok(fullMatrixCsv, 'Expected similarity_matrix_full CSV file');
  assert.ok(fullMatrixCsv.content.startsWith(UTF8_BOM));
  assert.equal(fullMatrixCsv.rowCount, 114);
  const csvLines = fullMatrixCsv.content.replace(UTF8_BOM, '').trim().split(/\r?\n/);
  assert.equal(csvLines.length, 115, 'Header + 114 data rows');
  const firstHeaderCols = csvLines[0].split(',');
  assert.equal(firstHeaderCols.length, 117, '3 descriptor cols + 114 surah cols');

  // JSON: no BOM, numeric values preserved
  const jsonBundle = buildJsonExport(payload);
  assert.ok(!jsonBundle.file.content.startsWith(UTF8_BOM));
  const parsed = JSON.parse(jsonBundle.file.content);
  const jsonMatrix = parsed.data.seriesTables.find((t: { id: string }) => t.id === 'similarity_matrix_full');
  assert.ok(jsonMatrix);
  assert.equal(jsonMatrix.rows.length, 114);
  assert.equal(jsonMatrix.columns.length, 117);
  assert.equal(typeof jsonMatrix.rows[0].s1, 'number');
  assert.equal(jsonMatrix.rows[0].s1, 100);
  assert.equal(typeof jsonMatrix.rows[0].s2, 'number');

  // XLSX: real workbook reload with all 114×114 numeric percent cells intact
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content);
  const matrixSheet = wb.worksheets.find((ws) => ws.name.includes('مصفوفة التشابه'));
  assert.ok(matrixSheet, 'Expected full matrix worksheet');
  assert.equal(matrixSheet.rowCount, 115, 'Row-1 header + 114 rows');
  assert.equal(matrixSheet.columnCount, 117, '3 descriptor cols + 114 surah cols');
  // Diagonal cell (surah 1 vs surah 1) is numeric 1.0 (formatted as 100.00%)
  const diagVal = matrixSheet.getRow(2).getCell(4).value;
  assert.equal(typeof diagVal, 'number', 'Diagonal value must be numeric');
  assert.equal(diagVal, 1);

  // Print HTML: readable summary notice, NO giant 114×114 HTML grid
  const { html } = buildPrintableReportHtml(payload);
  assert.ok(html.includes('data-print-mode="summary-only"'), 'Expected summary-only marker for matrix');
  assert.ok(html.includes('print-summary-notice'), 'Expected user-facing notice box');
  assert.ok(html.includes('CSV أو XLSX أو JSON'), 'Notice must guide user to full exports');
  assert.ok(html.includes('توزيع درجات التشابه عبر شرائح 10%'));
  assert.ok(html.includes('أقرب 25 زوجًا'));
  assert.ok(html.includes('أكثر 25 زوجًا تباينًا'));
  assert.ok(!html.includes('114. الناس</th>'), 'Must NOT render giant 114-column table in Print HTML');
});

test('Phase 8: SimilarityMatrix filtered scope exports exact Meccan sub-matrix', () => {
  const meccanSurahs = kufiSurahs.filter((s) => s.isMeccan);
  const meccanIndices = meccanSurahs.map((s) => s.number - 1);
  const payload = buildSimilarityMatrixExportPayload({
    surahs: kufiSurahs,
    activeSurahs: meccanSurahs,
    activeIndices: meccanIndices,
    matrix: kufiMatrix,
    criterionId: 'letters',
    criterionLabel: 'المعيار الكانوني',
    criterionFormula: 'Cosine',
    filterType: 'Meccan',
    minThreshold: 0.7,
    activeView: 'summary',
    categoryCount: 28,
    scope: 'filtered',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    normalizeCell: (raw, crit) => normalizeSimilarityValue(raw, crit, false),
  });

  const fullMatrixTable = payload.seriesTables.find((t) => t.id === 'similarity_matrix_full');
  assert.ok(fullMatrixTable);
  assert.equal(fullMatrixTable.rows.length, meccanSurahs.length);
  assert.equal(fullMatrixTable.columns.length, meccanSurahs.length + 3);
});

// ============================================================================
// 1B. SimilarityClusters — Closest & Most Divergent Surahs
// ============================================================================

test('Phase 8: SurahSimilarityExplorer exports filtered vs all 113 ranked + 10 divergent surahs', async () => {
  const baseSurah = kufiSurahs[0]; // Al-Fatihah
  const categorySymbols = getTerminalCategories(BASELINE_STANDARD_PROFILE).map((c) => c.symbol);
  const allRanked = getClosestSurahsByCriterion(baseSurah, kufiSurahs, 'letters', {
    filterRevelation: 'all',
    limit: kufiSurahs.length,
    similarityMatrix: kufiMatrix,
    categorySymbols,
    mushaf: 'kufi',
    profile: BASELINE_STANDARD_PROFILE,
  });
  const displayed = allRanked.slice(0, 5);
  const divergent = [...allRanked.filter((r) => r.isValid !== false)].reverse().slice(0, 10);

  const getBreakdown = (target: SurahData) => {
    const phon = calculatePhoneticSimilarity(baseSurah, target);
    const end = calculateVerseEndingsSimilarity(baseSurah, target);
    const vocab = calculateVocabularySimilarity(baseSurah, target, {
      mushaf: 'kufi',
      profile: BASELINE_STANDARD_PROFILE,
    });
    return {
      lettersSim: calculateLettersSimilarity(baseSurah, target, categorySymbols),
      phoneticsSim: phon.similarity,
      endingsSim: end.similarity,
      diacriticsSim: calculateDiacriticsSimilarity(baseSurah, target),
      cadenceSim: calculateCadenceSimilarity(baseSurah, target, kufiSurahs, 'kufi'),
      vocabSim: vocab.similarity,
      vocabValid: vocab.isValid !== false,
      sharedWordsCount: vocab.sharedWordsCount ?? vocab.sharedTopWordsCount ?? 0,
      topEnding: end.topSharedEnding || '',
      rawTtrTarget: vocab.rawTtr2 ?? 0,
      guiraudTarget: vocab.guiraud2 ?? 0,
    };
  };

  const filteredPayload = buildClosestSurahsExportPayload({
    baseSurah,
    criterionId: 'letters',
    criterionLabel: 'الحروف (28)',
    criterionFormula: 'Cosine',
    filterRevelation: 'all',
    displayCount: 5,
    displayedResults: displayed,
    allRankedResults: allRanked,
    divergentResults: divergent,
    getBreakdown,
    scope: 'filtered',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });

  const allPayload = buildClosestSurahsExportPayload({
    baseSurah,
    criterionId: 'letters',
    criterionLabel: 'الحروف (28)',
    criterionFormula: 'Cosine',
    filterRevelation: 'all',
    displayCount: 5,
    displayedResults: displayed,
    allRankedResults: allRanked,
    divergentResults: divergent,
    getBreakdown,
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });

  assert.equal(filteredPayload.seriesTables[0].rows.length, 5);
  assert.equal(filteredPayload.seriesTables[1].rows.length, 10);
  assert.equal(allPayload.seriesTables[0].rows.length, 113);
  assert.equal(allPayload.seriesTables[1].rows.length, 10);

  const xlsx = await buildXlsxExport(allPayload);
  const wb = await loadWorkbook(xlsx.file.content);
  const closestSheet = wb.worksheets.find((ws) => ws.name.includes('ترتيب جميع السور'));
  assert.ok(closestSheet);
  assert.equal(closestSheet.rowCount, 114, 'Header + 113 ranked surahs');
  assert.equal(typeof closestSheet.getRow(2).getCell(7).value, 'number');
});

// ============================================================================
// 1C. SimilarityClusters — Sahaba 7 Clusters + Lexical + Exclusions
// ============================================================================

test('Phase 8: SahabaClustersView exports 7 clusters + Al-Fatihah, 114 surah map, letters & lexical tables', async () => {
  const clustersStats = SAHABA_CLUSTERS.map((cDef) =>
    computeClusterStats(cDef, kufiSurahs, kufiMatrix, 'kufi', BASELINE_STANDARD_PROFILE)
  );
  const fatihahSurah = kufiSurahs[0];
  const lexicalOptions = resolveEffectiveLexicalOptions(
    { ...DEFAULT_LEXICAL_OPTIONS, customExcludedWords: ['الله'] },
    BASELINE_STANDARD_PROFILE
  );
  const surahsTokenMap = buildSurahsTokenizationMap(kufiCorpus, BASELINE_STANDARD_PROFILE);
  const lexicalResults = computeSahabaClustersAnalysis({
    surahs: kufiSurahs,
    surahsTokenMap,
    effectiveLexicalOptions: lexicalOptions,
    activeProfile: BASELINE_STANDARD_PROFILE,
    effectiveNormLevel: 'L3',
  });

  const payload = buildSahabaClustersExportPayload({
    clustersStats,
    fatihahSurah,
    allSurahs: kufiSurahs,
    letterStats: kufiLetterStats,
    lexicalResults,
    lexicalOptions,
    effectiveNormLevel: 'L3',
    activeView: 'lexical',
    focusedClusterId: null,
    useAnalyticalWords: false,
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    scope: 'all',
  });

  assert.equal(payload.summaryTable.rows.length, 7);
  assert.equal(payload.diffsTable.rows.length, 114, '7 clusters + Al-Fatihah = 114 surahs');
  const densityTable = payload.extraTables?.find((t) => t.id === 'cluster_letter_density');
  const lexSummary = payload.extraTables?.find((t) => t.id === 'clusters_lexical_summary');
  const lexWords = payload.extraTables?.find((t) => t.id === 'clusters_top_words');
  const excludedTable = payload.extraTables?.find((t) => t.id === 'excluded_words');
  assert.ok(densityTable && densityTable.rows.length === 7);
  assert.ok(lexSummary && lexSummary.rows.length === 7);
  assert.ok(lexWords && lexWords.rows.length > 0);
  assert.ok(excludedTable && excludedTable.rows.length === 1 && excludedTable.rows[0].word === 'الله');

  // Verify focused cluster scope
  const focusedPayload = buildSahabaClustersExportPayload({
    clustersStats,
    fatihahSurah,
    allSurahs: kufiSurahs,
    letterStats: kufiLetterStats,
    lexicalResults,
    lexicalOptions,
    effectiveNormLevel: 'L3',
    activeView: 'overview',
    focusedClusterId: 6,
    useAnalyticalWords: false,
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    scope: 'selected',
  });
  assert.equal(focusedPayload.summaryTable.rows.length, 1);
  assert.equal(focusedPayload.summaryTable.rows[0].clusterId, 6);
  assert.equal(focusedPayload.diffsTable.rows.length, clustersStats[5].totalSurahs);

  const xlsx = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsx.file.content);
  assert.ok(wb.worksheets.some((ws) => ws.name.includes('خريطة توزيع السور')));
  assert.ok(wb.worksheets.some((ws) => ws.name.includes('التنوع المعجمي')));
  assert.ok(wb.worksheets.some((ws) => ws.name.includes('المستبعدة')));
});

// ============================================================================
// 2. LexicalRichnessLab — Zipf + Lazy Full 114-Surah TTR Atlas + Top Words
// ============================================================================

test('Phase 8: LexicalRichnessLab exports complete 114-surah TTR atlas even from zipf tab and respects filters', async () => {
  const resolvedProfile = resolveLexicalProfile(BASELINE_STANDARD_PROFILE);
  const surah2 = kufiCorpus.find((s) => s.number === 2)!;

  const analysisAll = analyzeSurahLexiconAdvanced(surah2, false, true, 'kufi', resolvedProfile);
  const globalAll = computeGlobalQuranLexicon(kufiCorpus, false, true, 'kufi', resolvedProfile);

  const analysisNoStop = analyzeSurahLexiconAdvanced(surah2, true, true, 'kufi', resolvedProfile);
  const globalNoStop = computeGlobalQuranLexicon(kufiCorpus, true, true, 'kufi', resolvedProfile);

  const toTiers = (a: typeof analysisAll): ZipfTierPoint[] => a.zipfTiers ?? [];

  const payloadAll = buildLexicalRichnessExportPayload({
    analysis: analysisAll,
    globalLexicon: globalAll,
    distinctTiers: toTiers(analysisAll),
    displayedZipfTiers: toTiers(analysisAll),
    filteredAtlasRankings: globalAll.surahRankings,
    activeTab: 'zipf',
    excludeStopwords: false,
    effectiveUnifyLemmas: true,
    effectiveNormLevel: 'L5',
    tokenizationLabel: 'كلمات المصحف (المسافات)',
    zipfScaleMode: 'log-log',
    zipfDisplayRange: 'all',
    atlasSearch: '',
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });

  // Active tab primary table first
  assert.equal(payloadAll.seriesTables[0].id, 'zipf_tiers');
  const atlasTable = payloadAll.seriesTables.find((t) => t.id === 'ttr_atlas');
  assert.ok(atlasTable);
  assert.equal(atlasTable.rows.length, 114, 'TTR Atlas MUST have all 114 surahs even from zipf tab');

  // Stopword filter changes token counts
  assert.ok(analysisNoStop.totalTokens < analysisAll.totalTokens);
  assert.ok(globalNoStop.totalTokens < globalAll.totalTokens);

  const payloadAtlasTab = buildLexicalRichnessExportPayload({
    analysis: analysisNoStop,
    globalLexicon: globalNoStop,
    distinctTiers: toTiers(analysisNoStop),
    displayedZipfTiers: toTiers(analysisNoStop),
    filteredAtlasRankings: globalNoStop.surahRankings.slice(0, 5),
    activeTab: 'ttr-atlas',
    excludeStopwords: true,
    effectiveUnifyLemmas: true,
    effectiveNormLevel: 'L5',
    tokenizationLabel: 'كلمات المصحف (المسافات)',
    zipfScaleMode: 'log-log',
    zipfDisplayRange: 'all',
    atlasSearch: 'الفاتحة',
    scope: 'filtered',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });
  assert.equal(payloadAtlasTab.seriesTables[0].id, 'ttr_atlas');
  assert.equal(payloadAtlasTab.seriesTables[0].rows.length, 5);

  const xlsx = await buildXlsxExport(payloadAll);
  const wb = await loadWorkbook(xlsx.file.content);
  const atlasSheet = wb.worksheets.find((ws) => ws.name.includes('أطلس التنوع'));
  assert.ok(atlasSheet);
  assert.equal(atlasSheet.rowCount, 115, 'Header + 114 surahs');
  assert.equal(typeof atlasSheet.getRow(2).getCell(4).value, 'number');
});

// ============================================================================
// 3. MushafDiffTable — All 114 vs Differing Surahs Only (Same Standard)
// ============================================================================

test('Phase 8: MushafDiffTable exports all 114 surahs and differing surahs only with same statistical standard', async () => {
  const kufiEff = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiLetterStats,
    BASELINE_STANDARD_PROFILE,
    'kufi',
    kufiMacroStats
  );
  const madaniEff = getEffectiveSurahsAndStats(
    madaniCorpus,
    madaniSurahs,
    madaniLetterStats,
    BASELINE_STANDARD_PROFILE,
    'madani',
    madaniMacroStats
  );

  const comparisonList: MushafDiffTableRowItem[] = kufiEff.surahs.map((kSurah, idx) => {
    const mSurah = madaniEff.surahs[idx];
    const ayahDiff = mSurah.totalAyahs - kSurah.totalAyahs;
    return {
      number: kSurah.number,
      name: kSurah.name,
      englishName: kSurah.englishName,
      isMeccan: kSurah.isMeccan,
      revelationType: kSurah.revelationType,
      kufi: {
        ayahs: kSurah.totalAyahs,
        words: kSurah.totalWords,
        chars: kSurah.totalChars,
        diversity: kSurah.vocabularyDiversity,
      },
      madani: {
        ayahs: mSurah.totalAyahs,
        words: mSurah.totalWords,
        chars: mSurah.totalChars,
        diversity: mSurah.vocabularyDiversity,
      },
      diff: {
        ayahs: ayahDiff,
        words: mSurah.totalWords - kSurah.totalWords,
        chars: mSurah.totalChars - kSurah.totalChars,
        isDifferent: ayahDiff !== 0,
      },
    };
  });
  const differingSurahs = comparisonList.filter((c) => c.diff.isDifferent);
  assert.ok(differingSurahs.length > 0 && differingSurahs.length < 114);

  const allPayload = buildMushafDiffTableExportPayload({
    allSurahsComparison: comparisonList,
    differingSurahs,
    filteredDifferingSurahs: differingSurahs,
    searchQuery: '',
    scope: 'all',
    statisticalStandard: baselineStandardMeta,
  });

  const diffOnlyPayload = buildMushafDiffTableExportPayload({
    allSurahsComparison: comparisonList,
    differingSurahs,
    filteredDifferingSurahs: differingSurahs,
    searchQuery: '',
    scope: 'selected',
    statisticalStandard: baselineStandardMeta,
  });

  const searchSubset = differingSurahs.slice(0, 3);
  const filteredPayload = buildMushafDiffTableExportPayload({
    allSurahsComparison: comparisonList,
    differingSurahs,
    filteredDifferingSurahs: searchSubset,
    searchQuery: 'البقرة',
    scope: 'filtered',
    statisticalStandard: baselineStandardMeta,
  });

  assert.equal(allPayload.diffsTable.rows.length, 114);
  assert.equal(diffOnlyPayload.diffsTable.rows.length, differingSurahs.length);
  assert.equal(filteredPayload.diffsTable.rows.length, 3);
  assert.equal(allPayload.summaryTable.id, 'mushaf_macro_diff');

  const xlsx = await buildXlsxExport(diffOnlyPayload);
  const wb = await loadWorkbook(xlsx.file.content);
  const diffSheet = wb.worksheets.find((ws) => ws.name.includes('السور المختلفة'));
  assert.ok(diffSheet);
  assert.equal(diffSheet.rowCount, differingSurahs.length + 1);
  assert.equal(typeof diffSheet.getRow(2).getCell(8).value, 'number', 'Signed ayah diff must be numeric');
});

// ============================================================================
// 4. Formula Injection Protection (Headers + Cells) on Phase 8 Outputs
// ============================================================================

test('Phase 8: CSV and XLSX guard formula-injection risks in headers and data cells', async () => {
  const maliciousPayload = buildMushafDiffTableExportPayload({
    allSurahsComparison: [
      {
        number: 1,
        name: '=HYPERLINK("http://evil")',
        englishName: '+cmd|calc',
        isMeccan: true,
        revelationType: 'Meccan',
        kufi: { ayahs: 7, words: 29, chars: 139, diversity: 72.4 },
        madani: { ayahs: 7, words: 29, chars: 139, diversity: 72.4 },
        diff: { ayahs: 0, words: 0, chars: 0, isDifferent: false },
      },
    ],
    differingSurahs: [],
    filteredDifferingSurahs: [],
    searchQuery: '',
    scope: 'all',
    statisticalStandard: baselineStandardMeta,
  });
  // Also inject a formula-like header label and raw cell value
  maliciousPayload.diffsTable.columns[1].label = '=SUM(1,1)';
  maliciousPayload.diffsTable.rows[0].name = '=HYPERLINK("http://evil")';

  const csvBundle = buildCsvExport(maliciousPayload);
  const csv = csvBundle.files.find((f) => f.id === 'mushaf_surah_comparison')!.content;
  assert.ok(csv.includes("'=SUM(1,1)"), 'CSV must guard formula-like header');
  assert.ok(csv.includes("'=HYPERLINK"), 'CSV must guard formula-like cell');
  assert.ok(csv.includes("'+cmd|calc"), 'CSV must guard plus-prefixed cell');

  const xlsx = await buildXlsxExport(maliciousPayload);
  const wb = await loadWorkbook(xlsx.file.content);
  const sheet = wb.worksheets.find((ws) => ws.name.includes('مقارنة جميع السور'))!;
  assert.equal(sheet.getRow(1).getCell(2).value, "'=SUM(1,1)");
  assert.equal(sheet.getRow(2).getCell(2).value, "'=HYPERLINK(\"http://evil\")");
  assert.equal(sheet.getRow(2).getCell(3).value, "'+cmd|calc");
});
