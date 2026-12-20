/**
 * exportFileName.ts
 * Safe cross-platform filename builder & sanitizer.
 * Zero DOM dependencies. Preserves Arabic letters while stripping path/control hazards.
 */

import type { ExportFormat, ExportMetadata } from './exportTypes';

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const FORBIDDEN_FILENAME_CHARS_RE = /[<>:"/\\|?*\x00-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g;

const EXTENSION_BY_FORMAT: Record<ExportFormat, string> = {
  xlsx: 'xlsx',
  csv: 'csv',
  json: 'json',
  'print-pdf': 'html',
};

/**
 * Sanitizes an arbitrary filename stem and attaches a clean extension.
 * Guarantees safe cross-platform names (Windows/macOS/Linux) and keeps the extension intact.
 */
export function sanitizeFileName(
  rawName: string,
  extension: string,
  maxBaseLength: number = 100
): string {
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'txt';

  let base = String(rawName ?? '')
    .replace(FORBIDDEN_FILENAME_CHARS_RE, '_')
    .replace(/\.+$/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '');

  // If the caller already appended the same extension, strip it so it isn't doubled
  const extSuffix = `.${cleanExt}`;
  if (base.toLowerCase().endsWith(extSuffix)) {
    base = base.slice(0, -extSuffix.length).replace(/[._-]+$/g, '');
  }

  // Respect max base length safely across Unicode code points (avoid splitting surrogate pairs)
  const codePoints = Array.from(base);
  if (codePoints.length > maxBaseLength) {
    base = codePoints.slice(0, maxBaseLength).join('').replace(/[._-]+$/g, '');
  }

  if (!base || WINDOWS_RESERVED_NAMES.test(base)) {
    base = base ? `export_${base}` : 'surah_fingerprint_export';
  }

  return `${base}.${cleanExt}`;
}

/**
 * Extracts a YYYY-MM-DD stamp from an ISO string (falls back safely if invalid).
 */
export function extractDateStamp(isoDate?: string): string {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/**
 * Builds a deterministic, human-readable filename from export metadata and format.
 */
export function buildExportFileName(
  metadata: Pick<ExportMetadata, 'labId' | 'subView' | 'scope' | 'exportedAt' | 'mushaf'>,
  format: ExportFormat,
  options?: { customBaseName?: string; sectionSuffix?: string }
): string {
  const ext = EXTENSION_BY_FORMAT[format];
  if (options?.customBaseName) {
    const stem = options.sectionSuffix
      ? `${options.customBaseName}_${options.sectionSuffix}`
      : options.customBaseName;
    return sanitizeFileName(stem, ext);
  }

  const parts: string[] = [
    metadata.labId,
    metadata.subView,
    metadata.mushaf?.id,
    options?.sectionSuffix,
    metadata.scope,
    extractDateStamp(metadata.exportedAt),
  ].filter((p): p is string => Boolean(p && p.trim().length > 0));

  return sanitizeFileName(parts.join('_'), ext);
}
