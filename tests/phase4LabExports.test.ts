import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { LetterStatsData, QuranSurahCorpus, SurahData } from '../src/types';
import { extractDiacritics } from '../src/utils/arabic';
import {
  buildPhoneticUnitsRadarViewModel,
  DEFAULT_PHONETIC_UNITS_FILTER_STATE,
  filterPhoneticUnitRecords,
} from '../src/utils/phoneticUnitsAdapter';
import {
  buildCsvExport,
  buildDiacriticsSurahsExportPayload,
  buildDiacriticsVersesExportPayload,
  buildJsonExport,
  buildLettersExtremesExportPayload,
  buildLettersHeatmapExportPayload,
  buildPhoneticUnitsExportPayload,
  buildPrintableReportHtml,
  buildXlsxExport,
  type LetterExtremeStatItem,
} from '../src/export';

const rootDir = process.cwd();
const surahsFatihah = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/surahs_fatihah.json'), 'utf8')
) as SurahData[];
const letterStatsFatihah = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/letterStats_fatihah.json'), 'utf8')
) as LetterStatsData;
const quranCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];

const fatihahSurah = surahsFatihah.find((s) => s.number === 1)!;
const fatihahCorpus = quranCorpus.find((s) => s.number === 1)!;
const baqarahCorpus = quranCorpus.find((s) => s.number === 2)!;

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  await wb.xlsx.load(ab);
  return wb;
}

test('Phase 4 - PhoneticUnitsExplorer exports ALL filtered units (> pageSize 25) with verbatim Quranic text and context metadata', async () => {
  const vm = buildPhoneticUnitsRadarViewModel(baqarahCorpus.ayahs.slice(0, 10), 2, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  assert.equal(vm.isSupported, true);

  const filtered = filterPhoneticUnitRecords(vm.units, {
    ...DEFAULT_PHONETIC_UNITS_FILTER_STATE,
    kind: 'consonant',
  });
  assert.ok(filtered.length > 25, `Expected >25 filtered consonants, got ${filtered.length}`);

  const payload = buildPhoneticUnitsExportPayload({
    units: filtered,
    totalAvailableCount: vm.units.length,
    scope: 'filtered',
    surahNumber: 2,
    surahName: 'البقرة',
    riwayahLabel: vm.riwayahLabelArabic,
    pauseMode: vm.appliedContext.pauseMode,
    startMode: vm.appliedContext.startMode,
    activeFilters: { 'تصنيف الوحدة': 'صامت' },
  });

  // CSV
  const csvBundle = buildCsvExport(payload);
  assert.equal(csvBundle.files.length, 1);
  assert.equal(csvBundle.files[0].content.charCodeAt(0), 0xfeff);
  const csvText = csvBundle.files[0].content.slice(1).trimEnd();
  const csvLines = csvText.split('\r\n');
  assert.equal(csvLines.length - 1, filtered.length, 'CSV must include ALL filtered rows, not just 25');
  assert.ok(csvText.includes(filtered[0].position.wordText), 'CSV must preserve verbatim Quranic word text');

  // JSON (no BOM)
  const jsonFile = buildJsonExport(payload);
  const jsonContent = jsonFile.file.content as string;
  assert.notEqual(jsonContent.charCodeAt(0), 0xfeff);
  const parsed = JSON.parse(jsonContent);
  assert.equal(parsed.metadata.labId, 'phonetic-units');
  assert.equal(parsed.metadata.scope, 'filtered');
  assert.equal(parsed.metadata.exportedCount, filtered.length);
  assert.equal(parsed.metadata.totalAvailableCount, vm.units.length);
  assert.equal(parsed.metadata.filters['تصنيف الوحدة'], 'صامت');
  assert.equal(parsed.data.rows.length, filtered.length);
  assert.equal(parsed.data.rows[0].wordText, filtered[0].position.wordText);

  // XLSX round-trip
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const dataSheetName = xlsxBundle.sheets.find(
    (s) => s.name !== 'ملخص' && s.name !== 'بيانات التقرير'
  )?.name;
  const dataSheet = dataSheetName ? wb.getWorksheet(dataSheetName) : undefined;
  assert.ok(dataSheet, 'XLSX must contain full data sheet');
  assert.equal(dataSheet!.rowCount - 1, filtered.length);
  assert.equal(dataSheet!.views[0]?.rightToLeft, true);
  const firstWordCell = dataSheet!.getCell(2, 4).value;
  assert.equal(firstWordCell, filtered[0].position.wordText);
  const firstSurahCell = dataSheet!.getCell(2, 1).value;
  assert.equal(firstSurahCell, 2);
  assert.equal(typeof firstSurahCell, 'number');

  // Print HTML (no BOM, RTL, local Hafs font, no truncation)
  const printDoc = buildPrintableReportHtml(payload);
  const html = printDoc.html;
  assert.notEqual(html.charCodeAt(0), 0xfeff);
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('KFGQPC Uthmanic Hafs'));
  assert.ok(html.includes(filtered[filtered.length - 1].position.wordText));
  assert.equal(printDoc.renderedRowCount, filtered.length);
});

test('Phase 4 - DiacriticsLab surahs matrix respects Meccan filter, sort order, and percentScale 0-100', async () => {
  const meccanSorted = surahsFatihah
    .filter((s) => s.revelationType === 'Meccan')
    .sort((a, b) => (b.diacritics?.total || 0) - (a.diacritics?.total || 0));

  assert.ok(meccanSorted.length > 0 && meccanSorted.length < 114);

  const payload = buildDiacriticsSurahsExportPayload({
    surahs: meccanSorted,
    totalAvailableCount: surahsFatihah.length,
    scope: 'filtered',
    mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'رواية حفص عن عاصم' },
    statisticalStandard: { id: 'preset_baseline_28', name: 'المعيار الأساسي (28 حرفاً)' },
    filterType: 'Meccan',
    sortBy: 'total',
    sortDirection: 'desc',
    metricMode: 'percentage',
  });

  const csvBundle = buildCsvExport(payload);
  const lines = csvBundle.files[0].content.slice(1).trimEnd().split('\r\n');
  assert.equal(lines.length - 1, meccanSorted.length);
  const firstRow = splitCsvLine(lines[1]);
  assert.equal(Number(firstRow[0]), meccanSorted[0].number);
  assert.equal(firstRow[2], 'مكية');

  const jsonFile = buildJsonExport(payload);
  const parsed = JSON.parse(jsonFile.file.content as string);
  assert.equal(parsed.metadata.labId, 'diacritics-lab');
  assert.equal(parsed.metadata.filters['نوع النزول'], 'مكية');
  assert.equal(parsed.metadata.exportedCount, meccanSorted.length);
  assert.equal(parsed.metadata.totalAvailableCount, 114);

  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const matrixSheet = wb.getWorksheet('المصفوفة الكاملة');
  assert.ok(matrixSheet);
  assert.equal(matrixSheet!.rowCount - 1, meccanSorted.length);

  // Verify percentage cell scaled to 0..1 with % numFmt (only _pct columns emitted when metricMode='percentage')
  const fathaCount = meccanSorted[0].diacritics.fatha;
  const total = meccanSorted[0].diacritics.total;
  const expectedPctFraction = fathaCount / total;
  // rowMetaColumns = 9 (density shown by default), fatha_pct = col 10
  const pctCell = matrixSheet!.getCell(2, 10);
  assert.equal(typeof pctCell.value, 'number');
  assert.ok(Math.abs((pctCell.value as number) - expectedPctFraction) < 1e-4);
  assert.ok(String(pctCell.numFmt || '').includes('%'));
  assert.ok(!payload.valueColumns.some((c) => c.key.endsWith('_count')));
  assert.ok(payload.valueColumns.every((c) => c.key.endsWith('_pct')));
});

test('Phase 4 - DiacriticsLab verses tab preserves verbatim Uthmanic marks and diacritic counts', async () => {
  const verses = fatihahCorpus.ayahs.map((ayah) => ({
    numberInSurah: ayah.numberInSurah,
    textUthmani: ayah.textUthmani,
    stats: extractDiacritics(ayah.textUthmani),
  }));

  const payload = buildDiacriticsVersesExportPayload({
    surahNumber: fatihahSurah.number,
    surahName: fatihahSurah.name,
    verses,
    totalAvailableCount: verses.length,
    scope: 'all',
    mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'رواية حفص عن عاصم' },
    scriptHint: 'hafs',
    sortBy: 'number',
    sortDirection: 'asc',
  });

  const jsonFile = buildJsonExport(payload);
  const parsed = JSON.parse(jsonFile.file.content as string);
  assert.equal(parsed.data.rows.length, verses.length);
  assert.equal(parsed.data.rows[0].textUthmani, fatihahCorpus.ayahs[0].textUthmani);
  assert.equal(parsed.data.rows[0].total, verses[0].stats.total);

  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const dataSheetName = xlsxBundle.sheets.find(
    (s) => s.name !== 'ملخص' && s.name !== 'بيانات التقرير'
  )?.name;
  const dataSheet = dataSheetName ? wb.getWorksheet(dataSheetName) : undefined;
  assert.ok(dataSheet);
  assert.equal(dataSheet!.getCell(2, 3).value, fatihahCorpus.ayahs[0].textUthmani);
  assert.equal(dataSheet!.getCell(2, 4).value, verses[0].stats.total);
});

test('Phase 4 - LettersLab heatmap respects Medinan filter, sort letter, and count vs percentage modes', async () => {
  const letters = Object.keys(letterStatsFatihah.letterNames).slice(0, 6);
  const medinanSorted = surahsFatihah
    .filter((s) => s.revelationType === 'Medinan')
    .sort((a, b) => (b.letters.plainPercentages[letters[0]] || 0) - (a.letters.plainPercentages[letters[0]] || 0));

  const pctPayload = buildLettersHeatmapExportPayload({
    surahs: medinanSorted,
    totalAvailableCount: surahsFatihah.length,
    scope: 'filtered',
    letters,
    letterNames: letterStatsFatihah.letterNames,
    metric: 'percentage',
    mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'رواية حفص عن عاصم' },
    statisticalStandard: { id: 'preset_baseline_28', name: 'المعيار الأساسي' },
    revelationFilter: 'Medinan',
    sortLetter: letters[0],
    alphabetSortOrder: 'هجائي',
  });

  const countPayload = buildLettersHeatmapExportPayload({
    surahs: medinanSorted,
    totalAvailableCount: surahsFatihah.length,
    scope: 'filtered',
    letters,
    letterNames: letterStatsFatihah.letterNames,
    metric: 'count',
    mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'رواية حفص عن عاصم' },
    statisticalStandard: { id: 'preset_baseline_28', name: 'المعيار الأساسي' },
    revelationFilter: 'Medinan',
    sortLetter: letters[0],
  });

  const pctXlsx = await loadWorkbook((await buildXlsxExport(pctPayload)).file.content as Uint8Array);
  const countXlsx = await loadWorkbook((await buildXlsxExport(countPayload)).file.content as Uint8Array);

  const pctSheet = pctXlsx.getWorksheet('المصفوفة الكاملة')!;
  const countSheet = countXlsx.getWorksheet('المصفوفة الكاملة')!;
  assert.equal(pctSheet.rowCount - 1, medinanSorted.length);
  assert.equal(countSheet.rowCount - 1, medinanSorted.length);

  // rowMetaColumns = 6, first letter = col 7
  const expectedPct = (medinanSorted[0].letters.plainPercentages[letters[0]] || 0) / 100;
  const expectedCount = medinanSorted[0].letters.plainCounts[letters[0]] || 0;
  assert.ok(Math.abs((pctSheet.getCell(2, 7).value as number) - expectedPct) < 1e-6);
  assert.ok(String(pctSheet.getCell(2, 7).numFmt || '').includes('%'));
  assert.equal(countSheet.getCell(2, 7).value, expectedCount);
});

test('Phase 4 - LettersLab alphabet extremes exports filtered items with absent surahs list', async () => {
  const sampleItem: LetterExtremeStatItem = {
    letter: 'ظ',
    name: 'الظاء',
    totalOccurrences: 853,
    maxCountSurah: { number: 2, name: 'البقرة', count: 55, percentage: 0.21 },
    minCountSurah: { number: 1, name: 'الفاتحة', count: 1, percentage: 0.72, tiedCount: 1 },
    maxPctSurah: { number: 109, name: 'الكافرون', count: 1, percentage: 1.0 },
    minPctSurah: { number: 2, name: 'البقرة', count: 55, percentage: 0.21, tiedCount: 1 },
    surahsWithZero: [{ number: 112, name: 'الإخلاص' }, { number: 113, name: 'الفلق' }],
  };

  const payload = buildLettersExtremesExportPayload({
    items: [sampleItem],
    letterStats: letterStatsFatihah,
    totalAvailableCount: 28,
    scope: 'filtered',
    grandTotalLetters: 323671,
    mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'رواية حفص عن عاصم' },
    statisticalStandard: { id: 'preset_baseline_28', name: 'المعيار الأساسي' },
    presenceFilter: 'absent',
    searchQuery: 'ظ',
  });

  const csv = buildCsvExport(payload).files[0].content.slice(1);
  assert.ok(csv.includes('الظاء'));
  assert.ok(csv.includes('الإخلاص (112)'));
  assert.ok(csv.includes('الفلق (113)'));

  const json = JSON.parse(buildJsonExport(payload).file.content as string);
  assert.equal(json.metadata.exportedCount, 1);
  assert.equal(json.metadata.totalAvailableCount, 28);
  assert.equal(json.data.rows[0].absentCount, 2);
});

test('Phase 4 - Static guard: migrated labs use ExportMenu without misleading Excel/CSV labels', () => {
  const phoneticSrc = fs.readFileSync(path.join(rootDir, 'src/components/PhoneticUnitsExplorer.tsx'), 'utf8');
  const diacriticsSrc = fs.readFileSync(path.join(rootDir, 'src/components/DiacriticsLab.tsx'), 'utf8');
  const lettersSrc = fs.readFileSync(path.join(rootDir, 'src/components/LettersLab.tsx'), 'utf8');

  assert.ok(phoneticSrc.includes('<ExportMenu'));
  assert.ok(!phoneticSrc.includes('handleExportUnitsCsv'));

  assert.ok(diacriticsSrc.includes('<ExportMenu'));
  assert.ok(!diacriticsSrc.includes('exportDiacriticsMatrixToCSV'));

  assert.ok(lettersSrc.includes('<ExportMenu'));
  assert.ok(!lettersSrc.includes('تصدير Excel'));
  assert.ok(!lettersSrc.includes('exportLetterMatrixToCSV'));
  assert.ok(!lettersSrc.includes('exportDiacriticsMatrixToCSV'));
  assert.ok(lettersSrc.includes("activeSubTab !== 'diacritics' && activeSubTab !== 'phonetics'"));
});
