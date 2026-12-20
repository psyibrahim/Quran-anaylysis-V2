/**
 * finalExportAuditFixes.test.ts
 * Verifies all 6 fixes from the final read-only export audit:
 * 1. ExportMenu displays ALL warnings, not just warnings[0].
 * 2. WordComparatorLab handles filteredAyahs=0 & filteredSurahRows>0 cleanly (no silent disable, consistent metadata counts).
 * 3. printHtmlExporter respects percentScale ('0-1' default vs '0-100') identically to XLSX.
 * 4. printHtmlExporter summary-only row count, warnings, header badge, and footer are truthful.
 * 5. DiacriticsLab matrix export honors metricMode ('count' | 'percentage') and showDensity.
 * 6. SurahDetailModal words tab exposes both 'filtered' and 'all' scopes without topWords truncation.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { QuranSurahCorpus, SurahData } from '../src/types';
import {
  buildCsvExport,
  buildDiacriticsSurahsExportPayload,
  buildJsonExport,
  buildPrintableReportHtml,
  buildSurahDetailWordsExportPayload,
  buildWordComparatorExportPayload,
  buildXlsxExport,
  createExportMetadata,
  type AnalyticsExportPayload,
  type TabularExportPayload,
} from '../src/export';
import { DEFAULT_LEXICAL_OPTIONS } from '../src/utils/lexicalFilters';
import { analyzeSurahLexiconWithStandard } from '../src/components/LexicalFilterControlPanel';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { computeUnifiedWordComparison } from '../src/search/wordComparisonUnified';
import { DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';

const rootDir = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const surahsData = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/surahs_fatihah.json'), 'utf8')
) as SurahData[];

async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  await wb.xlsx.load(ab as ArrayBuffer);
  return wb;
}

test('Fix 1: ExportMenu renders every warning in status.warnings instead of only warnings[0]', () => {
  const src = fs.readFileSync(path.join(rootDir, 'src/components/export/ExportMenu.tsx'), 'utf8');
  assert.ok(src.includes('status.warnings.map('), 'ExportMenu must iterate over all warnings');
  assert.ok(!src.includes('status.warnings[0]'), 'ExportMenu must not restrict display to warnings[0]');
});

test('Fix 2: WordComparatorLab exports cleanly when filteredAyahs is empty and filteredSurahRows is non-empty', async () => {
  const labSrc = fs.readFileSync(path.join(rootDir, 'src/components/WordComparatorLab.tsx'), 'utf8');
  assert.ok(labSrc.includes('filteredAyahs.length > 0 ? filteredAyahs.length : filteredSurahRows.length'));
  assert.ok(labSrc.includes('filteredAyahs.length > 0 ? report.matchingAyahs.length : report.surahRows.length'));
  assert.ok(labSrc.includes('filteredAyahs.length > 0 || filteredSurahRows.length > 0'));

  const report = computeUnifiedWordComparison(
    kufiCorpus.slice(0, 3),
    ['الله'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all'
  );
  assert.ok(report.surahRows.length > 0);
  assert.ok(report.matchingAyahs.length > 0);

  const payload = buildWordComparatorExportPayload({
    report,
    filteredAyahs: [],
    filteredSurahRows: report.surahRows,
    scope: 'filtered',
    mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'رواية حفص عن عاصم' },
    statisticalStandard: { id: 'preset_baseline_28', name: 'المعيار الأساسي' },
    searchMode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedVariants: [],
    excludedInstances: {},
    activeTab: 'overview',
    surahTableFilter: 'all',
  });

  assert.equal(payload.metadata.exportedCount, report.surahRows.length);
  assert.equal(payload.metadata.totalAvailableCount, report.surahRows.length);

  const csvBundle = buildCsvExport(payload);
  assert.ok(csvBundle.files.length >= 1);

  const jsonBundle = buildJsonExport(payload);
  const parsed = JSON.parse(jsonBundle.file.content as string);
  assert.equal(parsed.metadata.exportedCount, report.surahRows.length);

  const xlsxBundle = await buildXlsxExport(payload);
  assert.equal(xlsxBundle.metadata.exportedCount, report.surahRows.length);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  assert.ok(wb.worksheets.length >= 2);

  const printBundle = buildPrintableReportHtml(payload);
  assert.ok(printBundle.html.includes('مقارنة'));
});

test('Fix 3: printHtmlExporter respects percentScale (default 0-1 and explicit 0-100) like XLSX', async () => {
  const payload: TabularExportPayload = {
    kind: 'tabular',
    tableId: 'pct_check',
    tableTitle: 'اختبار مقياس النسب',
    metadata: createExportMetadata({
      labId: 'pct-test',
      labName: 'مختبر النسب',
      reportTitle: 'تقرير مقياس النسب',
      scope: 'all',
      exportedCount: 2,
      totalAvailableCount: 2,
    }),
    columns: [
      { key: 'name', label: 'البند', type: 'text' },
      { key: 'ratioDefault', label: 'نسبة افتراضية', type: 'percent', precision: 2 },
      { key: 'ratioExplicit', label: 'نسبة صريحة', type: 'percent', percentScale: '0-1', precision: 1 },
      { key: 'pct100', label: 'نسبة مئوية', type: 'percent', percentScale: '0-100', precision: 2 },
    ],
    rows: [
      { name: 'أ', ratioDefault: 0.25, ratioExplicit: 0.125, pct100: 25 },
      { name: 'ب', ratioDefault: 0.0345, ratioExplicit: 0.5, pct100: 3.45 },
    ],
  };

  const printBundle = buildPrintableReportHtml(payload);
  assert.ok(printBundle.html.includes('25%'), 'default percentScale 0-1 must print 0.25 as 25%');
  assert.ok(printBundle.html.includes('12.5%'), 'explicit percentScale 0-1 must print 0.125 as 12.5%');
  assert.ok(printBundle.html.includes('3.45%'), 'percentScale 0-100 must print 3.45 as 3.45%');
  assert.ok(!printBundle.html.includes('>0.25%<'), 'must not print raw 0.25% for 0-1 ratio');

  const xlsxBundle = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const ws = wb.getWorksheet('اختبار مقياس النسب');
  assert.ok(ws);
  // Excel stores all percentage columns normalized to 0..1 ratio
  assert.equal(ws!.getCell(2, 2).value, 0.25);
  assert.equal(ws!.getCell(2, 3).value, 0.125);
  assert.equal(ws!.getCell(2, 4).value, 0.25);
});

test('Fix 4: printHtmlExporter reports truthful renderedRowCount, warnings, badge, and footer in summary-only mode', () => {
  const bigRows = Array.from({ length: 2000 }, (_, i) => ({ idx: i + 1, val: i * 2 }));
  const payloadWithSummary: AnalyticsExportPayload = {
    kind: 'analytics',
    metadata: createExportMetadata({
      labId: 'summary-test',
      labName: 'مختبر ملخص',
      reportTitle: 'تقرير بجدول ملخص',
      scope: 'all',
      exportedCount: 2003,
      totalAvailableCount: 2003,
    }),
    summaryMetrics: [{ key: 'total', label: 'المجموع', value: 2000, type: 'integer' }],
    seriesTables: [
      {
        id: 'small_table',
        title: 'جدول مطبوع كاملًا',
        columns: [
          { key: 'idx', label: '#', type: 'integer' },
          { key: 'val', label: 'قيمة', type: 'integer' },
        ],
        rows: [
          { idx: 1, val: 10 },
          { idx: 2, val: 20 },
          { idx: 3, val: 30 },
        ],
        printMode: 'full',
      },
      {
        id: 'huge_summary_only',
        title: 'جدول ضخم ملخّص',
        columns: [
          { key: 'idx', label: '#', type: 'integer' },
          { key: 'val', label: 'قيمة', type: 'integer' },
        ],
        rows: bigRows,
        printMode: 'summary-only',
      },
    ],
  };

  const bundle = buildPrintableReportHtml(payloadWithSummary, { largeTableWarningThreshold: 1500 });
  // 1 row in summary_metrics + 3 rows in small_table = 4 rendered rows (2000 omitted)
  assert.equal(bundle.renderedRowCount, 4);
  assert.ok(bundle.warnings.some((w) => w.includes('summary-only') && w.includes('2,000')));
  assert.ok(
    !bundle.warnings.some((w) => w.includes('قد يستغرق تجهيز معاينة الطباعة')),
    'Must not emit slow-print warning when only unrendered summary-only rows exceed threshold'
  );
  assert.ok(bundle.html.includes('4 صف مطبوع / 2,000 ملخّص'));
  assert.ok(bundle.html.includes('عُرضت بعض الجداول الكبيرة كملخص للطباعة فقط'));
  assert.ok(!bundle.html.includes('دون اقتطاع للنتائج المصدّرة'));

  // Without summary-only, original honest footer remains
  const fullPayload: AnalyticsExportPayload = {
    ...payloadWithSummary,
    seriesTables: [payloadWithSummary.seriesTables[0]],
  };
  const fullBundle = buildPrintableReportHtml(fullPayload);
  assert.equal(fullBundle.renderedRowCount, 4);
  assert.ok(fullBundle.html.includes('دون اقتطاع للنتائج المصدّرة'));
  assert.equal(fullBundle.warnings.length, 0);
});

test('Fix 5: DiacriticsLab matrix export honors metricMode (count vs percentage) and showDensity', async () => {
  const labSrc = fs.readFileSync(path.join(rootDir, 'src/components/DiacriticsLab.tsx'), 'utf8');
  assert.ok(labSrc.includes('showDensity,'), 'DiacriticsLab must forward showDensity to matrix export');

  const sample = surahsData.slice(0, 5);

  const countNoDensity = buildDiacriticsSurahsExportPayload({
    surahs: sample,
    totalAvailableCount: surahsData.length,
    scope: 'filtered',
    metricMode: 'count',
    showDensity: false,
  });
  assert.ok(!countNoDensity.rowMetaColumns.some((c) => c.key === 'densityChar' || c.key === 'densityWord'));
  assert.equal(countNoDensity.rowMetaColumns.length, 7);
  assert.ok(countNoDensity.valueColumns.length > 0);
  assert.ok(countNoDensity.valueColumns.every((c) => c.key.endsWith('_count')));
  assert.equal('densityChar' in countNoDensity.rows[0], false);
  assert.equal('fatha_pct' in countNoDensity.rows[0], false);
  assert.equal(countNoDensity.metadata.filters?.['وضع العرض'], 'عدد خام');
  assert.equal(countNoDensity.metadata.filters?.['أعمدة الكثافة'], 'مخفية');

  const pctWithDensity = buildDiacriticsSurahsExportPayload({
    surahs: sample,
    totalAvailableCount: surahsData.length,
    scope: 'filtered',
    metricMode: 'percentage',
    showDensity: true,
  });
  assert.ok(pctWithDensity.rowMetaColumns.some((c) => c.key === 'densityChar'));
  assert.ok(pctWithDensity.rowMetaColumns.some((c) => c.key === 'densityWord'));
  assert.equal(pctWithDensity.rowMetaColumns.length, 9);
  assert.ok(pctWithDensity.valueColumns.every((c) => c.key.endsWith('_pct')));
  assert.equal('fatha_count' in pctWithDensity.rows[0], false);
  assert.equal(pctWithDensity.metadata.filters?.['أعمدة الكثافة'], 'مفعّلة');

  const xlsxBundle = await buildXlsxExport(countNoDensity);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const ws = wb.getWorksheet('المصفوفة الكاملة');
  assert.ok(ws);
  assert.equal(ws!.columnCount, countNoDensity.rowMetaColumns.length + countNoDensity.valueColumns.length);
  assert.equal(ws!.rowCount - 1, sample.length);
});

test('Fix 6: SurahDetailModal words tab supports both filtered and all scopes without topWords truncation', async () => {
  const modalSrc = fs.readFileSync(path.join(rootDir, 'src/components/SurahDetailModal.tsx'), 'utf8');
  assert.ok(modalSrc.includes("scope: 'filtered'"));
  assert.ok(modalSrc.includes("scope: 'all'"));
  assert.ok(modalSrc.includes('Number.MAX_SAFE_INTEGER'));

  const baqarah = kufiCorpus.find((s) => s.number === 2)!;
  const baqarahMeta = surahsData.find((s) => s.number === 2)!;
  assert.ok(baqarah && baqarahMeta);

  const filteredLex = analyzeSurahLexiconWithStandard(
    baqarah.number,
    baqarah,
    { ...DEFAULT_LEXICAL_OPTIONS, topWordsCount: 10 },
    BASELINE_STANDARD_PROFILE,
    'L3'
  );
  const allLex = analyzeSurahLexiconWithStandard(
    baqarah.number,
    baqarah,
    { ...DEFAULT_LEXICAL_OPTIONS, topWordsCount: Number.MAX_SAFE_INTEGER },
    BASELINE_STANDARD_PROFILE,
    'L3'
  );

  assert.equal(filteredLex.topWords.length, 10);
  assert.ok(allLex.topWords.length > 10);
  assert.equal(allLex.topWords.length, allLex.uniqueFilteredWords);

  const filteredPayload = buildSurahDetailWordsExportPayload({
    surahNumber: baqarahMeta.number,
    surahName: baqarahMeta.name,
    normalizationLevel: 'L3',
    ttrCalculationMode: filteredLex.topWords.length > 0 ? DEFAULT_LEXICAL_OPTIONS.ttrCalculationMode : 'raw',
    splitUnitLabel: 'الكلمات القرآنية',
    displayTotalTokens: filteredLex.displayTotalTokens,
    displayUniqueWords: filteredLex.displayUniqueWords,
    activeTTR: filteredLex.activeTTR,
    guiraudIndex: filteredLex.guiraudIndex,
    herdanC: filteredLex.herdanC,
    avgWordLength: baqarahMeta.avgWordLength,
    totalOriginalTokens: filteredLex.totalOriginalTokens,
    totalFilteredTokens: filteredLex.totalFilteredTokens,
    uniqueFilteredWords: filteredLex.uniqueFilteredWords,
    excludedTokensCount: filteredLex.excludedTokensCount,
    topWordsLimit: 10,
    topWords: filteredLex.topWords,
    scope: 'filtered',
  });

  const allPayload = buildSurahDetailWordsExportPayload({
    surahNumber: baqarahMeta.number,
    surahName: baqarahMeta.name,
    normalizationLevel: 'L3',
    ttrCalculationMode: DEFAULT_LEXICAL_OPTIONS.ttrCalculationMode,
    splitUnitLabel: 'الكلمات القرآنية',
    displayTotalTokens: allLex.displayTotalTokens,
    displayUniqueWords: allLex.displayUniqueWords,
    activeTTR: allLex.activeTTR,
    guiraudIndex: allLex.guiraudIndex,
    herdanC: allLex.herdanC,
    avgWordLength: baqarahMeta.avgWordLength,
    totalOriginalTokens: allLex.totalOriginalTokens,
    totalFilteredTokens: allLex.totalFilteredTokens,
    uniqueFilteredWords: allLex.uniqueFilteredWords,
    excludedTokensCount: allLex.excludedTokensCount,
    topWordsLimit: allLex.uniqueFilteredWords,
    topWords: allLex.topWords,
    scope: 'all',
  });

  assert.equal(filteredPayload.metadata.scope, 'filtered');
  assert.equal(filteredPayload.metadata.exportedCount, 10);
  assert.equal(allPayload.metadata.scope, 'all');
  assert.equal(allPayload.metadata.exportedCount, allLex.uniqueFilteredWords);
  assert.ok(allPayload.seriesTables[0].title.includes('كامل كلمات معجم'));

  const xlsxBundle = await buildXlsxExport(allPayload);
  const wb = await loadWorkbook(xlsxBundle.file.content as Uint8Array);
  const wordsSheet = wb.worksheets.find((w) => w.name.includes('كامل كلمات معجم'));
  assert.ok(wordsSheet);
  assert.equal(wordsSheet!.rowCount - 1, allLex.uniqueFilteredWords);
});
