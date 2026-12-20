import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {
  buildXlsxExport,
  sanitizeSheetName,
  createExportMetadata,
  XLSX_MIME_TYPE,
  type TabularExportPayload,
  type ComparisonExportPayload,
  type CorpusHitsExportPayload,
  type MatrixExportPayload,
  type AnalyticsExportPayload,
} from '../src/export/index.ts';

async function loadWorkbookFromBytes(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return wb;
}

describe('XLSX Exporter — Sheet Names, Types, Security & All 5 Payload Kinds', () => {
  it('sanitizes and deduplicates Excel worksheet names within 31 chars', () => {
    const used = new Set<string>();
    const n1 = sanitizeSheetName('تقرير: مقارنة / السور * [114]؟', used);
    assert.ok(n1.length <= 31);
    assert.ok(!/[:\\/?*\[\]]/.test(n1));

    const longArabic = 'تحليل تفصيلي شامل لمصفوفة حركات التشكيل والضبط عبر السور القرآنية كلها';
    const n2 = sanitizeSheetName(longArabic, used);
    const n3 = sanitizeSheetName(longArabic, used);
    assert.ok(Array.from(n2).length <= 31);
    assert.ok(Array.from(n3).length <= 31);
    assert.notStrictEqual(n2.toLowerCase(), n3.toLowerCase());
    assert.ok(n3.endsWith('(2)'));
  });

  it('round-trips tabular XLSX preserving RTL, frozen headers, AutoFilter, numbers, %, dates, Quranic text, and formula safety', async () => {
    const testDate = new Date('2026-12-19T00:00:00.000Z');
    const quranText = 'وَأُو۟لَٰٓئِكَ عَلَىٰ هُدًى مِّن رَّبِّهِمْ ۖ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ';

    const payload: TabularExportPayload = {
      kind: 'tabular',
      metadata: createExportMetadata({
        labId: 'diacritics-lab',
        labName: 'مختبر التشكيل',
        reportTitle: 'اختبار التحقق الكامل XLSX',
        mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'حفص عن عاصم' },
        statisticalStandard: { id: 'canonical_v1', name: 'المعيار القياسي', hash: 'sha256:abc123' },
        scope: 'filtered',
        exportedCount: 3,
        totalAvailableCount: 114,
        exportedAt: '2026-12-19T12:00:00.000Z',
      }),
      tableTitle: 'البيانات الكاملة',
      columns: [
        { key: 'num', label: 'رقم السورة', type: 'integer' },
        { key: 'label', label: 'العنوان', type: 'text' },
        { key: 'delta', label: 'الفارق', type: 'number', precision: 2 },
        { key: 'pct100', label: 'نسبة مقياس 100', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'pct1', label: 'نسبة مقياس 1', type: 'percent', percentScale: '0-1', precision: 2 },
        { key: 'dt', label: 'التاريخ', type: 'date' },
        { key: 'ayah', label: 'النص القرآني', type: 'quran_text', scriptHint: 'hafs' },
      ],
      rows: [
        {
          num: 2,
          label: 'البقرة',
          delta: -12.5,
          pct100: 15.25,
          pct1: 0.0875,
          dt: testDate,
          ayah: quranText,
        },
        {
          num: 1,
          label: '=SUM(A1:A2)',
          delta: 0,
          pct100: 0,
          pct1: 0,
          dt: '2026-12-18',
          ayah: 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ',
        },
        {
          num: 3,
          label: '+cmd|calc',
          delta: 42.75,
          pct100: 50,
          pct1: 0.5,
          dt: null,
          ayah: '@HYPERLINK("http://evil.test")',
        },
      ],
    };

    const bundle = await buildXlsxExport(payload);
    assert.strictEqual(bundle.file.mimeType, XLSX_MIME_TYPE);
    assert.ok(bundle.file.filename.endsWith('.xlsx'));
    assert.ok(bundle.file.content instanceof Uint8Array);
    // XLSX is a ZIP archive starting with PK\x03\x04
    assert.strictEqual(bundle.file.content[0], 0x50);
    assert.strictEqual(bundle.file.content[1], 0x4b);

    const wb = await loadWorkbookFromBytes(bundle.file.content);
    assert.deepStrictEqual(
      wb.worksheets.map((w) => w.name),
      ['ملخص', 'البيانات الكاملة', 'بيانات التقرير']
    );

    const dataWs = wb.getWorksheet('البيانات الكاملة')!;
    assert.strictEqual(dataWs.views[0].rightToLeft, true);
    assert.strictEqual(dataWs.views[0].state, 'frozen');
    assert.strictEqual((dataWs.views[0] as ExcelJS.WorksheetViewFrozen).ySplit, 1);
    assert.ok(dataWs.autoFilter);
    assert.strictEqual(dataWs.getRow(1).getCell(1).value, 'رقم السورة');

    // Row 2: negative real number, percentScale conversions, Date, verbatim Quranic text
    const r2 = dataWs.getRow(2);
    assert.strictEqual(typeof r2.getCell(1).value, 'number');
    assert.strictEqual(r2.getCell(1).value, 2);
    assert.strictEqual(typeof r2.getCell(3).value, 'number');
    assert.strictEqual(r2.getCell(3).value, -12.5);
    assert.strictEqual(r2.getCell(4).value, 0.1525);
    assert.strictEqual(r2.getCell(4).numFmt, '0.00%');
    assert.strictEqual(r2.getCell(5).value, 0.0875);
    assert.strictEqual(r2.getCell(5).numFmt, '0.00%');
    assert.ok(r2.getCell(6).value instanceof Date);
    assert.strictEqual((r2.getCell(6).value as Date).toISOString().slice(0, 10), '2026-12-19');
    assert.strictEqual(r2.getCell(7).value, quranText);

    // Row 3 & Row 4: formula injection neutralized — NEVER Formula type
    const r3Label = dataWs.getRow(3).getCell(2);
    assert.notStrictEqual(r3Label.type, ExcelJS.ValueType.Formula);
    assert.strictEqual(r3Label.value, "'=SUM(A1:A2)");
    assert.strictEqual(r3Label.numFmt, '@');
    assert.ok(dataWs.getRow(3).getCell(6).value instanceof Date);

    const r4Label = dataWs.getRow(4).getCell(2);
    assert.notStrictEqual(r4Label.type, ExcelJS.ValueType.Formula);
    assert.strictEqual(r4Label.value, "'+cmd|calc");

    const r4Ayah = dataWs.getRow(4).getCell(7);
    assert.notStrictEqual(r4Ayah.type, ExcelJS.ValueType.Formula);
    assert.strictEqual(r4Ayah.value, '\'@HYPERLINK("http://evil.test")');

    // Summary sheet exists and summarizes numeric columns accurately
    const summaryWs = wb.getWorksheet('ملخص')!;
    assert.strictEqual(summaryWs.views[0].rightToLeft, true);
    assert.ok(summaryWs.rowCount >= 4);

    // Report metadata sheet preserves Mushaf & Standard hash
    const metaWs = wb.getWorksheet('بيانات التقرير')!;
    const metaValues = metaWs.getColumn(2).values.map(String).join(' | ');
    assert.ok(metaValues.includes('sha256:abc123'));
    assert.ok(metaValues.includes('المصحف الكوفي'));

    console.log(
      JSON.stringify({
        sampleWorkbook: {
          filename: bundle.file.filename,
          byteSize: bundle.file.byteSize,
          sheets: bundle.sheets,
        },
      })
    );
  });

  it('builds organized multi-sheet comparison, corpus-hits, matrix, and analytics workbooks with no empty sheets', async () => {
    const comparison: ComparisonExportPayload = {
      kind: 'comparison',
      metadata: createExportMetadata({
        labId: 'word-comp',
        labName: 'مقارنة الكلمات',
        reportTitle: 'الدنيا والآخرة',
        exclusions: [{ type: 'variant', label: 'دنياهم', detail: 'موضع 1' }],
        scope: 'all',
        exportedCount: 2,
        totalAvailableCount: 2,
      }),
      comparisonCriterion: 'المطابقة الإملائية',
      parties: [
        { id: 'a', label: 'الدنيا', counts: { المواضع: 115, السور: 58 } },
        { id: 'b', label: 'الآخرة', counts: { المواضع: 115, السور: 54 } },
      ],
      summaryTable: {
        id: 'summary',
        title: 'ملخص',
        columns: [{ key: 'k', label: 'البند', type: 'text' }, { key: 'v', label: 'القيمة', type: 'integer' }],
        rows: [{ k: 'التطابق', v: 115 }],
      },
      sharedTable: {
        id: 'shared',
        title: 'العناصر المشتركة',
        columns: [{ key: 's', label: 'السورة', type: 'text' }],
        rows: [{ s: 'البقرة' }],
      },
      differentTable: {
        id: 'different',
        title: 'فارغ اختبارياً',
        columns: [{ key: 's', label: 'السورة', type: 'text' }],
        rows: [], // MUST NOT produce an empty sheet!
      },
      diffsTable: {
        id: 'diffs',
        title: 'الفروق',
        columns: [{ key: 'd', label: 'الفرق', type: 'integer' }],
        rows: [{ d: -4 }],
      },
      evidencesTable: {
        id: 'evidences',
        title: 'الشواهد',
        columns: [{ key: 't', label: 'الآية', type: 'quran_text', scriptHint: 'hafs' }],
        rows: [{ t: 'ٱلدُّنْيَا وَٱلْءَاخِرَةِ' }],
      },
    };
    const compWb = await loadWorkbookFromBytes((await buildXlsxExport(comparison)).file.content as Uint8Array);
    assert.deepStrictEqual(
      compWb.worksheets.map((w) => w.name),
      ['ملخص المقارنة', 'أطراف المقارنة', 'العناصر المشتركة', 'الفروق', 'الشواهد', 'الاستبعادات', 'بيانات التقرير']
    );

    const hits: CorpusHitsExportPayload = {
      kind: 'corpus-hits',
      metadata: createExportMetadata({
        labId: 'reader',
        labName: 'القارئ',
        reportTitle: 'نتائج البحث',
        query: 'الرحمن',
        scope: 'filtered',
        exportedCount: 1,
        totalAvailableCount: 57,
      }),
      columns: [
        { key: 'surah', label: 'السورة', type: 'text' },
        { key: 'ayah', label: 'الآية', type: 'integer' },
        { key: 'text', label: 'نص الآية', type: 'quran_text' },
      ],
      hits: [{ surah: 'الرحمن', ayah: 1, text: 'ٱلرَّحْمَٰنُ' }],
      matchedTermsTable: {
        id: 'terms',
        title: 'الكلمات المطابقة',
        columns: [{ key: 'term', label: 'الكلمة', type: 'text' }, { key: 'cnt', label: 'العدد', type: 'integer' }],
        rows: [{ term: 'الرحمن', cnt: 57 }],
      },
    };
    const hitsWb = await loadWorkbookFromBytes((await buildXlsxExport(hits)).file.content as Uint8Array);
    assert.deepStrictEqual(
      hitsWb.worksheets.map((w) => w.name),
      ['ملخص النتائج', 'جميع المواضع', 'النصوص القرآنية', 'الكلمات المطابقة', 'بيانات التقرير']
    );

    const matrix: MatrixExportPayload = {
      kind: 'matrix',
      metadata: createExportMetadata({
        labId: 'letters',
        labName: 'خريطة الحروف',
        reportTitle: 'مصفوفة',
        scope: 'all',
        exportedCount: 1,
        totalAvailableCount: 1,
      }),
      rowMetaColumns: [{ key: 's', label: 'السورة', type: 'integer' }],
      valueColumns: [{ key: 'أ', label: 'أ', type: 'integer' }, { key: 'ب', label: 'ب', type: 'integer' }],
      rows: [{ s: 1, أ: 22, ب: 4 }],
    };
    const matrixWb = await loadWorkbookFromBytes((await buildXlsxExport(matrix)).file.content as Uint8Array);
    assert.deepStrictEqual(
      matrixWb.worksheets.map((w) => w.name),
      ['المصفوفة الكاملة', 'تعريفات الأعمدة', 'بيانات التقرير']
    );

    const analytics: AnalyticsExportPayload = {
      kind: 'analytics',
      metadata: createExportMetadata({
        labId: 'scatter',
        labName: 'المخطط المبعثر',
        reportTitle: 'الارتباط',
        scope: 'all',
        exportedCount: 1,
        totalAvailableCount: 1,
      }),
      summaryMetrics: [{ key: 'r', label: 'معامل الارتباط', value: 0.91, type: 'number' }],
      seriesTables: [
        {
          id: 'pts',
          title: 'النقاط',
          columns: [{ key: 'x', label: 'X', type: 'number' }, { key: 'y', label: 'Y', type: 'number' }],
          rows: [{ x: 10, y: 20 }],
        },
      ],
      equations: [{ label: 'خط الانحدار', expression: 'y = 1.5x + 2' }],
      referenceLines: [{ label: 'المتوسط', value: 10, axis: 'x' }],
    };
    const analyticsWb = await loadWorkbookFromBytes((await buildXlsxExport(analytics)).file.content as Uint8Array);
    assert.deepStrictEqual(
      analyticsWb.worksheets.map((w) => w.name),
      ['المؤشرات والملخص', 'النقاط', 'المعادلات والمرجع', 'بيانات التقرير']
    );
  });

  it('generates and reloads a 10,000-row XLSX workbook cleanly without dropping a single row', async () => {
    const rowCount = 10_000;
    const rows = Array.from({ length: rowCount }, (_, i) => ({
      id: i + 1,
      surah: (i % 114) + 1,
      ayah: (i % 286) + 1,
      delta: i % 2 === 0 ? -(i * 0.25) : i * 0.5,
      pct: Number((((i % 100) / 100) * 100).toFixed(2)),
      text: 'وَأُو۟لَٰٓئِكَ عَلَىٰ هُدًى مِّن رَّبِّهِمْ ۖ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ',
    }));

    const payload: TabularExportPayload = {
      kind: 'tabular',
      metadata: createExportMetadata({
        labId: 'xlsx-bench',
        labName: 'اختبار أداء Excel',
        reportTitle: 'مقارنة 10000 صف',
        scope: 'all',
        exportedCount: rowCount,
        totalAvailableCount: rowCount,
      }),
      columns: [
        { key: 'id', label: '#', type: 'integer' },
        { key: 'surah', label: 'السورة', type: 'integer' },
        { key: 'ayah', label: 'الآية', type: 'integer' },
        { key: 'delta', label: 'الفارق', type: 'number', precision: 2 },
        { key: 'pct', label: 'النسبة', type: 'percent', percentScale: '0-100', precision: 2 },
        { key: 'text', label: 'النص', type: 'quran_text', scriptHint: 'hafs' },
      ],
      rows,
    };

    const memBefore = process.memoryUsage().heapUsed;
    const t0 = performance.now();
    const bundle = await buildXlsxExport(payload);
    const generateMs = performance.now() - t0;
    const memAfter = process.memoryUsage().heapUsed;

    const reloaded = await loadWorkbookFromBytes(bundle.file.content as Uint8Array);
    const dataWs = reloaded.getWorksheet('البيانات الكاملة')!;
    // Row 1 is header + 10,000 data rows = 10,001
    assert.strictEqual(dataWs.rowCount, rowCount + 1);
    assert.strictEqual(dataWs.getRow(2).getCell(4).value, 0);
    assert.strictEqual(dataWs.getRow(4).getCell(4).value, -0.5);
    assert.strictEqual(dataWs.getRow(10001).getCell(1).value, 10000);
    assert.strictEqual(
      dataWs.getRow(10001).getCell(6).value,
      'وَأُو۟لَٰٓئِكَ عَلَىٰ هُدًى مِّن رَّبِّهِمْ ۖ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ'
    );

    console.log(
      JSON.stringify({
        benchmark: 'xlsx_10000_rows',
        generateMs: Number(generateMs.toFixed(1)),
        byteSize: bundle.file.byteSize,
        sizeMB: Number((bundle.file.byteSize / 1048576).toFixed(2)),
        heapDeltaMB: Number(((memAfter - memBefore) / 1048576).toFixed(2)),
        sheetCount: reloaded.worksheets.length,
        reloadedDataRows: dataWs.rowCount - 1,
      })
    );
  });
});
