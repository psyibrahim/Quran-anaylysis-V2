/**
 * exportMetadata.ts
 * Helpers to construct and format honest, non-fabricated ExportMetadata objects.
 * Zero DOM, React, or localStorage dependencies.
 */

import type { ExportMetadata, ExportMetadataInput, ExportScope } from './exportTypes';

export const EXPORT_SCOPE_LABELS: Record<ExportScope, string> = {
  all: 'جميع النتائج (قبل التصفية)',
  filtered: 'جميع النتائج بعد التصفية',
  'current-page': 'الصفحة الحالية المعروضة فقط',
  selected: 'النتائج المحددة يدويًا',
};

/**
 * Builds a normalized ExportMetadata object strictly from caller-supplied context.
 * Never fabricates missing Mushaf, statistical standard, or filter information.
 */
export function createExportMetadata(input: ExportMetadataInput): ExportMetadata {
  const exportedAt = input.exportedAt ?? new Date().toISOString();
  const scopeLabel = input.scopeLabel ?? EXPORT_SCOPE_LABELS[input.scope];

  const metadata: ExportMetadata = {
    labId: input.labId,
    labName: input.labName,
    reportTitle: input.reportTitle,
    exportedAt,
    scope: input.scope,
    scopeLabel,
    exportedCount: input.exportedCount,
    totalAvailableCount: input.totalAvailableCount,
  };

  if (input.subView) metadata.subView = input.subView;
  if (input.reportSubtitle) metadata.reportSubtitle = input.reportSubtitle;
  if (input.mushaf) metadata.mushaf = { ...input.mushaf };
  if (input.statisticalStandard) metadata.statisticalStandard = { ...input.statisticalStandard };
  if (input.query !== undefined) {
    metadata.query = Array.isArray(input.query) ? [...input.query] : input.query;
  }
  if (input.settings && Object.keys(input.settings).length > 0) {
    metadata.settings = { ...input.settings };
  }
  if (input.filters && Object.keys(input.filters).length > 0) {
    metadata.filters = { ...input.filters };
  }
  if (input.exclusions && input.exclusions.length > 0) {
    metadata.exclusions = input.exclusions.map((e) => ({ ...e }));
  }
  if (input.notes && input.notes.length > 0) {
    metadata.notes = [...input.notes];
  }

  return metadata;
}

/**
 * Formats an ISO timestamp for Arabic human-readable reports.
 */
export function formatExportTimestamp(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  try {
    return d.toLocaleString('ar-EG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoDate;
  }
}

function formatRecordForDisplay(record: Record<string, unknown>): string {
  return Object.entries(record)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => {
      if (Array.isArray(v)) return `${k}: ${v.join('، ')}`;
      if (typeof v === 'boolean') return `${k}: ${v ? 'نعم' : 'لا'}`;
      return `${k}: ${String(v)}`;
    })
    .join(' | ');
}

/**
 * Returns only the metadata entries that are genuinely present, formatted in Arabic.
 * Useful for HTML report headers, JSON summaries, and UI inspection.
 */
export function formatMetadataEntries(
  metadata: ExportMetadata
): Array<{ key: string; label: string; value: string }> {
  const entries: Array<{ key: string; label: string; value: string }> = [
    { key: 'labName', label: 'المختبر', value: metadata.labName },
  ];

  if (metadata.subView) {
    entries.push({ key: 'subView', label: 'العرض / التبويب', value: metadata.subView });
  }

  entries.push({
    key: 'exportedAt',
    label: 'تاريخ التصدير',
    value: formatExportTimestamp(metadata.exportedAt),
  });

  if (metadata.mushaf) {
    const mushafText = metadata.mushaf.riwayah
      ? `${metadata.mushaf.name} (${metadata.mushaf.riwayah})`
      : metadata.mushaf.name;
    entries.push({ key: 'mushaf', label: 'المصحف / الرواية', value: mushafText });
  }

  if (metadata.statisticalStandard) {
    const stdText = metadata.statisticalStandard.hash
      ? `${metadata.statisticalStandard.name} — بصمة: ${metadata.statisticalStandard.hash}`
      : metadata.statisticalStandard.name;
    entries.push({ key: 'statisticalStandard', label: 'المعيار الإحصائي', value: stdText });
  }

  if (metadata.query !== undefined) {
    const qText = Array.isArray(metadata.query) ? metadata.query.join(' ، ') : metadata.query;
    if (qText.trim().length > 0) {
      entries.push({ key: 'query', label: 'الاستعلام / الأطراف', value: qText });
    }
  }

  if (metadata.settings) {
    const formatted = formatRecordForDisplay(metadata.settings);
    if (formatted) entries.push({ key: 'settings', label: 'الإعدادات', value: formatted });
  }

  if (metadata.filters) {
    const formatted = formatRecordForDisplay(metadata.filters);
    if (formatted) entries.push({ key: 'filters', label: 'الفلاتر المطبّقة', value: formatted });
  }

  if (metadata.exclusions && metadata.exclusions.length > 0) {
    const exText = metadata.exclusions
      .map((e) => (e.detail ? `${e.label} (${e.detail})` : e.label))
      .join(' ؛ ');
    entries.push({ key: 'exclusions', label: 'الاستبعادات', value: exText });
  }

  entries.push({
    key: 'scope',
    label: 'نطاق البيانات',
    value: metadata.scopeLabel ?? EXPORT_SCOPE_LABELS[metadata.scope],
  });

  entries.push({
    key: 'counts',
    label: 'السجلات المصدّرة',
    value: `${metadata.exportedCount.toLocaleString('en-US')} من أصل ${metadata.totalAvailableCount.toLocaleString('en-US')}`,
  });

  return entries;
}

/**
 * Concise single-line Arabic description of scope and record completeness.
 */
export function buildScopeSummaryText(
  scope: ExportScope,
  exportedCount: number,
  totalAvailableCount: number,
  customLabel?: string
): string {
  const label = customLabel ?? EXPORT_SCOPE_LABELS[scope];
  return `${label}: ${exportedCount.toLocaleString('en-US')} من ${totalAvailableCount.toLocaleString('en-US')}`;
}
