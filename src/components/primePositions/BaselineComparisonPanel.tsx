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
}) => {
  const isBlockedDefinition =
    comparison.status === 'invalid_definition' ||
    comparison.status === 'circular_definition' ||
    comparison.status === 'tautological_definition';

  const threshold = normalizeSmallSampleThreshold(smallSampleThreshold);
  const primeSensitivity = assessSmallSampleSensitivity(
    comparison.primeGroup.totalCount,
    threshold,
    'مجموعة المواضع الأولية'
  );
  const nonPrimeSensitivity = assessSmallSampleSensitivity(
    comparison.nonPrimeGroup.totalCount,
    threshold,
    'مجموعة المواضع غير الأولية'
  );
  const smallSampleNotices = [primeSensitivity, nonPrimeSensitivity].filter(
    (item) => item.isSmallSample && item.warningMessage
  );

  const primeUnavailableText =
    comparison.primeGroup.unavailableReason || BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE;
  const nonPrimeUnavailableText =
    comparison.nonPrimeGroup.unavailableReason || BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE;
  const fullUnavailableText =
    comparison.fullPopulation.unavailableReason || BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE;

  return (
    <div
      data-testid={testId}
      className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/70 dark:bg-[#121C1B]/75 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]">
          <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
          <span>خط الأساس الوصفي للمقارنة المرجعية (المواضع الأولية مقابل غير الأولية)</span>
        </div>

        <span
          data-testid={`${testId}-diff-badge`}
          className="text-xs font-mono tabular-nums px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-[#122B2A] dark:text-[#F4F0E7] font-bold"
        >
          {comparison.isComparable && comparison.differencePercentagePoints !== null
            ? `الفرق الوصفي بين النسبتين (الأولية − غير الأولية): ${formatSignedPercentagePoints(
                comparison.differencePercentagePoints
              )} نقطة مئوية`
            : isBlockedDefinition
              ? 'المقارنة المرجعية غير متاحة لهذا التعريف'
              : `غير متاح — ${comparison.unavailableReason || BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE}`}
        </span>
      </div>

      {isBlockedDefinition ? (
        <div
          data-testid={`${testId}-unavailable`}
          className="px-3 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed"
        >
          {comparison.unavailableReason}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {/* Group 1: Prime-positioned elements */}
            <div
              data-testid={`${testId}-prime-group`}
              className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] space-y-1.5"
            >
              <div className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                مجموعة المواضع الأولية
              </div>
              <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
                <span>حجم المجموعة (المقام):</span>
                <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                  {comparison.primeGroup.totalCount.toLocaleString()}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
                <span>المطابقة لـ{subjectLabel}:</span>
                <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                  {comparison.primeGroup.hasEnoughElements
                    ? `${comparison.primeGroup.matchedCount.toLocaleString()} / ${comparison.primeGroup.totalCount.toLocaleString()}`
                    : 'غير متاح (المقام = 0)'}
                </strong>
              </div>
              <div className="pt-1 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between gap-2">
                <span className="text-[#4D6260] dark:text-[#8B9B96]">
                  نسبة المطابقة (من المجموعة الأولية):
                </span>
                <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                  {comparison.primeGroup.hasEnoughElements &&
                  comparison.primeGroup.matchRate !== null
                    ? `${comparison.primeGroup.matchRate.toFixed(2)}%`
                    : `غير متاح — ${primeUnavailableText}`}
                </strong>
              </div>
            </div>

            {/* Group 2: Non-prime-positioned elements (complement) */}
            <div
              data-testid={`${testId}-non-prime-group`}
              className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] space-y-1.5"
            >
              <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                مجموعة المواضع غير الأولية (المكمّلة)
              </div>
              <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
                <span>حجم المجموعة (المقام):</span>
                <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                  {comparison.nonPrimeGroup.totalCount.toLocaleString()}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
                <span>المطابقة لـ{subjectLabel}:</span>
                <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                  {comparison.nonPrimeGroup.hasEnoughElements
                    ? `${comparison.nonPrimeGroup.matchedCount.toLocaleString()} / ${comparison.nonPrimeGroup.totalCount.toLocaleString()}`
                    : 'غير متاح (المقام = 0)'}
                </strong>
              </div>
              <div className="pt-1 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between gap-2">
                <span className="text-[#4D6260] dark:text-[#8B9B96]">
                  نسبة المطابقة (من غير الأولية):
                </span>
                <strong className="font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                  {comparison.nonPrimeGroup.hasEnoughElements &&
                  comparison.nonPrimeGroup.matchRate !== null
                    ? `${comparison.nonPrimeGroup.matchRate.toFixed(2)}%`
                    : `غير متاح — ${nonPrimeUnavailableText}`}
                </strong>
              </div>
            </div>

            {/* Group 3: Full population & descriptive difference */}
            <div
              data-testid={`${testId}-full-population`}
              className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] space-y-1.5"
            >
              <div className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">
                المجتمع الكامل والفرق الوصفي
              </div>
              <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
                <span>إجمالي المجتمع الكامل (المقام):</span>
                <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                  {comparison.fullPopulation.totalCount.toLocaleString()}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
                <span>المطابقة (من المجتمع الكامل):</span>
                <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                  {comparison.fullPopulation.hasEnoughElements &&
                  comparison.fullPopulation.matchRate !== null
                    ? `${comparison.fullPopulation.matchedCount.toLocaleString()} / ${comparison.fullPopulation.totalCount.toLocaleString()} (${comparison.fullPopulation.matchRate.toFixed(2)}%)`
                    : `غير متاح — ${fullUnavailableText}`}
                </strong>
              </div>
              <div className="pt-1 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4D6260] dark:text-[#8B9B96]">
                    الفرق (الأولية − غير الأولية):
                  </span>
                  <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                    {comparison.isComparable && comparison.differencePercentagePoints !== null
                      ? `${formatSignedPercentagePoints(comparison.differencePercentagePoints)} نقطة مئوية`
                      : `غير متاح — ${comparison.unavailableReason || BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE}`}
                  </strong>
                </div>
                {comparison.isComparable &&
                  comparison.primeGroup.matchRate !== null &&
                  comparison.nonPrimeGroup.matchRate !== null && (
                    <div className="text-[10px] font-mono tabular-nums text-[#4D6260] dark:text-[#8B9B96] text-left">
                      ({comparison.primeGroup.matchRate.toFixed(2)}% −{' '}
                      {comparison.nonPrimeGroup.matchRate.toFixed(2)}%)
                    </div>
                  )}
              </div>
            </div>
          </div>

          {smallSampleNotices.length > 0 && (
            <div
              data-testid={`${testId}-small-sample-warning`}
              className="px-3 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs text-[#162E2D] dark:text-[#B7C1BC] space-y-1"
            >
              <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>تنبيه حساسية المقام الصغير في المقارنة المرجعية (الحد التفسيري ≤ {threshold})</span>
              </div>
              {smallSampleNotices.map((notice, idx) => (
                <p key={idx} className="leading-relaxed">
                  {notice.warningMessage}
                </p>
              ))}
              <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
                {DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}
              </p>
            </div>
          )}
        </>
      )}

      <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] flex items-start gap-1.5 leading-relaxed">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>{comparison.methodologyNote}</span>
      </p>
    </div>
  );
};
