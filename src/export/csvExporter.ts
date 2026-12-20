/**
 * csvExporter.ts
 * Pure RFC 4180 CSV serializer with UTF-8 BOM (CSV-only), Row-1 headers,
 * numeric preservation, formula-injection neutralization, and strict schema separation.
 * Zero DOM, React, or localStorage dependencies.
 */

import type {
  CsvExportBundle,
  CsvExportOptions,
  ExportColumn,
  ExportGeneratedFile,
  ExportPayload,
  ExportRow,
  ExportSectionTable,
} from './exportTypes';
import { buildExportFileName } from './exportFileName';
import { getUtf8ByteSize, sanitizeCsvCellValue } from './sanitize';

export const UTF8_BOM = '\uFEFF';
export const CSV_MIME_TYPE = 'text/csv;charset=utf-8;';

const RFC4180_NEEDS_QUOTING_RE = /[",\r\n]/;

/**
 * Formats a single CSV cell according to RFC 4180 + formula-injection safety.
 */
export function formatCsvCell(
  value: unknown,
  column?: Pick<ExportColumn, 'type' | 'formulaGuard'>,
  guardFormulaInjection: boolean = true
): string {
  const effectiveGuard = guardFormulaInjection && (column?.formulaGuard !== false);
  const safeValue = sanitizeCsvCellValue(
    value as string | number | boolean | null | undefined,
    column?.type ?? 'text',
    effectiveGuard
  );

  if (RFC4180_NEEDS_QUOTING_RE.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

/**
 * Builds the Row-1 column header text without appending units that break readability or sorting.
 * Units are kept cleanly in parentheses only when provided.
 */
export function getCsvHeaderLabel(column: ExportColumn): string {
  if (column.unit && column.unit.trim().length > 0 && !column.label.includes(column.unit)) {
    return `${column.label} (${column.unit})`;
  }
  return column.label;
}

/**
 * Serializes a single homogeneous table to RFC 4180 CSV.
 * Guarantees column headers are ALWAYS on Row 1 (no metadata comment rows above headers).
 */
export function serializeTableToCsv(
  columns: ExportColumn[],
  rows: ExportRow[],
  options?: Pick<CsvExportOptions, 'includeBom' | 'lineEnding' | 'guardFormulaInjection'>
): string {
  const includeBom = options?.includeBom ?? true;
  const lineEnding = options?.lineEnding ?? '\r\n';
  const guardFormulaInjection = options?.guardFormulaInjection ?? true;

  const lines: string[] = new Array(rows.length + 1);

  // Row 1: Column headers only (keeps Excel AutoFilter and sorting intact immediately)
  const headerLine = columns
    .map((col) => formatCsvCell(getCsvHeaderLabel(col), { type: 'text', formulaGuard: true }, guardFormulaInjection))
    .join(',');
  lines[0] = headerLine;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const cells = new Array<string>(columns.length);
    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      cells[c] = formatCsvCell(row[col.key], col, guardFormulaInjection);
    }
    lines[i + 1] = cells.join(',');
  }

  const body = lines.join(lineEnding);
  return includeBom ? `${UTF8_BOM}${body}` : body;
}

/**
 * Extracts clean, independent homogeneous tables from any ExportPayload.
 * Never merges tables with different column schemas into a single CSV sheet.
 */
export function extractTablesFromPayload(payload: ExportPayload): ExportSectionTable[] {
  switch (payload.kind) {
    case 'tabular':
      return [
        {
          id: payload.tableId ?? 'main',
          title: payload.tableTitle ?? payload.metadata.reportTitle,
          columns: payload.columns,
          rows: payload.rows,
          totalAvailableRows: payload.metadata.totalAvailableCount,
        },
      ];

    case 'corpus-hits': {
      const tables: ExportSectionTable[] = [
        {
          id: 'hits',
          title: 'النتائج والمواضع القرآنية',
          columns: payload.columns,
          rows: payload.hits,
          totalAvailableRows: payload.metadata.totalAvailableCount,
        },
      ];
      if (payload.matchedTermsTable) {
        tables.push(payload.matchedTermsTable);
      }
      return tables;
    }

    case 'matrix':
      return [
        {
          id: 'matrix',
          title: payload.matrixTitle ?? payload.metadata.reportTitle,
          description: payload.legend,
          columns: [...payload.rowMetaColumns, ...payload.valueColumns],
          rows: payload.rows,
          totalAvailableRows: payload.metadata.totalAvailableCount,
        },
      ];

    case 'comparison': {
      const tables: ExportSectionTable[] = [payload.summaryTable];
      if (payload.sharedTable) tables.push(payload.sharedTable);
      if (payload.differentTable) tables.push(payload.differentTable);
      if (payload.diffsTable) tables.push(payload.diffsTable);
      if (payload.evidencesTable) tables.push(payload.evidencesTable);
      if (payload.extraTables && payload.extraTables.length > 0) {
        tables.push(...payload.extraTables);
      }
      return tables;
    }

    case 'analytics': {
      const tables: ExportSectionTable[] = [];
      if (payload.summaryMetrics.length > 0) {
        tables.push({
          id: 'summary_metrics',
          title: 'ملخص المؤشرات الإحصائية',
          columns: [
            { key: 'key', label: 'المعرّف', type: 'text' },
            { key: 'label', label: 'المؤشر', type: 'text' },
            { key: 'value', label: 'القيمة', type: 'number' },
            { key: 'unit', label: 'الوحدة', type: 'text' },
            { key: 'description', label: 'الوصف', type: 'text' },
          ],
          rows: payload.summaryMetrics.map((m) => ({
            key: m.key,
            label: m.label,
            value: m.value,
            unit: m.unit ?? '',
            description: m.description ?? '',
          })),
        });
      }
      tables.push(...payload.seriesTables);
      if (payload.referenceLines && payload.referenceLines.length > 0) {
        tables.push({
          id: 'reference_lines',
          title: 'خطوط المرجع المستخدمة في الرسم',
          columns: [
            { key: 'label', label: 'الخط المرجعي', type: 'text', align: 'start' },
            { key: 'axis', label: 'المحور', type: 'text', align: 'center' },
            { key: 'value', label: 'القيمة المرجعية', type: 'number', precision: 4 },
            { key: 'description', label: 'الوصف', type: 'text', align: 'start' },
          ],
          rows: payload.referenceLines.map((ref) => ({
            label: ref.label,
            axis: ref.axis ? ref.axis.toUpperCase() : '',
            value: ref.value,
            description: ref.description ?? '',
          })),
        });
      }
      return tables;
    }
  }
}

/**
 * Generates an RFC 4180 CSV export bundle for any ExportPayload.
 * Multi-table payloads produce one clean CSV file per distinct schema instead of merging them.
 */
export function buildCsvExport(
  payload: ExportPayload,
  options?: CsvExportOptions
): CsvExportBundle {
  const allTables = extractTablesFromPayload(payload);
  const warnings: string[] = [];

  if (allTables.length === 0) {
    throw new Error('لا توجد جداول قابلة للتصدير بصيغة CSV في هذه البيانات.');
  }

  const targetTables = options?.sectionId
    ? allTables.filter((t) => t.id === options.sectionId)
    : allTables;

  if (targetTables.length === 0) {
    throw new Error(`القسم المطلوب غير موجود في بيانات التصدير: ${options?.sectionId}`);
  }

  const files: ExportGeneratedFile[] = targetTables.map((table) => {
    const content = serializeTableToCsv(table.columns, table.rows, options);
    const filename = buildExportFileName(payload.metadata, 'csv', {
      customBaseName: options?.fileName,
      sectionSuffix: allTables.length > 1 ? table.id : undefined,
    });
    return {
      id: table.id,
      label: table.title,
      filename,
      mimeType: CSV_MIME_TYPE,
      content,
      rowCount: table.rows.length,
      byteSize: getUtf8ByteSize(content),
    };
  });

  if (allTables.length > 1 && !options?.sectionId) {
    warnings.push(
      `تم فصل الجداول ذات البنية المختلفة إلى ${files.length} ملفات CSV مستقلة للحفاظ على سلامة الأعمدة والفرز في Excel.`
    );
  }

  warnings.push(
    'للحفاظ على صف رؤوس الأعمدة الأول في CSV، لم تُدرج أسطر وصفية فوق الجدول. استخدم JSON أو ملف البيانات المرافق لتوثيق كامل بيانات التقرير.'
  );

  return {
    format: 'csv',
    primary: files[0],
    files,
    metadata: payload.metadata,
    warnings,
  };
}
