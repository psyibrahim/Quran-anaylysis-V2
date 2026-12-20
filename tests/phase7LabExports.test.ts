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
import { buildLettersComparisonData } from '../src/utils/comparatorHelpers';
import {
  DEFAULT_LEXICAL_OPTIONS,
  analyzeSurahLexicon,
  computeSharedVocabulary,
} from '../src/utils/lexicalFilters';
import {
  analyzeCorpusVerseEndings,
  analyzeSurahVerseEndings,
} from '../src/utils/verseEndings';
import {
  BUILT_IN_LEVEL1_PRESETS,
  DEFAULT_LEVEL1_CONFIG,
} from '../src/types/verseEndingsStandards';
import {
  analyzeCorpusLevel1WithConfig,
  analyzeSurahLevel1WithConfig,
  compareLevel1Standards,
  computeLevel1SimilarityMatrix,
  getLevel1ConfigHash,
  getTopLevel1SimilarSurahs,
} from '../src/utils/verseEndingsLevel1Engine';
import { computeHawameemReport } from '../src/utils/hawameemData';
import {
  UTF8_BOM,
  buildCsvExport,
  buildHawameemExportPayload,
  buildJsonExport,
  buildMeccanMedinanExportPayload,
  buildPrintableReportHtml,
  buildSurahComparatorExportPayload,
  buildVerseEndingsExportPayload,
  buildXlsxExport,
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
const madaniSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/surahs_madani.json'), 'utf8')
) as SurahData[];
const madaniLetterStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/letterStats_madani.json'), 'utf8')
) as LetterStatsData;
const madaniMacroStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/macroStats_madani.json'), 'utf8')
) as MacroStatsData;

async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  await wb.xlsx.load(ab);
  return wb;
}

const kufiMushafMeta = {
  id: 'kufi',
  name: 'المصحف الكوفي',
  riwayah: 'رواية حفص عن عاصم',
};

const madaniMushafMeta = {
  id: 'madani',
  name: 'المصحف المدني',
  riwayah: 'رواية ورش عن نافع',
};

const baselineStandardMeta = {
  id: 'baseline_kufi',
  name: 'المعيار القياسي',
  hash: 'test-hash-p7',
};

// ============================================================================
// 1. MeccanMedinanLab
// ============================================================================

test('Phase 7: MeccanMedinanLab exports separated tables across CSV, XLSX, JSON, and Print for Kufi and Madani', async () => {
  const payload = buildMeccanMedinanExportPayload({
    macroStats: kufiMacroStats,
    letterStats: kufiLetterStats,
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    isSplitActive: false,
    tokenizationLabel: 'كلمات المصحف (المسافات)',
  });

  // CSV: separated tables with UTF-8 BOM and Row-1 headers
  const csvBundle = buildCsvExport(payload);
  assert.equal(csvBundle.files.length, 4);
  for (const file of csvBundle.files) {
    assert.ok(file.content.startsWith(UTF8_BOM), `CSV file ${file.id} must start with BOM`);
    assert.ok(file.rowCount > 0);
  }
  const lettersCsv = csvBundle.files.find((f) => f.id === 'letters_comparison');
  assert.ok(lettersCsv);
  assert.equal(lettersCsv.rowCount, kufiLetterStats.letters.length);

  // JSON: no BOM, numeric values preserved
  const jsonBundle = buildJsonExport(payload);
  assert.ok(!jsonBundle.file.content.startsWith(UTF8_BOM));
  const parsed = JSON.parse(jsonBundle.file.content);
  assert.equal(parsed.metadata.mushaf.id, 'kufi');
  assert.equal(parsed.metadata.statisticalStandard.hash, 'test-hash-p7');
  assert.equal(typeof parsed.data.summaryTable.rows[0].meccan, 'number');
  assert.equal(parsed.data.summaryTable.rows[0].meccan, kufiMacroStats.meccan.surahsCount);
  assert.equal(parsed.data.extraTables.length, 2);

  // XLSX round-trip
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content);
  assert.ok(wb.worksheets.length >= 4);

  // Print HTML RTL & fonts
  const printBundle = buildPrintableReportHtml(payload);
  assert.ok(printBundle.html.includes('dir="rtl"'));
  assert.ok(printBundle.html.includes('KFGQPC-Uthmanic-Hafs.woff2'));
  assert.equal(printBundle.tableCount, 4);

  // Madani dataset parity check
  const madaniPayload = buildMeccanMedinanExportPayload({
    macroStats: madaniMacroStats,
    letterStats: madaniLetterStats,
    mushaf: madaniMushafMeta,
    statisticalStandard: baselineStandardMeta,
    isSplitActive: false,
    tokenizationLabel: 'كلمات المصحف (المسافات)',
  });
  assert.equal(madaniPayload.summaryTable.rows[2].meccan, madaniMacroStats.meccan.totalVerses);
  assert.equal(madaniPayload.summaryTable.rows[2].medinan, madaniMacroStats.medinan.totalVerses);
  assert.ok(madaniSurahs.length === 114);
});

// ============================================================================
// 2. SurahComparator
// ============================================================================

test('Phase 7: SurahComparator exports multi-surah summary, cosine pairs, letters (filtered vs all), lexical, rhymes, and exclusions', async () => {
  const selectedSurahs = [1, 112, 114].map((n) => kufiSurahs.find((s) => s.number === n)!);
  const activeLetters = kufiLetterStats.letters;
  const allLetterRows = buildLettersComparisonData({
    activeLetters,
    selectedSurahs,
    sortOption: 'variance',
    letterSearch: '',
  });
  const filteredLetterRows = allLetterRows.filter((r) => r.letter === 'ا' || r.letter === 'ل');

  const pairwiseSimilarities = [
    { s1: selectedSurahs[0], s2: selectedSurahs[1], similarity: 82.4 },
    { s1: selectedSurahs[0], s2: selectedSurahs[2], similarity: 84.1 },
    { s1: selectedSurahs[1], s2: selectedSurahs[2], similarity: 79.3 },
  ];

  const lexOptions = {
    ...DEFAULT_LEXICAL_OPTIONS,
    customExcludedWords: ['الله'],
  };
  const surahLexicalResults = selectedSurahs.map((s) =>
    analyzeSurahLexicon(kufiCorpus.find((c) => c.number === s.number), lexOptions, 'L3')
  );
  const sharedWords = computeSharedVocabulary(surahLexicalResults, selectedSurahs, 8);

  const allPayload = buildSurahComparatorExportPayload({
    selectedSurahs,
    pairwiseSimilarities,
    averageSimilarity: 81.9,
    activeLetters,
    allLetterRows,
    filteredLetterRows,
    surahLexicalResults,
    sharedWords,
    activeView: 'words',
    letterViewMode: 'table',
    letterSearch: '',
    sortOption: 'variance',
    radarMetric: 'percentage',
    radarLetterOrder: 'alphabet',
    lexicalOptions: lexOptions,
    effectiveNormLevel: 'L3',
    isSplitActive: false,
    tokenizationLabel: 'كلمات المصحف (المسافات)',
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    activeRadarSequence: activeLetters,
  });

  const csvAll = buildCsvExport(allPayload);
  const ids = csvAll.files.map((f) => f.id);
  assert.ok(ids.includes('surahs_summary'));
  assert.ok(ids.includes('pairwise_similarity'));
  assert.ok(ids.includes('letters_comparison'));
  assert.ok(ids.includes('lexical_summary'));
  assert.ok(ids.includes('top_words_per_surah'));
  assert.ok(ids.includes('surah_verse_endings'));
  assert.ok(ids.includes('excluded_words'));

  // Excluded word must be preserved explicitly
  const exclFile = csvAll.files.find((f) => f.id === 'excluded_words')!;
  assert.ok(exclFile.content.includes('الله'));

  // Rhymes are NOT truncated to 6
  const totalRealRhymes = selectedSurahs.reduce(
    (sum, s) => sum + (s.ayahs?.verseEndings?.length ?? 0),
    0
  );
  const rhymesFile = csvAll.files.find((f) => f.id === 'surah_verse_endings')!;
  assert.equal(rhymesFile.rowCount, totalRealRhymes);

  // Filtered letter scope reflects filtered subset only
  const filteredPayload = buildSurahComparatorExportPayload({
    selectedSurahs,
    pairwiseSimilarities,
    averageSimilarity: 81.9,
    activeLetters,
    allLetterRows,
    filteredLetterRows,
    surahLexicalResults,
    sharedWords,
    activeView: 'letters',
    letterViewMode: 'table',
    letterSearch: 'ا',
    sortOption: 'variance',
    radarMetric: 'percentage',
    radarLetterOrder: 'alphabet',
    lexicalOptions: lexOptions,
    effectiveNormLevel: 'L3',
    isSplitActive: false,
    tokenizationLabel: 'كلمات المصحف (المسافات)',
    scope: 'filtered',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    activeRadarSequence: activeLetters,
  });
  const csvFiltered = buildCsvExport(filteredPayload);
  const filteredLettersFile = csvFiltered.files.find((f) => f.id === 'letters_comparison')!;
  assert.equal(filteredLettersFile.rowCount, 2);

  // XLSX round-trip & Print HTML
  const xlsxBundle = await buildXlsxExport(allPayload);
  const wb = await loadWorkbook(xlsxBundle.file.content);
  assert.ok(wb.worksheets.length >= 7);

  const printBundle = buildPrintableReportHtml(allPayload);
  assert.ok(printBundle.html.includes('dir="rtl"'));
  assert.ok(printBundle.html.includes('الكلمات المستبعدة يدوياً'));
});

// ============================================================================
// 3. VerseEndingsLab (Level 2 Phonetic + Level 1 Rawiy across sub-tabs)
// ============================================================================

test('Phase 7: VerseEndingsLab exports Level 2 & Level 1 data with verbatim Quranic text, zero truncation, and full sub-tabs', async () => {
  const surah1 = kufiCorpus.find((c) => c.number === 1)!;
  const surahPhonetic = analyzeSurahVerseEndings(surah1);
  const surahL1 = analyzeSurahLevel1WithConfig(surah1, DEFAULT_LEVEL1_CONFIG);
  const corpusPhonetic = analyzeCorpusVerseEndings(kufiCorpus);
  const corpusL1 = analyzeCorpusLevel1WithConfig(kufiCorpus, DEFAULT_LEVEL1_CONFIG);
  const atlasBaseRows = kufiCorpus.map((s) => {
    const a = analyzeSurahVerseEndings(s);
    return {
      surahNumber: a.surahNumber,
      surahName: a.surahName,
      totalVerses: a.totalVerses,
      dominantLabel: a.dominantEnding,
      dominantKey: a.dominantEnding,
      dominantCount: a.exactEndings[0]?.count ?? 0,
      dominantPct: a.dominantEndingPercentage,
      categoriesCount: a.exactEndings.length,
      uniformity: a.uniformityScore,
      rhymeType: a.rhymeType,
    };
  });

  // Ribbon (Level 2) — verify verbatim Quranic text
  const ribbonPayload = buildVerseEndingsExportPayload({
    activeSubTab: 'ribbon',
    analysisLevel: 'phonetic',
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    selectedSurahNumber: 1,
    level1Config: DEFAULT_LEVEL1_CONFIG,
    level1ProfileName: 'الروي التقليدي',
    level1ConfigHash: getLevel1ConfigHash(DEFAULT_LEVEL1_CONFIG),
    surahPhoneticAnalysis: surahPhonetic,
    level1SurahAnalysis: surahL1,
    corpusPhoneticAnalysis: corpusPhonetic,
    level1CorpusAnalysis: corpusL1,
    filteredSurahVerses: surahPhonetic.verseEndings,
    filteredPhoneticCorpusCategories: corpusPhonetic.categories,
    filteredLevel1CorpusCategories: corpusL1.categories,
    atlasBaseRows,
    filteredAtlasRows: atlasBaseRows,
    searchMode: 'orthographic',
    ribbonTierFilter: null,
    ribbonCategoryFilter: null,
    ribbonVerseSearch: '',
    corpusTierFilter: null,
    corpusSearch: '',
    corpusSort: 'count_desc',
    atlasTierFilter: null,
    atlasFilter: 'all',
    atlasSearch: '',
    atlasSort: 'surah',
    corpusSurahs: kufiCorpus,
  });

  assert.equal(ribbonPayload.seriesTables[0].rows.length, surah1.ayahs.length);
  assert.ok(surah1.ayahs[0].textUthmani.length > 0);
  assert.equal(ribbonPayload.seriesTables[0].rows[0].fullText, surah1.ayahs[0].textUthmani);

  // Atlas (114 surahs complete)
  const atlasPayload = buildVerseEndingsExportPayload({
    activeSubTab: 'atlas',
    analysisLevel: 'phonetic',
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    selectedSurahNumber: 1,
    level1Config: DEFAULT_LEVEL1_CONFIG,
    level1ProfileName: 'الروي التقليدي',
    level1ConfigHash: getLevel1ConfigHash(DEFAULT_LEVEL1_CONFIG),
    surahPhoneticAnalysis: surahPhonetic,
    level1SurahAnalysis: surahL1,
    corpusPhoneticAnalysis: corpusPhonetic,
    level1CorpusAnalysis: corpusL1,
    filteredSurahVerses: surahPhonetic.verseEndings,
    filteredPhoneticCorpusCategories: corpusPhonetic.categories,
    filteredLevel1CorpusCategories: corpusL1.categories,
    atlasBaseRows,
    filteredAtlasRows: atlasBaseRows,
    searchMode: 'orthographic',
    ribbonTierFilter: null,
    ribbonCategoryFilter: null,
    ribbonVerseSearch: '',
    corpusTierFilter: null,
    corpusSearch: '',
    corpusSort: 'count_desc',
    atlasTierFilter: null,
    atlasFilter: 'all',
    atlasSearch: '',
    atlasSort: 'surah',
    corpusSurahs: kufiCorpus,
  });
  assert.equal(atlasPayload.seriesTables[0].rows.length, 114);

  // Level 1 compare tab
  const comparison = compareLevel1Standards(
    kufiCorpus,
    BUILT_IN_LEVEL1_PRESETS[0].config,
    BUILT_IN_LEVEL1_PRESETS[1].config
  );
  const comparePayload = buildVerseEndingsExportPayload({
    activeSubTab: 'level1-compare',
    analysisLevel: 'rawiy',
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    selectedSurahNumber: 1,
    level1Config: DEFAULT_LEVEL1_CONFIG,
    level1ProfileName: BUILT_IN_LEVEL1_PRESETS[0].name,
    level1ConfigHash: getLevel1ConfigHash(DEFAULT_LEVEL1_CONFIG),
    surahPhoneticAnalysis: surahPhonetic,
    level1SurahAnalysis: surahL1,
    corpusPhoneticAnalysis: corpusPhonetic,
    level1CorpusAnalysis: corpusL1,
    filteredSurahVerses: surahL1.items,
    filteredPhoneticCorpusCategories: corpusPhonetic.categories,
    filteredLevel1CorpusCategories: corpusL1.categories,
    atlasBaseRows,
    filteredAtlasRows: atlasBaseRows,
    level1ComparisonData: {
      profileAName: BUILT_IN_LEVEL1_PRESETS[0].name,
      profileBName: BUILT_IN_LEVEL1_PRESETS[1].name,
      comparison,
      isCrossStream: false,
    },
    searchMode: 'orthographic',
    ribbonTierFilter: null,
    ribbonCategoryFilter: null,
    ribbonVerseSearch: '',
    corpusTierFilter: null,
    corpusSearch: '',
    corpusSort: 'count_desc',
    atlasTierFilter: null,
    atlasFilter: 'all',
    atlasSearch: '',
    atlasSort: 'surah',
    corpusSurahs: kufiCorpus,
  });
  assert.equal(comparePayload.seriesTables[0].id, 'level1_criteria_comparison');
  assert.equal(comparePayload.seriesTables[0].rows.length, comparison.splitBreakdown.length);

  // Level 1 similarity tab
  const matrixBundle = computeLevel1SimilarityMatrix(kufiCorpus, DEFAULT_LEVEL1_CONFIG);
  const topSimilar = getTopLevel1SimilarSurahs(kufiCorpus, 1, DEFAULT_LEVEL1_CONFIG, 10);
  const simPayload = buildVerseEndingsExportPayload({
    activeSubTab: 'level1-similarity',
    analysisLevel: 'rawiy',
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    selectedSurahNumber: 1,
    level1Config: DEFAULT_LEVEL1_CONFIG,
    level1ProfileName: BUILT_IN_LEVEL1_PRESETS[0].name,
    level1ConfigHash: getLevel1ConfigHash(DEFAULT_LEVEL1_CONFIG),
    surahPhoneticAnalysis: surahPhonetic,
    level1SurahAnalysis: surahL1,
    corpusPhoneticAnalysis: corpusPhonetic,
    level1CorpusAnalysis: corpusL1,
    filteredSurahVerses: surahL1.items,
    filteredPhoneticCorpusCategories: corpusPhonetic.categories,
    filteredLevel1CorpusCategories: corpusL1.categories,
    atlasBaseRows,
    filteredAtlasRows: atlasBaseRows,
    level1SimilarityData: {
      limit: 10,
      topSimilar,
      matrixBundle,
    },
    searchMode: 'orthographic',
    ribbonTierFilter: null,
    ribbonCategoryFilter: null,
    ribbonVerseSearch: '',
    corpusTierFilter: null,
    corpusSearch: '',
    corpusSort: 'count_desc',
    atlasTierFilter: null,
    atlasFilter: 'all',
    atlasSearch: '',
    atlasSort: 'surah',
    corpusSurahs: kufiCorpus,
  });
  assert.equal(simPayload.seriesTables[0].rows.length, 10);

  // Check print hides summary_metrics key ONLY, while CSV & JSON keep it!
  const csvRib = buildCsvExport(ribbonPayload);
  const smCsv = csvRib.files.find((f) => f.id === 'summary_metrics')!;
  assert.ok(smCsv.content.includes('المعرّف'));
  assert.ok(smCsv.content.includes('totalVerses'));

  const jsonRib = buildJsonExport(ribbonPayload);
  assert.ok(jsonRib.file.content.includes('"totalVerses"'));

  const printRib = buildPrintableReportHtml(ribbonPayload);
  assert.ok(!printRib.html.includes('>المعرّف</th>'), 'Print HTML must hide summary_metrics key header');
  assert.ok(!printRib.html.includes('>totalVerses</td>'), 'Print HTML must hide programmatic key values');

  const xlsxBundle = await buildXlsxExport(ribbonPayload);
  const wb = await loadWorkbook(xlsxBundle.file.content);
  assert.ok(wb.worksheets.length >= 2);
});

// ============================================================================
// 4. Print Engine Enhancement: HawameemLab Wide Tables Band Splitting
// ============================================================================

test('Phase 7: Print HTML splits HawameemLab wide matrices into readable column bands and hides summary_metrics keys', () => {
  const report = computeHawameemReport(kufiSurahs, kufiLetterStats, false);
  const payload = buildHawameemExportPayload({
    report,
    letterStats: kufiLetterStats,
    activeLetters: kufiLetterStats.letters,
    activeSubTab: 'matrix',
    useAnalyticalWords: false,
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });

  // CSV & JSON must STILL preserve programmatic keys in summary_metrics
  const csvBundle = buildCsvExport(payload);
  const smCsv = csvBundle.files.find((f) => f.id === 'summary_metrics')!;
  assert.ok(smCsv.content.includes('avgHaPct'));
  const jsonBundle = buildJsonExport(payload);
  assert.ok(jsonBundle.file.content.includes('"avgHaPct"'));

  // Print HTML must hide key column & split wide matrices into readable bands with NO 6.2px wide-matrix class
  const printBundle = buildPrintableReportHtml(payload);
  assert.ok(!printBundle.html.includes('wide-matrix'), 'Legacy tiny wide-matrix class must be gone');
  assert.ok(!printBundle.html.includes('>المعرّف</th>'));
  assert.ok(!printBundle.html.includes('>avgHaPct</td>'));
  assert.ok(!printBundle.html.includes('>totalWords</td>'));

  // hawameem_letter_counts (31 cols), hawameem_letter_percentages (30 cols), hawameem_letter_deviations (30 cols) must split into 3 bands each
  assert.ok(printBundle.html.includes('data-table-id="hawameem_letter_counts" data-band-count="3"'));
  assert.ok(printBundle.html.includes('data-table-id="hawameem_letter_percentages" data-band-count="3"'));
  assert.ok(printBundle.html.includes('data-table-id="hawameem_letter_deviations" data-band-count="3"'));

  // hawameem_overview (19 cols) must split into 2 bands
  assert.ok(printBundle.html.includes('data-table-id="hawameem_overview" data-band-count="2"'));

  // Every single Arabic letter column header must still appear inside hawameem_letter_counts print HTML
  const lcMatch = printBundle.html.match(/data-table-id="hawameem_letter_counts"[\s\S]*?<\/section>/);
  assert.ok(lcMatch);
  for (const letter of kufiLetterStats.letters) {
    assert.ok(lcMatch[0].includes(`<th scope="col">${letter}</th>`), `Missing letter header ${letter}`);
  }
});
