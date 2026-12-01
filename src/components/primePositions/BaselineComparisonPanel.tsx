import React from 'react';
import { AlertCircle, BarChart3, Info } from 'lucide-react';
import {
  assessSmallSampleSensitivity,
  BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE,
  BaselineComparisonResult,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  normalizeSmallSampleThreshold,
} from '../../utils/primePositionsEngine';

interface BaselineComparisonPanelProps {
  comparison: BaselineComparisonResult;
  testId: string;
  subjectLabel: 'الفرضية' | 'العلاقة';
  smallSampleThreshold?: number;
  hideDiffSummary?: boolean;
  hideSmallSampleNotices?: boolean;
  hideMethodologyDetails?: boolean;
}

function formatSignedPercentagePoints(diff: number): string {
  if (Math.abs(diff) < 0.0005) {
    return '0.00';
  }
  const absFormatted = Math.abs(diff).toFixed(2);
  return diff > 0 ? `+${absFormatted}` : `−${absFormatted}`;
}

export const BaselineComparisonPanel: React.FC<BaselineComparisonPanelProps> = ({
  comparison,
  testId,
  subjectLabel,
  smallSampleThreshold,
  hideDiffSummary = false,
  hideSmallSampleNotices = false,
  hideMethodologyDetails = false,
}) => {
  const isBlockedDefinition =
    comparison.status === 'invalid_definition' ||
    comparison.status === 'circular_definition' ||
    comparison.status === 'tautological_definition';

  const threshold = normalizeSmallSampleThreshold(smallSampleThreshold);
  const primeSensitivity = assessSmallSampleSensitivity(
    comparison.primeGroup.totalCount,
    threshold,
    'المواضع الأولية'
  );
  const nonPrimeSensitivity = assessSmallSampleSensitivity(
    comparison.nonPrimeGroup.totalCount,
    threshold,
    'المواضع غير الأولية'
  );
  const smallSampleNotices = [primeSensitivity, nonPrimeSensitivity].filter(
    (item) => item.isSmallSample && item.singleItemShiftPercentagePoints !== null
  );

  const tableRows = [
    {
      rowTestId: `${testId}-prime-group`,
      label: 'المواضع الأولية',
      stats: comparison.primeGroup,
      accentClass: 'text-[#1A5C5C] dark:text-[#79A9A0]',
    },
    {
      rowTestId: `${testId}-non-prime-group`,
      label: 'المواضع غير الأولية',
      stats: comparison.nonPrimeGroup,
      accentClass: 'text-[#8C6B37] dark:text-[#C5A16A]',
    },
    {
      rowTestId: `${testId}-full-population`,
      label: 'المجتمع الكامل',
      stats: comparison.fullPopulation,
      accentClass: 'text-[#122B2A] dark:text-[#F4F0E7]',
    },
  ];

  return (
    <div
      data-testid={testId}
      className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/60 dark:bg-[#121C1B]/70 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]">
          <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
          <span>خط الأساس الوصفي للمقارنة المرجعية</span>
        </div>

        {!hideDiffSummary && (
          <span
            data-testid={`${testId}-diff-badge`}
            className="text-xs font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7] font-bold"
          >
            {comparison.isComparable && comparison.differencePercentagePoints !== null
              ? `الفرق الوصفي بين النسبتين (الأولية − غير الأولية): ${formatSignedPercentagePoints(
                  comparison.differencePercentagePoints
                )} نقطة مئوية`
              : isBlockedDefinition
                ? 'المقارنة المرجعية غير متاحة لهذا التعريف'
                : `غير متاح — ${comparison.unavailableReason || BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE}`}
          </span>
        )}
      </div>

      {isBlockedDefinition ? (
        <div
          data-testid={`${testId}-unavailable`}
          className="text-xs text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed"
        >
          {hideDiffSummary && (
            <span className="font-bold text-[#122B2A] dark:text-[#F4F0E7] ml-1.5">
              المقارنة المرجعية غير متاحة لهذا التعريف:
            </span>
          )}
          <span>{comparison.unavailableReason}</span>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto max-w-full rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322]">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/70 dark:bg-[#121C1B]/80 text-[#4D6260] dark:text-[#8B9B96]">
                  <th className="py-2 px-3 font-bold">المجموعة ({subjectLabel})</th>
                  <th className="py-2 px-3 font-bold">عدد التطابقات</th>
                  <th className="py-2 px-3 font-bold">المقام</th>
                  <th className="py-2 px-3 font-bold">النسبة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70">
                {tableRows.map((row) => (
                  <tr key={row.rowTestId} data-testid={row.rowTestId}>
                    <td className={`py-2 px-3 font-bold ${row.accentClass}`}>{row.label}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                      {row.stats.hasEnoughElements ? row.stats.matchedCount.toLocaleString() : '—'}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                      {row.stats.totalCount.toLocaleString()}
                    </td>
                    <td className={`py-2 px-3 font-mono tabular-nums font-bold ${row.accentClass}`}>
                      {row.stats.hasEnoughElements && row.stats.matchRate !== null
                        ? `${row.stats.matchRate.toFixed(2)}%`
                        : 'غير متاح'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!comparison.isComparable && hideDiffSummary && (
            <p className="text-xs text-[#8C6B37] dark:text-[#C5A16A]">
              غير متاح — {comparison.unavailableReason || BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE}
            </p>
          )}

          {!hideSmallSampleNotices && smallSampleNotices.length > 0 && (
            <div
              data-testid={`${testId}-small-sample-warning`}
              className="flex items-start gap-2 text-xs text-[#8C6B37] dark:text-[#C5A16A]"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {smallSampleNotices.map((notice, idx) => (
                  <p key={idx} className="leading-relaxed">
                    عينة صغيرة (المقام = {notice.sampleSize.toLocaleString()}): تغيّر عنصر واحد يبدّل النسبة بمقدار{' '}
                    <span className="font-mono tabular-nums font-bold">
                      {(notice.singleItemShiftPercentagePoints as number).toFixed(2)} نقطة مئوية
                    </span>
                    .
                  </p>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {!hideMethodologyDetails && (
        <details className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
          <summary className="inline-flex items-center gap-1.5 cursor-pointer font-medium hover:text-[#122B2A] dark:hover:text-[#F4F0E7] focus-visible:outline-2 focus-visible:outline-[#1A5C5C]">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>تفاصيل منهجية حول خط الأساس وحد التفسير</span>
          </summary>
          <div className="mt-2 pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-1 leading-relaxed">
            <p>{comparison.methodologyNote}</p>
            {smallSampleNotices.length > 0 && (
              <p>{DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}</p>
            )}
          </div>
        </details>
      )}
    </div>
  );
};
