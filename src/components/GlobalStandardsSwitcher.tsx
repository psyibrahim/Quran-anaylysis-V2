/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Minimalist Global Statistical Standards Switcher (Top Navbar)
 * Displays only essential information & controls:
 * - Active standard name and type (افتراضي / بدون تنقيط / معيار مخصص)
 * - Concise flat switcher for primary & user custom standards
 * - Direct synchronized Laam-Alif (لا) independent unit toggle
 * - Direct link to open the full Statistical Standards Lab
 */

import React, { useState, useRef, useMemo } from 'react';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useTheme } from '../context/ThemeContext';
import {
  SlidersHorizontal,
  ChevronDown,
  Check,
  ExternalLink,
  X,
} from 'lucide-react';
import { DropdownMenu } from './overlay/DropdownMenu';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  getTerminalCategories,
} from '../utils/statisticalStandardsEngine';
import { getStandardDisplayMeta } from './standards/constants';

interface GlobalStandardsSwitcherProps {
  variant?: 'navbar' | 'compact';
  labelMode?: 'auto' | 'full' | 'compact' | 'short';
  align?: 'left' | 'right';
  onOpenFullLab?: () => void;
}

export const GlobalStandardsSwitcher: React.FC<GlobalStandardsSwitcherProps> = ({
  variant = 'navbar',
  labelMode = 'auto',
  align = 'left',
  onOpenFullLab,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const {
    activeProfile,
    builtInProfiles,
    explicitCustomProfiles,
    hasActiveWorkingDraft,
    isBaselineActive,
    isLaamAlifEnabled,
    setActiveProfileId,
    toggleLaamAlif,
  } = useStatisticalStandards();

  const [isOpen, setIsOpen] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const activeTerminalCount = useMemo(
    () => getTerminalCategories(activeProfile).length,
    [activeProfile]
  );

  const activeMeta = useMemo(
    () => getStandardDisplayMeta(activeProfile),
    [activeProfile]
  );

  // Minimalist list: Default + Dotless + Explicit user custom standards
  // (If an advanced Level 2 preset is currently active, include it cleanly without expanding all presets)
  const switcherOptions = useMemo(() => {
    const baseline =
      builtInProfiles.find((p) => p.id === BASELINE_STANDARD_PROFILE.id) ||
      BASELINE_STANDARD_PROFILE;
    const dotless =
      builtInProfiles.find((p) => p.id === DOTLESS_CATEGORIES_PROFILE.id) ||
      DOTLESS_CATEGORIES_PROFILE;

    const list: StatisticalStandardProfile[] = [baseline, dotless, ...explicitCustomProfiles];

    if (
      activeProfile.isBuiltIn &&
      activeProfile.id !== BASELINE_STANDARD_PROFILE.id &&
      activeProfile.id !== DOTLESS_CATEGORIES_PROFILE.id
    ) {
      list.push(activeProfile);
    }

    return list;
  }, [builtInProfiles, explicitCustomProfiles, activeProfile]);

  const handleSelectProfile = (profileId: string) => {
    setMutationError(null);
    setActiveProfileId(profileId);
    setIsOpen(false);
  };

  const handleToggleLaamAlif = () => {
    const res = toggleLaamAlif();
    if (!res.success) {
      setMutationError(res.error || 'تعذر تحديث قاعدة اللام ألف');
      return;
    }
    setMutationError(null);
  };

  const wordStrategy = activeProfile.wordRules?.tokenizationStrategy;
  const wordRuleShortHint =
    wordStrategy === 'waw_conjunction'
      ? ' · فصل الواو المتصلة'
      : wordStrategy === 'morphological_clitics'
        ? ' · فصل اللواصق'
        : '';

  const triggerCompactText = `المعيار: ${activeMeta.shortLabel}`;
  const triggerFullText =
    variant === 'compact'
      ? `المعايير (${activeTerminalCount}ف)`
      : `${activeMeta.displayName}${isLaamAlifEnabled ? ' · لا' : ''}${wordRuleShortHint}`;

  return (
    <div className="relative inline-block shrink-0">
      {/* Trigger Button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setMutationError(null);
          setIsOpen((prev) => !prev);
        }}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-[6px] text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
          isLight
            ? 'bg-transparent border border-[#DED8C9] text-[#53605E] hover:text-[#0F1419] hover:bg-[#EFECE2]/65 hover:border-[#1A5C5C]/45'
            : 'bg-transparent border border-[#243633] text-[#A8BCB9] hover:text-[#F4F0E7] hover:bg-[#162726] hover:border-[#C5A16A]/45'
        } ${
          !isBaselineActive
            ? isLight
              ? 'border-[#1A5C5C]/60 text-[#1A5C5C] font-semibold'
              : 'border-[#C5A16A]/60 text-[#C5A16A] font-semibold'
            : ''
        }`}
        title={`المعيار النشط: ${activeMeta.displayName} (${activeMeta.typeLabel}) · ${activeTerminalCount} فئة${isLaamAlifEnabled ? ' · اللام ألف مفعّل' : ''}`}
        aria-label="التبديل بين معايير العد الإحصائي"
        aria-expanded={isOpen}
      >
        <SlidersHorizontal
          className={`w-3.5 h-3.5 shrink-0 ${
            !isBaselineActive
              ? isLight
                ? 'text-[#1A5C5C]'
                : 'text-[#C5A16A]'
              : 'text-[#B8935F]'
          }`}
        />

        {labelMode === 'full' ? (
          <span className="font-sans-arabic text-[11px] font-bold whitespace-nowrap max-w-[180px] truncate">
            {triggerFullText}
          </span>
        ) : labelMode === 'compact' ? (
          <span className="font-sans-arabic text-[11px] font-bold whitespace-nowrap max-w-[130px] truncate">
            {triggerCompactText}
          </span>
        ) : labelMode === 'short' ? (
          <span className="font-sans-arabic text-[11px] font-bold whitespace-nowrap">
            المعايير
          </span>
        ) : (
          <>
            <span className="sm:hidden font-sans-arabic text-[11px] font-bold whitespace-nowrap">
              المعايير
            </span>
            <span className="hidden sm:inline xl:hidden font-sans-arabic text-[11px] font-bold whitespace-nowrap max-w-[130px] truncate">
              {triggerCompactText}
            </span>
            <span className="hidden xl:inline font-sans-arabic text-[11px] font-bold whitespace-nowrap max-w-[180px] truncate">
              {triggerFullText}
            </span>
          </>
        )}

        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Minimalist Dropdown Menu */}
      <DropdownMenu
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={buttonRef}
        width={320}
        estimatedHeight={340}
        placement={align === 'left' ? 'bottom-start' : 'bottom-end'}
        className="p-3 flex flex-col gap-2.5 max-h-[82vh]"
        ariaLabel="إعدادات المعيار الإحصائي"
      >
        {/* 1. Active Standard Summary */}
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#EFECE2] dark:border-[#2E4542]">
          <div className="min-w-0 space-y-1">
            <div className="text-[11px] text-[#53605E] dark:text-[#8EABA6]">
              المعيار الإحصائي النشط
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <strong className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">
                {activeMeta.displayName}
              </strong>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-[4px] font-medium shrink-0 ${
                  activeMeta.kind === 'custom'
                    ? isLight
                      ? 'bg-[#8C6B37]/12 text-[#8C6B37]'
                      : 'bg-[#C5A16A]/20 text-[#C5A16A]'
                    : isLight
                      ? 'bg-[#1A5C5C]/12 text-[#1A5C5C]'
                      : 'bg-[#2B7470]/30 text-[#79A9A0]'
                }`}
              >
                {activeMeta.typeLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-[10.5px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
              <span>{activeTerminalCount} فئة</span>
              {hasActiveWorkingDraft && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">
                    تعديل نشط
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#8EABA6] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2]/70 dark:hover:bg-[#1E3533] cursor-pointer shrink-0"
            title="إغلاق القائمة"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Concise Standards Switcher */}
        <div className="space-y-1">
          {switcherOptions.map((profile) => {
            const isSelected = profile.id === activeProfile.id;
            const meta = getStandardDisplayMeta(profile);
            const terminalCount = getTerminalCategories(profile).length;

            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => handleSelectProfile(profile.id)}
                className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-[6px] text-right text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors border ${
                  isSelected
                    ? isLight
                      ? 'bg-[#E8F1EF] border-[#1A5C5C]/40 text-[#1A5C5C] font-bold'
                      : 'bg-[#1B3634] border-[#2B7470]/60 text-[#C5A16A] font-bold'
                    : isLight
                      ? 'bg-[#FAF8F2] hover:bg-[#F1ECE0] border-transparent text-[#0F1419]'
                      : 'bg-[#122322] hover:bg-[#192E2C] border-transparent text-[#E0E7E6]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="truncate">{meta.displayName}</span>
                  <span className="text-[10px] font-normal text-[#53605E] dark:text-[#8EABA6] shrink-0">
                    ({meta.typeLabel})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8EABA6]">
                    {terminalCount}ف
                  </span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* 3. Direct Laam-Alif Control */}
        <div className="pt-2.5 border-t border-[#EFECE2] dark:border-[#2E4542] space-y-1.5">
          {mutationError && (
            <div
              role="alert"
              className="p-2 rounded-[6px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/30 text-[11px] font-bold text-[#824436] dark:text-[#C48475]"
            >
              {mutationError}
            </div>
          )}

          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                احتساب اللام ألف (لا) كوحدة إحصائية مستقلة
              </div>
              <div className="text-[10.5px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed mt-0.5">
                {isLaamAlifEnabled
                  ? 'مفعّل: تُحسب «لا» وحدة مستقلة وتُخصم من اللام والألف.'
                  : 'معطّل: تُحسب مكونات «لا» ضمن اللام والألف وفق قواعد المعيار.'}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isLaamAlifEnabled}
              aria-label="احتساب اللام ألف (لا) كوحدة إحصائية مستقلة"
              onClick={handleToggleLaamAlif}
              className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-[6px] border text-[11px] font-bold cursor-pointer transition-colors ${
                isLaamAlifEnabled
                  ? isLight
                    ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#FBF9F2]'
                    : 'bg-[#2B7470] border-[#2B7470] text-[#F4F0E7]'
                  : isLight
                    ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#53605E] hover:bg-[#F1ECE0]'
                    : 'bg-[#122322] border-[#33433F] text-[#B7C1BC] hover:bg-[#192E2C]'
              }`}
            >
              <span>{isLaamAlifEnabled ? 'مفعّل' : 'معطّل'}</span>
            </button>
          </div>
        </div>

        {/* 4. Clear Access to Statistical Standards Lab */}
        {onOpenFullLab && (
          <div className="pt-2 border-t border-[#EFECE2] dark:border-[#2E4542]">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenFullLab();
              }}
              className={`w-full min-h-[38px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-[6px] text-xs font-bold font-sans-arabic transition-colors cursor-pointer ${
                isLight
                  ? 'bg-[#F1ECE0] hover:bg-[#E8E2D4] text-[#1A5C5C]'
                  : 'bg-[#18312F] hover:bg-[#1E3F3C] text-[#C5A16A]'
              }`}
            >
              <span>مختبر المعايير الإحصائية</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        )}
      </DropdownMenu>
    </div>
  );
};
