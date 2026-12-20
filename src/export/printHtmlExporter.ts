/**
 * printHtmlExporter.ts
 * Isolated Arabic RTL HTML print-to-PDF engine.
 * - Uses an off-screen rendered iframe (never window.open, never alert, never display:none).
 * - Embeds local KFGQPC Hafs & Warsh WOFF2 font rules and waits for document.fonts.ready.
 * - Escapes every dynamic string to prevent HTML injection or breakage.
 * - Repeats table headers across pages and avoids splitting single rows mid-page.
 * - Never silently truncates rows.
 */

import type {
  ExportCellValue,
  ExportColumn,
  ExportPayload,
  ExportResult,
  ExportSectionTable,
  PrintHtmlBundle,
  PrintHtmlOptions,
} from './exportTypes';
import { extractTablesFromPayload } from './csvExporter';
import { formatMetadataEntries } from './exportMetadata';
import { escapeHtml, normalizeNumericValue } from './sanitize';

const DEFAULT_LARGE_TABLE_WARNING = 1500;
const DEFAULT_FONT_LOAD_TIMEOUT_MS = 4000;

function formatCellForPrint(value: ExportCellValue, column: ExportColumn): string {
  if (value === null || value === undefined || value === '') return '—';

  if (typeof value === 'boolean') {
    return value ? 'نعم' : 'لا';
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '—' : escapeHtml(value.toLocaleDateString('ar-EG'));
  }

  if (typeof value === 'number') {
    const normalized = normalizeNumericValue(value);
    if (normalized === null) return '—';
    if (column.type === 'integer') {
      return Math.round(normalized).toLocaleString('en-US');
    }
    if (column.type === 'percent') {
      const precision = column.precision ?? 2;
      const displayPct = column.percentScale === '0-100' ? normalized : normalized * 100;
      return `${Number(displayPct.toFixed(precision)).toLocaleString('en-US')}%`;
    }
    const precision = column.precision;
    const formatted =
      typeof precision === 'number'
        ? Number(normalized.toFixed(precision)).toLocaleString('en-US')
        : normalized.toLocaleString('en-US');
    return column.unit && !column.label.includes(column.unit) ? `${formatted} ${escapeHtml(column.unit)}` : formatted;
  }

  return escapeHtml(value);
}

function getColumnCellClass(column: ExportColumn): string {
  const classes: string[] = [];
  if (column.type === 'quran_text') {
    if (column.scriptHint === 'warsh') {
      classes.push('font-quran-warsh');
    } else if (column.scriptHint === 'hafs') {
      classes.push('font-quran-hafs');
    } else {
      classes.push('font-quran');
    }
  } else if (column.type === 'number' || column.type === 'integer' || column.type === 'percent') {
    classes.push('num-cell');
  }

  if (column.align === 'center') classes.push('align-center');
  else if (column.align === 'end') classes.push('align-end');
  else if (column.align === 'start') classes.push('align-start');

  return classes.join(' ');
}

function resolveFontUrl(path: string, assetBaseUrl?: string): string {
  if (!assetBaseUrl) return path;
  const trimmedBase = assetBaseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${trimmedBase}${normalizedPath}`;
}

const WIDE_TABLE_BAND_THRESHOLD = 17;
const MAX_DATA_COLS_PER_BAND = 10;

interface TableColumnBand {
  columns: ExportColumn[];
  bandIndex: number;
  bandTotal: number;
  dataColStart: number;
  dataColEnd: number;
  totalDataCols: number;
}

function splitColumnsIntoReadableBands(columns: ExportColumn[]): TableColumnBand[] {
  if (columns.length < WIDE_TABLE_BAND_THRESHOLD) {
    return [
      {
        columns,
        bandIndex: 0,
        bandTotal: 1,
        dataColStart: 1,
        dataColEnd: columns.length,
        totalDataCols: columns.length,
      },
    ];
  }

  // Repeat leading identifying columns (e.g., surah number + surah name) on every band
  const canRepeatTwo =
    columns.length >= 4 &&
    (columns[0].type === 'integer' || columns[0].type === 'text') &&
    (columns[1].type === 'integer' || columns[1].type === 'text');
  const idColCount = canRepeatTwo ? 2 : 1;

  const idColumns = columns.slice(0, idColCount);
  const dataColumns = columns.slice(idColCount);

  const bandCount = Math.max(1, Math.ceil(dataColumns.length / MAX_DATA_COLS_PER_BAND));
  const balancedBandSize = Math.ceil(dataColumns.length / bandCount);

  const bands: TableColumnBand[] = [];
  for (let i = 0; i < dataColumns.length; i += balancedBandSize) {
    const slice = dataColumns.slice(i, i + balancedBandSize);
    bands.push({
      columns: [...idColumns, ...slice],
      bandIndex: bands.length,
      bandTotal: bandCount,
      dataColStart: i + 1,
      dataColEnd: i + slice.length,
      totalDataCols: dataColumns.length,
    });
  }

  return bands.map((band) => ({ ...band, bandTotal: bands.length }));
}

function buildSectionTableHtml(table: ExportSectionTable, tableIndex: number): string {
  // Hide programmatic identifier keys (e.g. totalVerses, avgHaPct) in print ONLY.
  // CSV and JSON keep `key` intact for programmatic consumption.
  const visibleColumns =
    table.id === 'summary_metrics'
      ? table.columns.filter((col) => col.key !== 'key')
      : table.columns;

  const descHtml = table.description
    ? `<p class="section-desc">${escapeHtml(table.description)}</p>`
    : '';

  const countNote =
    typeof table.totalAvailableRows === 'number' && table.totalAvailableRows !== table.rows.length
      ? `${table.rows.length.toLocaleString('en-US')} من ${table.totalAvailableRows.toLocaleString('en-US')}`
      : `${table.rows.length.toLocaleString('en-US')}`;

  // For ultra-wide giant matrices (e.g. 114×114), render a readable summary box in print
  // instead of an unreadable multi-thousand-cell grid. Full data stays intact in CSV/XLSX/JSON.
  if (table.printMode === 'summary-only') {
    const noticeText =
      table.printSummaryNotice ||
      `يحتوي هذا الجدول على ${table.rows.length.toLocaleString('en-US')} صف × ${visibleColumns.length.toLocaleString('en-US')} عمود (${(table.rows.length * visibleColumns.length).toLocaleString('en-US')} خلية)، ولذلك عُرض كملخص مقروء عند الطباعة حفاظًا على وضوح التقرير. للحصول على البيانات الكاملة دون أي اختصار، استخدم التصدير بصيغة CSV أو XLSX أو JSON.`;
    return `
    <section class="report-section" data-table-index="${tableIndex}" data-table-id="${escapeHtml(table.id)}" data-print-mode="summary-only">
      <div class="section-heading">
        <h2>${escapeHtml(table.title)}</h2>
        <div class="section-meta-right">
          <span class="section-bands-note">ملخص للطباعة فقط — البيانات الكاملة في CSV / XLSX / JSON</span>
          <span class="section-count">الأبعاد: ${table.rows.length.toLocaleString('en-US')} × ${visibleColumns.length.toLocaleString('en-US')}</span>
        </div>
      </div>
      ${descHtml}
      <div class="print-summary-notice" role="note">
        <strong>تنبيه الطباعة:</strong> ${escapeHtml(noticeText)}
      </div>
    </section>
  `;
  }

  const bands = splitColumnsIntoReadableBands(visibleColumns);
  const keepBandTogether = table.rows.length > 0 && table.rows.length <= 25;

  const bandsHtml = bands
    .map((band) => {
      const headerCells = band.columns
        .map((col) => {
          const unitSuffix =
            col.unit && col.unit.trim().length > 0 && !col.label.includes(col.unit)
              ? ` <span class="col-unit">(${escapeHtml(col.unit)})</span>`
              : '';
          return `<th scope="col">${escapeHtml(col.label)}${unitSuffix}</th>`;
        })
        .join('');

      const bodyRows =
        table.rows.length > 0
          ? table.rows
              .map((row) => {
                const cells = band.columns
                  .map((col) => {
                    const cls = getColumnCellClass(col);
                    const clsAttr = cls ? ` class="${cls}"` : '';
                    return `<td${clsAttr}>${formatCellForPrint(row[col.key], col)}</td>`;
                  })
                  .join('');
                return `<tr>${cells}</tr>`;
              })
              .join('')
          : `<tr><td colspan="${Math.max(1, band.columns.length)}" class="empty-cell">لا توجد سجلات مطابقة لهذا القسم.</td></tr>`;

      const densityClass =
        band.columns.length >= 14 ? 'data-table medium-wide' : 'data-table';

      const bandHeadingHtml =
        band.bandTotal > 1
          ? `<div class="band-heading">الجزء ${band.bandIndex + 1} من ${band.bandTotal} — الأعمدة التفصيلية ${band.dataColStart} إلى ${band.dataColEnd} من ${band.totalDataCols}</div>`
          : '';

      const bandClasses = [
        'table-band',
        band.bandIndex > 0 ? 'table-band-continued' : '',
        keepBandTogether ? 'band-keep-together' : '',
      ]
        .filter(Boolean)
        .join(' ');

      return `
        <div class="${bandClasses}" data-band-index="${band.bandIndex}" data-band-total="${band.bandTotal}">
          ${bandHeadingHtml}
          <table class="${densityClass}">
            <thead>
              <tr>${headerCells}</tr>
            </thead>
            <tbody>
              ${bodyRows}
            </tbody>
          </table>
        </div>
      `;
    })
    .join('\n');

  const bandsNote =
    bands.length > 1
      ? `<span class="section-bands-note">مقسّم إلى ${bands.length} أجزاء لسهولة القراءة والطباعة الكاملة</span>`
      : '';

  return `
    <section class="report-section" data-table-index="${tableIndex}" data-table-id="${escapeHtml(table.id)}" data-band-count="${bands.length}">
      <div class="section-heading">
        <h2>${escapeHtml(table.title)}</h2>
        <div class="section-meta-right">
          ${bandsNote}
          <span class="section-count">عدد الصفوف: ${countNote}</span>
        </div>
      </div>
      ${descHtml}
      ${bandsHtml}
    </section>
  `;
}

function buildExtraContextHtml(payload: ExportPayload): string {
  const blocks: string[] = [];

  if (payload.kind === 'comparison') {
    const PARTY_COUNT_LABELS_AR: Record<string, string> = {
      uniquePositions: 'المواضع الفريدة',
      totalMatches: 'إجمالي التطابقات',
      overlappingPositions: 'المواضع المتداخلة',
      ayahCount: 'الآيات',
      surahCount: 'السور',
      meccanCount: 'مكي',
      medinanCount: 'مدني',
      ayahs: 'الآيات',
      words: 'الكلمات',
      chars: 'الحروف',
    };
    const partyChips = payload.parties
      .map((p) => {
        const countSummary = Object.entries(p.counts)
          .map(([k, v]) => `${escapeHtml(PARTY_COUNT_LABELS_AR[k] ?? k)}: ${escapeHtml(normalizeNumericValue(v) ?? '—')}`)
          .join(' • ');
        return `<div class="summary-card"><div class="card-label">${escapeHtml(p.label)}</div><div class="card-detail">${countSummary || '—'}</div></div>`;
      })
      .join('');

    blocks.push(`
      <section class="report-section">
        <div class="section-heading">
          <h2>أطراف المقارنة ومعيارها</h2>
        </div>
        <p class="section-desc"><strong>معيار المقارنة:</strong> ${escapeHtml(payload.comparisonCriterion)}</p>
        <div class="cards-grid">${partyChips}</div>
      </section>
    `);
  }

  if (payload.kind === 'analytics') {
    if (payload.summaryMetrics.length > 0) {
      const metricCards = payload.summaryMetrics
        .map((m) => {
          const val = formatCellForPrint(m.value, { key: m.key, label: m.label, type: m.type, unit: m.unit });
          return `
            <div class="summary-card">
              <div class="card-label">${escapeHtml(m.label)}</div>
              <div class="card-value">${val}</div>
              ${m.description ? `<div class="card-detail">${escapeHtml(m.description)}</div>` : ''}
            </div>
          `;
        })
        .join('');
      blocks.push(`
        <section class="report-section">
          <div class="section-heading"><h2>المؤشرات الإحصائية الملخصة</h2></div>
          <div class="cards-grid">${metricCards}</div>
        </section>
      `);
    }

    if (payload.equations && payload.equations.length > 0) {
      const eqRows = payload.equations
        .map(
          (eq) =>
            `<li><strong>${escapeHtml(eq.label)}:</strong> <span class="mono-inline" dir="ltr">${escapeHtml(eq.expression)}</span>${eq.description ? ` — ${escapeHtml(eq.description)}` : ''}</li>`
        )
        .join('');
      blocks.push(`
        <section class="report-section meta-box">
          <h3>المعادلات والتعريفات المعتمدة</h3>
          <ul class="notes-list">${eqRows}</ul>
        </section>
      `);
    }
  }

  return blocks.join('\n');
}

/**
 * Pure, DOM-free generator for standalone Arabic RTL print-to-PDF HTML.
 * Embeds local KFGQPC Hafs & Warsh WOFF2 fonts and escapes all dynamic values.
 */
export function buildPrintableReportHtml(
  payload: ExportPayload,
  options?: PrintHtmlOptions
): PrintHtmlBundle {
  const tables = extractTablesFromPayload(payload);
  const summaryOnlyTables = tables.filter((t) => t.printMode === 'summary-only');
  const hasSummaryOnlyTables = summaryOnlyTables.length > 0;
  const renderedRowCount = tables.reduce(
    (acc, t) => acc + (t.printMode === 'summary-only' ? 0 : t.rows.length),
    0
  );
  const omittedRowCount = summaryOnlyTables.reduce((acc, t) => acc + t.rows.length, 0);
  const maxCols = tables.reduce((max, t) => Math.max(max, t.columns.length), 0);

  const requestedOrientation = options?.orientation ?? 'auto';
  const orientation: 'portrait' | 'landscape' =
    requestedOrientation === 'auto' ? (maxCols > 7 ? 'landscape' : 'portrait') : requestedOrientation;

  const warnings: string[] = [];
  if (hasSummaryOnlyTables) {
    warnings.push(
      `تم عرض ${summaryOnlyTables.length.toLocaleString('en-US')} جدول (${omittedRowCount.toLocaleString('en-US')} صف) كملخص للطباعة فقط (summary-only) للحفاظ على وضوح التقرير. الصفوف المطبوعة فعليًا: ${renderedRowCount.toLocaleString('en-US')}. للحصول على كامل البيانات دون اختصار استخدم CSV أو XLSX أو JSON.`
    );
  }
  const warningThreshold = options?.largeTableWarningThreshold ?? DEFAULT_LARGE_TABLE_WARNING;
  if (renderedRowCount > warningThreshold) {
    warnings.push(
      `يتضمن التقرير ${renderedRowCount.toLocaleString('en-US')} صفًا بدون أي اقتطاع. قد يستغرق تجهيز معاينة الطباعة/PDF وقتًا أطول في المتصفح.`
    );
  }

  const hafsFontUrl = escapeHtml(resolveFontUrl('/fonts/KFGQPC-Uthmanic-Hafs.woff2', options?.assetBaseUrl));
  const warshFontUrl = escapeHtml(resolveFontUrl('/fonts/KFGQPC-Warsh.woff2', options?.assetBaseUrl));

  const metadataEntries = formatMetadataEntries(payload.metadata);
  const metadataHtml = metadataEntries
    .map(
      (entry) =>
        `<div class="meta-item"><span class="meta-label">${escapeHtml(entry.label)}:</span> <span class="meta-value">${escapeHtml(entry.value)}</span></div>`
    )
    .join('');

  const notesHtml =
    payload.metadata.notes && payload.metadata.notes.length > 0
      ? `
        <div class="meta-box notes-box">
          <h3>ملاحظات منهجية</h3>
          <ul class="notes-list">
            ${payload.metadata.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}
          </ul>
        </div>
      `
      : '';

  const tablesHtml = tables.map((t, idx) => buildSectionTableHtml(t, idx)).join('\n');
  const extraContextHtml = buildExtraContextHtml(payload);

  const subtitleHtml = payload.metadata.reportSubtitle
    ? `<p class="report-subtitle">${escapeHtml(payload.metadata.reportSubtitle)}</p>`
    : '';

  const footerText =
    options?.footerNote ??
    (hasSummaryOnlyTables
      ? 'أُنشئ هذا التقرير عبر منصة بصمة السور (للطباعة أو الحفظ بصيغة PDF عبر المتصفح) — عُرضت بعض الجداول الكبيرة كملخص للطباعة فقط؛ البيانات الكاملة متاحة في CSV / XLSX / JSON.'
      : 'أُنشئ هذا التقرير عبر منصة بصمة السور (للطباعة أو الحفظ بصيغة PDF عبر المتصفح) — دون اقتطاع للنتائج المصدّرة.');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(payload.metadata.reportTitle)}</title>
  <style>
    @font-face {
      font-family: 'KFGQPC Uthmanic Hafs';
      src: url('${hafsFontUrl}') format('woff2');
      font-weight: 400;
      font-style: normal;
      font-display: block;
      unicode-range: U+0000-06DE, U+06E0-10FFFF;
    }
    @font-face {
      font-family: 'KFGQPC Warsh';
      src: url('${warshFontUrl}') format('woff2');
      font-weight: 400;
      font-style: normal;
      font-display: block;
    }

    @page {
      size: A4 ${orientation};
      margin: 12mm;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      padding: 0;
      direction: rtl;
      background: #FFFFFF;
      color: #121C1B;
      font-family: 'IBM Plex Sans Arabic', 'Noto Sans Arabic', system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif;
      font-size: 11px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .report-header {
      border-bottom: 2px solid #1A5C5C;
      padding-bottom: 10px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }

    .report-brand {
      font-size: 10px;
      font-weight: 700;
      color: #8C6B37;
      margin-bottom: 3px;
    }

    .report-header h1 {
      margin: 0;
      font-size: 18px;
      color: #1A5C5C;
      line-height: 1.3;
    }

    .report-subtitle {
      margin: 4px 0 0;
      font-size: 11.5px;
      color: #53605E;
    }

    .report-scope-badge {
      border: 1px solid #C7CEC9;
      background: #F8F6EF;
      color: #1A5C5C;
      border-radius: 4px;
      padding: 4px 8px;
      font-size: 10px;
      font-weight: 700;
      white-space: nowrap;
    }

    .meta-box {
      border: 1px solid #DED8C9;
      background: #FBF9F2;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4px 16px;
      font-size: 10.2px;
    }

    .meta-item {
      min-width: 0;
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    .meta-label {
      font-weight: 700;
      color: #1A5C5C;
    }

    .meta-value {
      color: #121C1B;
      overflow-wrap: anywhere;
    }

    .report-section {
      margin-bottom: 18px;
    }

    .section-heading {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      border-bottom: 1px solid #DED8C9;
      padding-bottom: 4px;
      margin-bottom: 6px;
      break-after: avoid;
      page-break-after: avoid;
    }

    h2 {
      margin: 0;
      font-size: 13.5px;
      color: #1A5C5C;
      break-after: avoid;
      page-break-after: avoid;
    }

    h3 {
      margin: 0 0 6px;
      font-size: 11.5px;
      color: #1A5C5C;
      break-after: avoid;
      page-break-after: avoid;
    }

    .section-meta-right {
      display: flex;
      align-items: baseline;
      gap: 10px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    .section-bands-note {
      font-size: 9.2px;
      color: #8C6B37;
      font-weight: 600;
      white-space: nowrap;
    }

    .section-count {
      font-size: 10px;
      color: #53605E;
      white-space: nowrap;
    }

    .table-band {
      margin-bottom: 10px;
    }

    .table-band-continued {
      margin-top: 12px;
    }

    .band-keep-together {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .band-heading {
      font-size: 9.5px;
      font-weight: 700;
      color: #1A5C5C;
      background: #F4EFE3;
      border: 1px solid #DED8C9;
      border-bottom: 0;
      padding: 4px 8px;
      break-after: avoid;
      page-break-after: avoid;
    }

    .section-desc {
      margin: 0 0 8px;
      font-size: 10.5px;
      color: #53605E;
      break-after: avoid;
      page-break-after: avoid;
    }

    .print-summary-notice {
      border: 1px solid #C9B387;
      background: #FBF7EC;
      color: #3D3321;
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 10.2px;
      line-height: 1.65;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }

    .summary-card {
      border: 1px solid #DED8C9;
      background: #FBF9F2;
      border-radius: 5px;
      padding: 7px 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .card-label {
      font-size: 9.8px;
      color: #53605E;
      font-weight: 700;
    }

    .card-value {
      font-size: 13px;
      font-weight: 700;
      color: #1A5C5C;
      font-family: 'IBM Plex Mono', ui-monospace, monospace;
      margin-top: 2px;
    }

    .card-detail {
      font-size: 9.5px;
      color: #53605E;
      margin-top: 2px;
    }

    table.data-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: auto;
      font-size: 10px;
    }

    table.data-table thead {
      display: table-header-group;
    }

    table.data-table tfoot {
      display: table-footer-group;
    }

    table.data-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    table.data-table th,
    table.data-table td {
      border: 1px solid #C7CEC9;
      padding: 4px 6px;
      text-align: right;
      vertical-align: top;
      overflow-wrap: break-word;
      word-break: normal;
    }

    table.data-table th {
      background: #F1ECE0;
      color: #121C1B;
      font-weight: 700;
      font-size: 9.2px;
      line-height: 1.4;
      word-break: normal;
      overflow-wrap: normal;
      min-width: 46px;
    }

    table.data-table tbody tr:nth-child(even) {
      background: #FAF8F2;
    }

    table.data-table.medium-wide {
      font-size: 8.8px;
    }

    table.data-table.medium-wide th,
    table.data-table.medium-wide td {
      padding: 3px 4px;
    }

    table.data-table.medium-wide th {
      min-width: 0;
      font-size: 8.4px;
      line-height: 1.35;
    }

    table.data-table.medium-wide .num-cell {
      font-size: 8.4px;
    }

    .col-unit {
      font-weight: 400;
      color: #53605E;
      font-size: 9px;
    }

    .num-cell {
      font-family: 'IBM Plex Mono', ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      direction: ltr;
      text-align: center;
      white-space: nowrap;
    }

    .align-center { text-align: center !important; }
    .align-end { text-align: left !important; }
    .align-start { text-align: right !important; }

    .font-quran {
      font-family: 'KFGQPC Uthmanic Hafs', 'KFGQPC Warsh', 'Amiri Quran', 'Scheherazade New', serif;
      font-size: 13.5px;
      line-height: 1.9;
    }

    .font-quran-hafs {
      font-family: 'KFGQPC Uthmanic Hafs', 'Amiri Quran', 'Scheherazade New', serif;
      font-size: 13.5px;
      line-height: 1.9;
    }

    .font-quran-warsh {
      font-family: 'KFGQPC Warsh', 'Amiri Quran', 'Scheherazade New', serif;
      font-size: 13.5px;
      line-height: 1.9;
    }

    .mono-inline {
      font-family: 'IBM Plex Mono', ui-monospace, monospace;
      font-size: 10px;
      color: #1A5C5C;
    }

    .notes-list {
      margin: 0;
      padding-right: 18px;
      font-size: 10px;
      color: #364543;
    }

    .empty-cell {
      text-align: center;
      color: #6F7F7B;
      padding: 12px;
    }

    .report-footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #DED8C9;
      font-size: 9.2px;
      color: #6F7F7B;
      text-align: center;
    }
  </style>
</head>
<body>
  <header class="report-header">
    <div>
      <div class="report-brand">بصمة السور — Surah Fingerprint Lab</div>
      <h1>${escapeHtml(payload.metadata.reportTitle)}</h1>
      ${subtitleHtml}
    </div>
    <div class="report-scope-badge">
      ${
        hasSummaryOnlyTables
          ? `${escapeHtml(renderedRowCount.toLocaleString('en-US'))} صف مطبوع / ${escapeHtml(omittedRowCount.toLocaleString('en-US'))} ملخّص`
          : `${escapeHtml(payload.metadata.exportedCount.toLocaleString('en-US'))} / ${escapeHtml(payload.metadata.totalAvailableCount.toLocaleString('en-US'))}`
      }
    </div>
  </header>

  <section class="meta-box" aria-label="بيانات التقرير">
    <div class="meta-grid">
      ${metadataHtml}
    </div>
  </section>

  ${notesHtml}
  ${extraContextHtml}

  <main>
    ${tablesHtml}
  </main>

  <footer class="report-footer">
    ${escapeHtml(footerText)}
  </footer>
</body>
</html>`;

  return {
    format: 'print-pdf',
    html,
    title: payload.metadata.reportTitle,
    renderedRowCount,
    tableCount: tables.length,
    warnings,
  };
}

/**
 * Waits for fonts inside the isolated iframe to finish loading (with timeout safeguard).
 */
async function waitForIframeFonts(iframeDoc: Document, timeoutMs: number): Promise<void> {
  const fonts = (iframeDoc as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts || typeof fonts.ready?.then !== 'function') {
    return;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      fonts.ready,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function waitNextFrames(win: Window): Promise<void> {
  return new Promise<void>((resolve) => {
    if (typeof win.requestAnimationFrame === 'function') {
      win.requestAnimationFrame(() => win.requestAnimationFrame(() => resolve()));
    } else {
      setTimeout(resolve, 50);
    }
  });
}

/**
 * Renders the isolated HTML report inside an off-screen (non-zero, non-display:none) iframe
 * and triggers the browser's Print / Save as PDF dialog without window.open or alert.
 */
export async function printExportReport(
  payload: ExportPayload,
  options?: PrintHtmlOptions
): Promise<ExportResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      ok: false,
      format: 'print-pdf',
      error: 'الطباعة متاحة داخل بيئة المتصفح فقط.',
    };
  }

  const assetBaseUrl = options?.assetBaseUrl ?? window.location.origin;
  const bundle = buildPrintableReportHtml(payload, { ...options, assetBaseUrl });

  return new Promise<ExportResult>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', bundle.title);
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('sandbox', 'allow-same-origin allow-modals');
    // Keep non-zero rendered dimensions off-screen so browsers never print a blank page
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = '210mm';
    iframe.style.height = '297mm';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const loadTimeout = setTimeout(() => {
      cleanup();
      resolve({
        ok: false,
        format: 'print-pdf',
        error: 'انتهت مهلة تجهيز إطار الطباعة قبل اكتمال التحميل.',
      });
    }, 15000);

    iframe.onload = async () => {
      clearTimeout(loadTimeout);
      try {
        const win = iframe.contentWindow;
        const doc = iframe.contentDocument;
        if (!win || !doc) {
          cleanup();
          resolve({
            ok: false,
            format: 'print-pdf',
            error: 'تعذّر الوصول إلى إطار الطباعة المعزول.',
          });
          return;
        }

        await waitForIframeFonts(doc, DEFAULT_FONT_LOAD_TIMEOUT_MS);
        await waitNextFrames(win);

        const handleAfterPrint = () => {
          win.removeEventListener('afterprint', handleAfterPrint);
          setTimeout(cleanup, 100);
        };
        win.addEventListener('afterprint', handleAfterPrint);
        // Safety cleanup in case afterprint does not fire in embedded iframes
        setTimeout(cleanup, 60000);

        win.focus();
        win.print();

        resolve({
          ok: true,
          format: 'print-pdf',
          exportedCount: bundle.renderedRowCount,
          warnings: bundle.warnings,
        });
      } catch (err) {
        cleanup();
        resolve({
          ok: false,
          format: 'print-pdf',
          error: err instanceof Error ? err.message : 'تعذّر فتح نافذة الطباعة / حفظ PDF.',
        });
      }
    };

    iframe.srcdoc = bundle.html;
    document.body.appendChild(iframe);
  });
}
