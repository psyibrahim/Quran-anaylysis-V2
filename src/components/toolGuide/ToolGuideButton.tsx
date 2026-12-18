import React from 'react';
import { HelpCircle } from 'lucide-react';
import { ActiveTab } from '../../types';
import { useToolGuide } from '../../context/ToolGuideContext';

interface ToolGuideButtonProps {
  toolId?: ActiveTab | string;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'outline' | 'ghost' | 'solid';
  tooltipText?: string;
  className?: string;
}

export const ToolGuideButton: React.FC<ToolGuideButtonProps> = ({
  toolId,
  label = 'دليل الأداة',
  size = 'md',
  variant = 'outline',
  tooltipText,
  className = ''
}) => {
  const { openGuide } = useToolGuide();

  const sizeClasses = {
    sm: 'px-2 py-1 text-xs gap-1',
    md: 'px-2.5 py-1.5 text-xs gap-1.5',
    lg: 'px-3 py-2 text-sm gap-2'
  }[size];

  const variantClasses = {
    outline: 'bg-transparent border border-transparent hover:border-[#DED8C9] dark:hover:border-[#253A37] hover:bg-[#EFECE2]/70 dark:hover:bg-[#172826] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]',
    ghost: 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-black/5 dark:hover:bg-white/5',
    solid: 'bg-[#1A5C5C] text-white hover:bg-[#236868]'
  }[variant];

  return (
    <button
      type="button"
      onClick={() => openGuide(toolId as ActiveTab)}
      className={`inline-flex items-center rounded-[6px] font-bold font-sans-arabic transition-colors cursor-pointer ${sizeClasses} ${variantClasses} ${className}`}
      title={tooltipText || label}
      aria-label={label}
    >
      <HelpCircle className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
      <span className="font-sans-arabic">{label}</span>
    </button>
  );
};
