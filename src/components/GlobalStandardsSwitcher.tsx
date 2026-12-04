/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Global Statistical Standards Switcher (Top Navbar Library)
 * Curated, structured 3-section library of Quranic counting standards.
 * Features 6 distinct built-in standards + custom profiles + link to advanced lab.
 */

import React, { useState, useRef, useMemo } from 'react';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useSafeQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import { 
  SlidersHorizontal, 
  ChevronDown, 
  Check, 
  ExternalLink, 
  Sparkles, 
  Layers, 
  BookOpen,
  User,
  X 
} from 'lucide-react';
import { DropdownMenu } from './overlay/DropdownMenu';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';

interface GlobalStandardsSwitcherProps {
  variant?: 'navbar' | 'compact';
  labelMode?: 'auto' | 'full' | 'compact' | 'short';
  align?: 'left' | 'right';
  onOpenFullLab?: () => void;
}

interface StandardMeta {
  shortName: string;
  badge?: string;
  summary: string;
}

const STANDARD_METAS: Record<string, StandardMeta> = {
  preset_baseline_28: {
    shortName: 'المعيار الكانوني المرجعي — 28 حرفاً',
    badge: 'المرجعي الكانوني',
    summary: 'المعيار الأصلي المعتمد للمصحف النشط. يسند (ئ ← ي) و(ؤ ← و)، و(ة ← ت)، و(ى ← ي)، ويستبعد الخنجرية.'
  },
  preset_dotless_categories: {
    shortName: 'معيار رسم المصحف العتيق',
    badge: 'تاريخي عتيق',
    summary: 'دمج الحروف المتماثلة في صور الرسم غير المنقوط: (ب، ت، ث ← ٮ)، (ف، ق ← ڡ)، (ي، ى ← ى)، (ة ← ه)، (ئ ← ي)، (ؤ ← و) مع تفعيل وحدة اللام ألف (لا).'
  },
  preset_independent_hamza_29: {
    shortName: 'معيار الهمزة المستقلة — 29 حرفاً',
    badge: '29 فئة',
    summary: 'فرد الهمزة الصريحة على السطر (ء) كفئة إحصائية مستقلة رقم 29 مع إبقاء همزات المقاعد على مقاعدها.'
  },
  preset_hamza_by_seat: {
    shortName: 'معيار الهمزة بحسب المقعد',
    badge: '29 فئة',
    summary: 'فصل الهمزة على السطر وإسناد ؤ إلى الواو، وئ إلى الياء، والهمزة على الألف إلى الألف بحسب الرسم.'
  },
  preset_independent_special_categories: {
    shortName: 'معيار استقلال الفئات الخاصة — 31 فئة',
    badge: '31 فئة',
    summary: 'فصل التاء المربوطة (ة)، والألف المقصورة (ى)، والهمزة على السطر (ء) في فئات إحصائية مستقلة غير مدمجة.'
  },
  preset_compound_laam_alif: {
    shortName: 'معيار اللام ألف كوحدة مستقلة',
    badge: '29 فئة',
    summary: 'احتساب تسلسل (لا) داخل الكلمة كوحدة مركبة واحدة تخصم من اللام والألف الأصليين دون تكرار أو تجاوز لحدود الكلمات.'
  }
};

const SECTIONS = [
  {
    id: 'historical',
    title: 'المعايير المرجعية والتاريخية',
    description: 'المعيار الكانوني المعتمد ونماذج الرسم العثماني المبكر',
    icon: BookOpen,
    profileIds: ['preset_baseline_28', 'preset_dotless_categories']
  },
  {
    id: 'hamza_structure',
    title: 'معايير بنية الحروف والهمزة',
    description: 'تفكيك مقاعد الهمزات واستقلال الفئات الصوتية والرسمية',
    icon: Sparkles,
    profileIds: ['preset_independent_hamza_29', 'preset_hamza_by_seat', 'preset_independent_special_categories']
  },
  {
    id: 'compound',
    title: 'معايير الوحدات المركبة',
    description: 'حساب التراكيب الخطية كوحدات إحصائية مستقلة',
    icon: Layers,
    profileIds: ['preset_compound_laam_alif']
  }
];

export const GlobalStandardsSwitcher: React.FC<GlobalStandardsSwitcherProps> = ({
  variant = 'navbar',
  labelMode = 'auto',
  align = 'left',
  onOpenFullLab
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { 
    activeProfile, 
    allProfiles, 
    explicitCustomProfiles,
    hasActiveWorkingDraft,
    setActiveProfileId, 
    isBaselineActive 
  } = useStatisticalStandards();
  const corpusCtx = useSafeQuranCorpus();
  const activeBaselineDataset = corpusCtx
    ? (corpusCtx.activeMushaf === 'madani' ? corpusCtx.madaniDataset : corpusCtx.kufiDataset)
    : undefined;
  const baselineTotalUnits =
    activeBaselineDataset?.macroStats?.totalQuranChars ??
    corpusCtx?.macroStats?.totalQuranChars ??
    0;

  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Memoize terminal category count for active profile
  const activeTerminalCount = useMemo(() => {
    return getTerminalCategories(activeProfile).length;
  }, [activeProfile]);

  // Map of profile ID to profile object for fast lookup
  const profileMap = useMemo(() => {
    const map = new Map<string, StatisticalStandardProfile>();
    allProfiles.forEach(p => map.set(p.id, p));
    return map;
  }, [allProfiles]);

  const getProfileButtonLabel = (profile: StatisticalStandardProfile) => {
    const meta = STANDARD_METAS[profile.id];
    let baseLabel = profile.name;
    if (meta) {
      if (profile.id === 'preset_baseline_28') baseLabel = '28 حرفاً (المرجعي)';
      else if (profile.id === 'preset_dotless_categories') baseLabel = 'رسم المصحف العتيق';
      else if (profile.id === 'preset_independent_hamza_29') baseLabel = '29 حرفاً (الهمزة المستقلة)';
      else if (profile.id === 'preset_hamza_by_seat') baseLabel = 'الهمزة بحسب المقعد';
      else if (profile.id === 'preset_independent_special_categories') baseLabel = 'استقلال الفئات الخاصة (31)';
      else if (profile.id === 'preset_compound_laam_alif') baseLabel = 'اللام ألف كوحدة مستقلة';
    } else if (profile.id === 'preset_unified_alif_family') {
      baseLabel = 'توحيد عائلة الألف';
    } else if (profile.id === 'preset_advanced_phonetic') {
      baseLabel = 'صوتي تحليلي متقدم';
    }
    const wordStrategy = profile.wordRules?.tokenizationStrategy;
    if (wordStrategy === 'waw_conjunction') return `${baseLabel} · فصل الواو`;
    if (wordStrategy === 'morphological_clitics') return `${baseLabel} · فصل اللواصق`;
    return baseLabel;
  };

  const wordRuleHint =
    activeProfile.wordRules?.tokenizationStrategy === 'waw_conjunction'
      ? ' · تجزئة: فصل واو العطف فقط'
      : activeProfile.wordRules?.tokenizationStrategy === 'morphological_clitics'
        ? ' · تجزئة: فصل اللواصق'
        : '';

  return (
    <div className="relative inline-block shrink-0">
      {/* Trigger Button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-[6px] text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
          isLight
            ? 'bg-[#FAF8F2] border border-[#DED8C9] text-[#53605E] hover:text-[#0F1419] hover:border-[#1A5C5C]/50'
            : 'bg-[#122B2A] border border-[#235251] text-[#A8BCB9] hover:text-[#F4F0E7] hover:border-[#B8935F]/50'
        } ${!isBaselineActive ? (isLight ? 'ring-1 ring-[#1A5C5C] text-[#1A5C5C] font-semibold' : 'ring-1 ring-[#B8935F] text-[#C5A16A] font-semibold') : ''}`}
        title={`المعيار الإحصائي الحالي: ${activeProfile.name}${hasActiveWorkingDraft ? ' (تعديل نشط)' : ''} (${activeTerminalCount} فئة${wordRuleHint}) - انقر لتغيير المعيار`}
        aria-label="التبديل بين معايير العد الإحصائي"
        aria-expanded={isOpen}
      >
        <SlidersHorizontal className={`w-3.5 h-3.5 shrink-0 ${!isBaselineActive ? (isLight ? 'text-[#1A5C5C]' : 'text-[#C5A16A]') : 'text-[#B8935F]'}`} />

        {labelMode === 'full' ? (
          <span className="font-sans-arabic text-[11px] font-bold whitespace-nowrap">
            {variant === 'compact' ? `المعايير (${activeTerminalCount}ف)` : `المعايير: ${getProfileButtonLabel(activeProfile)}`}
          </span>
        ) : labelMode === 'compact' ? (
          <span className="font-sans-arabic text-[11px] font-bold whitespace-nowrap">
            المعايير ({activeTerminalCount}ف)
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
            <span className="hidden sm:inline xl:hidden font-sans-arabic text-[11px] font-bold whitespace-nowrap">
              المعايير ({activeTerminalCount}ف)
            </span>
            <span className="hidden xl:inline font-sans-arabic text-[11px] font-bold whitespace-nowrap">
              {variant === 'compact' ? `المعايير (${activeTerminalCount}ف)` : `المعايير: ${getProfileButtonLabel(activeProfile)}`}
            </span>
          </>
        )}

        <ChevronDown className={`w-3 h-3 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      <DropdownMenu
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={buttonRef}
        width={380}
        placement={align === 'left' ? 'bottom-start' : 'bottom-end'}
        className="p-2.5 sm:p-3 flex flex-col max-h-[82vh]"
        ariaLabel="مكتبة معايير العد الإحصائي"
      >
        {/* Header */}
        <div className="px-2 py-1.5 mb-2 border-b border-[#EFECE2] dark:border-[#2E4542] flex items-center justify-between shrink-0">
          <div>
            <div className="text-xs font-bold font-sans-arabic text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
              <span>مكتبة معايير العد الإحصائي</span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              6 معايير معتمدة للدراسات البيانية والصوتية
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E3533] cursor-pointer"
              title="إغلاق القائمة"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Profiles Content */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3.5 py-1 px-0.5 overscroll-contain">
          {SECTIONS.map((section, sectionIdx) => {
            const SectionIcon = section.icon;
            return (
              <div key={section.id} className="space-y-1.5">
                {/* Section Header */}
                <div className="px-2 pt-1 flex items-center gap-1.5 text-[11px] font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#C5A16A]">
                  <SectionIcon className="w-3.5 h-3.5 shrink-0 opacity-90" />
                  <span>{section.title}</span>
                </div>

                {/* Section Cards */}
                <div className="space-y-1">
                  {section.profileIds.map(profileId => {
                    const profile = profileMap.get(profileId);
                    if (!profile) return null;

                    const isSelected = profile.id === activeProfile.id;
                    const meta = STANDARD_METAS[profile.id];
                    const terminalCount = getTerminalCategories(profile).length;

                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => {
                          setActiveProfileId(profile.id);
                          setIsOpen(false);
                        }}
                        className={`w-full text-right p-2.5 rounded-lg text-xs font-sans-arabic transition-all flex items-start justify-between gap-2.5 cursor-pointer border ${
                          isSelected
                            ? (isLight
                                ? 'bg-[#E8F1EF] text-[#1A5C5C] font-semibold border-[#1A5C5C]/40 shadow-xs'
                                : 'bg-[#1B3634] text-[#C5A16A] font-semibold border-[#2B7470]/60 shadow-xs')
                            : (isLight
                                ? 'bg-white hover:bg-[#F9F7F1] active:bg-[#EFECE2] border-[#EFECE2] text-[#0F1419]'
                                : 'bg-[#122322] hover:bg-[#192E2C] active:bg-[#1E3533] border-[#223B38] text-[#E0E7E6]')
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {profile.name}
                            </span>
                            {meta?.badge && (
                              <span className={`text-[9.5px] px-1.5 py-0.2 rounded font-sans-arabic font-medium shrink-0 ${
                                profile.id === 'preset_baseline_28'
                                  ? 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:bg-[#C5A16A]/20 dark:text-[#C5A16A]'
                                  : 'bg-slate-200/60 dark:bg-slate-700/50 text-slate-700 dark:text-slate-300'
                              }`}>
                                {meta.badge}
                              </span>
                            )}
                          </div>

                          {/* Short Description */}
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            {profile.id === 'preset_baseline_28' && baselineTotalUnits > 0
                              ? `المعيار الأصلي المعتمد (${baselineTotalUnits.toLocaleString()} حرفاً في المصحف النشط). يسند (ئ ← ي) و(ؤ ← و)، و(ة ← ت)، و(ى ← ي)، ويستبعد الخنجرية.`
                              : (meta?.summary || profile.description)}
                          </p>

                          {/* Dynamic Categories Meta */}
                          <div className="text-[10px] font-mono mt-1.5 flex items-center gap-1.5 text-[#53605E] dark:text-[#8EABA6]">
                            <span className="font-semibold">{terminalCount} فئة إحصائية</span>
                            {profile.id === 'preset_baseline_28' && baselineTotalUnits > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{baselineTotalUnits.toLocaleString()} وحدة إحصائية</span>
                              </>
                            )}
                          </div>
                        </div>

                        {isSelected && (
                          <div className="pt-0.5 shrink-0">
                            <Check className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Section 4: Explicit User-Created Custom Profiles (Hidden for legacy/auto-created entries) */}
          {explicitCustomProfiles.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-[#EFECE2] dark:border-[#2E4542]">
              <div className="px-2 pt-1 flex items-center justify-between text-[11px] font-bold font-sans-arabic text-purple-700 dark:text-purple-300">
                <div className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span>معاييري المخصصة</span>
                </div>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-900/40">
                  {explicitCustomProfiles.length}
                </span>
              </div>

              <div className="space-y-1">
                {explicitCustomProfiles.map(profile => {
                  const isSelected = profile.id === activeProfile.id;
                  const terminalCount = getTerminalCategories(profile).length;

                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => {
                        setActiveProfileId(profile.id);
                        setIsOpen(false);
                      }}
                      className={`w-full text-right p-2.5 rounded-lg text-xs font-sans-arabic transition-all flex items-start justify-between gap-2.5 cursor-pointer border ${
                        isSelected
                          ? (isLight
                              ? 'bg-purple-50 text-purple-900 font-semibold border-purple-400/50 shadow-xs'
                              : 'bg-purple-950/40 text-purple-200 font-semibold border-purple-500/50 shadow-xs')
                          : (isLight
                              ? 'bg-white hover:bg-purple-50/40 border-[#EFECE2] text-[#0F1419]'
                              : 'bg-[#122322] hover:bg-purple-950/20 border-[#223B38] text-[#E0E7E6]')
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {profile.name}
                          </span>
                          <span className="text-[9.5px] px-1.5 py-0.2 rounded font-sans-arabic font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300">
                            مخصص
                          </span>
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed line-clamp-2">
                          {profile.description}
                        </p>
                        <div className="text-[10px] font-mono mt-1 text-[#53605E] dark:text-[#8EABA6]">
                          <span>{terminalCount} فئة إحصائية</span>
                        </div>
                      </div>

                      {isSelected && (
                        <div className="pt-0.5 shrink-0">
                          <Check className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Action */}
        {onOpenFullLab && (
          <div className="pt-2 mt-2 border-t border-[#EFECE2] dark:border-[#2E4542] shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenFullLab();
              }}
              className={`w-full flex items-center justify-center gap-1.5 py-2.5 sm:py-2 rounded-lg text-[11px] font-bold font-sans-arabic transition-colors cursor-pointer ${
                isLight
                  ? 'bg-[#F1ECE0] hover:bg-[#E8E2D4] active:bg-[#DFD8C8] text-[#1A5C5C]'
                  : 'bg-[#18312F] hover:bg-[#1E3F3C] active:bg-[#234845] text-[#C5A16A]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>مختبر المعايير والضبط المتقدم</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        )}
      </DropdownMenu>
    </div>
  );
};
