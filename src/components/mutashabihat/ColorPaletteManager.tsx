import React, { useEffect, useState } from 'react';
import {
  ColorPaletteItem,
  DEFAULT_COLOR_PALETTE,
  UnifiedHighlightRole,
} from '../../types/mutashabihat';
import {
  getUnifiedHighlightStyle,
  resolveUnifiedRoleFromColorId,
} from '../../utils/mutashabihatColorEngine';
import { isDarkThemeActive } from '../../search/cssHighlightRegistry';
import { Palette } from 'lucide-react';

interface ColorPaletteManagerProps {
  palette?: ColorPaletteItem[];
  selectedColorId: string | null;
  onSelectColor: (colorId: string) => void;
  onAddColor?: (color: { name: string; color: string }) => void;
  onUpdateColor?: (colorId: string, patch: { name?: string; color?: string }) => void;
  onDeleteColor?: (colorId: string) => void;
  compact?: boolean;
}

const ROLE_DESCRIPTIONS: Record<UnifiedHighlightRole, string> = {
  shared: 'خلفية خضراء للكلمات المشتركة والمتطابقة',
  deleted: 'تهشير أحمر للكلمات الموجودة في المرجعية والغائبة عن المقارنة',
  added: 'تهشير أزرق للكلمات الموجودة في المقارنة والغائبة عن المرجعية',
};

export const ColorPaletteManager: React.FC<ColorPaletteManagerProps> = ({
  selectedColorId,
  onSelectColor,
  compact = false,
}) => {
  const [isDark, setIsDark] = useState<boolean>(() => isDarkThemeActive());

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(isDarkThemeActive());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  // Always enforce the 3 unified criteria exclusively
  const unifiedItems = DEFAULT_COLOR_PALETTE;

  return (
    <div
      className={`w-full font-sans-arabic rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/80 dark:bg-[#142825]/85 ${
        compact ? 'px-3 py-2 space-y-2' : 'p-3.5 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Palette className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#1A5C5C] dark:text-[#C5A16A]`} />
          <span className={`${compact ? 'text-xs' : 'text-sm'} font-bold text-[#0F1419] dark:text-[#F4F0E7]`}>
            معايير التمييز الموحدة (3)
          </span>
        </div>
        <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
          نظام موحد للتلوين اليدوي وإبراز الفروق الآلي
        </span>
      </div>

      <div className={compact ? 'flex flex-wrap items-center gap-1.5' : 'grid grid-cols-1 sm:grid-cols-3 gap-2'}>
        {unifiedItems.map((item) => {
          const role = resolveUnifiedRoleFromColorId(item.id) || 'shared';
          const isSelected = selectedColorId === item.id;
          const swatchStyle = getUnifiedHighlightStyle(role, isDark);

          return (
            <button
              key={item.id}
              type="button"
              data-testid={`unified-criterion-${role}`}
              onClick={() => onSelectColor(item.id)}
              title={ROLE_DESCRIPTIONS[role]}
              className={`rounded-[6px] border transition-colors cursor-pointer flex items-center gap-2 text-right ${
                compact ? 'px-2.5 py-1.5 text-xs' : 'p-2.5 text-xs'
              } ${
                isSelected
                  ? 'border-[#1A5C5C] dark:border-[#C5A16A] ring-1 ring-[#1A5C5C]/30 dark:ring-[#C5A16A]/35 bg-[#E8F1EF] dark:bg-[#183130] font-bold'
                  : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]'
              }`}
            >
              <span
                aria-hidden="true"
                className="w-5 h-4 rounded-[3px] border border-[#C9BFA9] dark:border-[#3E524D] shrink-0"
                style={swatchStyle}
              />
              <span className={`text-xs text-[#0F1419] dark:text-[#F4F0E7] ${isSelected ? 'font-bold' : 'font-medium'}`}>
                {item.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
