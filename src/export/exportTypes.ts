/**
 * exportTypes.ts
 * Core strongly-typed contracts for the unified Surah Fingerprint export engine.
 * Zero DOM, React, or localStorage dependencies.
 */

export const EXPORT_SCHEMA_VERSION = '1.0.0' as const;

/**
 * Formats currently supported natively by the unified export core.
 */
export type ExportFormat = 'xlsx' | 'csv' | 'json' | 'print-pdf';

export type ExportScope = 'all' | 'filtered' | 'current-page' | 'selected';

export type ExportCellType =
  | 'text'
  | 'number'
  | 'integer'
  | 'percent'
  | 'quran_text'
  | 'boolean'
  | 'date';

export type ExportCellValue = string | number | boolean | Date | null | undefined;

export type ExportScriptHint = 'hafs' | 'warsh' | 'generic';

export interface ExportColumn {
  /** Field key inside each ExportRow object */
  key: string;
  /** Human-readable column header (typically Arabic) */
  label: string;
  /** Semantic value type — determines numeric preservation, formatting, and CSV/print rendering */
  type: ExportCellType;
  /** Optional unit label (e.g., "آية", "كلمة", "%") kept separate from raw numeric values */
  unit?: string;
  /** Optional decimal precision for display in print HTML / XLSX (CSV/JSON keep raw numbers) */
  precision?: number;
  /**
   * For `type: 'percent'` columns:
   * - `'0-1'` (default): value is already a mathematical ratio (e.g. 0.15 => 15.00% in Excel)
   * - `'0-100'`: value is on a 0..100 scale (e.g. 15 => divided by 100 to store 0.15 => 15.00% in Excel)
   */
  percentScale?: '0-1' | '0-100';
  /** Text alignment hint for print HTML */
  align?: 'start' | 'center' | 'end';
  /** Font hint for Quranic text cells in print HTML */
  scriptHint?: ExportScriptHint;
  /** Set to false only for trusted constant columns; defaults to true */
  formulaGuard?: boolean;
  /** Optional explanation of the column for JSON/metadata dictionaries */
  description?: string;
}

export type ExportRow = Record<string, ExportCellValue>;

export interface ExportSectionTable {
  id: string;
  title: string;
  description?: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  /** Total rows available in this section before any scope narrowing */
  totalAvailableRows?: number;
  /** Optional print rendering mode: 'summary-only' avoids dumping unreadable giant matrices (e.g. 114×114) to PDF while CSV/XLSX/JSON remain 100% full */
  printMode?: 'full' | 'summary-only';
  /** Clear user-facing Arabic explanation shown in print HTML when printMode is 'summary-only' */
  printSummaryNotice?: string;
}

export interface ExportMushafMeta {
  id: string;
  name: string;
  riwayah?: string;
}

export interface ExportStandardMeta {
  id: string;
  name: string;
  hash?: string;
}

/**
 * Structured report context attached to every export.
 * Only include properties that actually exist in the calling lab's context.
 */
export interface ExportMetadata {
  labId: string;
  labName: string;
  subView?: string;
  reportTitle: string;
  reportSubtitle?: string;
  exportedAt: string;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  query?: string | string[];
  settings?: Record<string, string | number | boolean | null>;
  filters?: Record<string, string | number | boolean | string[] | null>;
  exclusions?: Array<{
    type: string;
    label: string;
    detail?: string;
  }>;
  scope: ExportScope;
  scopeLabel?: string;
  exportedCount: number;
  totalAvailableCount: number;
  notes?: string[];
}

export interface ExportMetadataInput extends Omit<ExportMetadata, 'exportedAt' | 'scopeLabel'> {
  exportedAt?: string;
  scopeLabel?: string;
}

export interface TabularExportPayload {
  kind: 'tabular';
  metadata: ExportMetadata;
  tableId?: string;
  tableTitle?: string;
  columns: ExportColumn[];
  rows: ExportRow[];
}

export interface ComparisonPartySummary {
  id: string;
  label: string;
  counts: Record<string, number>;
  details?: Record<string, ExportCellValue>;
}

export interface ComparisonExportPayload {
  kind: 'comparison';
  metadata: ExportMetadata;
  comparisonCriterion: string;
  parties: ComparisonPartySummary[];
  /** High-level comparison summary table (counts, ratios, deltas per party/metric) */
  summaryTable: ExportSectionTable;
  /** Elements shared across compared parties */
  sharedTable?: ExportSectionTable;
  /** Elements unique to one party or differing between parties */
  differentTable?: ExportSectionTable;
  /** Explicit numeric or textual differences between parties */
  diffsTable?: ExportSectionTable;
  /** Supporting Quranic verses / textual evidence backing the comparison */
  evidencesTable?: ExportSectionTable;
  /** Any extra domain-specific tables (e.g., morphological affixes, co-occurrence matrix) */
  extraTables?: ExportSectionTable[];
}

export interface CorpusHitsExportPayload {
  kind: 'corpus-hits';
  metadata: ExportMetadata;
  columns: ExportColumn[];
  hits: ExportRow[];
  /** Optional summary table of matched forms/terms alongside the hits */
  matchedTermsTable?: ExportSectionTable;
}

export interface MatrixExportPayload {
  kind: 'matrix';
  metadata: ExportMetadata;
  matrixTitle?: string;
  /** Fixed row-metadata columns (e.g., surah number, surah name, revelation type) */
  rowMetaColumns: ExportColumn[];
  /** Matrix axis column definitions */
  valueColumns: ExportColumn[];
  /** Each row contains both rowMetaColumns keys and valueColumns keys */
  rows: ExportRow[];
  /** Optional legend or normalization note */
  valueUnit?: string;
  legend?: string;
}

export interface AnalyticsSummaryMetric {
  key: string;
  label: string;
  value: ExportCellValue;
  type: ExportCellType;
  unit?: string;
  description?: string;
}

export interface AnalyticsReferenceLine {
  label: string;
  value: number;
  axis?: 'x' | 'y';
  description?: string;
}

export interface AnalyticsExportPayload {
  kind: 'analytics';
  metadata: ExportMetadata;
  summaryMetrics: AnalyticsSummaryMetric[];
  seriesTables: ExportSectionTable[];
  equations?: Array<{ label: string; expression: string; description?: string }>;
  referenceLines?: AnalyticsReferenceLine[];
}

export type ExportPayload =
  | TabularExportPayload
  | ComparisonExportPayload
  | CorpusHitsExportPayload
  | MatrixExportPayload
  | AnalyticsExportPayload;

export interface ExportGeneratedFile {
  id: string;
  label: string;
  filename: string;
  mimeType: string;
  content: string | Uint8Array;
  rowCount: number;
  byteSize: number;
}

export interface XlsxExportOptions {
  /** Overrides auto-generated filename base */
  fileName?: string;
  /** Disable only for controlled internal debugging; defaults to true */
  guardFormulaInjection?: boolean;
  /** Optional custom workbook creator metadata */
  creator?: string;
  /** Optional override for the Excel sheet title suffix or grouping */
  sheetNameMaxLength?: number;
}

export interface XlsxSheetSummary {
  name: string;
  rowCount: number;
  columnCount: number;
  hasAutoFilter: boolean;
  frozenRows: number;
  rightToLeft: boolean;
}

export interface XlsxExportBundle {
  format: 'xlsx';
  file: ExportGeneratedFile;
  sheets: XlsxSheetSummary[];
  metadata: ExportMetadata;
  warnings: string[];
}

export interface CsvExportOptions {
  /** Overrides auto-generated filename base */
  fileName?: string;
  /** Defaults to true for CSV so Arabic opens properly in Excel */
  includeBom?: boolean;
  /** Line ending — RFC 4180 default is CRLF */
  lineEnding?: '\r\n' | '\n';
  /** Optional section id when exporting a single table from a multi-table payload */
  sectionId?: string;
  /** Disable only for controlled internal debugging; defaults to true */
  guardFormulaInjection?: boolean;
}

export interface CsvExportBundle {
  format: 'csv';
  primary: ExportGeneratedFile;
  /** All distinct tables produced as clean, independent Row-1-header CSV files */
  files: ExportGeneratedFile[];
  /** Explicit metadata preserved separately without polluting Row 1 of CSV files */
  metadata: ExportMetadata;
  /** Notes explaining schema separation or metadata placement */
  warnings: string[];
}

export interface JsonExportOptions {
  fileName?: string;
  /** Defaults to 2 for human-readable research archives; use 0 for huge datasets */
  prettyIndent?: number;
}

export interface JsonExportBundle {
  format: 'json';
  file: ExportGeneratedFile;
  schemaVersion: typeof EXPORT_SCHEMA_VERSION;
  reportType: ExportPayload['kind'];
  metadata: ExportMetadata;
  warnings: string[];
}

export interface PrintHtmlOptions {
  orientation?: 'portrait' | 'landscape' | 'auto';
  /** Base URL for resolving local /fonts/... assets inside isolated srcdoc iframes */
  assetBaseUrl?: string;
  /** Warn (without truncating!) when total rendered rows exceed this threshold */
  largeTableWarningThreshold?: number;
  /** Custom footer note */
  footerNote?: string;
}

export interface PrintHtmlBundle {
  format: 'print-pdf';
  html: string;
  title: string;
  renderedRowCount: number;
  tableCount: number;
  warnings: string[];
}

export type ExportResult =
  | {
      ok: true;
      format: ExportFormat;
      filename?: string;
      fileCount?: number;
      byteSize?: number;
      exportedCount: number;
      warnings: string[];
    }
  | {
      ok: false;
      format: ExportFormat;
      error: string;
    };

export interface ExportScopeOption {
  scope: ExportScope;
  label: string;
  count: number;
  totalAvailableCount: number;
  description?: string;
  disabled?: boolean;
  /** Lazy payload builder so large datasets are assembled only when the user actually exports */
  buildPayload: () => ExportPayload | Promise<ExportPayload>;
}
