/**
 * xlsxExporter.ts
 * Real browser-compatible Excel (.xlsx) workbook generator powered by dynamically imported ExcelJS.
 * - Zero Node.js APIs (uses writeBuffer() -> Uint8Array for Blob downloads).
 * - Dynamically imports `exceljs` ONLY when XLSX export is invoked (keeps initial bundle lean).
 * - Supports all 5 ExportPayload contracts without flattening distinct schemas.
 * - Enforces RTL sheets, frozen header rows, AutoFilter, true numbers/percentages/dates,
 *   verbatim Quranic text, safe formula-injection neutralization, and calm print-friendly styling.
 */

import type * as ExcelJSType from 'exceljs';
import type {
  AnalyticsExportPayload,
  ComparisonExportPayload,
  CorpusHitsExportPayload,
  ExportCellValue,
  ExportColumn,
  ExportPayload,
  ExportRow,
  ExportSectionTable,
  MatrixExportPayload,
  TabularExportPayload,
  XlsxExportBundle,
  XlsxExportOptions,
  XlsxSheetSummary,
} from './exportTypes';
import { buildExportFileName } from './exportFileName';
import { formatMetadataEntries } from './exportMetadata';
import { isFormulaInjectionRisk, normalizeNumericValue } from './sanitize';

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const EXCEL_FORBIDDEN_SHEET_CHARS_RE = /[:\\/?*\[\]]/g;
const STRICT_NUMBER_RE = /^-?\d+(?:\.\d+)?$/;
const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/;

const DEFAULT_SHEET_MAX_LEN = 31;
const WIDTH_SAMPLE_LIMIT = 200;

// Calm, print-friendly heritage palette (no heavy dark fills)
const HEADER_FILL_ARGB = 'FFF1ECE0';
const HEADER_FONT_ARGB = 'FF121C1B';
const ZEBRA_FILL_ARGB = 'FFFAF8F2';
const BORDER_ARGB = 'FFC7CEC9';
const ACCENT_TEAL_ARGB = 'FF1A5C5C';

/**
 * Dynamically imports ExcelJS only when XLSX generation is actually requested.
 */
async function loadExcelJS(): Promise<typeof ExcelJSType> {
  const mod = await import('exceljs');
  // Handle both ESM default-wrapped CJS bundles and named module shapes
  const resolved = (mod as unknown as { default?: typeof ExcelJSType }).default ?? mod;
  if (!resolved || typeof resolved.Workbook !== 'function') {
    throw new Error('تعذّر تحميل مكتبة ExcelJS لتوليد ملف XLSX.');
  }
  return resolved;
}

/**
 * Sanitizes and deduplicates Excel worksheet names within the strict 31-character limit.
 * Preserves Arabic words cleanly without splitting Unicode surrogate pairs.
 */
export function sanitizeSheetName(
  rawName: string,
  usedNames: Set<string>,
  maxLength: number = DEFAULT_SHEET_MAX_LEN
): string {
  const safeMax = Math.max(8, Math.min(DEFAULT_SHEET_MAX_LEN, maxLength));

  let base = String(rawName ?? '')
    .replace(EXCEL_FORBIDDEN_SHEET_CHARS_RE, ' ')
    .replace(/^'+|'+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!base) {
    base = 'ورقة';
  }

  const baseChars = Array.from(base);
  if (baseChars.length > safeMax) {
    base = baseChars.slice(0, safeMax).join('').trim().replace(/'+$/g, '');
  }

  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    const allowedBaseLen = Math.max(1, safeMax - suffix.length);
    const trimmed = Array.from(base).slice(0, allowedBaseLen).join('').trim();
    candidate = `${trimmed}${suffix}`;
    counter++;
  }

  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function getColumnHeaderLabel(column: ExportColumn): string {
  if (
    column.type !== 'percent' &&
    column.unit &&
    column.unit.trim().length > 0 &&
    !column.label.includes(column.unit)
  ) {
    return `${column.label} (${column.unit})`;
  }
  return column.label;
}

function buildNumberFormat(column: ExportColumn): string | undefined {
  if (column.type === 'integer') return '#,##0';
  if (column.type === 'percent') {
    const p = column.precision ?? 2;
    return p <= 0 ? '0%' : `0.${'0'.repeat(Math.min(6, p))}%`;
  }
  if (column.type === 'number') {
    if (typeof column.precision === 'number') {
      return column.precision <= 0 ? '#,##0' : `#,##0.${'0'.repeat(Math.min(6, column.precision))}`;
    }
    return '0.####';
  }
  return undefined;
}

interface ResolvedExcelCell {
  value: string | number | boolean | Date | null;
  numFmt?: string;
  isTextFormulaSafe?: boolean;
}

function parseIsoDateIfValid(str: string): { date: Date; hasTime: boolean } | null {
  const trimmed = str.trim();
  if (ISO_DATE_ONLY_RE.test(trimmed)) {
    const d = new Date(`${trimmed}T00:00:00.000Z`);
    if (!Number.isNaN(d.getTime())) return { date: d, hasTime: false };
  }
  if (ISO_DATETIME_RE.test(trimmed)) {
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) return { date: d, hasTime: true };
  }
  return null;
}

/**
 * Resolves a cell value while preserving true Excel types and neutralizing formula injection.
 * Never returns an Excel formula object (`{ formula: ... }`).
 */
function resolveCellForExcel(
  rawValue: ExportCellValue,
  column: ExportColumn,
  guardFormulaInjection: boolean
): ResolvedExcelCell {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return { value: null };
  }

  if (rawValue instanceof Date) {
    if (Number.isNaN(rawValue.getTime())) return { value: null };
    return { value: rawValue, numFmt: 'yyyy-mm-dd hh:mm' };
  }

  if (typeof rawValue === 'boolean') {
    return { value: rawValue };
  }

  if (typeof rawValue === 'number') {
    const normalized = normalizeNumericValue(rawValue);
    if (normalized === null) return { value: null };

    if (column.type === 'percent') {
      const ratio = column.percentScale === '0-100' ? normalized / 100 : normalized;
      return { value: normalizeNumericValue(ratio), numFmt: buildNumberFormat(column) };
    }
    if (column.type === 'integer') {
      return { value: normalized, numFmt: buildNumberFormat(column) };
    }
    return { value: normalized, numFmt: buildNumberFormat(column) };
  }

  const str = String(rawValue);

  if (column.type === 'date') {
    const parsed = parseIsoDateIfValid(str);
    if (parsed) {
      return {
        value: parsed.date,
        numFmt: parsed.hasTime ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd',
      };
    }
  }

  const isNumericCol =
    column.type === 'number' || column.type === 'integer' || column.type === 'percent';
  if (isNumericCol) {
    const trimmed = str.trim();
    if (STRICT_NUMBER_RE.test(trimmed)) {
      const parsed = normalizeNumericValue(Number(trimmed));
      if (parsed !== null) {
        if (column.type === 'percent') {
          const ratio = column.percentScale === '0-100' ? parsed / 100 : parsed;
          return { value: normalizeNumericValue(ratio), numFmt: buildNumberFormat(column) };
        }
        return { value: parsed, numFmt: buildNumberFormat(column) };
      }
    }
  }

  const shouldGuard = guardFormulaInjection && column.formulaGuard !== false;
  if (shouldGuard && isFormulaInjectionRisk(str)) {
    // Store safely as literal text with leading apostrophe + explicit Text format (@)
    return { value: `'${str}`, numFmt: '@', isTextFormulaSafe: true };
  }

  return { value: str };
}

function estimateColumnWidth(
  column: ExportColumn,
  rows: ExportRow[],
  headerLabel: string
): number {
  const headerLen = Array.from(headerLabel).length;
  let maxLen = headerLen;

  const limit = Math.min(rows.length, WIDTH_SAMPLE_LIMIT);
  for (let i = 0; i < limit; i++) {
    const val = rows[i][column.key];
    if (val === null || val === undefined) continue;
    const len = val instanceof Date ? 14 : Array.from(String(val)).length;
    if (len > maxLen) maxLen = len;
  }

  if (column.type === 'quran_text') {
    return Math.min(62, Math.max(28, maxLen * 0.78 + 4));
  }
  if (column.type === 'integer' || column.type === 'number' || column.type === 'percent') {
    return Math.min(24, Math.max(12, maxLen + 4));
  }
  if (column.type === 'date') {
    return Math.min(22, Math.max(14, maxLen + 3));
  }
  return Math.min(44, Math.max(13, maxLen * 1.1 + 4));
}

function getHorizontalAlignment(column: ExportColumn): 'left' | 'center' | 'right' {
  if (column.align === 'center') return 'center';
  if (column.align === 'end') return 'left';
  if (column.align === 'start') return 'right';
  if (column.type === 'quran_text' || column.type === 'text') return 'right';
  return 'center';
}

function applyThinBorder(cell: ExcelJSType.Cell): void {
  cell.border = {
    top: { style: 'thin', color: { argb: BORDER_ARGB } },
    left: { style: 'thin', color: { argb: BORDER_ARGB } },
    bottom: { style: 'thin', color: { argb: BORDER_ARGB } },
    right: { style: 'thin', color: { argb: BORDER_ARGB } },
  };
}

function addStyledTableSheet(
  workbook: ExcelJSType.Workbook,
  rawSheetName: string,
  usedNames: Set<string>,
  columns: ExportColumn[],
  rows: ExportRow[],
  options: {
    guardFormulaInjection: boolean;
    maxNameLen: number;
    enableAutoFilter?: boolean;
    summaries?: XlsxSheetSummary[];
  }
): ExcelJSType.Worksheet {
  const sheetName = sanitizeSheetName(rawSheetName, usedNames, options.maxNameLen);
  const ws = workbook.addWorksheet(sheetName, {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: columns.length > 7 ? 'landscape' : 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9, // A4
    },
  });

  // Set columns & widths (guard Row-1 headers against formula injection like CSV)
  const rawHeaderLabels = columns.map(getColumnHeaderLabel);
  const guardedHeaderFlags = rawHeaderLabels.map(
    (label) => options.guardFormulaInjection && isFormulaInjectionRisk(label)
  );
  const headerLabels = rawHeaderLabels.map((label, idx) =>
    guardedHeaderFlags[idx] ? `'${label}` : label
  );
  ws.columns = columns.map((col, idx) => ({
    header: headerLabels[idx],
    key: col.key,
    width: estimateColumnWidth(col, rows, rawHeaderLabels[idx]),
  }));

  // Style Header Row (Row 1)
  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const col = columns[colNumber - 1];
    if (guardedHeaderFlags[colNumber - 1]) {
      cell.numFmt = '@';
    }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: HEADER_FILL_ARGB },
    };
    cell.font = {
      name: 'Arial',
      size: 11,
      bold: true,
      color: { argb: HEADER_FONT_ARGB },
    };
    cell.alignment = {
      horizontal: col ? getHorizontalAlignment(col) : 'right',
      vertical: 'middle',
      wrapText: true,
      readingOrder: 'rtl',
    };
    applyThinBorder(cell);
  });

  // Populate data rows (skipping heavy per-cell border styling on huge sheets > 2,500 rows for speed/memory)
  const applyPerCellBorders = rows.length <= 2500;
  const applyZebraFill = rows.length <= 5000;

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const dataObj = rows[rIdx];
    const rowValues: Array<string | number | boolean | Date | null> = new Array(columns.length);
    const resolvedCells: ResolvedExcelCell[] = new Array(columns.length);

    for (let cIdx = 0; cIdx < columns.length; cIdx++) {
      const col = columns[cIdx];
      const resolved = resolveCellForExcel(dataObj[col.key], col, options.guardFormulaInjection);
      resolvedCells[cIdx] = resolved;
      rowValues[cIdx] = resolved.value;
    }

    const excelRow = ws.addRow(rowValues);
    const isEven = rIdx % 2 === 1;

    for (let cIdx = 0; cIdx < columns.length; cIdx++) {
      const col = columns[cIdx];
      const resolved = resolvedCells[cIdx];
      const cell = excelRow.getCell(cIdx + 1);

      if (resolved.numFmt) {
        cell.numFmt = resolved.numFmt;
      }

      const alignH = getHorizontalAlignment(col);
      cell.alignment = {
        horizontal: alignH,
        vertical: 'middle',
        wrapText: col.type === 'quran_text' || col.type === 'text',
        readingOrder: col.type === 'quran_text' || col.type === 'text' ? 'rtl' : 'ltr',
      };

      if (applyZebraFill && isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: ZEBRA_FILL_ARGB },
        };
      }
      if (applyPerCellBorders) {
        applyThinBorder(cell);
      }
    }
  }

  // AutoFilter covers header + data range
  const hasAutoFilter = (options.enableAutoFilter ?? true) && columns.length > 0 && rows.length > 0;
  if (hasAutoFilter) {
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, rows.length + 1), column: columns.length },
    };
  }

  options.summaries?.push({
    name: sheetName,
    rowCount: rows.length,
    columnCount: columns.length,
    hasAutoFilter,
    frozenRows: 1,
    rightToLeft: true,
  });

  return ws;
}

function addMetadataSheet(
  workbook: ExcelJSType.Workbook,
  payload: ExportPayload,
  usedNames: Set<string>,
  sheetOptions: { guardFormulaInjection: boolean; maxNameLen: number; summaries: XlsxSheetSummary[] }
): void {
  const entries = formatMetadataEntries(payload.metadata);
  const rows: ExportRow[] = [
    { field: 'عنوان التقرير', value: payload.metadata.reportTitle },
    ...(payload.metadata.reportSubtitle
      ? [{ field: 'العنوان الفرعي', value: payload.metadata.reportSubtitle }]
      : []),
    { field: 'نوع التقرير', value: payload.kind },
    ...entries.map((e) => ({ field: e.label, value: e.value })),
  ];

  if (payload.metadata.notes && payload.metadata.notes.length > 0) {
    payload.metadata.notes.forEach((note, idx) => {
      rows.push({ field: `ملاحظة منهجية ${idx + 1}`, value: note });
    });
  }

  const ws = addStyledTableSheet(
    workbook,
    'بيانات التقرير',
    usedNames,
    [
      { key: 'field', label: 'البند', type: 'text', align: 'start' },
      { key: 'value', label: 'القيمة', type: 'text', align: 'start' },
    ],
    rows,
    { ...sheetOptions, enableAutoFilter: true }
  );
  // Calm teal accent on field column
  for (let i = 2; i <= rows.length + 1; i++) {
    ws.getCell(i, 1).font = { name: 'Arial', size: 10.5, bold: true, color: { argb: ACCENT_TEAL_ARGB } };
  }
}

function buildNumericSummaryRows(columns: ExportColumn[], rows: ExportRow[]): ExportRow[] {
  const summary: ExportRow[] = [];
  for (const col of columns) {
    if (col.type !== 'number' && col.type !== 'integer' && col.type !== 'percent') continue;
    let count = 0;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;

    for (let i = 0; i < rows.length; i++) {
      const v = rows[i][col.key];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      count++;
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }

    if (count > 0) {
      summary.push({
        metric: col.label,
        count,
        sum: normalizeNumericValue(sum),
        mean: normalizeNumericValue(sum / count),
        min: normalizeNumericValue(min),
        max: normalizeNumericValue(max),
        unit: col.unit ?? '',
      });
    }
  }
  return summary;
}

function populateTabularSheets(
  workbook: ExcelJSType.Workbook,
  payload: TabularExportPayload,
  usedNames: Set<string>,
  sheetOptions: { guardFormulaInjection: boolean; maxNameLen: number; summaries: XlsxSheetSummary[] }
): void {
  const numericSummary = buildNumericSummaryRows(payload.columns, payload.rows);
  const overviewRows: ExportRow[] = [
    { item: 'عدد الصفوف المصدّرة', value: payload.rows.length },
    { item: 'إجمالي السجلات المتاحة', value: payload.metadata.totalAvailableCount },
    { item: 'عدد الأعمدة', value: payload.columns.length },
  ];

  addStyledTableSheet(
    workbook,
    'ملخص',
    usedNames,
    numericSummary.length > 0
      ? [
          { key: 'metric', label: 'العمود الرقمي', type: 'text' },
          { key: 'count', label: 'العدد', type: 'integer' },
          { key: 'sum', label: 'المجموع', type: 'number', precision: 3 },
          { key: 'mean', label: 'المتوسط', type: 'number', precision: 3 },
          { key: 'min', label: 'الأدنى', type: 'number', precision: 3 },
          { key: 'max', label: 'الأقصى', type: 'number', precision: 3 },
          { key: 'unit', label: 'الوحدة', type: 'text' },
        ]
      : [
          { key: 'item', label: 'المؤشر', type: 'text' },
          { key: 'value', label: 'القيمة', type: 'integer' },
        ],
    numericSummary.length > 0 ? numericSummary : overviewRows,
    sheetOptions
  );

  addStyledTableSheet(
    workbook,
    payload.tableTitle || 'البيانات الكاملة',
    usedNames,
    payload.columns,
    payload.rows,
    sheetOptions
  );

  addMetadataSheet(workbook, payload, usedNames, sheetOptions);
}

function populateComparisonSheets(
  workbook: ExcelJSType.Workbook,
  payload: ComparisonExportPayload,
  usedNames: Set<string>,
  sheetOptions: { guardFormulaInjection: boolean; maxNameLen: number; summaries: XlsxSheetSummary[] }
): void {
  addStyledTableSheet(
    workbook,
    'ملخص المقارنة',
    usedNames,
    payload.summaryTable.columns,
    payload.summaryTable.rows,
    sheetOptions
  );

  if (payload.parties.length > 0) {
    const countKeys = Array.from(
      new Set(payload.parties.flatMap((p) => Object.keys(p.counts)))
    );
    const detailKeys = Array.from(
      new Set(payload.parties.flatMap((p) => Object.keys(p.details ?? {})))
    );
    const partyColumns: ExportColumn[] = [
      { key: 'partyLabel', label: 'الطرف', type: 'text' },
      ...countKeys.map((k) => ({ key: `cnt_${k}`, label: k, type: 'number' as const })),
      ...detailKeys.map((k) => ({ key: `det_${k}`, label: k, type: 'text' as const })),
    ];
    const partyRows: ExportRow[] = payload.parties.map((p) => {
      const r: ExportRow = { partyLabel: p.label };
      for (const k of countKeys) r[`cnt_${k}`] = p.counts[k] ?? null;
      for (const k of detailKeys) r[`det_${k}`] = p.details?.[k] ?? null;
      return r;
    });
    addStyledTableSheet(workbook, 'أطراف المقارنة', usedNames, partyColumns, partyRows, sheetOptions);
  }

  const optionalSections: Array<{ table?: ExportSectionTable; fallbackName: string }> = [
    { table: payload.sharedTable, fallbackName: 'العناصر المشتركة' },
    { table: payload.differentTable, fallbackName: 'العناصر المختلفة' },
    { table: payload.diffsTable, fallbackName: 'الفروق' },
    { table: payload.evidencesTable, fallbackName: 'الشواهد' },
  ];

  for (const sec of optionalSections) {
    if (sec.table && sec.table.rows.length > 0) {
      addStyledTableSheet(
        workbook,
        sec.table.title || sec.fallbackName,
        usedNames,
        sec.table.columns,
        sec.table.rows,
        sheetOptions
      );
    }
  }

  if (payload.extraTables) {
    for (const extra of payload.extraTables) {
      if (extra.rows.length > 0) {
        addStyledTableSheet(workbook, extra.title, usedNames, extra.columns, extra.rows, sheetOptions);
      }
    }
  }

  if (payload.metadata.exclusions && payload.metadata.exclusions.length > 0) {
    addStyledTableSheet(
      workbook,
      'الاستبعادات',
      usedNames,
      [
        { key: 'type', label: 'النوع', type: 'text' },
        { key: 'label', label: 'البند المستبعد', type: 'text' },
        { key: 'detail', label: 'التفاصيل', type: 'text' },
      ],
      payload.metadata.exclusions.map((e) => ({
        type: e.type,
        label: e.label,
        detail: e.detail ?? '',
      })),
      sheetOptions
    );
  }

  addMetadataSheet(workbook, payload, usedNames, sheetOptions);
}

function populateCorpusHitsSheets(
  workbook: ExcelJSType.Workbook,
  payload: CorpusHitsExportPayload,
  usedNames: Set<string>,
  sheetOptions: { guardFormulaInjection: boolean; maxNameLen: number; summaries: XlsxSheetSummary[] }
): void {
  const summaryRows: ExportRow[] = [
    { metric: 'المواضع المصدّرة', value: payload.hits.length },
    { metric: 'إجمالي المواضع المتاحة', value: payload.metadata.totalAvailableCount },
  ];
  if (payload.matchedTermsTable) {
    summaryRows.push({
      metric: 'عدد الصيغ/الكلمات المطابقة',
      value: payload.matchedTermsTable.rows.length,
    });
  }
  addStyledTableSheet(
    workbook,
    'ملخص النتائج',
    usedNames,
    [
      { key: 'metric', label: 'المؤشر', type: 'text' },
      { key: 'value', label: 'القيمة', type: 'integer' },
    ],
    summaryRows,
    sheetOptions
  );

  addStyledTableSheet(
    workbook,
    'جميع المواضع',
    usedNames,
    payload.columns,
    payload.hits,
    sheetOptions
  );

  // Dedicated verbatim Quranic text sheet (only if payload has quran_text columns and hits)
  const quranCols = payload.columns.filter((c) => c.type === 'quran_text');
  if (quranCols.length > 0 && payload.hits.length > 0) {
    const locCols = payload.columns.filter(
      (c) =>
        c.type !== 'quran_text' &&
        /surah|ayah|verse|juz|page|سورة|آية|موضع/i.test(`${c.key} ${c.label}`)
    );
    const quranSheetCols = [...locCols.slice(0, 4), ...quranCols];
    addStyledTableSheet(
      workbook,
      'النصوص القرآنية',
      usedNames,
      quranSheetCols,
      payload.hits,
      sheetOptions
    );
  }

  if (payload.matchedTermsTable && payload.matchedTermsTable.rows.length > 0) {
    addStyledTableSheet(
      workbook,
      payload.matchedTermsTable.title || 'الكلمات المطابقة',
      usedNames,
      payload.matchedTermsTable.columns,
      payload.matchedTermsTable.rows,
      sheetOptions
    );
  }

  addMetadataSheet(workbook, payload, usedNames, sheetOptions);
}

function populateMatrixSheets(
  workbook: ExcelJSType.Workbook,
  payload: MatrixExportPayload,
  usedNames: Set<string>,
  sheetOptions: { guardFormulaInjection: boolean; maxNameLen: number; summaries: XlsxSheetSummary[] }
): void {
  const allCols = [...payload.rowMetaColumns, ...payload.valueColumns];
  addStyledTableSheet(
    workbook,
    'المصفوفة الكاملة',
    usedNames,
    allCols,
    payload.rows,
    sheetOptions
  );

  const dictionaryRows: ExportRow[] = [
    ...payload.rowMetaColumns.map((col) => ({
      role: 'بيانات الصف',
      key: col.key,
      label: col.label,
      type: col.type,
      unit: col.unit ?? '',
      description: col.description ?? '',
    })),
    ...payload.valueColumns.map((col) => ({
      role: 'عمود مصفوفة',
      key: col.key,
      label: col.label,
      type: col.type,
      unit: col.unit ?? payload.valueUnit ?? '',
      description: col.description ?? '',
    })),
  ];

  addStyledTableSheet(
    workbook,
    'تعريفات الأعمدة',
    usedNames,
    [
      { key: 'role', label: 'الدور', type: 'text' },
      { key: 'key', label: 'المعرّف', type: 'text' },
      { key: 'label', label: 'العنوان', type: 'text' },
      { key: 'type', label: 'النوع', type: 'text' },
      { key: 'unit', label: 'الوحدة', type: 'text' },
      { key: 'description', label: 'الوصف', type: 'text' },
    ],
    dictionaryRows,
    sheetOptions
  );

  addMetadataSheet(workbook, payload, usedNames, sheetOptions);
}

function populateAnalyticsSheets(
  workbook: ExcelJSType.Workbook,
  payload: AnalyticsExportPayload,
  usedNames: Set<string>,
  sheetOptions: { guardFormulaInjection: boolean; maxNameLen: number; summaries: XlsxSheetSummary[] }
): void {
  if (payload.summaryMetrics.length > 0) {
    addStyledTableSheet(
      workbook,
      'المؤشرات والملخص',
      usedNames,
      [
        { key: 'label', label: 'المؤشر', type: 'text' },
        { key: 'value', label: 'القيمة', type: 'number', precision: 4 },
        { key: 'unit', label: 'الوحدة', type: 'text' },
        { key: 'description', label: 'الوصف', type: 'text' },
      ],
      payload.summaryMetrics.map((m) => ({
        label: m.label,
        value: m.value,
        unit: m.unit ?? '',
        description: m.description ?? '',
      })),
      sheetOptions
    );
  }

  for (const series of payload.seriesTables) {
    if (series.rows.length > 0) {
      addStyledTableSheet(workbook, series.title, usedNames, series.columns, series.rows, sheetOptions);
    }
  }

  const eqRows: ExportRow[] = [];
  if (payload.equations) {
    for (const eq of payload.equations) {
      eqRows.push({
        kind: 'معادلة',
        label: eq.label,
        value: eq.expression,
        axis: '',
        description: eq.description ?? '',
      });
    }
  }
  if (payload.referenceLines) {
    for (const ref of payload.referenceLines) {
      eqRows.push({
        kind: 'خط مرجع',
        label: ref.label,
        value: ref.value,
        axis: ref.axis ?? '',
        description: ref.description ?? '',
      });
    }
  }
  if (eqRows.length > 0) {
    addStyledTableSheet(
      workbook,
      'المعادلات والمرجع',
      usedNames,
      [
        { key: 'kind', label: 'النوع', type: 'text' },
        { key: 'label', label: 'الاسم', type: 'text' },
        { key: 'value', label: 'التعبير / القيمة', type: 'text' },
        { key: 'axis', label: 'المحور', type: 'text' },
        { key: 'description', label: 'الوصف', type: 'text' },
      ],
      eqRows,
      sheetOptions
    );
  }

  addMetadataSheet(workbook, payload, usedNames, sheetOptions);
}

/**
 * Generates a real multi-sheet, RTL, Excel-compatible `.xlsx` workbook buffer in-memory.
 * Dynamically imports ExcelJS so the main app bundle does not pay its cost until requested.
 */
export async function buildXlsxExport(
  payload: ExportPayload,
  options?: XlsxExportOptions
): Promise<XlsxExportBundle> {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = options?.creator ?? 'بصمة السور — Surah Fingerprint Lab';
  workbook.created = new Date(payload.metadata.exportedAt);
  workbook.modified = workbook.created;

  const usedNames = new Set<string>();
  const summaries: XlsxSheetSummary[] = [];
  const warnings: string[] = [];

  const sheetOptions = {
    guardFormulaInjection: options?.guardFormulaInjection ?? true,
    maxNameLen: options?.sheetNameMaxLength ?? DEFAULT_SHEET_MAX_LEN,
    summaries,
  };

  switch (payload.kind) {
    case 'tabular':
      populateTabularSheets(workbook, payload, usedNames, sheetOptions);
      break;
    case 'comparison':
      populateComparisonSheets(workbook, payload, usedNames, sheetOptions);
      break;
    case 'corpus-hits':
      populateCorpusHitsSheets(workbook, payload, usedNames, sheetOptions);
      break;
    case 'matrix':
      populateMatrixSheets(workbook, payload, usedNames, sheetOptions);
      break;
    case 'analytics':
      populateAnalyticsSheets(workbook, payload, usedNames, sheetOptions);
      break;
  }

  if (payload.metadata.scope === 'current-page' && payload.metadata.exportedCount < payload.metadata.totalAvailableCount) {
    warnings.push(
      `يتضمن ملف Excel الصفحة الحالية فقط (${payload.metadata.exportedCount.toLocaleString('en-US')} من ${payload.metadata.totalAvailableCount.toLocaleString('en-US')}).`
    );
  }

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const bytes =
    rawBuffer instanceof Uint8Array
      ? rawBuffer
      : new Uint8Array(rawBuffer as ArrayBuffer);

  const filename = buildExportFileName(payload.metadata, 'xlsx', {
    customBaseName: options?.fileName,
  });

  return {
    format: 'xlsx',
    file: {
      id: 'xlsx-workbook',
      label: payload.metadata.reportTitle,
      filename,
      mimeType: XLSX_MIME_TYPE,
      content: bytes,
      rowCount: payload.metadata.exportedCount,
      byteSize: bytes.byteLength,
    },
    sheets: summaries,
    metadata: payload.metadata,
    warnings,
  };
}
