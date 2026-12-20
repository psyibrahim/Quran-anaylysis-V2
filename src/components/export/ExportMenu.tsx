/**
 * ExportMenu.tsx
 * Unified, reusable export dropdown menu for Surah Fingerprint Lab.
 * - Accepts explicit scope options & lazy payload builders (never reads localStorage or global stores).
 * - Clearly distinguishes all / filtered / current-page / selected scopes with exact record counts.
 * - Honest labels: CSV (Excel-compatible), JSON (structured archive), and "طباعة / حفظ PDF" (print dialog).
 * - Prevents duplicate rapid clicks during an active export operation.
 * - Shows clear inline status feedback (exporting, success, warnings, error).
 */

import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileJson,
  Printer,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronDown,
  AlertTriangle,
} from 'lucide-react';
import { DropdownMenu } from '../overlay/DropdownMenu';
import { ResearchButton } from '../ui/ResearchButton';
import {
  EXPORT_SCOPE_LABELS,
  buildCsvExport,
  buildJsonExport,
  buildXlsxExport,
  printExportReport,
  triggerFileDownload,
  triggerMultipleFileDownloads,
  type ExportFormat,
  type ExportResult,
  type ExportScope,
  type ExportScopeOption,
  type PrintHtmlOptions,
  type XlsxExportOptions,
} from '../../export';

export interface ExportMenuProps {
  /** Available export scopes (e.g., filtered, all, current-page, selected) */
  scopes: ExportScopeOption[];
  /** Formats supported for this lab's data type */
  supportedFormats?: ExportFormat[];
  /** Initial selected scope; defaults to the first enabled scope */
  defaultScope?: ExportScope;
  /** Button label override */
  buttonLabel?: string;
  /** Optional custom filename stem (sanitized automatically) */
  fileName?: string;
  /** Optional XLSX workbook options */
  xlsxOptions?: XlsxExportOptions;
  /** Optional print configuration */
  printOptions?: PrintHtmlOptions;
  /** Button visual variant */
  variant?: 'primary' | 'secondary' | 'quiet' | 'gold';
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
  /** Optional callback fired when an export completes or fails */
  onExportResult?: (result: ExportResult) => void;
}

const FORMAT_META: Record<
  ExportFormat,
  { label: string; desc: string; icon: React.ComponentType<{ className?: string }> }
> = {
  xlsx: {
    label: 'Excel (.xlsx)',
    desc: 'مصنّف حقيقي بأوراق عمل متعددة RTL وتصفية تلقائية وأرقام أصلية',
    icon: FileSpreadsheet,
  },
  csv: {
    label: 'CSV (نص جدولي)',
    desc: 'UTF-8 BOM مع رؤوس أعمدة في الصف الأول وحماية الصيغ',
    icon: FileSpreadsheet,
  },
  json: {
    label: 'JSON (بيانات منظمة)',
    desc: 'بنية قياسية كاملة تشمل القيم الأصلية وبيانات التقرير',
    icon: FileJson,
  },
  'print-pdf': {
    label: 'طباعة / حفظ PDF',
    desc: 'تقرير عربي RTL بخطوط المصحف عبر نافذة الطباعة',
    icon: Printer,
  },
};

export const ExportMenu: React.FC<ExportMenuProps> = ({
  scopes,
  supportedFormats = ['xlsx', 'csv', 'json', 'print-pdf'],
  defaultScope,
  buttonLabel = 'تصدير النتائج',
  fileName,
  xlsxOptions,
  printOptions,
  variant = 'secondary',
  size = 'sm',
  disabled = false,
  className = '',
  onExportResult,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isExportingRef = useRef(false);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const initialScope = useMemo<ExportScope>(() => {
    if (defaultScope && scopes.some((s) => s.scope === defaultScope && !s.disabled)) {
      return defaultScope;
    }
    const firstEnabled = scopes.find((s) => !s.disabled && s.count > 0) ?? scopes.find((s) => !s.disabled) ?? scopes[0];
    return firstEnabled?.scope ?? 'all';
  }, [defaultScope, scopes]);

  const [selectedScope, setSelectedScope] = useState<ExportScope>(initialScope);
  const [activeFormat, setActiveFormat] = useState<ExportFormat | null>(null);
  const [status, setStatus] = useState<
    | { kind: 'idle' }
    | { kind: 'working'; format: ExportFormat; message: string }
    | { kind: 'success'; format: ExportFormat; message: string; warnings: string[] }
    | { kind: 'error'; format: ExportFormat; message: string }
  >({ kind: 'idle' });

  // Keep selected scope valid if dynamic scopes change (e.g., selection cleared)
  useEffect(() => {
    const current = scopes.find((s) => s.scope === selectedScope);
    if (!current || current.disabled) {
      setSelectedScope(initialScope);
    }
  }, [scopes, selectedScope, initialScope]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  const activeScopeOption = useMemo(
    () => scopes.find((s) => s.scope === selectedScope) ?? scopes[0],
    [scopes, selectedScope]
  );

  const reportStatus = useCallback(
    (result: ExportResult) => {
      onExportResult?.(result);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);

      if (result.ok) {
        const formatLabel =
          result.format === 'xlsx'
            ? 'Excel (.xlsx)'
            : result.format === 'csv'
            ? 'CSV'
            : result.format === 'json'
            ? 'JSON'
            : 'طباعة / حفظ PDF';
        const multiNote =
          result.fileCount && result.fileCount > 1 ? ` (${result.fileCount} ملفات)` : '';
        setStatus({
          kind: 'success',
          format: result.format,
          message: `تم تجهيز ${formatLabel}${multiNote}: ${result.exportedCount.toLocaleString('en-US')} سجل.`,
          warnings: result.warnings,
        });
      } else if (result.ok === false) {
        setStatus({
          kind: 'error',
          format: result.format,
          message: result.error,
        });
      }
    },
    [onExportResult]
  );

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      if (isExportingRef.current || !activeScopeOption || activeScopeOption.disabled || activeScopeOption.count <= 0) return;
      isExportingRef.current = true;
      setActiveFormat(format);
      setStatus({
        kind: 'working',
        format,
        message: format === 'xlsx' ? 'جاري تجهيز مصنّف Excel (.xlsx)...' : 'جاري تجهيز البيانات...',
      });

      try {
        const payload = await activeScopeOption.buildPayload();

        if (format === 'xlsx') {
          const bundle = await buildXlsxExport(payload, { ...xlsxOptions, fileName });
          triggerFileDownload(bundle.file);
          reportStatus({
            ok: true,
            format: 'xlsx',
            filename: bundle.file.filename,
            fileCount: 1,
            byteSize: bundle.file.byteSize,
            exportedCount: bundle.metadata.exportedCount,
            warnings: bundle.warnings,
          });
        } else if (format === 'csv') {
          const bundle = buildCsvExport(payload, { fileName });
          if (bundle.files.length === 1) {
            triggerFileDownload(bundle.primary);
          } else {
            await triggerMultipleFileDownloads(bundle.files);
          }
          const totalRows = bundle.files.reduce((sum, f) => sum + f.rowCount, 0);
          reportStatus({
            ok: true,
            format: 'csv',
            filename: bundle.primary.filename,
            fileCount: bundle.files.length,
            byteSize: bundle.files.reduce((sum, f) => sum + f.byteSize, 0),
            exportedCount: payload.metadata.exportedCount || totalRows,
            warnings: bundle.warnings,
          });
        } else if (format === 'json') {
          const bundle = buildJsonExport(payload, { fileName });
          triggerFileDownload(bundle.file);
          reportStatus({
            ok: true,
            format: 'json',
            filename: bundle.file.filename,
            fileCount: 1,
            byteSize: bundle.file.byteSize,
            exportedCount: bundle.metadata.exportedCount,
            warnings: bundle.warnings,
          });
        } else {
          const printResult = await printExportReport(payload, printOptions);
          reportStatus(printResult);
        }
      } catch (err) {
        reportStatus({
          ok: false,
          format,
          error: err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء التصدير.',
        });
      } finally {
        isExportingRef.current = false;
        setActiveFormat(null);
      }
    },
    [activeScopeOption, fileName, xlsxOptions, printOptions, reportStatus]
  );

  const hasValidScope = Boolean(activeScopeOption && !activeScopeOption.disabled && activeScopeOption.count > 0);
  const isBusy = activeFormat !== null;

  return (
    <div className={`inline-flex items-center ${className}`}>
      <ResearchButton
        ref={triggerRef as React.RefObject<HTMLButtonElement>}
        type="button"
        variant={variant}
        size={size}
        disabled={disabled || scopes.length === 0}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        icon={
          isBusy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1A5C5C] dark:text-[#C5A16A]" />
          ) : (
            <Download className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
          )
        }
      >
        <span>{buttonLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
        />
      </ResearchButton>

      <DropdownMenu
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        placement="bottom-end"
        width={330}
        estimatedHeight={380}
        ariaLabel="خيارات تصدير النتائج"
      >
        <div
          dir="rtl"
          className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-lg overflow-hidden font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]"
        >
          {/* Scope Selector */}
          <div className="p-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F4F0E7]/60 dark:bg-[#121C1B]/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                نطاق البيانات المصدّرة
              </span>
              {activeScopeOption && (
                <span className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                  {activeScopeOption.count.toLocaleString('en-US')} /{' '}
                  {activeScopeOption.totalAvailableCount.toLocaleString('en-US')}
                </span>
              )}
            </div>

            {scopes.length > 1 ? (
              <div className="space-y-1.5" role="radiogroup" aria-label="اختيار نطاق التصدير">
                {scopes.map((opt) => {
                  const isSelected = opt.scope === selectedScope;
                  const label = opt.label || EXPORT_SCOPE_LABELS[opt.scope];
                  return (
                    <label
                      key={opt.scope}
                      className={`flex items-start gap-2 p-2 rounded-[6px] border text-xs transition-colors ${
                        opt.disabled
                          ? 'opacity-50 cursor-not-allowed border-transparent'
                          : isSelected
                          ? 'bg-[#FFFFFF] dark:bg-[#1F2F2E] border-[#1A5C5C] dark:border-[#C5A16A] cursor-pointer'
                          : 'bg-transparent border-[#DED8C9]/70 dark:border-[#33433F] hover:bg-[#FFFFFF]/70 dark:hover:bg-[#1E2D2C] cursor-pointer'
                      }`}
                    >
                      <input
                        type="radio"
                        name="export-scope"
                        value={opt.scope}
                        checked={isSelected}
                        disabled={opt.disabled || isBusy}
                        onChange={() => {
                          setSelectedScope(opt.scope);
                          setStatus({ kind: 'idle' });
                        }}
                        className="mt-0.5 accent-[#1A5C5C] dark:accent-[#C5A16A]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium truncate">{label}</span>
                          <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC] shrink-0">
                            {opt.count.toLocaleString('en-US')}
                          </span>
                        </div>
                        {opt.description && (
                          <p className="text-[10.5px] text-[#53605E] dark:text-[#9CB0AC] mt-0.5">
                            {opt.description}
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : (
              activeScopeOption && (
                <div className="text-xs text-[#364543] dark:text-[#C8D4D1]">
                  {activeScopeOption.label || EXPORT_SCOPE_LABELS[activeScopeOption.scope]}
                  {activeScopeOption.scope === 'current-page' &&
                    activeScopeOption.count < activeScopeOption.totalAvailableCount && (
                      <span className="block text-[10.5px] text-[#9E5D4E] dark:text-[#E5A393] mt-0.5">
                        تنبيه: يشمل هذا التصدير الصفحة المعروضة فقط.
                      </span>
                    )}
                </div>
              )
            )}
          </div>

          {/* Supported Formats */}
          <div className="p-2 space-y-1" role="menu">
            {supportedFormats.map((fmt) => {
              const meta = FORMAT_META[fmt];
              const Icon = meta.icon;
              const isThisBusy = activeFormat === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  role="menuitem"
                  disabled={!hasValidScope || isBusy}
                  onClick={() => void handleExport(fmt)}
                  className="w-full flex items-start gap-2.5 p-2.5 rounded-[6px] text-right transition-colors cursor-pointer hover:bg-[#EFEAE0] dark:hover:bg-[#1E2D2C] disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span className="mt-0.5 p-1.5 rounded-[5px] bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                    {isThisBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Icon className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-bold">{meta.label}</span>
                    <span className="block text-[10.5px] text-[#53605E] dark:text-[#9CB0AC] mt-0.5 leading-snug">
                      {meta.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Status Feedback Banner */}
          {status.kind !== 'idle' && (
            <div
              role="status"
              aria-live="polite"
              className={`px-3 py-2.5 border-t text-[11px] space-y-1 ${
                status.kind === 'success'
                  ? 'bg-[#EEF6F2] dark:bg-[#142923] border-[#B6D8C9] dark:border-[#2B5A4C] text-[#14532D] dark:text-[#A7F3D0]'
                  : status.kind === 'error'
                  ? 'bg-[#FDF2F2] dark:bg-[#2E1A1A] border-[#F0C4C4] dark:border-[#5E2D2D] text-[#991B1B] dark:text-[#FCA5A5]'
                  : 'bg-[#F4F0E7] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#364543] dark:text-[#C8D4D1]'
              }`}
            >
              <div className="flex items-start gap-1.5">
                {status.kind === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                {status.kind === 'error' && <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                {status.kind === 'working' && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 mt-0.5" />}
                <span className="font-medium leading-snug">{status.message}</span>
              </div>
              {status.kind === 'success' && status.warnings.length > 0 && (
                <ul className="space-y-1 max-h-36 overflow-y-auto pt-0.5 text-[10px] text-[#7A561E] dark:text-[#E7C992]">
                  {status.warnings.map((warning, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 leading-snug">
                      <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{warning}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </DropdownMenu>
    </div>
  );
};
