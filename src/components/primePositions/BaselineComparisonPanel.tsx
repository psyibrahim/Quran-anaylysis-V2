import React from 'react';
import { BarChart3, Info } from 'lucide-react';
import {
  BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE,
  BaselineComparisonResult,
} from '../../utils/primePositionsEngine';

interface BaselineComparisonPanelProps {
  comparison: BaselineComparisonResult;
  testId: string;
  subjectLabel: 'الفرضية' | 'العلاقة';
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
}) => {
  const isBlockedDefinition =
    comparison.status === 'invalid_definition' || comparison.status === 'circular_definition';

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
            ? `الفرق الوصفي بين النسبتين: ${formatSignedPercentagePoints(
                comparison.differencePercentagePoints
              )} نقطة مئوية`
            : isBlockedDefinition
              ? 'المقارنة المرجعية غير متاحة لهذا التعريف'
              : BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE}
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
              <span>عدد العناصر:</span>
              <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                {comparison.primeGroup.totalCount.toLocaleString()}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
              <span>المطابقة لـ{subjectLabel}:</span>
              <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                {comparison.primeGroup.matchedCount.toLocaleString()}
              </strong>
            </div>
            <div className="pt-1 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between gap-2">
              <span className="text-[#4D6260] dark:text-[#8B9B96]">نسبة المطابقة:</span>
              <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                {comparison.primeGroup.hasEnoughElements &&
                comparison.primeGroup.matchRate !== null
                  ? `${comparison.primeGroup.matchRate.toFixed(2)}%`
                  : BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE}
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
              <span>عدد العناصر:</span>
              <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                {comparison.nonPrimeGroup.totalCount.toLocaleString()}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
              <span>المطابقة لـ{subjectLabel}:</span>
              <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                {comparison.nonPrimeGroup.matchedCount.toLocaleString()}
              </strong>
            </div>
            <div className="pt-1 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between gap-2">
              <span className="text-[#4D6260] dark:text-[#8B9B96]">نسبة المطابقة:</span>
              <strong className="font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                {comparison.nonPrimeGroup.hasEnoughElements &&
                comparison.nonPrimeGroup.matchRate !== null
                  ? `${comparison.nonPrimeGroup.matchRate.toFixed(2)}%`
                  : BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE}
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
              <span>إجمالي المجتمع الكامل:</span>
              <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                {comparison.fullPopulation.totalCount.toLocaleString()}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2 text-[#162E2D] dark:text-[#B7C1BC]">
              <span>المطابقة في المجتمع:</span>
              <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                {comparison.fullPopulation.matchedCount.toLocaleString()}
                {comparison.fullPopulation.hasEnoughElements &&
                comparison.fullPopulation.matchRate !== null
                  ? ` (${comparison.fullPopulation.matchRate.toFixed(2)}%)`
                  : ''}
              </strong>
            </div>
            <div className="pt-1 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between gap-2">
              <span className="text-[#4D6260] dark:text-[#8B9B96]">الفرق الوصفي:</span>
              <strong className="font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                {comparison.isComparable && comparison.differencePercentagePoints !== null
                  ? `${formatSignedPercentagePoints(comparison.differencePercentagePoints)} نقطة مئوية`
                  : BASELINE_INSUFFICIENT_ELEMENTS_MESSAGE}
              </strong>
            </div>
          </div>
        </div>
      )}

      <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] flex items-start gap-1.5 leading-relaxed">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>{comparison.methodologyNote}</span>
      </p>
    </div>
  );
};
