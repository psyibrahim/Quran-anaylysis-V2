import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type {
  ExcludedWordInstance,
  LetterStatsData,
  QuranSurahCorpus,
  SurahData,
} from '../src/types';
import { computeUnifiedWordComparison } from '../src/search/wordComparisonUnified';
import { DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search/presetsStorage';
import {
  SCATTER_METRICS,
  calculateLinearRegression,
  calculatePearsonCorrelation,
  calculateSpearmanCorrelation,
  getCorrelationInterpretation,
  getSurahMetricValue,
  CANONICAL_REVELATION_ORDER,
} from '../src/utils/scatterMetrics';
import { calculateQuranGoldenRatioStats } from '../src/utils/goldenRatioStats';
import { computeHawameemReport, HAWAMEEM_METADATA, HAWAMEEM_TRADITIONS } from '../src/utils/hawameemData';
import {
  buildCsvExport,
  buildHawameemExportPayload,
  buildJsonExport,
  buildPrintableReportHtml,
  buildScatterPlotExportPayload,
  buildWordComparatorExportPayload,
  buildXlsxExport,
  type ScatterExportPoint,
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
const madaniSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/surahs_madani.json'), 'utf8')
) as SurahData[];
const madaniLetterStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/letterStats_madani.json'), 'utf8')
) as LetterStatsData;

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
  hash: 'test-hash-p6',
};

// ============================================================================
// 1. WordComparatorLab
// ============================================================================

test('Phase 6: WordComparatorLab exports strictly separated tables, diffs, evidences, and exclusions across all 4 formats', async () => {
  const baseReport = computeUnifiedWordComparison(
    kufiCorpus,
    ['دنيا', 'آخرة'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [],
    []
  );
  assert.ok(baseReport.matchingAyahs.length > 50, 'expected real Quranic matches for دنيا / آخرة');

  // Pick a real slot 0 ('دنيا') occurrence and a real slot 1 ('آخرة') variant to exclude
  const firstAyah = baseReport.matchingAyahs.find((a) => (a.matchedSlots?.[0]?.length ?? 0) > 0)!;
  assert.ok(firstAyah, 'expected at least one ayah containing slot 0 match');
  const firstOcc = firstAyah.matchedSlots![0][0];
  const rawOccId = firstOcc.occurrenceId || `${firstAyah.surahNumber}:${firstAyah.verseNumber}:${firstOcc.wordIndex}`;
  const excludedInstanceKey = `group:0:item:0::${rawOccId}`;
  const excludedInstances: Record<string, ExcludedWordInstance> = {
    [excludedInstanceKey]: {
      instanceKey: excludedInstanceKey,
      surahNumber: firstAyah.surahNumber,
      surahName: firstAyah.surahName,
      verseNumber: firstAyah.verseNumber,
      wordIndex: firstOcc.wordIndex,
      tokenRaw: firstOcc.tokenRaw,
      tokenClean: firstOcc.tokenClean,
      queryWord: 'دنيا',
      slotIndex: 0,
      groupIndex: 0,
      itemIndex: 0,
    },
  };
  const excludedVariantSample = baseReport.singleStats[1].variants?.[0]?.surfaceClean;
  const excludedVariants = excludedVariantSample ? [`group:1:item:0::${excludedVariantSample}`] : [];

  const report = computeUnifiedWordComparison(
    kufiCorpus,
    ['دنيا', 'آخرة'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    excludedVariants,
    Object.keys(excludedInstances)
  );

  // Ensure the excluded single instance is reflected in the active counts
  const baseTotal0 = baseReport.singleStats[0].uniquePositionsCount ?? baseReport.singleStats[0].totalOccurrences;
  const afterTotal0 = report.singleStats[0].uniquePositionsCount ?? report.singleStats[0].totalOccurrences;
  assert.equal(afterTotal0, baseTotal0 - 1, 'excluding 1 instance must decrement group 1 count by 1');

  const payload = buildWordComparatorExportPayload({
    report,
    filteredAyahs: report.matchingAyahs,
    filteredSurahRows: report.surahRows,
    scope: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    searchMode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedVariants,
    excludedInstances,
    activeTab: 'overview',
  });

  // 1) Payload structure & separation
  assert.equal(payload.kind, 'comparison');
  assert.equal(payload.summaryTable.id, 'groups_summary');
  assert.equal(payload.sharedTable?.id, 'cooccurrence_pairs');
  assert.equal(payload.diffsTable?.id, 'group_differences');
  assert.equal(payload.differentTable?.id, 'form_variants');
  assert.equal(payload.evidencesTable?.id, 'ayah_evidences');
  assert.equal(payload.evidencesTable?.rows.length, report.matchingAyahs.length);
  const extraIds = (payload.extraTables ?? []).map((t) => t.id);
  assert.ok(extraIds.includes('surah_distribution'));
  assert.ok(extraIds.includes('affix_stats'));
  assert.ok(extraIds.includes('exclusions'));
  const exclTable = payload.extraTables!.find((t) => t.id === 'exclusions')!;
  assert.equal(exclTable.rows.length, Object.keys(excludedInstances).length + excludedVariants.length);

  // Verbatim Quranic text preserved
  const sampleAyah = report.matchingAyahs.find((a) => a.surahNumber === 2 && a.verseNumber === 85) ?? report.matchingAyahs[0];
  const exportedRow = payload.evidencesTable!.rows.find(
    (r) => r.surahNumber === sampleAyah.surahNumber && r.verseNumber === sampleAyah.verseNumber
  );
  assert.ok(exportedRow);
  assert.equal(exportedRow!.textUthmani, sampleAyah.textUthmani);

  // 2) CSV (UTF-8 BOM, separated files, Row-1 headers)
  const csvBundle = buildCsvExport(payload);
  assert.ok(csvBundle.files.length >= 8, `expected >= 8 separated CSV files, got ${csvBundle.files.length}`);
  const csvIds = csvBundle.files.map((f) => f.id);
  assert.ok(csvIds.includes('groups_summary'));
  assert.ok(csvIds.includes('group_differences'));
  assert.ok(csvIds.includes('cooccurrence_pairs'));
  assert.ok(csvIds.includes('form_variants'));
  assert.ok(csvIds.includes('ayah_evidences'));
  assert.ok(csvIds.includes('exclusions'));
  for (const f of csvBundle.files) {
    assert.ok(typeof f.content === 'string' && f.content.startsWith('\uFEFF'), `${f.id} must have UTF-8 BOM`);
  }
  const evCsv = csvBundle.files.find((f) => f.id === 'ayah_evidences')!.content as string;
  assert.ok(evCsv.includes(sampleAyah.textUthmani));
  assert.equal(csvBundle.files.find((f) => f.id === 'ayah_evidences')!.rowCount, report.matchingAyahs.length);

  // 3) JSON (NO BOM, complete metadata & rules & exclusions)
  const jsonBundle = buildJsonExport(payload);
  const jsonStr = jsonBundle.file.content as string;
  assert.ok(!jsonStr.startsWith('\uFEFF'), 'JSON must not have UTF-8 BOM');
  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.metadata.mushaf.id, 'kufi');
  assert.equal(parsed.metadata.statisticalStandard.hash, 'test-hash-p6');
  assert.equal(parsed.metadata.settings['نمط المطابقة'], 'البحث الإملائي');
  assert.equal(parsed.metadata.exclusions.length, excludedVariants.length > 0 ? 2 : 1);

  // 4) XLSX round-trip
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const evSheetSummary = xlsxBundle.sheets.find((s) => s.rowCount === report.matchingAyahs.length && s.columnCount === 10);
  assert.ok(evSheetSummary, 'XLSX must contain full ayah evidences sheet without truncation');
  assert.ok(wb.worksheets.length >= 9, `expected >= 9 XLSX sheets, got ${wb.worksheets.length}`);
  const evSheet = wb.getWorksheet(evSheetSummary!.name)!;
  assert.equal(evSheet.views[0]?.rightToLeft, true);
  assert.equal(typeof evSheet.getRow(2).getCell(1).value, 'number');

  // Verify diffs sheet keeps true numeric differences
  const diffSheetSummary = xlsxBundle.sheets.find((s) => s.columnCount === 18);
  assert.ok(diffSheetSummary, 'XLSX must contain group_differences sheet');
  const diffSheet = wb.getWorksheet(diffSheetSummary!.name)!;
  assert.equal(typeof diffSheet.getRow(2).getCell(6).value, 'number');

  // 5) Print HTML (RTL, local fonts, zero truncation)
  const printDoc = buildPrintableReportHtml(payload);
  assert.ok(printDoc.html.includes('dir="rtl"'));
  assert.ok(printDoc.html.includes('KFGQPC Uthmanic Hafs'));
  assert.ok(printDoc.html.includes('سجل الاستبعادات النشطة'));
  assert.ok(printDoc.html.includes(sampleAyah.textUthmani));

  // 6) Filtered scope respects active view filters
  const sharedOnlyAyahs = report.matchingAyahs.filter(
    (ay) => (ay.matchedSlots?.filter((items) => items.length > 0).length ?? 0) > 1
  );
  const sharedOnlySurahs = report.surahRows.filter((r) => r.hasAllWords);
  const filteredPayload = buildWordComparatorExportPayload({
    report,
    filteredAyahs: sharedOnlyAyahs,
    filteredSurahRows: sharedOnlySurahs,
    scope: 'filtered',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
    searchMode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedVariants,
    excludedInstances,
    activeTab: 'verses',
    verseFilterWord: 'shared_only',
    surahTableFilter: 'cooccur_only',
  });
  assert.equal(filteredPayload.metadata.scope, 'filtered');
  assert.equal(filteredPayload.evidencesTable?.rows.length, sharedOnlyAyahs.length);
  assert.equal(filteredPayload.metadata.totalAvailableCount, report.matchingAyahs.length);
  assert.equal(filteredPayload.metadata.filters?.['تصفية الشواهد'], 'الآيات المشتركة فقط');
});

// ============================================================================
// 2. SurahGoldenRatioScatterPlot
// ============================================================================

test('Phase 6: SurahGoldenRatioScatterPlot exports full numeric series, regression, and reference lines across all 4 formats', async () => {
  const globalStats = calculateQuranGoldenRatioStats(kufiSurahs, false);
  const xDef = SCATTER_METRICS.totalWords;
  const yDef = SCATTER_METRICS.ratioToMean;
  const globalMeanWords = globalStats.meanWordsPerSurah || 0;
  const globalMedianWords = globalStats.medianWordsPerSurah || 0;

  const allPoints: ScatterExportPoint[] = kufiSurahs.map((s) => ({
    surah: s,
    surahNumber: s.number,
    surahName: s.name,
    englishName: s.englishName,
    isMeccan: s.isMeccan ?? s.revelationType === 'Meccan',
    revelationType: s.revelationType,
    revelationOrder: CANONICAL_REVELATION_ORDER[s.number] || s.revelationOrder || s.number,
    xRaw: getSurahMetricValue(s, xDef.id, { meanWords: globalMeanWords, medianWords: globalMedianWords, useAnalyticalUnits: false }),
    yRaw: getSurahMetricValue(s, yDef.id, { meanWords: globalMeanWords, medianWords: globalMedianWords, useAnalyticalUnits: false }),
  }));

  const xVals = allPoints.map((p) => p.xRaw);
  const yVals = allPoints.map((p) => p.yRaw);
  const pearsonR = calculatePearsonCorrelation(xVals, yVals);
  const spearmanRho = calculateSpearmanCorrelation(xVals, yVals);
  const regression = calculateLinearRegression(xVals, yVals);
  const interp = getCorrelationInterpretation(pearsonR);

  // Deliberately simulate zoomed viewport to ensure NO points are dropped from export
  const payload = buildScatterPlotExportPayload({
    points: allPoints,
    totalAvailableCount: allPoints.length,
    scope: 'all',
    xDef,
    yDef,
    globalMeanWords,
    globalMedianWords,
    useAnalyticalUnits: false,
    dynamicRefCtx: {
      meanAyahs: 6236 / 114,
      meanWordsPerAyah: globalStats.totalQuranWords / 6236,
      meanWordLength: 4.2,
      meccanCount: 86,
      totalSurahs: 114,
      totalWords: globalStats.totalQuranWords,
      totalAyahs: 6236,
      useAnalyticalUnits: false,
    },
    pearsonR,
    spearmanRho,
    regression,
    correlationStrengthAr: interp.strengthAr,
    correlationDirectionAr: interp.directionAr,
    showReferenceLines: true,
    showRegressionLine: true,
    enableJitter: false,
    zoomLevel: 2.5,
    zoomFocus: 'cluster',
    xMin: 0,
    xMax: 500,
    yMin: 0,
    yMax: 1,
    revelationFilter: 'all',
    presetFilter: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });

  // 1) Payload checks
  assert.equal(payload.kind, 'analytics');
  const pointsTable = payload.seriesTables.find((t) => t.id === 'scatter_points')!;
  assert.equal(pointsTable.rows.length, 114, 'must export all 114 surahs even when zoomed');
  const outsideZoomCount = pointsTable.rows.filter((r) => r.insideZoomWindow === false).length;
  assert.ok(outsideZoomCount > 0, 'simulated zoom should flag out-of-window surahs without dropping them');
  assert.ok((payload.referenceLines?.length ?? 0) >= 5, 'expected X & Y golden ratio reference lines');
  assert.ok((payload.equations?.length ?? 0) >= 3, 'expected axis definitions, golden constants, and OLS equation');

  // 2) CSV includes separate reference_lines table!
  const csvBundle = buildCsvExport(payload);
  const refCsvFile = csvBundle.files.find((f) => f.id === 'reference_lines');
  assert.ok(refCsvFile, 'CSV bundle must include reference_lines as its own file');
  assert.equal(refCsvFile!.rowCount, payload.referenceLines!.length);
  const ptsCsvFile = csvBundle.files.find((f) => f.id === 'scatter_points')!;
  assert.equal(ptsCsvFile.rowCount, 114);
  assert.ok((ptsCsvFile.content as string).startsWith('\uFEFF'));

  // 3) JSON preserves raw numbers & reference lines (no BOM)
  const jsonStr = buildJsonExport(payload).file.content as string;
  assert.ok(!jsonStr.startsWith('\uFEFF'));
  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.data.referenceLines.length, payload.referenceLines!.length);
  assert.equal(typeof parsed.data.seriesTables[0].rows[0].xValue, 'number');
  assert.equal(parsed.data.summaryMetrics.find((m: any) => m.key === 'pearsonR').value, pearsonR);

  // 4) XLSX round-trip
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const refSheet = wb.getWorksheet('المعادلات والمرجع');
  assert.ok(refSheet, 'XLSX must include المعادلات والمرجع sheet');
  const ptsSheet = wb.getWorksheet('بيانات نقاط المخطط المبعثر');
  assert.ok(ptsSheet, 'XLSX must include scatter points sheet');
  assert.equal(ptsSheet!.rowCount - 1, 114);
  assert.equal(typeof ptsSheet!.getRow(2).getCell(9).value, 'number');

  // 5) Print HTML includes reference lines table & regression equation
  const printDoc = buildPrintableReportHtml(payload);
  assert.ok(printDoc.html.includes('خطوط المرجع المستخدمة في الرسم'));
  assert.ok(printDoc.html.includes(regression!.equation));

  // 6) Filtered Meccan scope
  const meccanPoints = allPoints.filter((p) => p.revelationType === 'Meccan');
  const filteredPayload = buildScatterPlotExportPayload({
    points: meccanPoints,
    totalAvailableCount: allPoints.length,
    scope: 'filtered',
    xDef,
    yDef,
    globalMeanWords,
    globalMedianWords,
    useAnalyticalUnits: false,
    dynamicRefCtx: { totalSurahs: 114, meccanCount: 86 },
    pearsonR: calculatePearsonCorrelation(meccanPoints.map((p) => p.xRaw), meccanPoints.map((p) => p.yRaw)),
    spearmanRho: calculateSpearmanCorrelation(meccanPoints.map((p) => p.xRaw), meccanPoints.map((p) => p.yRaw)),
    regression: calculateLinearRegression(meccanPoints.map((p) => p.xRaw), meccanPoints.map((p) => p.yRaw)),
    correlationStrengthAr: interp.strengthAr,
    correlationDirectionAr: interp.directionAr,
    showReferenceLines: false,
    showRegressionLine: false,
    enableJitter: false,
    zoomLevel: 1,
    zoomFocus: 'center',
    xMin: 0,
    xMax: 10000,
    yMin: 0,
    yMax: 10,
    revelationFilter: 'Meccan',
    presetFilter: 'all',
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });
  assert.equal(filteredPayload.metadata.exportedCount, meccanPoints.length);
  assert.equal(filteredPayload.metadata.totalAvailableCount, 114);
  assert.equal(filteredPayload.metadata.filters?.['نوع النزول'], 'مكية فقط');
  assert.ok(filteredPayload.referenceLines![0].description?.includes('مخفي بصرياً'));
});

// ============================================================================
// 3. HawameemLab (Kufi + Madani)
// ============================================================================

test('Phase 6: HawameemLab exports all 8 separated tables with verbatim openings and traditions across all 4 formats', async () => {
  const kufiReport = computeHawameemReport(kufiSurahs, kufiLetterStats, false);
  const payload = buildHawameemExportPayload({
    report: kufiReport,
    letterStats: kufiLetterStats,
    activeLetters: kufiLetterStats.letters,
    activeSubTab: 'openings',
    useAnalyticalWords: false,
    mushaf: kufiMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });

  // 1) All 8 separated tables
  assert.equal(payload.kind, 'analytics');
  const tableIds = payload.seriesTables.map((t) => t.id);
  for (const expectedId of [
    'hawameem_overview',
    'hawameem_letter_counts',
    'hawameem_letter_percentages',
    'hawameem_letter_deviations',
    'hawameem_similarity_7x7',
    'hawameem_rhyme_distribution',
    'hawameem_openings',
    'hawameem_traditions',
  ]) {
    assert.ok(tableIds.includes(expectedId), `missing table ${expectedId}`);
  }
  const openingsTable = payload.seriesTables.find((t) => t.id === 'hawameem_openings')!;
  assert.equal(openingsTable.rows.length, 7);
  assert.equal(openingsTable.rows[2].openingUthmani, HAWAMEEM_METADATA[42].openingUthmani);
  assert.equal(openingsTable.rows[0].followingVerseUthmani, HAWAMEEM_METADATA[40].followingVerseUthmani);
  const tradTable = payload.seriesTables.find((t) => t.id === 'hawameem_traditions')!;
  assert.equal(tradTable.rows.length, HAWAMEEM_TRADITIONS.length);

  // 2) CSV
  const csvBundle = buildCsvExport(payload);
  assert.ok(csvBundle.files.length >= 10);
  const openingsCsv = csvBundle.files.find((f) => f.id === 'hawameem_openings')!.content as string;
  assert.ok(openingsCsv.startsWith('\uFEFF'));
  assert.ok(openingsCsv.includes(HAWAMEEM_METADATA[42].openingUthmani));

  // 3) JSON (no BOM)
  const jsonStr = buildJsonExport(payload).file.content as string;
  assert.ok(!jsonStr.startsWith('\uFEFF'));
  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.metadata.mushaf.id, 'kufi');
  assert.equal(parsed.data.referenceLines.length, 3);

  // 4) XLSX round-trip (percent values scaled 0..1)
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const simSheet = wb.getWorksheet('مصفوفة التشابه (7×7)');
  assert.ok(simSheet);
  assert.equal(simSheet!.rowCount - 1, 7);
  // Diagonal self-similarity is 100% => stored as 1.0 in Excel
  assert.equal(simSheet!.getRow(2).getCell(3).value, 1);
  const openSheet = wb.getWorksheet('فواتح الحواميم والنصوص');
  assert.ok(openSheet);
  assert.equal(openSheet!.getRow(4).getCell(3).value, HAWAMEEM_METADATA[42].openingUthmani);

  // 5) Print HTML preserves all openings & traditions & RTL
  const printDoc = buildPrintableReportHtml(payload);
  assert.ok(printDoc.html.includes('dir="rtl"'));
  assert.ok(printDoc.html.includes('KFGQPC Uthmanic Hafs'));
  assert.ok(printDoc.html.includes(HAWAMEEM_METADATA[40].followingVerseUthmani));
  assert.ok(printDoc.html.includes(HAWAMEEM_TRADITIONS[0].quote));

  // 6) Madani dataset uses Warsh hint and Madani metadata
  const madaniReport = computeHawameemReport(madaniSurahs, madaniLetterStats, false);
  const madaniPayload = buildHawameemExportPayload({
    report: madaniReport,
    letterStats: madaniLetterStats,
    activeLetters: madaniLetterStats.letters,
    activeSubTab: 'matrix',
    useAnalyticalWords: false,
    mushaf: madaniMushafMeta,
    statisticalStandard: baselineStandardMeta,
  });
  assert.equal(madaniPayload.metadata.mushaf?.id, 'madani');
  const madaniOpenings = madaniPayload.seriesTables.find((t) => t.id === 'hawameem_openings')!;
  assert.equal(madaniOpenings.columns.find((c) => c.key === 'openingUthmani')?.scriptHint, 'warsh');
});

// ============================================================================
// 4. Legacy Removal Source Hygiene
// ============================================================================

test('Phase 6: migrated components no longer invoke legacy handleExportCSV or window.print()', () => {
  const hawameemSrc = fs.readFileSync(path.join(rootDir, 'src/components/HawameemLab.tsx'), 'utf8');
  const scatterSrc = fs.readFileSync(path.join(rootDir, 'src/components/SurahGoldenRatioScatterPlot.tsx'), 'utf8');
  const wordCompSrc = fs.readFileSync(path.join(rootDir, 'src/components/WordComparatorLab.tsx'), 'utf8');

  assert.ok(!hawameemSrc.includes('window.print('), 'HawameemLab must not call window.print()');
  assert.ok(!hawameemSrc.includes('handleExportCSV'), 'HawameemLab must not keep handleExportCSV');
  assert.ok(hawameemSrc.includes('<ExportMenu'));

  assert.ok(!scatterSrc.includes('handleExportCSV'), 'SurahGoldenRatioScatterPlot must not keep handleExportCSV');
  assert.ok(!scatterSrc.includes('generateScatterCSV'), 'SurahGoldenRatioScatterPlot must not import generateScatterCSV');
  assert.ok(scatterSrc.includes('<ExportMenu'));

  assert.ok(!wordCompSrc.includes('handleExportCSV'), 'WordComparatorLab must not keep handleExportCSV');
  assert.ok(!wordCompSrc.includes('exportComparisonReportToCSV'), 'WordComparatorLab must not import legacy merged CSV exporter');
  assert.ok(wordCompSrc.includes('<ExportMenu'));
});
