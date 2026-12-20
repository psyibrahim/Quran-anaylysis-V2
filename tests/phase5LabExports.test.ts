import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { QuranSurahCorpus, SurahData } from '../src/types';
import { analyzeSurahTajweed } from '../src/utils/phonetics';
import { buildPhoneticRadarAndMakharijAnalysis } from '../src/utils/phoneticRadarAdapter';
import { analyzeSurahDivergence } from '../src/utils/mushafVerseDiff';
import {
  buildCsvExport,
  buildJsonExport,
  buildMushafComparisonExportPayload,
  buildMushafGlobalDiffExportPayload,
  buildPhoneticRadarExportPayload,
  buildPrintableReportHtml,
  buildXlsxExport,
  type GlobalDiffExportItem,
  type MushafSurahSummaryRow,
} from '../src/export';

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

async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  await wb.xlsx.load(ab);
  return wb;
}

function makeSurahSummary(surahNum: number): MushafSurahSummaryRow {
  const k = kufiSurahs.find((s) => s.number === surahNum)!;
  const m = madaniSurahs.find((s) => s.number === surahNum)!;
  return {
    number: k.number,
    name: k.name,
    englishName: k.englishName || '',
    isMeccan: k.revelationType === 'Meccan',
    revelationType: k.revelationType,
    kufi: { ayahs: k.totalAyahs, words: k.totalWords, chars: k.totalChars, diversity: k.vocabularyDiversity },
    madani: { ayahs: m.totalAyahs, words: m.totalWords, chars: m.totalChars, diversity: m.vocabularyDiversity },
    diff: {
      ayahs: m.totalAyahs - k.totalAyahs,
      words: m.totalWords - k.totalWords,
      chars: m.totalChars - k.totalChars,
      isDifferent: m.totalAyahs !== k.totalAyahs,
    },
  };
}

test('Phase 5 - PhoneticRadarAnalysis separates radar axes, makharij, tajweed summary, and filtered events across all 4 formats', async () => {
  const surahNum = 1;
  const kSurah = kufiCorpus.find((s) => s.number === surahNum)!;
  const radar = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: surahNum,
    hafsCorpus: kufiCorpus,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const tajweed = analyzeSurahTajweed(kSurah.ayahs, surahNum, {
    pauseMode: 'verse_endings',
    riwayah: 'hafs',
  });

  assert.equal(radar.isSupported, true);
  assert.equal(tajweed.isSupported, true);
  const filteredEvents = tajweed.allEvents.filter((e) => e.category === 'madd');
  assert.ok(filteredEvents.length > 0 && filteredEvents.length < tajweed.allEvents.length);

  const payload = buildPhoneticRadarExportPayload({
    surahNumber: surahNum,
    surahName: 'الفاتحة',
    radarAnalysis: radar,
    tajweedAnalysis: tajweed,
    tajweedEvents: filteredEvents,
    totalTajweedEventsCount: tajweed.allEvents.length,
    scope: 'filtered',
    pauseMode: 'verse_endings',
    activeTab: 'tajweed',
    mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'رواية حفص عن عاصم' },
    riwayahLabel: 'رواية حفص عن عاصم',
    selectedEventCategory: 'madd',
  });

  // CSV must emit SEPARATE files instead of merging tables
  const csvBundle = buildCsvExport(payload);
  assert.ok(csvBundle.files.length >= 4, `Expected >=4 separated CSV files, got ${csvBundle.files.length}`);
  for (const f of csvBundle.files) {
    assert.equal((f.content as string).charCodeAt(0), 0xfeff);
  }
  const eventsCsv = csvBundle.files.find((f) => f.id === 'tajweed_events')!;
  assert.ok(eventsCsv);
  const eventLines = (eventsCsv.content as string).slice(1).trimEnd().split('\r\n');
  assert.equal(eventLines.length - 1, filteredEvents.length);
  assert.ok((eventsCsv.content as string).includes(filteredEvents[0].word));

  // JSON (no BOM, preserves exact metadata & numbers)
  const jsonBundle = buildJsonExport(payload);
  const jsonText = jsonBundle.file.content as string;
  assert.notEqual(jsonText.charCodeAt(0), 0xfeff);
  const parsed = JSON.parse(jsonText);
  assert.equal(parsed.metadata.labId, 'phonetic-radar');
  assert.equal(parsed.metadata.scope, 'filtered');
  assert.equal(parsed.metadata.filters['فئة التجويد'], 'المدود');
  assert.equal(parsed.data.seriesTables.length, 4);

  // XLSX round-trip
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  assert.ok(xlsxBundle.sheets.length >= 5, 'Expected summary + 4 data sheets + metadata');
  for (const s of xlsxBundle.sheets) {
    assert.equal(s.rightToLeft, true);
    assert.ok(s.rowCount >= 2, `Sheet ${s.name} should not be empty`);
  }
  const eventsSheet = wb.getWorksheet(xlsxBundle.sheets.find((s) => s.name.includes('شواهد الأحداث'))!.name)!;
  assert.equal(eventsSheet.rowCount - 1, filteredEvents.length);
  assert.equal(eventsSheet.getCell(2, 7).value, filteredEvents[0].word);

  // Print HTML (no BOM, RTL, local Hafs font, all filtered events)
  const printDoc = buildPrintableReportHtml(payload);
  assert.notEqual(printDoc.html.charCodeAt(0), 0xfeff);
  assert.ok(printDoc.html.includes('dir="rtl"'));
  assert.ok(printDoc.html.includes('KFGQPC Uthmanic Hafs'));
  assert.ok(printDoc.html.includes(filteredEvents[filteredEvents.length - 1].word));
});

test('Phase 5 - PhoneticRadarAnalysis handles unsupported Warsh riwayah honestly', () => {
  const mSurah = madaniCorpus.find((s) => s.number === 1)!;
  const radar = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: madaniCorpus,
    riwayah: 'warsh',
    radarPauseMode: 'verse_endings',
  });
  const tajweed = analyzeSurahTajweed(mSurah.ayahs, 1, {
    pauseMode: 'verse_endings',
    riwayah: 'warsh',
  });

  const payload = buildPhoneticRadarExportPayload({
    surahNumber: 1,
    surahName: 'الفاتحة',
    radarAnalysis: radar,
    tajweedAnalysis: tajweed,
    tajweedEvents: [],
    totalTajweedEventsCount: 0,
    scope: 'all',
    pauseMode: 'verse_endings',
    activeTab: 'traits',
    mushaf: { id: 'madani', name: 'المصحف المدني', riwayah: 'رواية ورش عن نافع' },
    riwayahLabel: 'رواية ورش عن نافع',
  });

  assert.equal(payload.seriesTables.length, 0);
  assert.ok(payload.metadata.notes?.some((n) => n.includes('حفص')));
});

test('Phase 5 - MushafComparisonLab exports separated summary, diffs, V2 units, evidences, exclusions, and surahs overview', async () => {
  const surahNum = 2;
  const kSurah = kufiCorpus.find((s) => s.number === surahNum)!;
  const mSurah = madaniCorpus.find((s) => s.number === surahNum)!;
  const analysis = analyzeSurahDivergence(surahNum, kSurah.ayahs, mSurah.ayahs);
  const summary = makeSurahSummary(surahNum);

  const payload = buildMushafComparisonExportPayload({
    surahNumber: surahNum,
    surahName: kSurah.name,
    currentComparison: summary,
    divergenceAnalysis: analysis,
    kufiCorpusSurah: kSurah,
    madaniCorpusSurah: mSurah,
    filteredKufiAyahNumbers: kSurah.ayahs.map((a) => a.numberInSurah),
    comparisonList: [makeSurahSummary(1), summary],
    totalSurahsAvailable: 114,
    scope: 'all',
    kufiMushafName: 'المصحف الكوفي (حفص عن عاصم)',
    madaniMushafName: 'المصحف المدني (ورش عن نافع)',
    statisticalStandard: { id: 'preset_baseline_28', name: 'المعيار الأساسي (28 حرفاً)' },
    comparisonStandardLabel: 'موحّد',
  });

  assert.equal(payload.kind, 'comparison');
  assert.ok(payload.differentTable && payload.differentTable.rows.length > 0);
  assert.ok(payload.diffsTable && payload.diffsTable.rows.length > 0);
  assert.ok(payload.evidencesTable && payload.evidencesTable.rows.length > 0);
  // Exclusions table must capture performance-only / non-substantive / verse_boundary units
  const exclusionsTable = payload.extraTables?.find((t) => t.id === 'exclusions');
  assert.ok(exclusionsTable && exclusionsTable.rows.length > 0, 'Expected exclusions table with non-substantive units');

  // CSV outputs distinct files for each section
  const csvBundle = buildCsvExport(payload);
  assert.ok(csvBundle.files.some((f) => f.id === 'ayah_differences'));
  assert.ok(csvBundle.files.some((f) => f.id === 'substantive_diff_units'));
  assert.ok(csvBundle.files.some((f) => f.id === 'full_ayah_evidences'));
  assert.ok(csvBundle.files.some((f) => f.id === 'exclusions'));
  assert.ok(csvBundle.files.some((f) => f.id === 'surahs_overview'));

  // XLSX round-trip & verbatim Hafs/Warsh evidence text
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const evidenceSheetInfo = xlsxBundle.sheets.find((s) => s.name.includes('شواهد الآيات'));
  assert.ok(evidenceSheetInfo);
  const evidenceSheet = wb.getWorksheet(evidenceSheetInfo!.name)!;
  const firstEvidence = payload.evidencesTable!.rows[0];
  assert.equal(evidenceSheet.getCell(2, 4).value, firstEvidence.kufiFullText);
  assert.equal(evidenceSheet.getCell(2, 6).value, firstEvidence.madaniFullText);

  // Filtered range check (ayahs 1..10 only)
  const rangedPayload = buildMushafComparisonExportPayload({
    surahNumber: surahNum,
    surahName: kSurah.name,
    currentComparison: summary,
    divergenceAnalysis: analysis,
    kufiCorpusSurah: kSurah,
    madaniCorpusSurah: mSurah,
    filteredKufiAyahNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    comparisonList: [summary],
    totalSurahsAvailable: 114,
    scope: 'filtered',
    kufiMushafName: 'المصحف الكوفي',
    madaniMushafName: 'المصحف المدني',
    ayahFilter: 'diff_only',
    isRangeActive: true,
    rangeStartAyah: 1,
    rangeEndAyah: 10,
  });
  assert.ok(
    rangedPayload.differentTable!.rows.every((r) => (r.kufiAyah as number) <= 10),
    'Filtered range export must only include ayahs 1..10'
  );
  assert.equal(rangedPayload.metadata.filters?.['نطاق الآيات'], '1 إلى 10');
});

test('Phase 5 - MushafGlobalDiffModal exports >300 records with ZERO truncation across CSV, XLSX, JSON, and Print HTML', async () => {
  // Build 420 real-shaped diff items spanning multiple surahs from actual Quran verses
  const syntheticGlobal: GlobalDiffExportItem[] = [];
  let seq = 0;
  for (const sNum of [2, 3, 4]) {
    const kS = kufiCorpus.find((s) => s.number === sNum)!;
    const mS = madaniCorpus.find((s) => s.number === sNum)!;
    for (let i = 0; i < Math.min(kS.ayahs.length, 150) && seq < 420; i++) {
      seq++;
      const kText = kS.ayahs[i].textUthmani;
      const mText = (mS.ayahs[i] ?? mS.ayahs[mS.ayahs.length - 1]).textUthmani;
      syntheticGlobal.push({
        id: `test-diff-${sNum}-${i + 1}`,
        surahNumber: sNum,
        surahName: kS.name,
        kufiAyahNumber: i + 1,
        madaniAyahNumbers: [i + 1],
        type: seq % 2 === 0 ? 'reading' : 'lexical',
        typeLabel: seq % 2 === 0 ? 'فروق قراءات ورسم' : 'فروق معجمية ولفظية',
        primaryCategory: seq % 2 === 0 ? 'canonical_qiraah' : 'lexical_variant',
        verificationStatus: 'verified',
        kufiSnippet: kText.split(' ').slice(0, 3).join(' '),
        madaniSnippet: mText.split(' ').slice(0, 3).join(' '),
        kufiFullText: kText,
        madaniFullText: mText,
        explanation: `شاهد اختبار كامل رقم ${seq}`,
      });
    }
  }
  assert.equal(syntheticGlobal.length, 420);

  const payload = buildMushafGlobalDiffExportPayload({
    items: syntheticGlobal,
    totalAvailableCount: syntheticGlobal.length,
    scope: 'all',
    searchMode: 'orthographic',
  });

  // CSV: ALL 420 rows
  const csvBundle = buildCsvExport(payload);
  const diffCsv = csvBundle.files.find((f) => f.id === 'global_diff_items')!;
  const lines = (diffCsv.content as string).slice(1).trimEnd().split('\r\n');
  assert.equal(lines.length - 1, 420);

  // JSON: ALL 420 rows, no BOM
  const jsonText = buildJsonExport(payload).file.content as string;
  assert.notEqual(jsonText.charCodeAt(0), 0xfeff);
  const parsed = JSON.parse(jsonText);
  assert.equal(parsed.data.diffsTable.rows.length, 420);
  assert.equal(parsed.data.evidencesTable.rows.length, 420);

  // XLSX: ALL 420 rows
  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const itemsSheet = wb.getWorksheet(xlsxBundle.sheets.find((s) => s.name.includes('مواضع الاختلاف'))!.name)!;
  assert.equal(itemsSheet.rowCount - 1, 420);

  // Print HTML: ALL 420 rows (NO 300-row cap!)
  const printDoc = buildPrintableReportHtml(payload);
  assert.ok(printDoc.html.includes('شاهد اختبار كامل رقم 420'), 'Print HTML must include row #420 without 300-row cap');
  assert.ok(!printDoc.html.includes('أول 300 موضع'), 'Must NOT contain legacy 300-row truncation notice');
  assert.ok(printDoc.html.includes('KFGQPC Uthmanic Hafs'));
  assert.ok(printDoc.html.includes('KFGQPC Warsh'));
});

test('Phase 5 - Static guard: migrated components use ExportMenu with no misleading labels or legacy truncating print', () => {
  const radarSrc = fs.readFileSync(path.join(rootDir, 'src/components/PhoneticRadarAnalysis.tsx'), 'utf8');
  const compSrc = fs.readFileSync(path.join(rootDir, 'src/components/MushafComparisonLab.tsx'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(rootDir, 'src/components/MushafGlobalDiffModal.tsx'), 'utf8');

  assert.ok(radarSrc.includes('<ExportMenu'));
  assert.ok(!radarSrc.includes('handleExportCSV'));
  assert.ok(radarSrc.includes("activeTab !== 'phonetic_units'"));

  assert.ok(compSrc.includes('<ExportMenu'));
  assert.ok(!compSrc.includes('handleExportSurahDiffsCSV'));
  assert.ok(!compSrc.includes('printFormattedReport'));

  assert.ok(modalSrc.includes('<ExportMenu'));
  assert.ok(!modalSrc.includes('تصدير Excel'));
  assert.ok(!modalSrc.includes('slice(0, 300)'));
  assert.ok(!modalSrc.includes('printFormattedReport'));
});
