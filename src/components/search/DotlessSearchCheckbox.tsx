import React from 'react';
import { Check } from 'lucide-react';

interface DotlessSearchCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  testId?: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Accessible heritage-styled checkbox for toggling dotless vs dotted matching
 * right beside search inputs across the app when the dotless standard is active.
 * - checked (✓)   => dotless matching ('dotless')
 * - unchecked ( ) => normal dotted matching ('dotted')
 */
export const DotlessSearchCheckbox: React.FC<DotlessSearchCheckboxProps> = ({
  checked,
  onChange,
  testId = 'dotless-search-checkbox',
  label = 'بلا تنقيط',
  compact = false,
  className = '',
}) => {
  return (
    <label
      data-testid={testId}
      data-checked={checked ? 'true' : 'false'}
      title={checked ? 'البحث غير المنقوط مفعّل (ألغِ التحديد للبحث المنقوط)' : 'البحث المنقوط مفعّل (حدّد لتفعيل البحث بلا تنقيط)'}
      className={`inline-flex items-center gap-1.5 select-none cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] border transition-colors duration-150 font-sans-arabic focus-within:ring-2 focus-within:ring-[#1A5C5C]/40 dark:focus-within:ring-[#C5A16A]/40 ${
        compact ? 'px-2 py-1 text-[11px] min-h-[30px]' : 'px-2.5 py-1.5 text-xs min-h-[32px]'
      } ${
        checked
          ? 'bg-[#1A5C5C]/10 border-[#1A5C5C]/45 text-[#1A5C5C] dark:bg-[#2B7470]/25 dark:border-[#79A9A0]/50 dark:text-[#F4F0E7]'
          : 'bg-[#FBF9F2] border-[#DED8C9] text-[#53605E] hover:border-[#1A5C5C]/40 hover:text-[#0F1419] dark:bg-[#142825] dark:border-[#33433F] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
      } ${className}`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center rounded-[4px] border transition-colors shrink-0 ${
          compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
        } ${
          checked
            ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470]'
            : 'bg-[#FFFFFF] border-[#C9C1AF] dark:bg-[#121C1B] dark:border-[#4A5D57]'
        }`}
      >
        {checked && <Check className={compact ? 'w-2.5 h-2.5 stroke-[3]' : 'w-3 h-3 stroke-[3]'} />}
      </span>
      <span className="font-bold">{label}</span>
    </label>
  );
};
