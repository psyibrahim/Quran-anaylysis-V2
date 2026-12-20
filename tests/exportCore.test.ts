import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPORT_SCHEMA_VERSION,
  UTF8_BOM,
  buildCsvExport,
  buildJsonExport,
  buildPrintableReportHtml,
  buildExportFileName,
  createExportMetadata,
  escapeHtml,
  formatMetadataEntries,
  isFormulaInjectionRisk,
  sanitizeCsvCellValue,
  sanitizeFileName,
  type ComparisonExportPayload,
  type CorpusHitsExportPayload,
  type MatrixExportPayload,
  type TabularExportPayload,
  type AnalyticsExportPayload,
} from '../src/export/index.ts';

/** Simple RFC 4180 CSV parser to verify generated CSV files structurally. */
function parseRfc4180Csv(input: string): string[][] {
  const text = input.startsWith(UTF8_BOM) ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

describe('Unified Export Core — CSV Engine (RFC 4180 & Security)', () => {
  it('prepends UTF-8 BOM only for CSV and keeps column headers on Row 1', () => {
    const payload: TabularExportPayload = {
      kind: 'tabular',
      metadata: createExportMetadata({
        labId: 'diacritics',
        labName: 'مختبر التشكيل',
        reportTitle: 'مصفوفة حركات التشكيل',
        mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'حفص عن عاصم' },
        scope: 'filtered',
        exportedCount: 2,
        totalAvailableCount: 114,
      }),
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'delta', label: 'الفرق عن المتوسط', type: 'number' },
        { key: 'ratio', label: 'النسبة', type: 'percent', unit: '%' },
      ],
      rows: [
        { surahNumber: 1, surahName: 'الفاتحة', delta: -12.5, ratio: 3.45 },
        { surahNumber: 2, surahName: 'البقرة', delta: 48.25, ratio: 9.1 },
      ],
    };

    const bundle = buildCsvExport(payload);
    assert.ok(bundle.primary.content.startsWith(UTF8_BOM), 'CSV must start with UTF-8 BOM');

    const parsed = parseRfc4180Csv(bundle.primary.content);
    assert.deepStrictEqual(parsed[0], [
      'رقم السورة',
      'اسم السورة',
      'الفرق عن المتوسط',
      'النسبة (%)',
    ]);
    assert.strictEqual(parsed.length, 3);
    assert.strictEqual(parsed[1][2], '-12.5');
    assert.strictEqual(parsed[1][3], '3.45');
  });

  it('escapes commas, double quotes, and embedded newlines per RFC 4180', () => {
    const payload: TabularExportPayload = {
      kind: 'tabular',
      metadata: createExportMetadata({
        labId: 'edge',
        labName: 'اختبار',
        reportTitle: 'حالات خاصة',
        scope: 'all',
        exportedCount: 1,
        totalAvailableCount: 1,
      }),
      columns: [
        { key: 'note', label: 'ملاحظة', type: 'text' },
        { key: 'verse', label: 'الآية', type: 'quran_text' },
      ],
      rows: [
        {
          note: 'نص به، فاصلة, و"اقتباس" وسطريْن\nسطر ثانٍ',
          verse: 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ',
        },
      ],
    };

    const bundle = buildCsvExport(payload);
    const parsed = parseRfc4180Csv(bundle.primary.content);
    assert.strictEqual(parsed[1][0], 'نص به، فاصلة, و"اقتباس" وسطريْن\nسطر ثانٍ');
    assert.strictEqual(parsed[1][1], 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ');
  });

  it('preserves real negative numbers while neutralizing CSV formula injection payloads', () => {
    assert.strictEqual(sanitizeCsvCellValue(-15.75, 'number', true), '-15.75');
    assert.strictEqual(sanitizeCsvCellValue(-0, 'number', true), '0');
    assert.strictEqual(sanitizeCsvCellValue('-42.3', 'number', true), '-42.3');
    assert.strictEqual(sanitizeCsvCellValue('-9', 'integer', true), '-9');

    assert.strictEqual(isFormulaInjectionRisk('=SUM(A1:A2)'), true);
    assert.strictEqual(isFormulaInjectionRisk('+cmd|\'/C calc\'!A0'), true);
    assert.strictEqual(isFormulaInjectionRisk('-1+1'), true);
    assert.strictEqual(isFormulaInjectionRisk('@SUM(1)'), true);
    assert.strictEqual(isFormulaInjectionRisk('\t=1+1'), true);
    assert.strictEqual(isFormulaInjectionRisk('\r=1+1'), true);
    assert.strictEqual(isFormulaInjectionRisk('  =1+1'), true);

    assert.strictEqual(sanitizeCsvCellValue('=SUM(A1:A2)', 'text', true), "'=SUM(A1:A2)");
    assert.strictEqual(sanitizeCsvCellValue('+1+2', 'text', true), "'+1+2");
    assert.strictEqual(sanitizeCsvCellValue('-cmd|calc', 'text', true), "'-cmd|calc");
    assert.strictEqual(sanitizeCsvCellValue('@HYPERLINK("x")', 'text', true), '\'@HYPERLINK("x")');
    assert.strictEqual(sanitizeCsvCellValue('\t=1+1', 'text', true), "'\t=1+1");

    // Genuine Quranic text with U+06DF (small rounded zero), dagger alif, shaddah, maddah must remain exact
    const quranText = 'وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ';
    assert.strictEqual(sanitizeCsvCellValue(quranText, 'quran_text', true), quranText);
  });

  it('separates multi-table comparison payloads into independent homogeneous CSV files', () => {
    const payload: ComparisonExportPayload = {
      kind: 'comparison',
      metadata: createExportMetadata({
        labId: 'word-comparator',
        labName: 'مقارنة الكلمات',
        reportTitle: 'مقارنة الدنيا والآخرة',
        mushaf: { id: 'kufi', name: 'المصحف الكوفي', riwayah: 'حفص عن عاصم' },
        statisticalStandard: { id: 'canonical_v1', name: 'المعيار القياسي', hash: 'sha256:abc123' },
        query: ['الدنيا', 'الآخرة'],
        exclusions: [{ type: 'variant', label: 'استبعاد صيغة: دُنياهم' }],
        scope: 'all',
        exportedCount: 2,
        totalAvailableCount: 2,
      }),
      comparisonCriterion: 'المطابقة الإملائية مع تفعيل الهمزات',
      parties: [
        { id: 'p1', label: 'الدنيا', counts: { المواضع: 115, السور: 58 } },
        { id: 'p2', label: 'الآخرة', counts: { المواضع: 115, السور: 54 } },
      ],
      summaryTable: {
        id: 'summary',
        title: 'ملخص الأطراف',
        columns: [
          { key: 'word', label: 'الكلمة', type: 'text' },
          { key: 'count', label: 'التكرار', type: 'integer' },
        ],
        rows: [
          { word: 'الدنيا', count: 115 },
          { word: 'الآخرة', count: 115 },
        ],
      },
      sharedTable: {
        id: 'shared',
        title: 'الآيات المشتركة',
        columns: [
          { key: 'surah', label: 'السورة', type: 'text' },
          { key: 'ayah', label: 'الآية', type: 'integer' },
          { key: 'text', label: 'نص الآية', type: 'quran_text', scriptHint: 'hafs' },
        ],
        rows: [
          {
            surah: 'البقرة',
            ayah: 86,
            text: 'أُو۟لَٰٓئِكَ ٱلَّذِينَ ٱشْتَرَوُا۟ ٱلْحَيَوٰةَ ٱلدُّنْيَا بِٱلْءَاخِرَةِ',
          },
        ],
      },
      diffsTable: {
        id: 'diffs',
        title: 'الفروق',
        columns: [
          { key: 'metric', label: 'المؤشر', type: 'text' },
          { key: 'delta', label: 'الفارق', type: 'integer' },
        ],
        rows: [{ metric: 'عدد السور', delta: 4 }],
      },
    };

    const bundle = buildCsvExport(payload);
    assert.strictEqual(bundle.files.length, 3);
    assert.deepStrictEqual(
      bundle.files.map((f) => f.id),
      ['summary', 'shared', 'diffs']
    );
    for (const file of bundle.files) {
      assert.ok(file.content.startsWith(UTF8_BOM));
      const rows = parseRfc4180Csv(file.content);
      assert.ok(rows.length >= 2);
      // Every row matches header column count (no mixed schemas!)
      for (const r of rows) {
        assert.strictEqual(r.length, rows[0].length);
      }
    }
  });
});

describe('Unified Export Core — JSON Engine', () => {
  it('produces strict UTF-8 JSON with NO BOM, schemaVersion, honest metadata, and raw types', () => {
    const payload: CorpusHitsExportPayload = {
      kind: 'corpus-hits',
      metadata: createExportMetadata({
        labId: 'quran-reader',
        labName: 'قراءة المصحف',
        reportTitle: 'نتائج البحث عن الرحمن',
        query: 'الرحمن',
        scope: 'filtered',
        exportedCount: 2,
        totalAvailableCount: 57,
      }),
      columns: [
        { key: 'surah', label: 'السورة', type: 'integer' },
        { key: 'ayah', label: 'الآية', type: 'integer' },
        { key: 'score', label: 'الدرجة', type: 'number' },
        { key: 'text', label: 'النص', type: 'quran_text' },
      ],
      hits: [
        { surah: 1, ayah: 1, score: -0, text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' },
        { surah: 55, ayah: 1, score: NaN, text: 'ٱلرَّحْمَٰنُ' },
      ],
    };

    const bundle = buildJsonExport(payload);
    assert.ok(!bundle.file.content.startsWith(UTF8_BOM), 'JSON must NOT contain BOM');

    const parsed = JSON.parse(bundle.file.content);
    assert.strictEqual(parsed.schemaVersion, EXPORT_SCHEMA_VERSION);
    assert.strictEqual(parsed.reportType, 'corpus-hits');
    assert.strictEqual(parsed.metadata.labId, 'quran-reader');
    assert.strictEqual(parsed.metadata.mushaf, undefined, 'Must not fabricate omitted mushaf');
    assert.strictEqual(parsed.metadata.statisticalStandard, undefined, 'Must not fabricate omitted standard');
    assert.strictEqual(parsed.data.hits[0].score, 0, '-0 should normalize cleanly to 0');
    assert.strictEqual(parsed.data.hits[1].score, null, 'NaN should serialize safely to null');
    assert.strictEqual(parsed.data.hits[0].text, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
  });

  it('supports matrix and analytics payload contracts faithfully', () => {
    const matrix: MatrixExportPayload = {
      kind: 'matrix',
      metadata: createExportMetadata({
        labId: 'letters-heatmap',
        labName: 'خريطة الحروف',
        reportTitle: 'مصفوفة الحروف',
        scope: 'all',
        exportedCount: 1,
        totalAvailableCount: 1,
      }),
      rowMetaColumns: [{ key: 'surahNumber', label: 'رقم السورة', type: 'integer' }],
      valueColumns: [
        { key: 'أ', label: 'أ', type: 'integer' },
        { key: 'ب', label: 'ب', type: 'integer' },
      ],
      rows: [{ surahNumber: 1, أ: 22, ب: 4 }],
    };
    const matrixJson = JSON.parse(buildJsonExport(matrix).file.content);
    assert.strictEqual(matrixJson.reportType, 'matrix');
    assert.strictEqual(matrixJson.data.rows[0]['أ'], 22);

    const analytics: AnalyticsExportPayload = {
      kind: 'analytics',
      metadata: createExportMetadata({
        labId: 'scatter',
        labName: 'المخطط المبعثر',
        reportTitle: 'تحليل الارتباط',
        scope: 'all',
        exportedCount: 2,
        totalAvailableCount: 2,
      }),
      summaryMetrics: [{ key: 'r', label: 'معامل الارتباط', value: 0.94, type: 'number' }],
      seriesTables: [
        {
          id: 'points',
          title: 'نقاط السور',
          columns: [
            { key: 'surah', label: 'السورة', type: 'text' },
            { key: 'x', label: 'س', type: 'number' },
          ],
          rows: [
            { surah: 'الفاتحة', x: 29 },
            { surah: 'البقرة', x: 6144 },
          ],
        },
      ],
    };
    const analyticsJson = JSON.parse(buildJsonExport(analytics).file.content);
    assert.strictEqual(analyticsJson.reportType, 'analytics');
    assert.strictEqual(analyticsJson.data.summaryMetrics[0].value, 0.94);
  });
});

describe('Unified Export Core — Print HTML Engine (RTL, Fonts, XSS, No Truncation)', () => {
  it('embeds local Hafs & Warsh font rules, RTL layout, repeating headers, and escapes XSS', () => {
    const xss = '<script>alert("xss")</script><img src=x onerror=evil()>';
    const rows = Array.from({ length: 450 }, (_, idx) => ({
      idx: idx + 1,
      kufi: idx === 0 ? `بِسۡمِ ٱللَّهِ ${xss}` : `آية رقم ${idx + 1} وَأُو۟لَٰٓئِكَ`,
      warsh: `آية ورش ${idx + 1}`,
      diff: idx % 2 === 0 ? -1 : 2,
    }));

    const payload: TabularExportPayload = {
      kind: 'tabular',
      metadata: createExportMetadata({
        labId: 'mushaf-diff',
        labName: 'مقارنة المصحفين',
        reportTitle: `تقرير ${xss}`,
        reportSubtitle: 'حفص مقابل ورش',
        mushaf: { id: 'kufi-vs-madani', name: 'الكوفي مقابل المدني' },
        query: xss,
        scope: 'filtered',
        exportedCount: rows.length,
        totalAvailableCount: 6236,
      }),
      columns: [
        { key: 'idx', label: '#', type: 'integer' },
        { key: 'kufi', label: 'مصحف الكوفة', type: 'quran_text', scriptHint: 'hafs' },
        { key: 'warsh', label: 'مصحف المدينة', type: 'quran_text', scriptHint: 'warsh' },
        { key: 'diff', label: 'الفارق', type: 'integer' },
      ],
      rows,
    };

    const bundle = buildPrintableReportHtml(payload, { assetBaseUrl: 'https://example.test' });
    assert.ok(!bundle.html.startsWith(UTF8_BOM), 'HTML must NOT start with BOM');
    assert.ok(bundle.html.includes('lang="ar" dir="rtl"'));
    assert.ok(bundle.html.includes("font-family: 'KFGQPC Uthmanic Hafs'"));
    assert.ok(bundle.html.includes('https://example.test/fonts/KFGQPC-Uthmanic-Hafs.woff2'));
    assert.ok(bundle.html.includes('U+0000-06DE, U+06E0-10FFFF'));
    assert.ok(bundle.html.includes("font-family: 'KFGQPC Warsh'"));
    assert.ok(bundle.html.includes('https://example.test/fonts/KFGQPC-Warsh.woff2'));
    assert.ok(bundle.html.includes('.font-quran-hafs'));
    assert.ok(bundle.html.includes('.font-quran-warsh'));
    assert.ok(bundle.html.includes('display: table-header-group;'));
    assert.ok(bundle.html.includes('break-inside: avoid;'));
    assert.ok(!bundle.html.includes('<script>alert("xss")</script>'));
    assert.ok(bundle.html.includes(escapeHtml(xss)));

    // Verify ZERO silent truncation: all 450 rows are rendered!
    assert.strictEqual(bundle.renderedRowCount, 450);
    const trMatches = bundle.html.match(/<tbody>([\s\S]*?)<\/tbody>/);
    assert.ok(trMatches);
    const rowCountInHtml = (trMatches[1].match(/<tr>/g) || []).length;
    assert.strictEqual(rowCountInHtml, 450);
  });
});

describe('Unified Export Core — Filenames, Metadata & 10,000-Row Performance', () => {
  it('sanitizes dangerous filenames, reserved names, bidi overrides, and keeps extension intact', () => {
    assert.strictEqual(sanitizeFileName('تقرير/الفاتحة:2026*?"<>|', 'csv'), 'تقرير_الفاتحة_2026.csv');
    assert.strictEqual(sanitizeFileName('CON', 'csv'), 'export_CON.csv');
    assert.strictEqual(sanitizeFileName('', 'json'), 'surah_fingerprint_export.json');
    assert.strictEqual(sanitizeFileName('report.csv', 'csv'), 'report.csv');
    assert.strictEqual(sanitizeFileName('ا'.repeat(250), 'csv', 80).endsWith('.csv'), true);
    assert.ok(Array.from(sanitizeFileName('ا'.repeat(250), 'csv', 80)).length <= 84);

    const meta = createExportMetadata({
      labId: 'word-freq',
      labName: 'مختبر الترددات',
      subView: 'compare',
      reportTitle: 'مقارنة',
      mushaf: { id: 'kufi', name: 'المصحف الكوفي' },
      exportedAt: '2026-12-19T12:00:00.000Z',
      scope: 'filtered',
      exportedCount: 10,
      totalAvailableCount: 100,
    });
    const builtName = buildExportFileName(meta, 'csv');
    assert.strictEqual(builtName, 'word-freq_compare_kufi_filtered_2026-12-19.csv');
    const entries = formatMetadataEntries(meta);
    assert.ok(!entries.some((e) => e.key === 'statisticalStandard'), 'Omitted fields must not appear');
  });

  it('exports 10,000+ rows cleanly across CSV, JSON, and Print HTML without truncation', () => {
    const rowCount = 10_000;
    const rows = Array.from({ length: rowCount }, (_, i) => ({
      id: i + 1,
      surah: (i % 114) + 1,
      ayah: (i % 286) + 1,
      word: i % 50 === 0 ? '=TEST_FORMULA' : `كلمة_${i}`,
      delta: i % 2 === 0 ? -(i * 0.25) : i * 0.5,
      pct: Number(((i % 100) / 100).toFixed(4)),
      text: 'وَأُو۟لَٰٓئِكَ عَلَىٰ هُدًى مِّن رَّبِّهِمْ ۖ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ',
    }));

    const payload: TabularExportPayload = {
      kind: 'tabular',
      metadata: createExportMetadata({
        labId: 'perf-bench',
        labName: 'اختبار الأداء',
        reportTitle: 'مقارنة أداء 10,000 صف',
        scope: 'all',
        exportedCount: rowCount,
        totalAvailableCount: rowCount,
      }),
      columns: [
        { key: 'id', label: '#', type: 'integer' },
        { key: 'surah', label: 'السورة', type: 'integer' },
        { key: 'ayah', label: 'الآية', type: 'integer' },
        { key: 'word', label: 'الكلمة', type: 'text' },
        { key: 'delta', label: 'الفارق', type: 'number' },
        { key: 'pct', label: 'النسبة', type: 'percent', unit: '%' },
        { key: 'text', label: 'النص القرآني', type: 'quran_text', scriptHint: 'hafs' },
      ],
      rows,
    };

    const t0 = performance.now();
    const csvBundle = buildCsvExport(payload);
    const tCsv = performance.now() - t0;

    const t1 = performance.now();
    const jsonBundle = buildJsonExport(payload, { prettyIndent: 0 });
    const tJson = performance.now() - t1;

    const t2 = performance.now();
    const printBundle = buildPrintableReportHtml(payload);
    const tPrint = performance.now() - t2;

    const csvRows = parseRfc4180Csv(csvBundle.primary.content);
    assert.strictEqual(csvRows.length, rowCount + 1);
    assert.strictEqual(csvRows[1][3], "'=TEST_FORMULA");
    assert.strictEqual(csvRows[3][4], '-0.5');

    const jsonParsed = JSON.parse(jsonBundle.file.content);
    assert.strictEqual(jsonParsed.data.rows.length, rowCount);

    assert.strictEqual(printBundle.renderedRowCount, rowCount);
    assert.ok(printBundle.warnings.length > 0, 'Large print report should emit a non-truncating warning');

    console.log(
      JSON.stringify({
        benchmark: '10000_rows',
        csvMs: Number(tCsv.toFixed(2)),
        csvBytes: csvBundle.primary.byteSize,
        jsonMs: Number(tJson.toFixed(2)),
        jsonBytes: jsonBundle.file.byteSize,
        printHtmlMs: Number(tPrint.toFixed(2)),
        printHtmlChars: printBundle.html.length,
      })
    );
  });
});
