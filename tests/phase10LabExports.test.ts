import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { LetterStatsData, MacroStatsData, QuranSurahCorpus, SurahData } from '../src/types';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { getCachedQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import {
  assessHierarchicalRepetition,
  assessSmallSampleSensitivity,
  computePrimeDistribution,
  describeEvaluationDenominator,
  evaluateHypothesis,
  evaluateNumericalRelation,
  extractPrimeLetters,
  extractPrimeSurahs,
  extractPrimeVerses,
  extractPrimeWords,
  formatHypothesisStatement,
  type HypothesisDefinition,
  type RelationQueryConfig,
  type SavedHypothesisEntry,
} from '../src/utils/primePositionsEngine';
import { formatSurahName } from '../src/utils/arabic';
import {
  UTF8_BOM,
  buildCsvExport,
  buildDashboardExportPayload,
  buildJsonExport,
  buildPrimePositionsExportPayload,
  buildPrintableReportHtml,
  buildSurahExplorerExportPayload,
  buildXlsxExport,
  type AnalyticsExportPayload,
  type ExportMushafMeta,
  type ExportStandardMeta,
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

const kufiMushaf: ExportMushafMeta = {
  id: 'kufi',
  name: 'المصحف الكوفي (حفص)',
  riwayah: 'hafs',
};
const madaniMushaf: ExportMushafMeta = {
  id: 'madani',
  name: 'المصحف المدني (ورش)',
  riwayah: 'warsh',
};
const baselineStd: ExportStandardMeta = {
  id: BASELINE_STANDARD_PROFILE.id,
  name: BASELINE_STANDARD_PROFILE.name,
  hash: 'baseline-v1',
};

const kufiIndex = getCachedQuranicPositionIndex(kufiCorpus, BASELINE_STANDARD_PROFILE);

async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(bytes));
  return wb;
}

function findDataRowCount(ws: ExcelJS.Worksheet, expectedHeaderFirstCell: string): { headerRow: number; dataRows: number } {
  let headerRow = -1;
  for (let r = 1; r <= ws.rowCount; r++) {
    const val = String(ws.getRow(r).getCell(1).value ?? '').trim();
    if (val === expectedHeaderFirstCell) {
      headerRow = r;
      break;
    }
  }
  assert.ok(headerRow > 0, `Could not find header row starting with "${expectedHeaderFirstCell}" in sheet "${ws.name}"`);
  let dataRows = 0;
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const v = ws.getRow(r).getCell(1).value;
    if (v === null || v === undefined || v === '') break;
    dataRows++;
  }
  return { headerRow, dataRows };
}

test('PrimePositionsLab: surahs export (all 30 + filtered Medinan) & XLSX round-trip', async () => {
  const allSurahs = extractPrimeSurahs(kufiIndex);
  assert.equal(allSurahs.length, 30, 'Expected 30 prime-numbered surahs out of 114');

  const medinanOnly = allSurahs.filter((s) => !s.bounds.isMeccan);
  assert.ok(medinanOnly.length > 0 && medinanOnly.length < 30);

  const payloadAll = buildPrimePositionsExportPayload({
    activeSection: 'surahs',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    surahsState: {
      allItems: allSurahs,
      filteredItems: medinanOnly,
      searchText: '',
      revelationFilter: 'all',
      quickSurahNumber: null,
      sortBy: 'number',
      sortDir: 'asc',
    },
  });

  const primeTable = payloadAll.seriesTables.find((t) => t.id === 'prime_surahs')!;
  assert.equal(primeTable.rows.length, 30);
  assert.equal(primeTable.rows[0].surahNumber, 2);
  assert.equal(primeTable.rows[29].surahNumber, 113);

  const payloadFiltered = buildPrimePositionsExportPayload({
    activeSection: 'surahs',
    scope: 'filtered',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    surahsState: {
      allItems: allSurahs,
      filteredItems: medinanOnly,
      searchText: '',
      revelationFilter: 'medinan',
      quickSurahNumber: null,
      sortBy: 'number',
      sortDir: 'asc',
    },
  });

  assert.equal(payloadFiltered.seriesTables.find((t) => t.id === 'prime_surahs')!.rows.length, medinanOnly.length);
  assert.ok(payloadFiltered.metadata.exclusions?.some((e) => e.type === 'revelation_filter'));

  const xlsxRes = await buildXlsxExport(payloadAll);
  const wb = await loadWorkbook(xlsxRes.file.content);
  assert.ok(wb.worksheets.length >= 3, 'Expected metadata + prime_surahs + breakdown sheets');
  const dataSheet = wb.worksheets.find((ws) => ws.views.some((v) => v.rightToLeft))!;
  assert.ok(dataSheet, 'Expected RTL worksheet');

  const primeSheet = wb.worksheets.find((ws) => {
    for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
      if (String(ws.getRow(r).getCell(2).value ?? '').trim() === 'رقم السورة') return true;
    }
    return false;
  })!;
  assert.ok(primeSheet, 'Expected prime_surahs sheet');
  const { headerRow, dataRows } = findDataRowCount(primeSheet, 'م');
  assert.equal(dataRows, 30);
  assert.equal(typeof primeSheet.getRow(headerRow + 1).getCell(2).value, 'number');
  assert.equal(primeSheet.getRow(headerRow + 1).getCell(2).value, 2);
  assert.equal(primeSheet.views[0].rightToLeft, true);
});

test('PrimePositionsLab: verses, words (797/519 summary parity), letters, and distribution + XLSX reload', async () => {
  // 1. Verses (Al-Baqarah local)
  const baqarahVerses = extractPrimeVerses(kufiIndex, 'surah', 'local', 2);
  assert.ok(baqarahVerses.length > 0);
  const versePayload = buildPrimePositionsExportPayload({
    activeSection: 'verses',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    versesState: {
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      viewMode: 'table',
      filterText: '',
      allItems: baqarahVerses,
      filteredItems: baqarahVerses,
    },
  });
  const verseRows = versePayload.seriesTables.find((t) => t.id === 'prime_verses')!.rows;
  assert.equal(verseRows.length, baqarahVerses.length);
  // Verbatim Quran text matches source corpus
  const firstVerse = baqarahVerses[0];
  const srcAyah = kufiCorpus.find((s) => s.number === 2)!.ayahs.find((a) => a.numberInSurah === firstVerse.verse.verseNumberInSurah)!;
  assert.equal(verseRows[0].textUthmani, srcAyah.textUthmani);

  // 2. Words (Al-Baqarah local: 797 occurrences, 519 unique forms)
  const baqarahWords = extractPrimeWords(kufiIndex, 'surah', 'local', 2);
  assert.equal(baqarahWords.length, 797);
  const wordsPayload = buildPrimePositionsExportPayload({
    activeSection: 'words',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    wordsState: {
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      viewMode: 'table',
      filterText: '',
      surahFilter: 0,
      allItems: baqarahWords,
      filteredItems: baqarahWords,
    },
  });
  const wordsTable = wordsPayload.seriesTables.find((t) => t.id === 'prime_words')!;
  const formsTable = wordsPayload.seriesTables.find((t) => t.id === 'prime_words_forms_summary')!;
  assert.equal(wordsTable.rows.length, 797);
  assert.equal(wordsTable.printMode, 'summary-only');
  assert.equal(formsTable.rows.length, 519);
  assert.equal(formsTable.printMode, 'summary-only');
  const formSum = formsTable.rows.reduce((s, r) => s + Number(r.occurrences || 0), 0);
  assert.equal(formSum, 797);

  // 3. Letters (Al-Fatihah local)
  const fatihahLetters = extractPrimeLetters(kufiIndex, 'surah', 'local', 1);
  assert.ok(fatihahLetters.length > 0);
  const lettersPayload = buildPrimePositionsExportPayload({
    activeSection: 'letters',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    lettersState: {
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      selectedCanonical: 'all',
      filterText: '',
      allItems: fatihahLetters,
      filteredItems: fatihahLetters,
    },
  });
  const letterDistTable = lettersPayload.seriesTables.find((t) => t.id === 'prime_letters_distribution')!;
  const lettersSum = letterDistTable.rows.reduce((s, r) => s + Number(r.count || 0), 0);
  assert.equal(lettersSum, fatihahLetters.length);

  // 4. Distribution (114 surahs, 7 tiers)
  const distSummary = computePrimeDistribution(kufiIndex, 'verse', 'local');
  assert.equal(distSummary.rows.length, 114);
  const distPayload = buildPrimePositionsExportPayload({
    activeSection: 'distribution',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    distributionState: {
      elementKind: 'verse',
      coordinateMode: 'local',
      filterMode: 'all',
      tierFilter: null,
      sortBy: 'surah',
      sortDir: 'asc',
      smallSampleThreshold: 10,
      summary: distSummary,
      filteredRows: distSummary.rows,
    },
  });
  const distTable = distPayload.seriesTables.find((t) => t.id === 'prime_distribution_surahs')!;
  const tierTable = distPayload.seriesTables.find((t) => t.id === 'prime_distribution_tiers')!;
  assert.equal(distTable.rows.length, 114);
  assert.equal(tierTable.rows.length, 7);

  // XLSX reload verification for words & distribution
  const wordsXlsx = await buildXlsxExport(wordsPayload);
  const wbWords = await loadWorkbook(wordsXlsx.file.content);
  const wordsSheet = wbWords.worksheets.find((ws) => {
    for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
      if (String(ws.getRow(r).getCell(10).value ?? '').trim() === 'الكلمة (رسم حرفي)') return true;
    }
    return false;
  })!;
  assert.ok(wordsSheet, 'Expected prime_words worksheet');
  assert.equal(findDataRowCount(wordsSheet, 'م').dataRows, 797);

  const distXlsx = await buildXlsxExport(distPayload);
  const wbDist = await loadWorkbook(distXlsx.file.content);
  const distSheet = wbDist.worksheets.find((ws) => {
    for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
      if (String(ws.getRow(r).getCell(7).value ?? '').trim() === 'المواضع الأولية') return true;
    }
    return false;
  })!;
  assert.ok(distSheet, 'Expected prime_distribution_surahs worksheet');
  assert.equal(findDataRowCount(distSheet, 'م').dataRows, 114);
});

test('PrimePositionsLab: relations detector separates independent vs circular results', async () => {
  // Independent relation: verse word count vs verse char count (no prime prefilter)
  const indepConfig: RelationQueryConfig = {
    elementKind: 'verse',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: false,
    propertyA: 'verse_word_count',
    propertyB: 'verse_char_count',
    operator: 'lt',
  };
  const indepEval = evaluateNumericalRelation(kufiIndex, indepConfig, {
    includeBaselineComparison: true,
    includeContextSnippet: true,
  });
  assert.equal(indepEval.integrity.isIndependentDiscovery, true);

  const indepPayload = buildPrimePositionsExportPayload({
    activeSection: 'relations',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    relationsState: {
      draftConfig: { ...indepConfig, operator: 'gt' },
      committedConfig: indepConfig,
      hasPendingDraftChanges: true,
      resultTab: 'matched',
      showBaselineComparison: true,
      smallSampleThreshold: 10,
      formulationSentence: 'اختبار مستقل على سورة الفاتحة',
      mathFormula: 'word_count < char_count',
      denominatorLabel: describeEvaluationDenominator({
        onlyPrimePositioned: indepConfig.onlyPrimePositioned,
        totalCount: indepEval.totalCount,
        matchedCount: indepEval.matchedCount,
        rate: indepEval.matchPercentage,
      }).denominatorLabel,
      evaluation: indepEval,
      baselineComparison: indepEval.baselineComparison,
      smallSampleAssessments: [assessSmallSampleSensitivity(indepEval.totalCount, 10)],
      hierarchyAssessment: assessHierarchicalRepetition(indepConfig.elementKind, [
        indepConfig.propertyA,
        indepConfig.propertyB,
      ]),
    },
  });

  assert.ok(indepPayload.seriesTables.some((t) => t.id === 'rel_matched_indep'));
  assert.ok(indepPayload.seriesTables.some((t) => t.id === 'rel_unmatched_indep'));
  assert.ok(!indepPayload.seriesTables.some((t) => t.id.includes('non_indep')));
  assert.equal(indepPayload.metadata.filters?.hasPendingDraftChanges, true);
  assert.ok(indepPayload.seriesTables.some((t) => t.id === 'relation_integrity_audit'));
  assert.ok(indepPayload.seriesTables.some((t) => t.id === 'relation_baseline_comparison'));

  // Circular relation: prime prefilter + testing local position is prime
  const circularConfig: RelationQueryConfig = {
    elementKind: 'verse',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    propertyA: 'verse_local_pos',
    propertyB: 'verse_word_count',
    operator: 'both_prime',
  };
  const circEval = evaluateNumericalRelation(kufiIndex, circularConfig, {
    includeBaselineComparison: true,
    includeContextSnippet: true,
  });
  assert.equal(circEval.integrity.status, 'prefilter_circular');
  assert.equal(circEval.integrity.isIndependentDiscovery, false);

  const circPayload = buildPrimePositionsExportPayload({
    activeSection: 'relations',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    relationsState: {
      draftConfig: circularConfig,
      committedConfig: circularConfig,
      hasPendingDraftChanges: false,
      resultTab: 'matched',
      showBaselineComparison: true,
      smallSampleThreshold: 10,
      formulationSentence: 'اختبار دائري على المواضع الأولية',
      mathFormula: 'isPrime(local_pos) ∧ isPrime(word_count)',
      denominatorLabel: describeEvaluationDenominator({
        onlyPrimePositioned: circularConfig.onlyPrimePositioned,
        totalCount: circEval.totalCount,
        matchedCount: circEval.matchedCount,
        rate: circEval.matchPercentage,
      }).denominatorLabel,
      evaluation: circEval,
      baselineComparison: circEval.baselineComparison,
    },
  });

  assert.ok(circPayload.seriesTables.some((t) => t.id === 'rel_matched_non_indep'));
  assert.ok(circPayload.seriesTables.some((t) => t.id === 'rel_unmatched_non_indep'));
  assert.ok(!circPayload.seriesTables.some((t) => t.id.endsWith('_indep') && !t.id.includes('non_indep')));
  assert.ok(circPayload.summaryMetrics.some((m) => m.key === 'raw_non_independent_rate'));
  assert.ok(!circPayload.summaryMetrics.some((m) => m.key === 'independent_match_rate'));

  const xlsxRes = await buildXlsxExport(circPayload);
  const wb = await loadWorkbook(xlsxRes.file.content);
  assert.ok(wb.worksheets.length >= 4);
});

test('PrimePositionsLab: hypotheses lab segregates circular active evaluation & saved hypotheses', async () => {
  const circularHyp: HypothesisDefinition = {
    id: 'hyp-circ-1',
    title: 'فرضية دائرية للتجربة',
    elementKind: 'verse',
    scope: 'surah',
    surahNumber: 2,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    logicalOperator: 'AND',
    conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'is_prime' }],
  };
  const evalRes = evaluateHypothesis(kufiIndex, circularHyp, {
    includeBaselineComparison: true,
    includeContextSnippet: true,
  });
  assert.equal(evalRes.integrity.isIndependentDiscovery, false);

  const savedEntries: SavedHypothesisEntry[] = [
    {
      hypothesis: {
        id: 'saved-indep',
        title: 'فرضية مستقلة محفوظة',
        elementKind: 'surah',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: false,
        logicalOperator: 'AND',
        conditions: [{ id: 'sc1', property: 'surah_total_verses', operator: 'is_prime' }],
      },
      savedAt: '2026-12-01T10:00:00Z',
      lastRun: {
        mushafType: kufiMushaf.name,
        profileName: baselineStd.name,
        integrityStatus: 'independent',
        integrityLabel: 'مستقلة منطقياً',
        totalEvaluated: 114,
        matchedCount: 28,
        failedCount: 86,
        matchRate: 24.56,
        executedAt: '2026-12-01T10:00:00Z',
      },
    },
    {
      hypothesis: circularHyp,
      savedAt: '2026-12-02T10:00:00Z',
      lastRun: {
        mushafType: kufiMushaf.name,
        profileName: baselineStd.name,
        surahName: 'سُورَةُ الْبَقَرَةِ',
        integrityStatus: 'prefilter_circular',
        integrityLabel: 'دائرية',
        totalEvaluated: evalRes.totalEvaluated,
        matchedCount: evalRes.matchedCount,
        failedCount: evalRes.failedCount,
        matchRate: evalRes.matchRate,
        executedAt: '2026-12-02T10:00:00Z',
      },
    },
  ];

  const payload = buildPrimePositionsExportPayload({
    activeSection: 'hypotheses',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    hypothesesState: {
      draft: circularHyp,
      committed: circularHyp,
      hasPendingDraftChanges: false,
      caseTab: 'matched',
      showBaselineComparison: true,
      smallSampleThreshold: 10,
      statementText: formatHypothesisStatement(circularHyp, (n) => {
        const b = kufiIndex.getSurahBounds(n);
        return b ? formatSurahName(b.surahName) : `سورة ${n}`;
      }),
      denominatorLabel: 'آيات البقرة ذات المواضع الأولية',
      evaluation: evalRes,
      baselineComparison: evalRes.baselineComparison,
      savedHypotheses: savedEntries,
    },
  });

  assert.ok(payload.seriesTables.some((t) => t.id === 'hypothesis_conditions'));
  assert.ok(payload.seriesTables.some((t) => t.id === 'hypothesis_integrity_audit'));
  assert.ok(payload.seriesTables.some((t) => t.id === 'hyp_matched_non_indep'));
  assert.ok(payload.seriesTables.some((t) => t.id === 'hyp_failed_non_indep'));
  const savedIndep = payload.seriesTables.find((t) => t.id === 'saved_hyp_independent')!;
  const savedNonIndep = payload.seriesTables.find((t) => t.id === 'saved_hyp_non_indep')!;
  assert.equal(savedIndep.rows.length, 1);
  assert.equal(savedNonIndep.rows.length, 1);
  assert.equal(savedIndep.rows[0].isIndependentDiscovery, true);
  assert.equal(savedNonIndep.rows[0].isIndependentDiscovery, false);

  const xlsxRes = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxRes.file.content);
  assert.ok(wb.worksheets.length >= 6);
});

test('Dashboard export: Kufi (6,236 ayahs) and Madani (6,214 ayahs) + XLSX reload', async () => {
  const kufiFiltered = buildDashboardExportPayload({
    scope: 'filtered',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    activeProfile: BASELINE_STANDARD_PROFILE,
    isBaselineActive: true,
    countSystem: 'كوفي',
    surahs: kufiSurahs,
    letterStats: kufiLetterStats,
    macroStats: kufiMacroStats,
    corpus: kufiCorpus,
    topLettersLimit: 10,
  });
  assert.equal(kufiFiltered.seriesTables.find((t) => t.id === 'frequent_letters')!.rows.length, 10);

  const kufiAll = buildDashboardExportPayload({
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    activeProfile: BASELINE_STANDARD_PROFILE,
    isBaselineActive: true,
    countSystem: 'كوفي',
    surahs: kufiSurahs,
    letterStats: kufiLetterStats,
    macroStats: kufiMacroStats,
    corpus: kufiCorpus,
    topLettersLimit: 10,
  });

  const lettersAll = kufiAll.seriesTables.find((t) => t.id === 'frequent_letters')!;
  assert.equal(lettersAll.rows.length, 28);
  assert.equal(kufiAll.seriesTables.find((t) => t.id === 'longest_surahs')!.rows.length, 5);
  assert.equal(kufiAll.seriesTables.find((t) => t.id === 'shortest_surahs')!.rows.length, 5);

  const kufiWordHist = kufiAll.seriesTables.find((t) => t.id === 'verse_length_histogram')!;
  const kufiCharHist = kufiAll.seriesTables.find((t) => t.id === 'verse_length_chars_hist')!;
  assert.equal(kufiWordHist.rows.reduce((s, r) => s + Number(r.count || 0), 0), 6236);
  assert.equal(kufiCharHist.rows.reduce((s, r) => s + Number(r.count || 0), 0), 6236);
  assert.equal(kufiAll.summaryMetrics.find((m) => m.key === 'total_surahs')?.value, 114);
  assert.equal(kufiAll.summaryMetrics.find((m) => m.key === 'total_verses')?.value, 6236);

  const jsonParsed = JSON.parse(buildJsonExport(kufiAll).file.content);
  assert.equal(jsonParsed.metadata.mushaf.id, 'kufi');
  assert.equal(jsonParsed.metadata.statisticalStandard.id, BASELINE_STANDARD_PROFILE.id);

  // Madani verification (6,214 ayahs)
  const madaniAll = buildDashboardExportPayload({
    scope: 'all',
    mushaf: madaniMushaf,
    statisticalStandard: baselineStd,
    activeProfile: BASELINE_STANDARD_PROFILE,
    isBaselineActive: true,
    countSystem: 'مدني',
    surahs: madaniSurahs,
    letterStats: madaniLetterStats,
    macroStats: madaniMacroStats,
    corpus: madaniCorpus,
    topLettersLimit: 10,
  });
  const madaniWordHist = madaniAll.seriesTables.find((t) => t.id === 'verse_length_histogram')!;
  assert.equal(madaniWordHist.rows.reduce((s, r) => s + Number(r.count || 0), 0), 6214);

  const xlsxRes = await buildXlsxExport(kufiAll);
  const wb = await loadWorkbook(xlsxRes.file.content);
  assert.ok(wb.worksheets.length >= 7);
  const histSheet = wb.worksheets.find((ws) => {
    for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
      if (String(ws.getRow(r).getCell(2).value ?? '').includes('فئة الطول')) return true;
    }
    return false;
  })!;
  assert.ok(histSheet, 'Expected verse_length_histogram sheet');
  assert.equal(findDataRowCount(histSheet, 'م').dataRows, 7);
});

test('SurahExplorer export: all 114 vs filtered+sorted 28 Medinan + verbatim extremes + XLSX reload', async () => {
  const medinanSorted = kufiSurahs
    .filter((s) => !s.isMeccan)
    .sort((a, b) => b.totalWords - a.totalWords);
  assert.equal(medinanSorted.length, 28);
  assert.equal(medinanSorted[0].number, 2); // Al-Baqarah longest Medinan

  const payloadAll = buildSurahExplorerExportPayload({
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    isSplitActive: false,
    allSurahs: kufiSurahs,
    filteredSurahs: medinanSorted,
    searchTerm: '',
    filterType: 'all',
    lengthFilter: 'all',
    featureFilter: 'all',
    filterCluster: 'all',
    sortBy: 'number',
    spectrumMetric: 'words',
  });
  const dirAll = payloadAll.seriesTables.find((t) => t.id === 'surahs_directory')!;
  const extAll = payloadAll.seriesTables.find((t) => t.id === 'surah_ayah_extremes')!;
  const clustersAll = payloadAll.seriesTables.find((t) => t.id === 'sahaba_clusters_summary')!;
  assert.equal(dirAll.rows.length, 114);
  assert.equal(extAll.rows.length, 114);
  assert.equal(clustersAll.rows.reduce((s, r) => s + Number(r.surahsCount || 0), 0), 114);

  // Verbatim ayah text check for Al-Baqarah
  const baqarahExt = extAll.rows.find((r) => r.number === 2)!;
  const baqarahSrc = kufiSurahs.find((s) => s.number === 2)!;
  assert.equal(baqarahExt.shortestAyahText, baqarahSrc.ayahs.shortestAyah.textUthmani);
  assert.equal(baqarahExt.longestAyahText, baqarahSrc.ayahs.longestAyah.textUthmani);

  const payloadFiltered = buildSurahExplorerExportPayload({
    scope: 'filtered',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    isSplitActive: false,
    allSurahs: kufiSurahs,
    filteredSurahs: medinanSorted,
    searchTerm: '',
    filterType: 'Medinan',
    lengthFilter: 'all',
    featureFilter: 'all',
    filterCluster: 'all',
    sortBy: 'words-desc',
    spectrumMetric: 'words',
  });
  const dirFilt = payloadFiltered.seriesTables.find((t) => t.id === 'surahs_directory')!;
  const clustersFilt = payloadFiltered.seriesTables.find((t) => t.id === 'sahaba_clusters_summary')!;
  assert.equal(dirFilt.rows.length, 28);
  assert.equal(dirFilt.rows[0].number, 2);
  assert.equal(clustersFilt.rows.reduce((s, r) => s + Number(r.surahsCount || 0), 0), 28);
  assert.ok(payloadFiltered.metadata.exclusions?.some((e) => e.type === 'revelation_type'));

  const xlsxRes = await buildXlsxExport(payloadAll);
  const wb = await loadWorkbook(xlsxRes.file.content);
  const dirSheet = wb.worksheets.find((ws) => {
    for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
      if (String(ws.getRow(r).getCell(1).value ?? '').trim() === 'الترتيب المعروض') return true;
    }
    return false;
  })!;
  assert.ok(dirSheet, 'Expected surahs_directory worksheet');
  const { headerRow, dataRows } = findDataRowCount(dirSheet, 'الترتيب المعروض');
  assert.equal(dataRows, 114);
  // TTR column (12) is percent scaled to 0..1 fraction
  const ttrVal = dirSheet.getRow(headerRow + 1).getCell(12).value;
  assert.equal(typeof ttrVal, 'number');
  assert.ok((ttrVal as number) >= 0 && (ttrVal as number) <= 1, `Expected TTR fraction in 0..1, got ${ttrVal}`);
});

test('Formula injection protection & UTF-8 BOM across CSV and XLSX', async () => {
  const payload: AnalyticsExportPayload = {
    kind: 'analytics',
    metadata: {
      exportedAt: new Date().toISOString(),
      labId: 'test-formula',
      labName: 'اختبار الحماية',
      reportTitle: 'اختبار Formula Injection',
      schemaVersion: '1.0.0',
      scope: 'all',
      exportedCount: 2,
      totalAvailableCount: 2,
    },
    summaryMetrics: [{ key: 'n', label: 'عدد', value: -3.75, type: 'number' }],
    seriesTables: [
      {
        id: 'injection_check',
        title: 'فحص الصيغ الخبيثة والأرقام السالبة',
        columns: [
          { key: 'a', label: 'نص خطير', type: 'text' },
          { key: 'b', label: 'رقم سالب حقيقي', type: 'number', precision: 2 },
        ],
        rows: [
          { a: '=SUM(1,2)', b: -3.75 },
          { a: '+cmd|evil', b: -10 },
          { a: '@SUM(A1)', b: 42 },
          { a: '-HYPERLINK("http://x")', b: 0 },
        ],
      },
    ],
  };

  const csvBundle = buildCsvExport(payload);
  assert.ok(csvBundle.files.length >= 1);
  for (const file of csvBundle.files) {
    assert.ok(String(file.content).startsWith(UTF8_BOM), `CSV file ${file.filename} missing UTF-8 BOM`);
  }
  const allCsvText = csvBundle.files.map((f) => String(f.content)).join('\n');
  assert.ok(allCsvText.includes("'=SUM(1,2)"));
  assert.ok(allCsvText.includes("'+cmd|evil"));
  assert.ok(allCsvText.includes("'@SUM(A1)"));
  assert.ok(allCsvText.includes("'-HYPERLINK"));
  assert.ok(allCsvText.includes('-3.75'));

  const xlsxRes = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxRes.file.content);
  let sawRealNegative = false;
  for (const ws of wb.worksheets) {
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        if (cell.value && typeof cell.value === 'object' && 'formula' in cell.value) {
          assert.fail(`Unexpected Excel formula object found: ${JSON.stringify(cell.value)}`);
        }
        if (cell.value === -3.75) {
          sawRealNegative = true;
        }
      });
    });
  }
  assert.equal(sawRealNegative, true, 'Real negative number -3.75 must remain numeric');
});

test('Print HTML checks: RTL, local KFGQPC font, summary-only notice, diacritics, and no duplicate "سورة سورة"', () => {
  const baqarahWords = extractPrimeWords(kufiIndex, 'surah', 'local', 2);
  const wordsPayload = buildPrimePositionsExportPayload({
    activeSection: 'words',
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    index: kufiIndex,
    wordsState: {
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      viewMode: 'table',
      filterText: '',
      surahFilter: 0,
      allItems: baqarahWords,
      filteredItems: baqarahWords,
    },
  });
  const wordsPrint = buildPrintableReportHtml(wordsPayload, {
    assetBaseUrl: `file://${path.join(rootDir, 'public')}`,
  });
  assert.ok(wordsPrint.html.includes('dir="rtl"'));
  assert.ok(wordsPrint.html.includes('KFGQPC'));
  assert.ok(wordsPrint.html.includes('ملخصاً مقروءاً'));
  assert.ok(!wordsPrint.html.includes('سورة سورة'), 'Must not duplicate "سورة سورة" in print report');

  const explorerPayload = buildSurahExplorerExportPayload({
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
    isSplitActive: false,
    allSurahs: kufiSurahs,
    filteredSurahs: kufiSurahs,
    searchTerm: '',
    filterType: 'all',
    lengthFilter: 'all',
    featureFilter: 'all',
    filterCluster: 'all',
    sortBy: 'number',
    spectrumMetric: 'words',
  });
  const explorerPrint = buildPrintableReportHtml(explorerPayload, {
    assetBaseUrl: `file://${path.join(rootDir, 'public')}`,
  });
  assert.ok(explorerPrint.html.includes('dir="rtl"'));
  assert.ok(
    explorerPrint.html.includes('النَّاسِ') || explorerPrint.html.includes('الناس'),
    'Expected Surah An-Nas name in print report'
  );
  assert.ok(!explorerPrint.html.includes('سورة سورة'), 'Must not duplicate "سورة سورة" in SurahExplorer print report');
});
