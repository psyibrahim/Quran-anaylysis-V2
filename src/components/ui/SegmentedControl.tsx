import React from 'react';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  count?: number | string;
}

interface SegmentedControlProps<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  fullWidth?: boolean;
  buttonClassName?: string;
  disabled?: boolean;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  size = 'md',
  className = '',
  fullWidth = false,
  buttonClassName = '',
  disabled = false,
}: SegmentedControlProps<T>) {
  const isSm = size === 'sm';
  const isCustomLayout = className.includes('grid') || className.includes('flex-col') || className.includes('flex-wrap');

  return (
    <div
      className={`max-w-full p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] ${
        isCustomLayout ? '' : (fullWidth ? 'flex flex-wrap items-center w-full' : 'inline-flex flex-wrap items-center')
      } ${disabled ? 'opacity-55' : ''} ${className}`}
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => {
              if (!disabled) onChange(opt.value);
            }}
            className={`inline-flex items-center justify-center gap-1.5 font-sans-arabic rounded-[4px] font-medium transition-colors duration-150 ${
              disabled ? 'cursor-not-allowed' : 'cursor-pointer'
            } min-w-0 ${
              fullWidth ? 'flex-1 text-center' : ''
            } ${
              isSm ? 'px-2 py-1 text-xs min-h-[30px]' : 'px-3 py-1.5 text-sm min-h-[36px]'
            } ${
              isSelected
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs dark:bg-[#2B7470]'
                : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
            } ${buttonClassName}`}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span className="leading-snug text-center break-words min-w-0">{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`text-[10px] font-mono tabular-nums px-1 py-0.2 rounded shrink-0 ${
                  isSelected
                    ? 'bg-black/20 text-[#F4F0E7]'
                    : 'bg-[#DED8C9]/50 dark:bg-[#33433F]/60 text-[#53605E] dark:text-[#B7C1BC]'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
