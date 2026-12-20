import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { QuranSurahCorpus, SurahData } from '../src/types';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
import { computeSurahFrequencyProfile } from '../src/utils/surahFrequencyCalculator';
import { computeHizbFrequencyProfile } from '../src/utils/hizbFrequencyCalculator';
import {
  UTF8_BOM,
  buildCsvExport,
  buildDiacriticsChartExportPayload,
  buildDiacriticsSpectrumExportPayload,
  buildDiacriticsSurahsExportPayload,
  buildDiacriticsVersesExportPayload,
  buildJsonExport,
  buildLexicalHizbSimulatorExportPayload,
  buildLexicalSurahSimulatorExportPayload,
  buildPrintableReportHtml,
  buildXlsxExport,
  type ExportMushafMeta,
  type ExportStandardMeta,
} from '../src/export';
import { extractDiacritics } from '../src/utils/arabic';

const rootDir = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const madaniCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];
const kufiSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/surahs_fatihah.json'), 'utf8')
) as SurahData[];
const madaniSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/surahs_madani.json'), 'utf8')
) as SurahData[];

const kufiMushaf: ExportMushafMeta = {
  id: 'kufi',
  name: 'المصحف الكوفي (حفص)',
  riwayah: 'حفص عن عاصم',
};
const madaniMushaf: ExportMushafMeta = {
  id: 'madani',
  name: 'المصحف المدني (ورش)',
  riwayah: 'ورش عن نافع',
};
const stdMeta: ExportStandardMeta = {
  id: BASELINE_STANDARD_PROFILE.id,
  name: BASELINE_STANDARD_PROFILE.name,
  hash: BASELINE_STANDARD_PROFILE.hash,
};

const DIACRITIC_KEYS = [
  'fatha',
  'kasra',
  'damma',
  'sukun',
  'shaddah',
  'tanweenFath',
  'tanweenKasr',
  'tanweenDamm',
  'maddah',
] as const;

const DIACRITIC_META = [
  { key: 'fatha', name: 'الفتحة', symbol: 'َ', badge: 'نصب وخفة', desc: 'وصف الفتحة', color: '#1A5C5C' },
  { key: 'kasra', name: 'الكسرة', symbol: 'ِ', badge: 'جر وتسفيل', desc: 'وصف الكسرة', color: '#5B7B6B' },
  { key: 'damma', name: 'الضمة', symbol: 'ُ', badge: 'رفع وانضمام', desc: 'وصف الضمة', color: '#2B7470' },
  { key: 'sukun', name: 'السكون', symbol: 'ْ', badge: 'جزم وتخفيف', desc: 'وصف السكون', color: '#7B8885' },
  { key: 'shaddah', name: 'الشدة', symbol: 'ّ', badge: 'تضعيف وإدغام', desc: 'وصف الشدة', color: '#9E5D4E' },
  { key: 'tanweenFath', name: 'تنوين الفتح', symbol: 'ً', badge: 'نصب منون', desc: 'وصف تنوين الفتح', color: '#B8935F' },
  { key: 'tanweenKasr', name: 'تنوين الكسر', symbol: 'ٍ', badge: 'جر منون', desc: 'وصف تنوين الكسر', color: '#A07E4D' },
  { key: 'tanweenDamm', name: 'تنوين الضم', symbol: 'ٌ', badge: 'رفع منون', desc: 'وصف تنوين الضم', color: '#C5A16A' },
  { key: 'maddah', name: 'المد والألف الخنجرية', symbol: 'ٓ', badge: 'مد وصلة', desc: 'وصف المد', color: '#3A7D75' },
];

function computeAggregates(surahs: SurahData[]) {
  let totalDiacritics = 0;
  let totalChars = 0;
  let totalWords = 0;
  const diacriticTotals: Record<string, number> = {};
  for (const m of DIACRITIC_META) diacriticTotals[m.key] = 0;

  for (const s of surahs) {
    totalDiacritics += s.diacritics?.total || 0;
    totalChars += s.totalChars || 0;
    totalWords += s.totalWords || 0;
    for (const m of DIACRITIC_META) {
      diacriticTotals[m.key] += (s.diacritics?.[m.key as keyof typeof s.diacritics] as number) || 0;
    }
  }

  let mostFrequentKey = 'fatha';
  let maxCount = -1;
  for (const [k, c] of Object.entries(diacriticTotals)) {
    if (c > maxCount) {
      maxCount = c;
      mostFrequentKey = k;
    }
  }
  const mostFrequent = DIACRITIC_META.find((m) => m.key === mostFrequentKey)!;
  return {
    totalDiacritics,
    totalChars,
    totalWords,
    densityChar: totalChars > 0 ? totalDiacritics / totalChars : 0,
    densityWord: totalWords > 0 ? totalDiacritics / totalWords : 0,
    diacriticTotals,
    mostFrequent,
    mostFrequentCount: maxCount,
    mostFrequentPct: totalDiacritics > 0 ? (maxCount / totalDiacritics) * 100 : 0,
  };
}

test('Phase 13.1: LexicalSurahSimulator exports 114-surah curves, respects visibleWords, chartViewMode, inspected ayahs, and reopens cleanly in XLSX/CSV/JSON/HTML', async () => {
  const report = computeUnifiedWordComparison(
    kufiCorpus,
    ['محمد', 'عيسى'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all'
  );
  const summary = computeSurahFrequencyProfile(report.matchingAyahs, report.words, kufiCorpus);
  const sampleSurah3Ayahs = summary.wordProfiles[0].points[2].ayahMatches;

  // Filtered scope with word 0 hidden + inspected surah 3
  const filteredPayload = buildLexicalSurahSimulatorExportPayload({
    report,
    summary,
    chartViewMode: 'halves',
    yCeiling: 10,
    visibleWords: { 0: false, 1: true },
    scope: 'filtered',
    mushaf: kufiMushaf,
    statisticalStandard: stdMeta,
    searchMode: 'orthographic',
    excludedVariants: ['مُحَمَّدٌ'],
    inspectedSurah: {
      surahNumber: 3,
      surahName: 'آل عمران',
      ayahs: sampleSurah3Ayahs,
      totalAyahsInSurahModal: sampleSurah3Ayahs.length,
      modalWordFilter: 'محمد',
      modalSearchQuery: 'رَسُول',
    },
  });

  assert.equal(filteredPayload.kind, 'analytics');
  assert.equal(filteredPayload.metadata.labId, 'word-comparator-lab');
  assert.equal(filteredPayload.metadata.subView, 'lexical-surah-simulator');
  assert.equal(filteredPayload.metadata.settings?.chartViewMode, 'halves');
  assert.equal(filteredPayload.metadata.settings?.yCeiling, 10);
  assert.equal(filteredPayload.metadata.exclusions?.length, 1);

  const curveTableFiltered = filteredPayload.seriesTables.find((t) => t.id === 'surahs_114_curves')!;
  assert.equal(curveTableFiltered.rows.length, 114);
  assert.ok(curveTableFiltered.columns.some((c) => c.key === 'slot_1_count'));
  assert.equal(curveTableFiltered.columns.some((c) => c.key === 'slot_0_count'), false);

  const inspectedTable = filteredPayload.seriesTables.find((t) => t.id === 'inspected_surah_ayahs')!;
  assert.equal(inspectedTable.rows.length, sampleSurah3Ayahs.length);
  if (sampleSurah3Ayahs.length > 0) {
    assert.equal(inspectedTable.rows[0].textUthmani, sampleSurah3Ayahs[0].textUthmani);
  }

  // Full scope across all 114 surahs and both curves
  const allPayload = buildLexicalSurahSimulatorExportPayload({
    report,
    summary,
    chartViewMode: 'sequential',
    yCeiling: 10,
    visibleWords: { 0: true, 1: true },
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: stdMeta,
    searchMode: 'orthographic',
  });
  const curveTableAll = allPayload.seriesTables.find((t) => t.id === 'surahs_114_curves')!;
  assert.equal(curveTableAll.rows.length, 114);
  const sumWord0 = curveTableAll.rows.reduce((acc, r) => acc + (r.slot_0_count as number), 0);
  const sumWord1 = curveTableAll.rows.reduce((acc, r) => acc + (r.slot_1_count as number), 0);
  assert.equal(sumWord0, summary.wordProfiles[0].totalOccurrences);
  assert.equal(sumWord1, summary.wordProfiles[1].totalOccurrences);

  // Reopen XLSX via ExcelJS and verify numeric cell types + sheet separation
  const xlsx = await buildXlsxExport(allPayload);
  assert.ok(xlsx.file.byteSize > 0);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
  assert.ok(wb.worksheets.length >= 4, 'Expected metadata + profiles + pairwise + 114-surah curves sheets');
  const curvesSheet = wb.worksheets.find((ws) => ws.name.includes('منحنيات التكرار'));
  assert.ok(curvesSheet, `Expected 114-surah curves worksheet; got: ${wb.worksheets.map((w) => w.name).join(', ')}`);
  assert.equal(curvesSheet.rowCount - 1, 114);
  // First data row surahNumber must be numeric 1
  const firstSurahCell = curvesSheet.getRow(2).getCell(1).value;
  assert.equal(typeof firstSurahCell, 'number');
  assert.equal(firstSurahCell, 1);

  // CSV (UTF-8 BOM), JSON, Print HTML
  const csvBundle = buildCsvExport(allPayload);
  assert.ok(csvBundle.files.length >= 3);
  const curvesCsv = csvBundle.files.find((f) => f.filename.includes('surahs_114_curves'))!;
  assert.ok(String(curvesCsv.content).startsWith(UTF8_BOM));
  assert.equal(curvesCsv.rowCount, 114);

  const jsonBundle = buildJsonExport(allPayload);
  const parsedJson = JSON.parse(String(jsonBundle.file.content));
  assert.equal(parsedJson.metadata.subView, 'lexical-surah-simulator');
  assert.equal(parsedJson.data.seriesTables.find((t: any) => t.id === 'surahs_114_curves').rows.length, 114);

  const printBundle = buildPrintableReportHtml(allPayload);
  assert.ok(printBundle.html.includes('dir="rtl"'));
  assert.ok(printBundle.html.includes('محاكي التردد المعجمي عبر السور الـ114'));
  assert.ok(!printBundle.html.includes('<script'));
});

test('Phase 13.2: LexicalHizbSimulator exports all 60 Ahzab, preserves invariants, breakdown, variants, and Warsh verbatim text', async () => {
  const report = computeUnifiedWordComparison(
    madaniCorpus,
    ['محمد', 'عيسى'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'warsh',
    'all'
  );
  const summary = computeHizbFrequencyProfile(report.matchingAyahs, report.words, madaniCorpus);
  const payload = buildLexicalHizbSimulatorExportPayload({
    report,
    summary,
    yCeiling: 10,
    scope: 'all',
    mushaf: madaniMushaf,
    statisticalStandard: stdMeta,
    searchMode: 'orthographic',
  });

  assert.equal(payload.kind, 'analytics');
  assert.equal(payload.metadata.subView, 'lexical-hizb-simulator');
  assert.equal(payload.metadata.mushaf?.id, 'madani');

  const hizbTable = payload.seriesTables.find((t) => t.id === 'ahzab_60_distribution')!;
  assert.equal(hizbTable.rows.length, 60);

  let totalW0 = 0;
  let totalW1 = 0;
  for (const row of hizbTable.rows) {
    assert.equal((row.slot_0_meccan as number) + (row.slot_0_medinan as number), row.slot_0_total as number);
    assert.equal((row.slot_1_meccan as number) + (row.slot_1_medinan as number), row.slot_1_total as number);
    totalW0 += row.slot_0_total as number;
    totalW1 += row.slot_1_total as number;
  }
  assert.equal(totalW0, summary.wordProfiles[0].totalOccurrences);
  assert.equal(totalW1, summary.wordProfiles[1].totalOccurrences);

  const breakdownTable = payload.seriesTables.find((t) => t.id === 'hizb_surah_breakdown')!;
  const breakdownSum = breakdownTable.rows.reduce((acc, r) => acc + (r.count as number), 0);
  assert.equal(breakdownSum, totalW0 + totalW1);

  const variantTable = payload.seriesTables.find((t) => t.id === 'hizb_variants')!;
  assert.ok(variantTable.rows.length > 0);
  const variantSum = variantTable.rows.reduce((acc, r) => acc + (r.count as number), 0);
  assert.equal(variantSum, totalW0 + totalW1);

  // Reopen XLSX via ExcelJS
  const xlsx = await buildXlsxExport(payload);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
  assert.ok(wb.worksheets.length >= 6);
  const hizbSheet = wb.worksheets.find((ws) => ws.name.includes('توزيع التكرار'));
  assert.ok(hizbSheet, `Expected 60-hizb distribution worksheet; got: ${wb.worksheets.map((w) => w.name).join(', ')}`);
  assert.equal(hizbSheet.rowCount - 1, 60);

  // CSV, JSON, HTML
  const csvBundle = buildCsvExport(payload);
  assert.ok(csvBundle.files.some((f) => f.filename.includes('ahzab_60_distribution') && f.rowCount === 60));
  const jsonParsed = JSON.parse(String(buildJsonExport(payload).file.content));
  assert.equal(jsonParsed.metadata.subView, 'lexical-hizb-simulator');
  const printBundle = buildPrintableReportHtml(payload);
  assert.ok(printBundle.html.includes('محاكي التردد المعجمي عبر الأحزاب الستين'));
});

test('Phase 13.3: DiacriticsLab separates spectrum, chart (count vs percentage), matrix, and keeps verses unchanged across Hafs & Warsh', async () => {
  for (const [mushaf, surahs, corpus] of [
    [kufiMushaf, kufiSurahs, kufiCorpus],
    [madaniMushaf, madaniSurahs, madaniCorpus],
  ] as const) {
    const agg = computeAggregates(surahs);
    const spectrumItems = DIACRITIC_META.map((m) => {
      const count = agg.diacriticTotals[m.key] || 0;
      const percentage = agg.totalDiacritics > 0 ? (count / agg.totalDiacritics) * 100 : 0;
      return { ...m, count, percentage };
    });

    const spectrumPayload = buildDiacriticsSpectrumExportPayload({
      items: spectrumItems,
      totalDiacritics: agg.totalDiacritics,
      totalChars: agg.totalChars,
      totalWords: agg.totalWords,
      densityChar: agg.densityChar,
      densityWord: agg.densityWord,
      mostFrequentName: agg.mostFrequent.name,
      mostFrequentSymbol: agg.mostFrequent.symbol,
      mostFrequentCount: agg.mostFrequentCount,
      mostFrequentPct: agg.mostFrequentPct,
      mushaf,
      statisticalStandard: stdMeta,
      scope: 'all',
    });

    assert.equal(spectrumPayload.metadata.subView, 'diacritics-spectrum');
    assert.equal(spectrumPayload.metadata.mushaf?.id, mushaf.id);
    const specTable = spectrumPayload.seriesTables.find((t) => t.id === 'diacritics_spectrum')!;
    assert.equal(specTable.rows.length, 9);
    assert.equal(
      specTable.rows.reduce((acc, r) => acc + (r.count as number), 0),
      agg.totalDiacritics
    );

    const chartItems = DIACRITIC_META.map((m) => {
      const count = agg.diacriticTotals[m.key] || 0;
      const pct = agg.totalDiacritics > 0 ? (count / agg.totalDiacritics) * 100 : 0;
      return { key: m.key, name: m.name, symbol: m.symbol, count, pct: Number(pct.toFixed(2)), color: m.color };
    }).sort((a, b) => b.count - a.count);

    const chartCountPayload = buildDiacriticsChartExportPayload({
      items: chartItems,
      chartView: 'count',
      totalDiacritics: agg.totalDiacritics,
      mushaf,
      statisticalStandard: stdMeta,
    });
    const chartPctPayload = buildDiacriticsChartExportPayload({
      items: chartItems,
      chartView: 'percentage',
      totalDiacritics: agg.totalDiacritics,
      mushaf,
      statisticalStandard: stdMeta,
    });

    assert.equal(chartCountPayload.metadata.subView, 'diacritics-chart');
    assert.equal(chartCountPayload.metadata.settings?.chartView, 'count');
    assert.equal(chartPctPayload.metadata.settings?.chartView, 'percentage');

    const countRows = chartCountPayload.seriesTables[0].rows;
    const pctRows = chartPctPayload.seriesTables[0].rows;
    assert.equal(countRows[0].activeAxisValue, chartItems[0].count);
    assert.equal(pctRows[0].activeAxisValue, Number(chartItems[0].pct.toFixed(4)));
    assert.equal(chartCountPayload.seriesTables[0].columns.find((c) => c.key === 'activeAxisValue')?.type, 'integer');
    assert.equal(chartPctPayload.seriesTables[0].columns.find((c) => c.key === 'activeAxisValue')?.type, 'percent');

    // Matrix export remains distinct and filter-aware
    const meccan = surahs.filter((s) => s.revelationType === 'Meccan');
    const matrixPayload = buildDiacriticsSurahsExportPayload({
      surahs: meccan,
      totalAvailableCount: surahs.length,
      scope: 'filtered',
      mushaf,
      statisticalStandard: stdMeta,
      filterType: 'Meccan',
      metricMode: 'percentage',
    });
    assert.equal(matrixPayload.metadata.subView, 'surahs-matrix');
    assert.equal(matrixPayload.rows.length, meccan.length);

    // Verses export stays strictly unchanged
    const fatihah = corpus[0];
    const versesPayload = buildDiacriticsVersesExportPayload({
      surahNumber: fatihah.number,
      surahName: fatihah.name,
      verses: fatihah.ayahs.map((a) => ({
        numberInSurah: a.numberInSurah,
        textUthmani: a.textUthmani,
        stats: extractDiacritics(a.textUthmani),
      })),
      totalAvailableCount: fatihah.ayahs.length,
      scope: 'all',
      mushaf,
      scriptHint: mushaf.id === 'madani' ? 'warsh' : 'hafs',
    });
    assert.equal(versesPayload.metadata.subView, 'verses-surah-1');
    assert.equal(versesPayload.rows.length, fatihah.ayahs.length);
    assert.equal(versesPayload.rows[0].textUthmani, fatihah.ayahs[0].textUthmani);

    // XLSX reopen for spectrum & chart (summary_metrics + series table + metadata sheet = 3)
    for (const p of [spectrumPayload, chartPctPayload]) {
      const xlsx = await buildXlsxExport(p);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
      assert.equal(wb.worksheets.length, 3);
      assert.equal(wb.worksheets[1].rowCount - 1, 9);
    }
  }
});

test('Phase 13.4: Formula injection protection works in CSV, XLSX, and Print HTML for Phase 13 payloads', async () => {
  const maliciousPayload = buildDiacriticsSpectrumExportPayload({
    items: [
      {
        key: 'fatha',
        name: '=CMD|\' /C calc\'!A0',
        symbol: '+1+1',
        badge: '-2+3',
        desc: '@SUM(A1:A10)',
        color: '#1A5C5C',
        count: 42,
        percentage: 100,
      },
    ],
    totalDiacritics: 42,
    totalChars: 42,
    totalWords: 10,
    densityChar: 1,
    densityWord: 4.2,
    mostFrequentName: '=1+1',
    mostFrequentSymbol: '+x',
    mostFrequentCount: 42,
    mostFrequentPct: 100,
    mushaf: kufiMushaf,
    statisticalStandard: stdMeta,
  });

  const csvBundle = buildCsvExport(maliciousPayload);
  const spectrumCsv = csvBundle.files.find((f) => f.id === 'diacritics_spectrum')!;
  const csvContent = String(spectrumCsv.content);
  assert.ok(csvContent.includes("'=CMD"));
  assert.ok(csvContent.includes("'+1+1"));
  assert.ok(csvContent.includes("'-2+3"));
  assert.ok(csvContent.includes("'@SUM"));

  const xlsx = await buildXlsxExport(maliciousPayload);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
  const dataRow = wb.worksheets[1].getRow(2);
  assert.equal(String(dataRow.getCell(3).value).startsWith("'="), true);
  assert.equal(String(dataRow.getCell(4).value).startsWith("'+"), true);
  assert.equal(String(dataRow.getCell(5).value).startsWith("'-"), true);
  assert.equal(String(dataRow.getCell(6).value).startsWith("'@"), true);
  assert.equal(dataRow.getCell(7).value, 42);

  const printBundle = buildPrintableReportHtml(maliciousPayload);
  assert.ok(!printBundle.html.includes('<script'));
});

test('Phase 13.5: Source contract — dedicated ExportMenu wired in both simulators and separate builders in DiacriticsLab', () => {
  const surahSimSrc = fs.readFileSync(path.join(rootDir, 'src/components/LexicalSurahSimulator.tsx'), 'utf8');
  const hizbSimSrc = fs.readFileSync(path.join(rootDir, 'src/components/LexicalHizbSimulator.tsx'), 'utf8');
  const diacriticsSrc = fs.readFileSync(path.join(rootDir, 'src/components/DiacriticsLab.tsx'), 'utf8');

  assert.ok(surahSimSrc.includes('<ExportMenu'));
  assert.ok(surahSimSrc.includes('buildLexicalSurahSimulatorExportPayload'));
  assert.ok(!surahSimSrc.includes('buildWordComparatorExportPayload'));

  assert.ok(hizbSimSrc.includes('<ExportMenu'));
  assert.ok(hizbSimSrc.includes('buildLexicalHizbSimulatorExportPayload'));
  assert.ok(!hizbSimSrc.includes('buildWordComparatorExportPayload'));

  assert.ok(diacriticsSrc.includes('buildDiacriticsSpectrumExportPayload'));
  assert.ok(diacriticsSrc.includes('buildDiacriticsChartExportPayload'));
  assert.ok(diacriticsSrc.includes('buildDiacriticsSurahsExportPayload'));
  assert.ok(diacriticsSrc.includes('buildDiacriticsVersesExportPayload'));
});
