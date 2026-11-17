import React, { useState } from 'react';
import { MATH_METRICS, MathMetricInfo } from '../data/mathExplanations';
import { useTheme } from '../context/ThemeContext';
import { TermExplainerModal } from './ui/TermExplainerModal';

export interface MathTooltipProps {
  metricId?: keyof typeof MATH_METRICS | string;
  customInfo?: Partial<MathMetricInfo>;
  value?: string | number;
  children: React.ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right' | 'auto';
  showUnderline?: boolean;
  className?: string;
  wrapperClassName?: string;
  as?: 'span' | 'div';
}

/**
 * MathTooltip Component
 * Unified Term Explainer Modal trigger used across the program.
 * When clicked, opens a clean, focused, non-intrusive modal answering:
 * 1. ماذا يعني هذا المصطلح؟
 * 2. كيف توصلنا إلى هذه النتيجة؟
 */
export const MathTooltip: React.FC<MathTooltipProps> = ({
  metricId,
  customInfo,
  value,
  children,
  showUnderline = true,
  className = '',
  wrapperClassName = '',
  as
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [isOpen, setIsOpen] = useState(false);

  const isBlock = as === 'div' || wrapperClassName.includes('w-full') || wrapperClassName.includes('block') || className.includes('flex');
  const Component = as || (isBlock ? 'div' : 'span');

  const metric: MathMetricInfo | undefined = (metricId && MATH_METRICS[metricId]) 
    ? { ...MATH_METRICS[metricId], ...customInfo } 
    : (customInfo as MathMetricInfo | undefined);

  if (!metric) {
    return <>{children}</>;
  }

  const title = metric.name || metricId?.toString() || '';
  const meaning = metric.meaning || metric.interpretation || 'شرح مبسط لمعنى هذا المصطلح الإحصائي واللساني.';
  const howCalculated = metric.howCalculated || metric.methodology || 'القاعدة والمنطق الرياضي المعتمد في حسابه.';

  return (
    <>
      <Component 
        className={`relative ${isBlock ? 'block w-full min-w-0' : 'inline-flex items-center'} ${wrapperClassName}`}
      >
        <span 
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              setIsOpen(true);
            }
          }}
          className={`cursor-pointer transition-all ${isBlock ? (className.includes('flex') ? 'w-full min-w-0' : 'block w-full min-w-0') : 'inline-flex items-center gap-0.5'} select-none ${
            showUnderline 
              ? (isLight 
                  ? 'border-b border-dashed border-[#1A5C5C]/50 hover:border-[#1A5C5C] hover:text-[#1A5C5C]' 
                  : 'border-b border-dashed border-[#C5A16A]/50 hover:border-[#C5A16A] hover:text-[#C5A16A]') 
              : ''
          } ${className}`}
          title={`اضغط لمعرفة معنى «${title}» وطريقة حسابه`}
          aria-label={`عرض شرح مصطلح: ${title}`}
        >
          {children}
        </span>
      </Component>

      {/* Unified Reusable Term Explainer Modal */}
      <TermExplainerModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={title}
        symbol={metric.symbol}
        englishName={metric.englishName}
        statisticalQuestion={metric.statisticalQuestion}
        meaning={meaning}
        howCalculated={howCalculated}
        currentValue={value}
        formula={metric.formula}
        range={metric.range}
      />
    </>
  );
};
