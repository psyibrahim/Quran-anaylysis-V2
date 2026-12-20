/**
 * jsonExporter.ts
 * Pure structured JSON serializer for research archiving and programmatic reuse.
 * Strictly UTF-8 with NO BOM, valid directly for JSON.parse.
 * Zero DOM, React, or localStorage dependencies.
 */

import {
  EXPORT_SCHEMA_VERSION,
  type ExportPayload,
  type JsonExportBundle,
  type JsonExportOptions,
} from './exportTypes';
import { buildExportFileName } from './exportFileName';
import { getUtf8ByteSize, normalizeNumericValue } from './sanitize';

export const JSON_MIME_TYPE = 'application/json;charset=utf-8;';

export interface ExportJsonEnvelope<TData = unknown> {
  schemaVersion: typeof EXPORT_SCHEMA_VERSION;
  reportType: ExportPayload['kind'];
  metadata: ExportPayload['metadata'];
  data: TData;
}

/**
 * Strips the metadata field from payload so it isn't duplicated inside `data`.
 */
function extractPayloadData(payload: ExportPayload): Record<string, unknown> {
  const { metadata: _metadata, kind: _kind, ...rest } = payload;
  return rest;
}

/**
 * Safe JSON replacer: converts non-finite numbers (NaN, Infinity) to null and -0 to 0,
 * keeping all genuine numbers, booleans, arrays, and Quranic Unicode strings untouched.
 */
function safeJsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === 'number') {
    return normalizeNumericValue(value);
  }
  return value;
}

/**
 * Generates a strict UTF-8 JSON export bundle with NO BOM.
 */
export function buildJsonExport(
  payload: ExportPayload,
  options?: JsonExportOptions
): JsonExportBundle {
  const indent = options?.prettyIndent ?? 2;
  const envelope: ExportJsonEnvelope = {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    reportType: payload.kind,
    metadata: payload.metadata,
    data: extractPayloadData(payload),
  };

  const content = JSON.stringify(envelope, safeJsonReplacer, indent);
  const filename = buildExportFileName(payload.metadata, 'json', {
    customBaseName: options?.fileName,
  });

  const warnings: string[] = [];
  if (payload.metadata.scope === 'current-page' && payload.metadata.exportedCount < payload.metadata.totalAvailableCount) {
    warnings.push(
      `يتضمن الملف الصفحة الحالية فقط (${payload.metadata.exportedCount} من ${payload.metadata.totalAvailableCount}).`
    );
  }

  return {
    format: 'json',
    file: {
      id: 'json-archive',
      label: payload.metadata.reportTitle,
      filename,
      mimeType: JSON_MIME_TYPE,
      content,
      rowCount: payload.metadata.exportedCount,
      byteSize: getUtf8ByteSize(content),
    },
    schemaVersion: EXPORT_SCHEMA_VERSION,
    reportType: payload.kind,
    metadata: payload.metadata,
    warnings,
  };
}
