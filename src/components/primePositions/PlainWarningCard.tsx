import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  HelpCircle,
  Info,
  Layers,
  Wrench,
} from 'lucide-react';
import { PlainWarningExplanation } from './warningExplanations';

export type PlainWarningTone = 'error' | 'warning' | 'info';

interface PlainWarningCardProps {
  explanation: PlainWarningExplanation;
  tone: PlainWarningTone;
  prefixLabel?: string;
  dataTestId?: string;
  compact?: boolean;
  hideQuickFix?: boolean;
  detailsLabel?: string;
  extraSummaryContent?: React.ReactNode;
  iconKind?: 'alert' | 'circle' | 'layers' | 'info';
  className?: string;
}

const TONE_BOX_CLASSES: Record<PlainWarningTone, string> = {
  error:
    'border-[#BE123C]/50 bg-[#FFF5F6] dark:bg-[#231418] text-[#9F1239] dark:text-[#FDA4AF]',
  warning:
    'border-[#B45309]/45 bg-[#FEF3C7]/60 dark:bg-[#2A2011] text-[#92400E] dark:text-[#FCD34D]',
  info:
    'border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#14201F] text-[#122B2A] dark:text-[#E5ECE9]',
};

const TONE_TITLE_CLASSES: Record<PlainWarningTone, string> = {
  error: 'text-[#881337] dark:text-[#FFE4E6]',
  warning: 'text-[#78350F] dark:text-[#FEF3C7]',
  info: 'text-[#1A5C5C] dark:text-[#79A9A0]',
};

const TONE_BUTTON_CLASSES: Record<PlainWarningTone, string> = {
  error:
    'border-[#BE123C]/45 bg-[#FFFFFF] dark:bg-[#121C1B] text-[#9F1239] dark:text-[#FDA4AF] hover:bg-[#BE123C]/10',
  warning:
    'border-[#B45309]/45 bg-[#FBF9F2] dark:bg-[#172322] text-[#78350F] dark:text-[#FCD34D] hover:bg-[#B45309]/10',
  info:
    'border-[#1A5C5C]/45 dark:border-[#79A9A0]/45 bg-[#FBF9F2] dark:bg-[#172322] text-[#1A5C5C] dark:text-[#79A9A0] hover:bg-[#1A5C5C]/10',
};

const TONE_DETAILS_BG: Record<PlainWarningTone, string> = {
  error: 'border-[#BE123C]/25 bg-[#FFFFFF]/85 dark:bg-[#121C1B]/85 text-[#122B2A] dark:text-[#E5ECE9]',
  warning: 'border-[#B45309]/25 bg-[#FBF9F2]/90 dark:bg-[#121C1B]/85 text-[#122B2A] dark:text-[#E5ECE9]',
  info: 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#121C1B]/85 text-[#122B2A] dark:text-[#E5ECE9]',
};

export const PlainWarningCard: React.FC<PlainWarningCardProps> = ({
  explanation,
  tone,
  prefixLabel,
  dataTestId,
  compact = false,
  hideQuickFix = false,
  detailsLabel = 'لماذا لا يصلح هذا؟ عرض الشرح والمثال',
  extraSummaryContent,
  iconKind,
  className = '',
}) => {
  const resolvedIconKind =
    iconKind ?? (tone === 'error' ? 'alert' : tone === 'warning' ? 'circle' : 'layers');

  const IconComp =
    resolvedIconKind === 'alert'
      ? AlertTriangle
      : resolvedIconKind === 'circle'
        ? AlertCircle
        : resolvedIconKind === 'info'
          ? Info
          : Layers;

  return (
    <div
      data-testid={dataTestId}
      className={`rounded-[6px] border ${compact ? 'px-3 py-2 text-[11px]' : 'px-3.5 py-2.5 text-xs'} space-y-2 ${TONE_BOX_CLASSES[tone]} ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <IconComp className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1 min-w-0 leading-relaxed">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              {prefixLabel && (
                <strong className={`font-bold ${TONE_TITLE_CLASSES[tone]}`}>
                  {prefixLabel}
                </strong>
              )}
              <strong className={`font-bold ${TONE_TITLE_CLASSES[tone]}`}>
                {explanation.plainTitle}
              </strong>
            </div>

            {extraSummaryContent ? (
              extraSummaryContent
            ) : (
              <p className="font-medium leading-relaxed">{explanation.plainSummary}</p>
            )}
          </div>
        </div>

        {!hideQuickFix && explanation.quickFix && (
          <button
            type="button"
            data-testid={dataTestId ? `${dataTestId}-quickfix` : undefined}
            onClick={explanation.quickFix.onApply}
            title={explanation.quickFix.hint}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors self-start ${TONE_BUTTON_CLASSES[tone]}`}
          >
            <Wrench className="w-3 h-3 shrink-0" />
            <span>{explanation.quickFix.label}</span>
          </button>
        )}
      </div>

      <details
        data-testid={dataTestId ? `${dataTestId}-details` : undefined}
        className="text-[11px]"
      >
        <summary className="inline-flex items-center gap-1.5 cursor-pointer font-bold opacity-90 hover:opacity-100 select-none">
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{detailsLabel}</span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        </summary>

        <div
          className={`mt-2 p-2.5 rounded-[6px] border space-y-2 leading-relaxed ${TONE_DETAILS_BG[tone]}`}
        >
          <div>
            <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0] ml-1">
              لماذا تحدث المشكلة؟
            </span>
            <span>{explanation.whyText}</span>
          </div>

          <div>
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] ml-1">
              مثال بالأرقام:
            </span>
            <span>{explanation.exampleText}</span>
          </div>

          <div>
            <span className="font-bold text-[#15803D] dark:text-[#22C55E] ml-1">
              كيف تتجاوزها؟
            </span>
            <span>{explanation.howToFixText}</span>
          </div>

          {explanation.technicalNote && (
            <p className="pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 text-[10px] text-[#53605E] dark:text-[#8B9B96]">
              تفصيل منهجي: {explanation.technicalNote}
            </p>
          )}
        </div>
      </details>
    </div>
  );
};
