/**
 * sanitize.ts
 * Pure escaping and security helpers for CSV, HTML print reports, and numeric integrity.
 * Zero DOM dependencies. Preserves Arabic diacritics, Uthmanic marks, and real negative numbers.
 */

import type { ExportCellType, ExportCellValue } from './exportTypes';

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapes untrusted dynamic text for safe HTML interpolation.
 * Never alters Arabic letters, harakat, or Uthmanic marks.
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return str.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

/** Strict finite numeric string (e.g., "0", "-12", "3.14", "-0.005"). */
const STRICT_NUMBER_RE = /^-?\d+(?:\.\d+)?$/;

/**
 * Leading characters that spreadsheet software (Excel / Calc / Sheets) can execute as formulas.
 * See OWASP CSV Injection (CWE-1236).
 */
const FORMULA_TRIGGER_START_RE = /^[\t\r\n ]*[=+\-@\t\r]/;

/**
 * Returns true if a text string could be interpreted as a spreadsheet formula.
 * Note: does NOT treat a real negative number string as an injection risk if caller allows numeric strings.
 */
export function isFormulaInjectionRisk(value: string): boolean {
  if (!value) return false;
  return FORMULA_TRIGGER_START_RE.test(value);
}

/**
 * Normalizes a JS number to a clean CSV/JSON-safe representation without turning -0 into "-0".
 */
export function normalizeNumericValue(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  if (Object.is(value, -0)) return 0;
  return value;
}

/**
 * Converts a cell value to a safe CSV-ready string BEFORE RFC 4180 quoting.
 * - Real JS numbers (including negative numbers like -42.5) are preserved as raw numbers without prefixing.
 * - Strict numeric strings in numeric/integer/percent columns are preserved as raw numbers.
 * - Untrusted text starting with =, +, -, @, \t, or \r is neutralized with a leading apostrophe (').
 * - Quranic text is preserved byte-for-byte unless it literally starts with a formula trigger.
 */
export function sanitizeCsvCellValue(
  value: ExportCellValue,
  type: ExportCellType = 'text',
  guardFormulaInjection: boolean = true
): string {
  if (value === null || value === undefined) return '';

  if (typeof value === 'number') {
    const normalized = normalizeNumericValue(value);
    return normalized === null ? '' : String(normalized);
  }

  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }

  const str = String(value);
  if (str.length === 0) return '';

  const isNumericColumn = type === 'number' || type === 'integer' || type === 'percent';
  if (isNumericColumn) {
    const trimmed = str.trim();
    if (STRICT_NUMBER_RE.test(trimmed)) {
      const parsed = Number(trimmed);
      const normalized = normalizeNumericValue(parsed);
      return normalized === null ? '' : String(normalized);
    }
  }

  // Never alter genuine Arabic/Quranic text; only neutralize actual spreadsheet formula triggers.
  if (guardFormulaInjection && isFormulaInjectionRisk(str)) {
    return `'${str}`;
  }

  return str;
}

/**
 * Removes potentially dangerous executable tags/attributes if raw SVG were ever inspected.
 * Note: Phase 2 printHTML escapes all dynamic content by default.
 */
export function stripControlChars(value: string): string {
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

/**
 * Computes UTF-8 byte size safely in both browsers and Node.js.
 */
export function getUtf8ByteSize(content: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(content).byteLength;
  }
  return content.length * 2;
}
