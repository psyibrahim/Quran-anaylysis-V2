import React, { useState, useMemo, useRef, useEffect, useLayoutEffect } from 'react';
import {
  BookOpen,
  Compass,
  Sun,
  Moon,
  ChevronDown,
  Menu,
  X,
  ArrowRightLeft,
  SlidersHorizontal,
  Home,
  FileText,
  Check,
  ExternalLink,
  Layers,
  LayoutGrid
} from 'lucide-react';
import { ActiveTab } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useAppearance } from '../context/AppearanceContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useQueryDrawer } from '../context/QueryDrawerContext';
import { useToolGuide } from '../context/ToolGuideContext';
import { GlobalStandardsSwitcher } from './GlobalStandardsSwitcher';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';
import { DropdownMenu } from './overlay/DropdownMenu';
import { LAB_GROUPS, LabGroupDefinition } from '../data/labCatalog';
import {
  NavbarDensityTier,
  computeInitialNavbarTier,
  getNextCompactNavbarTier,
  getNavbarTierCapabilities
} from '../utils/navbarLayout';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { UiExperienceMode } from '../utils/uiExperienceMode';

export type NavGroup = LabGroupDefinition;

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isHome: boolean;
  onGoHome: () => void;
  totalSurahs: number;
  totalAyahs: number;
  totalWords: number;
  selectedSurahName?: string;
  onBackFromAnalysis?: () => void;
  isMethodologyOpen?: boolean;
  onOpenMethodology?: () => void;
  onCloseMethodology?: () => void;
  uiExperienceMode?: UiExperienceMode;
  onChangeUiExperienceMode?: (mode: UiExperienceMode) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  isHome,
  onGoHome,
  isMethodologyOpen = false,
  onOpenMethodology,
  onCloseMethodology,
  uiExperienceMode = 'default',
  onChangeUiExperienceMode,
}) => {
  const isClassicReader = uiExperienceMode === 'classic-reader';
  const { theme, toggleTheme } = useTheme();
  const {
    openAppearanceSettings,
    uiScale,
    fontScale,
    smallFontScale,
    showLabNavBars
  } = useAppearance();
  const { activeMushaf, toggleActiveMushaf } = useQuranCorpus();
  const { activeProfile, allProfiles, setActiveProfileId, isBaselineActive } = useStatisticalStandards();
  const { openQuery, isOpen: isQueryOpen } = useQueryDrawer();
  const { openGuide } = useToolGuide();

  const [openGroupDropdown, setOpenGroupDropdown] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [moreStandardsExpanded, setMoreStandardsExpanded] = useState(false);
  const [moreLabsExpanded, setMoreLabsExpanded] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const brandRef = useRef<HTMLButtonElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLElement>(null);
  const groupButtonRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});

  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const effectiveFontScale = Math.max(fontScale, smallFontScale);
  const [tier, setTier] = useState<NavbarDensityTier>(() =>
    computeInitialNavbarTier(containerWidth, effectiveFontScale)
  );

  const navGroups = LAB_GROUPS;

  const activeGroup = useMemo(() => {
    return navGroups.find((g) => g.items.some((i) => i.id === activeTab)) || navGroups[0];
  }, [navGroups, activeTab]);

  const activeItem = useMemo(() => {
    for (const g of navGroups) {
      const match = g.items.find((i) => i.id === activeTab);
      if (match) return match;
    }
    return navGroups[0].items[0];
  }, [navGroups, activeTab]);

  const activeToolLabel = activeTab === 'statistical-standards' ? 'مختبر المعايير الإحصائية' : activeItem.label;
  const activeTerminalCount = useMemo(() => getTerminalCategories(activeProfile).length, [activeProfile]);

  // Track real measured container width across window resize, browser zoom, and visualViewport changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;

    const updateWidth = () => {
      const measured = el.clientWidth || window.innerWidth;
      setContainerWidth((prev) => (Math.abs(prev - measured) >= 1 ? measured : prev));
    };

    updateWidth();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.round(entry.contentRect.width);
          if (w > 0) {
            setContainerWidth((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
          }
        }
      });
      ro.observe(el);
    }

    window.addEventListener('resize', updateWidth, { passive: true });
    window.visualViewport?.addEventListener('resize', updateWidth);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateWidth);
      window.visualViewport?.removeEventListener('resize', updateWidth);
    };
  }, []);

  // Re-estimate initial tier whenever space, scale, or active labels change
  useLayoutEffect(() => {
    const measuredW = containerRef.current?.clientWidth || containerWidth;
    const nextInitial = computeInitialNavbarTier(measuredW, effectiveFontScale);
    setTier((prev) => (prev === nextInitial ? prev : nextInitial));
  }, [
    containerWidth,
    uiScale,
    fontScale,
    smallFontScale,
    effectiveFontScale,
    activeTab,
    isHome,
    isMethodologyOpen,
    activeMushaf,
    activeProfile.id,
    uiExperienceMode,
  ]);

  // Synchronous pre-paint DOM overflow & zone collision check: step down deterministically if crowded
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const hasRowOverflow = row.scrollWidth > row.clientWidth + 2;
    let hasZoneCollision = false;

    if (brandRef.current && controlsRef.current) {
      const rowRect = row.getBoundingClientRect();
      const brandRect = brandRef.current.getBoundingClientRect();
      const controlsRect = controlsRef.current.getBoundingClientRect();
      const isRtl = getComputedStyle(row).direction === 'rtl';

      if (brandRef.current.scrollWidth > brandRef.current.clientWidth + 2) {
        hasZoneCollision = true;
      }
      if (controlsRef.current.scrollWidth > controlsRef.current.clientWidth + 2) {
        hasZoneCollision = true;
      }

      if (isRtl) {
        if (brandRect.left < controlsRect.right + 2) {
          hasZoneCollision = true;
        }
      } else {
        if (brandRect.right > controlsRect.left - 2) {
          hasZoneCollision = true;
        }
      }

      if (controlsRect.left < rowRect.left - 2 || brandRect.right > rowRect.right + 2) {
        hasZoneCollision = true;
      }
    }

    if (hasRowOverflow || hasZoneCollision) {
      const nextTier = getNextCompactNavbarTier(tier);
      if (nextTier) {
        setTier(nextTier);
      }
    }
  }, [
    tier,
    containerWidth,
    uiScale,
    fontScale,
    smallFontScale,
    activeTab,
    isHome,
    isMethodologyOpen,
    activeMushaf,
    activeProfile.id,
    uiExperienceMode,
  ]);

  const caps = useMemo(() => getNavbarTierCapabilities(tier), [tier]);
  const isUltraCompact = tier === 'ultra-compact';
  const showMoreTrigger = isClassicReader ? isUltraCompact : caps.showMoreButton;

  // Automatically close the "المزيد" menu if space expands and hides the More button
  useEffect(() => {
    if (!showMoreTrigger && moreMenuOpen) {
      setMoreMenuOpen(false);
    }
  }, [showMoreTrigger, moreMenuOpen]);

  const handleSelectTab = (tabId: ActiveTab) => {
    setActiveTab(tabId);
    if (isMethodologyOpen && onCloseMethodology) {
      onCloseMethodology();
    }
    setOpenGroupDropdown(null);
    setMoreMenuOpen(false);
  };

  const handleBrandHomeClick = () => {
    setOpenGroupDropdown(null);
    setMoreMenuOpen(false);
    if (isClassicReader) {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    onGoHome();
  };

  const handleSelectExperienceMode = (nextMode: UiExperienceMode) => {
    setOpenGroupDropdown(null);
    setMoreMenuOpen(false);
    onChangeUiExperienceMode?.(nextMode);
  };

  const handleMethodologyToggle = () => {
    if (isMethodologyOpen) {
      onCloseMethodology?.();
    } else {
      onOpenMethodology?.();
    }
    setOpenGroupDropdown(null);
    setMoreMenuOpen(false);
  };

  const toggleDropdown = (triggerKey: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setMoreMenuOpen(false);
    setOpenGroupDropdown((prev) => (prev === triggerKey ? null : triggerKey));
  };

  const isOnHomeView = !isClassicReader && isHome && !isMethodologyOpen;
  const useShortGroupLabels = containerWidth < 960;

  return (
    <header className="relative z-40 shrink-0 w-full bg-[#FAF8F2] dark:bg-[#0E201E] text-[#0F1419] dark:text-[#F4F0E7] border-b border-[#DED8C9] dark:border-[#1F3835] shadow-xs select-none transition-colors duration-150 overflow-x-clip">
      <div ref={containerRef} className="max-w-[1600px] w-full mx-auto px-2 sm:px-3.5 lg:px-5">

        {/* Tier 1: Single-Row Container-Adaptive Top Bar (Strictly Flex-Nowrap) */}
        <div
          ref={rowRef}
          data-navbar-tier={tier}
          className="flex flex-nowrap items-center justify-between min-h-[52px] py-1.5 gap-2 min-w-0"
        >

          {/* Start Zone (RTL Right): Brand Identity = Home Button */}
          <button
            ref={brandRef}
            type="button"
            onClick={handleBrandHomeClick}
            aria-current={isOnHomeView ? 'page' : undefined}
            aria-label={isClassicReader ? 'بصمة السور — قارئ المصحف' : 'الرئيسية (Home) — بصمة السور'}
            title={
              isClassicReader
                ? 'بصمة السور — واجهة قارئ المصحف الشريف'
                : isOnHomeView
                  ? 'أنت في واجهة البداية (Home)'
                  : 'العودة إلى الرئيسية (Home) لاختيار وتبديل المختبرات'
            }
            className={`group flex flex-nowrap items-center gap-2 min-h-[38px] text-right rounded-[6px] px-2 py-1 transition-colors cursor-pointer ${
              isUltraCompact ? 'min-w-0 shrink' : 'shrink-0'
            } ${
              isOnHomeView
                ? 'bg-[#E8F1EF] dark:bg-[#183130] ring-1 ring-[#1A5C5C]/45 dark:ring-[#C5A16A]/50'
                : 'hover:bg-[#EFECE2]/90 dark:hover:bg-[#122B2A]/90'
            }`}
          >
            {/* Islamic Geometric Rosette Brand Mark */}
            <div className={`${isUltraCompact ? 'w-7 h-7' : 'w-8 h-8'} rounded-[7px] flex items-center justify-center shrink-0 shadow-2xs border transition-colors ${
              isOnHomeView
                ? 'bg-[#1A5C5C] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#C5A16A]'
                : 'bg-[#EFECE2] dark:bg-[#162E2B] border-[#DED8C9] dark:border-[#B8935F]/40 group-hover:border-[#1A5C5C]/50 dark:group-hover:border-[#C5A16A]/60'
            }`}>
              <svg
                className={`${isUltraCompact ? 'w-4 h-4' : 'w-5 h-5'} transition-colors ${
                  isOnHomeView
                    ? 'text-[#FAF8F2] dark:text-[#F4F0E7]'
                    : 'text-[#1A5C5C] dark:text-[#B8935F]'
                }`}
                viewBox="0 0 36 36"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="18" cy="18" r="4" fill="currentColor" fillOpacity="0.8" />
                <path
                  d="M18 2L20.5 8L26.5 6L24.5 12L30.5 14L26.5 18L30.5 22L24.5 24L26.5 30L20.5 28L18 34L15.5 28L9.5 30L11.5 24L5.5 22L9.5 18L5.5 14L11.5 12L9.5 6L15.5 8L18 2Z"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  fill="none"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="13.5"
                  stroke="currentColor"
                  strokeWidth="0.8"
                  strokeDasharray="1.5 2"
                  fill="none"
                  strokeOpacity="0.6"
                />
              </svg>
            </div>

            {/* Brand Title + Explicit Home Affordance */}
            <div className="flex flex-col justify-center min-w-0">
              <div className="flex items-center gap-1.5 flex-nowrap min-w-0">
                <span className={`text-base sm:text-lg font-bold font-sans-arabic tracking-tight text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap ${
                  isUltraCompact ? 'truncate' : ''
                }`}>
                  بصمة السور
                </span>
                {!isClassicReader && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold font-sans-arabic ${
                      caps.showHomeTextInBadge ? 'px-2 py-0.5' : 'px-1.5 py-0.5'
                    } rounded-[4px] border whitespace-nowrap shrink-0 transition-colors ${
                      isOnHomeView
                        ? 'bg-[#1A5C5C] text-[#FAF8F2] border-[#1A5C5C] dark:bg-[#2B7470] dark:text-[#F4F0E7] dark:border-[#C5A16A]/60'
                        : 'bg-[#EFECE2] dark:bg-[#122B2A] text-[#1A5C5C] dark:text-[#C5A16A] border-[#DED8C9] dark:border-[#235251] group-hover:border-[#1A5C5C]/50'
                    }`}
                  >
                    <Home className="w-3 h-3 shrink-0" />
                    {caps.showHomeTextInBadge && <span>Home</span>}
                  </span>
                )}
              </div>
              {caps.showBrandSubtitle && (
                <div className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] font-sans tracking-tight truncate max-w-[260px]">
                  <span>
                    {isClassicReader
                      ? 'قارئ المصحف الشريف · وضع القراءة المباشرة'
                      : isOnHomeView
                        ? 'الواجهة الرئيسية · اختر المختبر البحثي'
                        : 'انقر للعودة إلى الرئيسية وتبديل المختبر'}
                  </span>
                </div>
              )}
            </div>
          </button>

          {/* Center Zone: Active Context Breadcrumb (shown only in 'full' tier for default mode) */}
          {!isClassicReader && caps.showBreadcrumb && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[#EFECE2]/70 dark:bg-[#122B2A]/70 border border-[#DED8C9] dark:border-[#235251] min-w-0 shrink overflow-hidden max-w-[320px]">
              {isMethodologyOpen ? (
                <>
                  <span className="text-xs text-[#53605E] dark:text-[#A8BCB9] whitespace-nowrap shrink-0">
                    التوثيق الأكاديمي
                  </span>
                  <span className="text-[#B8935F] text-xs shrink-0">/</span>
                  <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#B8935F] shrink-0" />
                    <span className="truncate">المرجع المنهجي — بصمة السور</span>
                  </span>
                </>
              ) : isHome ? (
                <>
                  <span className="text-xs text-[#53605E] dark:text-[#A8BCB9] whitespace-nowrap shrink-0">
                    الرئيسية
                  </span>
                  <span className="text-[#B8935F] text-xs shrink-0">/</span>
                  <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5 min-w-0">
                    <Home className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#B8935F] shrink-0" />
                    <span className="truncate">دليل المختبرات البحثية</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="text-xs text-[#53605E] dark:text-[#A8BCB9] whitespace-nowrap shrink-0">
                    {activeTab === 'statistical-standards' ? 'الضبط المنهجي' : activeGroup.label}
                  </span>
                  <span className="text-[#B8935F] text-xs shrink-0">/</span>
                  <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5 min-w-0">
                    {activeTab === 'statistical-standards' ? (
                      <>
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#B8935F] shrink-0" />
                        <span className="truncate">مختبر المعايير الإحصائية</span>
                      </>
                    ) : (
                      <>
                        <activeItem.icon className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#B8935F] shrink-0" />
                        <span className="truncate">{activeItem.label}</span>
                      </>
                    )}
                  </span>
                </>
              )}
            </div>
          )}

          {/* End Zone (RTL Left): Unified Adaptive Single-Row Controls */}
          <div
            ref={controlsRef}
            className="flex flex-nowrap items-center gap-1.5 justify-end shrink-0"
          >
            {/* Display Mode Switcher: Default Labs UI vs Classic Quran Reader */}
            {onChangeUiExperienceMode && (isClassicReader ? !isUltraCompact : caps.showPrimaryInlineSwitches) && (
              <div
                role="group"
                aria-label="طريقة العرض"
                className="inline-flex flex-nowrap items-center p-0.5 rounded-[7px] bg-[#EFECE2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] shadow-2xs shrink-0"
              >
                <button
                  type="button"
                  data-ui-mode-option="default"
                  onClick={() => handleSelectExperienceMode('default')}
                  aria-pressed={!isClassicReader}
                  title="الواجهة الافتراضية: واجهة التطبيق الحالية التي تضم المختبرات والأدوات"
                  className={`inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-[5px] text-[11px] font-bold font-sans-arabic transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    !isClassicReader
                      ? 'bg-[#1A5C5C] text-[#FAF8F2] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs'
                      : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span>{tier === 'full' ? 'الواجهة الافتراضية' : 'الافتراضية'}</span>
                </button>
                <button
                  type="button"
                  data-ui-mode-option="classic-reader"
                  onClick={() => handleSelectExperienceMode('classic-reader')}
                  aria-pressed={isClassicReader}
                  title="واجهة القارئ القديمة: عرض قارئ المصحف العادي دون واجهة المختبرات"
                  className={`inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-[5px] text-[11px] font-bold font-sans-arabic transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isClassicReader
                      ? 'bg-[#1A5C5C] text-[#FAF8F2] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs'
                      : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>{tier === 'full' ? 'واجهة القارئ القديمة' : 'القارئ'}</span>
                </button>
              </div>
            )}

            {/* Standalone Methodology Reference Button */}
            {!isClassicReader && caps.showSecondaryInlineButtons && (
              <button
                type="button"
                onClick={handleMethodologyToggle}
                aria-pressed={isMethodologyOpen}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-[6px] border text-xs font-bold font-sans-arabic transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap ${
                  isMethodologyOpen
                    ? 'bg-[#1A5C5C] text-[#FAF8F2] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#C5A16A]'
                    : 'bg-[#FAF8F2] dark:bg-[#122B2A] border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                }`}
                title={isMethodologyOpen ? 'إغلاق المرجع المنهجي والعودة' : 'فتح المرجع المنهجي الشامل — بصمة السور'}
              >
                <FileText className={`w-3.5 h-3.5 shrink-0 ${isMethodologyOpen ? 'text-[#C5A16A]' : 'text-[#B8935F]'}`} />
                <span>المرجع المنهجي</span>
              </button>
            )}

            {/* Primary Inline Switches: Mushaf & Statistical Standards */}
            {(isClassicReader ? !isUltraCompact : caps.showPrimaryInlineSwitches) && (
              <>
                <button
                  type="button"
                  onClick={toggleActiveMushaf}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-xs font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#C5A16A] shadow-2xs cursor-pointer hover:border-[#1A5C5C]/50 transition-colors shrink-0 whitespace-nowrap"
                  title={activeMushaf === 'kufi' ? 'المصحف الحالي: الكوفي (حفص) - انقر للتحويل للمدني' : 'المصحف الحالي: المدني (ورش) - انقر للتحويل للكوفي'}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                  <span>{activeMushaf === 'kufi' ? 'الكوفي' : 'المدني'}</span>
                </button>

                {!isClassicReader && (
                  <GlobalStandardsSwitcher
                    variant="navbar"
                    labelMode={caps.standardsLabelMode}
                    align="left"
                    onOpenFullLab={() => handleSelectTab('statistical-standards')}
                  />
                )}
              </>
            )}

            {/* Secondary Inline Tools: Appearance (+ Queries & Tool Guide in default mode) */}
            {(isClassicReader ? !isUltraCompact : caps.showSecondaryInlineButtons) && (
              <>
                <button
                  type="button"
                  onClick={openAppearanceSettings}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] text-xs font-bold transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
                  title={`إعدادات المظهر والتكبير (${uiScale}٪)`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                  <span className="font-sans-arabic">المظهر</span>
                  <span className="text-[10px] font-mono tabular-nums px-1 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A]">
                    {uiScale}٪
                  </span>
                </button>

                {!isClassicReader && (
                  <>
                    <button
                      type="button"
                      onClick={() => openQuery(activeTab)}
                      aria-pressed={isQueryOpen}
                      aria-label="الاستعلامات"
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-[6px] border text-xs font-bold font-sans-arabic transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap ${
                        isQueryOpen
                          ? 'bg-[#E8F1EF] dark:bg-[#183130] border-[#1A5C5C]/50 dark:border-[#C5A16A]/60 text-[#1A5C5C] dark:text-[#C5A16A]'
                          : 'bg-[#FAF8F2] dark:bg-[#122B2A] border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                      }`}
                      title={`الاستعلامات والشرح المعرفي: ${activeToolLabel}`}
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                      <span>الاستعلامات</span>
                    </button>

                    <ToolGuideButton
                      toolId={activeTab}
                      label="دليل الأداة"
                      size="md"
                      variant="outline"
                      tooltipText={`دليل الأداة والشرح التفاعلي: ${activeToolLabel}`}
                      className="shadow-2xs whitespace-nowrap min-h-[36px] shrink-0"
                    />
                  </>
                )}
              </>
            )}

            {/* Theme Toggle Button (Always inline) */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer shadow-2xs shrink-0"
              title={theme === 'light' ? 'التحويل للوضع الليلي' : 'التحويل للوضع النهاري'}
              aria-label={theme === 'light' ? 'التحويل للوضع الليلي' : 'التحويل للوضع النهاري'}
            >
              {theme === 'light' ? (
                <Moon className="w-4 h-4 text-[#1A5C5C]" />
              ) : (
                <Sun className="w-4 h-4 text-[#C5A16A]" />
              )}
            </button>

            {/* "المزيد" Overflow Menu Trigger (appears when space gets tight / zoomed) */}
            {showMoreTrigger && (
              <button
                ref={moreButtonRef}
                type="button"
                onClick={() => {
                  setOpenGroupDropdown(null);
                  setMoreMenuOpen((prev) => !prev);
                }}
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                aria-label="المزيد من الأدوات والإعدادات"
                title={
                  isClassicReader
                    ? 'المزيد: تبديل طريقة العرض، المصحف، والمظهر'
                    : 'المزيد: طريقة العرض، المرجع المنهجي، المظهر، الاستعلامات، دليل الأداة والمختبرات'
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-[6px] border text-xs font-bold font-sans-arabic transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap ${
                  moreMenuOpen
                    ? 'bg-[#1A5C5C] text-[#FAF8F2] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#C5A16A]'
                    : 'bg-[#FAF8F2] dark:bg-[#122B2A] border-[#DED8C9] dark:border-[#235251] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                }`}
              >
                {moreMenuOpen ? (
                  <X className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Menu className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                )}
                <span>المزيد</span>
                <ChevronDown className={`w-3 h-3 shrink-0 transition-transform duration-150 ${moreMenuOpen ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Tier 2: Optional Dual Navigation Bars — hidden by default, enabled via AppearanceModal */}
        {!isClassicReader && showLabNavBars && (
          <nav
            ref={dropdownRef}
            className="border-t border-[#DED8C9] dark:border-[#1F3835] py-1.5 relative min-w-0"
          >
            <div className="flex flex-col gap-1.5">

              {/* Row 1: The 5 Research Groups (single scrollable row so zoom never stacks rows) */}
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-0.5 min-w-0">
                {navGroups.map((group) => {
                  const isGroupActive = !isHome && activeGroup.id === group.id;
                  const isDropdownOpen = openGroupDropdown === group.id;

                  return (
                    <div
                      key={group.id}
                      ref={(el) => { groupButtonRefs.current[group.id] = el; }}
                      className="relative shrink-0 flex items-center"
                    >
                      <button
                        type="button"
                        data-group-dropdown-trigger="true"
                        onClick={(e) => toggleDropdown(group.id, e)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap min-h-[36px] ${
                          isDropdownOpen
                            ? 'bg-[#E5DFCE] text-[#0F1419] border border-[#1A5C5C] dark:bg-[#1B3634] dark:text-[#F4F0E7] dark:border-[#B8935F] font-bold shadow-xs ring-1 ring-[#1A5C5C]/30 dark:ring-[#B8935F]/30'
                            : isGroupActive
                              ? 'bg-[#EFECE2] text-[#0F1419] border border-[#1A5C5C]/40 dark:bg-[#122B2A] dark:text-[#F4F0E7] dark:border-[#B8935F]/40 font-bold shadow-2xs'
                              : 'text-[#53605E] hover:text-[#0F1419] hover:bg-[#EFECE2]/60 dark:text-[#A8BCB9] dark:hover:text-[#F4F0E7] dark:hover:bg-[#122B2A]/50 border border-transparent'
                        }`}
                        title={`عرض أدوات قسم ${group.label} (${group.items.length} أدوات)`}
                        aria-expanded={isDropdownOpen}
                        aria-haspopup="menu"
                      >
                        <span>{useShortGroupLabels ? group.shortLabel : group.label}</span>
                        <span className="text-[10px] font-mono tabular-nums opacity-60">
                          ({group.items.length})
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#B8935F] transition-transform duration-200 ${
                            isDropdownOpen ? 'rotate-180 text-[#1A5C5C] dark:text-[#C5A16A]' : ''
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Row 2: Sub-tools of currently active group */}
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-0.5 border-t border-[#DED8C9]/40 dark:border-[#1F3835]/40 min-w-0">
                {activeGroup.items.map((item) => {
                  const isSelected = !isHome && activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[5px] text-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap min-h-[34px] ${
                        isSelected
                          ? 'bg-[#1A5C5C] text-white font-bold dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs'
                          : 'text-[#53605E] hover:text-[#0F1419] hover:bg-[#EFECE2] dark:text-[#A8BCB9] dark:hover:text-[#F4F0E7] dark:hover:bg-[#122B2A]/40'
                      }`}
                    >
                      <item.icon className={`w-3.5 h-3.5 ${isSelected ? 'text-[#C5A16A]' : 'text-[#B8935F]'}`} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

            </div>
          </nav>
        )}

        {/* Unified Portal Dropdown for Optional Group Tools */}
        {!isClassicReader && showLabNavBars && openGroupDropdown && (() => {
          const group = navGroups.find((g) => g.id === openGroupDropdown);
          const anchorEl = groupButtonRefs.current[openGroupDropdown];
          if (!group || !anchorEl) return null;

          return (
            <DropdownMenu
              id="group-portal-dropdown"
              isOpen={Boolean(openGroupDropdown)}
              triggerRef={anchorEl}
              anchor={anchorEl}
              onClose={() => setOpenGroupDropdown(null)}
              placement="bottom-start"
              width={280}
              className="p-1.5 divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/50"
              ariaLabel={`قائمة أدوات قسم ${group.label}`}
            >
              <div className="px-2.5 py-1.5 mb-1 bg-[#F7F4EA] dark:bg-[#101817] rounded-t-[6px] border-b border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between">
                <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] font-sans-arabic flex items-center gap-1.5">
                  <span>{group.label}</span>
                </span>
                <span className="font-mono text-[10px] text-[#7B8885] dark:text-[#8B9B96] px-1.5 py-0.5 rounded bg-[#EFECE2] dark:bg-[#1A2E2C]">
                  {group.items.length} أدوات
                </span>
              </div>
              <div className="py-1 space-y-1">
                {group.items.map((item) => {
                  const isItemActive = !isHome && activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        handleSelectTab(item.id);
                        setOpenGroupDropdown(null);
                      }}
                      className={`w-full flex items-start gap-2.5 p-2 rounded-[6px] text-right transition-colors cursor-pointer group ${
                        isItemActive
                          ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-xs'
                          : 'hover:bg-[#F4F0E4] text-[#0F1419] dark:text-[#E0E7E6] dark:hover:bg-[#1E302F]'
                      }`}
                    >
                      <div className={`p-1.5 rounded-[5px] shrink-0 mt-0.5 transition-colors ${
                        isItemActive
                          ? 'bg-[#144747] text-[#C5A16A]'
                          : 'bg-[#FAF8F2] dark:bg-[#192A29] text-[#1A5C5C] dark:text-[#C5A16A] group-hover:bg-[#EFECE2]'
                      }`}>
                        <item.icon className="w-4 h-4 shrink-0" />
                      </div>
                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-xs font-bold font-sans-arabic truncate ${
                            isItemActive ? 'text-white' : 'text-[#0F1419] dark:text-[#F4F0E7]'
                          }`}>
                            {item.label}
                          </span>
                          {isItemActive && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-white/20 text-[#FAF8F2] shrink-0">
                              الأداة النشطة
                            </span>
                          )}
                        </div>
                        <span className={`text-[10px] line-clamp-1 mt-0.5 ${
                          isItemActive ? 'text-[#EFECE2]' : 'text-[#7B8885] dark:text-[#8B9B96]'
                        }`}>
                          {item.desc}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </DropdownMenu>
          );
        })()}

        {/* Adaptive "المزيد" Overflow Portal Menu */}
        <DropdownMenu
          id="navbar-more-portal-dropdown"
          isOpen={moreMenuOpen}
          triggerRef={moreButtonRef}
          onClose={() => setMoreMenuOpen(false)}
          placement="bottom-end"
          width={320}
          estimatedHeight={520}
          className="p-2 flex flex-col gap-2"
          ariaLabel="المزيد من الأدوات والإعدادات"
        >
          {/* Display Mode Selector inside "المزيد" */}
          {onChangeUiExperienceMode && (
            <div className="p-2 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#235251] space-y-1.5">
              <div className="text-[10.5px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                طريقة العرض
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectExperienceMode('default')}
                  aria-pressed={!isClassicReader}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 min-h-[42px] rounded-[6px] border text-right text-xs font-bold transition-colors cursor-pointer ${
                    !isClassicReader
                      ? 'bg-[#1A5C5C] text-[#FAF8F2] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#C5A16A]'
                      : 'bg-[#FAF8F2] dark:bg-[#122B2A] border-[#DED8C9] dark:border-[#235251] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <LayoutGrid className="w-4 h-4 shrink-0" />
                    <span className="truncate">الواجهة الافتراضية (المختبرات والأدوات)</span>
                  </span>
                  {!isClassicReader && <Check className="w-4 h-4 shrink-0" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectExperienceMode('classic-reader')}
                  aria-pressed={isClassicReader}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 min-h-[42px] rounded-[6px] border text-right text-xs font-bold transition-colors cursor-pointer ${
                    isClassicReader
                      ? 'bg-[#1A5C5C] text-[#FAF8F2] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#C5A16A]'
                      : 'bg-[#FAF8F2] dark:bg-[#122B2A] border-[#DED8C9] dark:border-[#235251] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span className="truncate">واجهة القارئ القديمة (قارئ المصحف العادي)</span>
                  </span>
                  {isClassicReader && <Check className="w-4 h-4 shrink-0" />}
                </button>
              </div>
            </div>
          )}

          {/* Active Context + Quick Home (default mode) */}
          {!isClassicReader && (
            <div className="p-2 rounded-[6px] bg-[#EFECE2]/70 dark:bg-[#122B2A]/80 border border-[#DED8C9] dark:border-[#235251] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] truncate">
                  {isMethodologyOpen
                    ? 'التوثيق الأكاديمي'
                    : isHome
                      ? 'الواجهة الرئيسية'
                      : activeTab === 'statistical-standards'
                        ? 'الضبط المنهجي'
                        : activeGroup.label}
                </div>
                <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">
                  {isMethodologyOpen
                    ? 'المرجع المنهجي — بصمة السور'
                    : isHome
                      ? 'دليل المختبرات البحثية'
                      : activeToolLabel}
                </div>
              </div>
              {!isOnHomeView && (
                <button
                  type="button"
                  onClick={handleBrandHomeClick}
                  className="flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-[6px] bg-[#1A5C5C] text-[#FAF8F2] dark:bg-[#2B7470] text-[11px] font-bold shrink-0 cursor-pointer hover:opacity-95"
                >
                  <Home className="w-3.5 h-3.5 shrink-0" />
                  <span>Home</span>
                </button>
              )}
            </div>
          )}

          {/* Primary Switches when collapsed in ultra-compact tier */}
          {(isClassicReader ? isUltraCompact : !caps.showPrimaryInlineSwitches) && (
            <div className="space-y-1.5 pb-1 border-b border-[#DED8C9]/60 dark:border-[#235251]/60">
              <div className="px-1 text-[10.5px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                {isClassicReader ? 'إعدادات المصحف' : 'إعدادات المصحف والمعيار الإحصائي'}
              </div>

              {/* Mushaf Switcher */}
              <button
                type="button"
                onClick={toggleActiveMushaf}
                className="w-full flex items-center justify-between px-2.5 py-2 min-h-[42px] rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:border-[#1A5C5C]/50 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-[#B8935F] shrink-0" />
                  <span>المصحف النشط: {activeMushaf === 'kufi' ? 'الكوفي (حفص)' : 'المدني (ورش)'}</span>
                </span>
                <span className="text-[10px] font-normal opacity-80">تبديل</span>
              </button>

              {/* Statistical Standards Selector Accordion */}
              {!isClassicReader && (
                <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setMoreStandardsExpanded((prev) => !prev)}
                    aria-expanded={moreStandardsExpanded}
                    className="w-full flex items-center justify-between px-2.5 py-2 min-h-[42px] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#EFECE2]/60 dark:hover:bg-[#183130] cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <SlidersHorizontal className={`w-4 h-4 shrink-0 ${!isBaselineActive ? 'text-[#1A5C5C] dark:text-[#C5A16A]' : 'text-[#B8935F]'}`} />
                      <span className="truncate">المعايير: {activeProfile.name} ({activeTerminalCount}ف)</span>
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${moreStandardsExpanded ? 'rotate-180' : ''}`} />
                  </button>

                  {moreStandardsExpanded && (
                    <div className="border-t border-[#DED8C9]/70 dark:border-[#235251] p-1.5 space-y-1 max-h-[220px] overflow-y-auto">
                      {allProfiles.map((profile) => {
                        const isSelected = profile.id === activeProfile.id;
                        const terminalCount = getTerminalCategories(profile).length;
                        return (
                          <button
                            key={profile.id}
                            type="button"
                            onClick={() => {
                              setActiveProfileId(profile.id);
                              setMoreMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-2 min-h-[38px] rounded-[5px] text-right text-[11px] font-bold cursor-pointer ${
                              isSelected
                                ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                                : 'hover:bg-[#EFECE2] dark:hover:bg-[#1B3634] text-[#0F1419] dark:text-[#E0E7E6]'
                            }`}
                          >
                            <span className="truncate">{profile.name} ({terminalCount}ف)</span>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => handleSelectTab('statistical-standards')}
                        className="w-full flex items-center justify-center gap-1.5 px-2 py-2 min-h-[38px] rounded-[5px] bg-[#EFECE2] dark:bg-[#183130] text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] cursor-pointer"
                      >
                        <span>مختبر المعايير المتقدم</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Secondary Actions */}
          <div className="space-y-1">
            {!isClassicReader && (
              <button
                type="button"
                onClick={handleMethodologyToggle}
                aria-pressed={isMethodologyOpen}
                className={`w-full flex items-center justify-between px-2.5 py-2 min-h-[42px] rounded-[6px] border text-xs font-bold transition-colors cursor-pointer ${
                  isMethodologyOpen
                    ? 'bg-[#1A5C5C] text-[#FAF8F2] border-[#1A5C5C] dark:bg-[#2B7470]'
                    : 'bg-[#FAF8F2] dark:bg-[#122B2A] border-[#DED8C9] dark:border-[#235251] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#B8935F] shrink-0" />
                  <span>المرجع المنهجي</span>
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                openAppearanceSettings();
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 min-h-[42px] rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#B8935F] shrink-0" />
                <span>المظهر والتكبير</span>
              </span>
              <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A]">
                {uiScale}٪
              </span>
            </button>

            {!isClassicReader && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    openQuery(activeTab);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 min-h-[42px] rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#B8935F] shrink-0" />
                    <span>الاستعلامات</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    openGuide(activeTab);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 min-h-[42px] rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#183130] border border-[#1A5C5C]/30 dark:border-[#C5A16A]/35 text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Compass className="w-4 h-4 text-[#B8935F] shrink-0" />
                    <span className="truncate">دليل الأداة: {activeToolLabel}</span>
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Quick Labs Accordion */}
          {!isClassicReader && (
            <div className="pt-1 border-t border-[#DED8C9]/60 dark:border-[#235251]/60">
              <button
                type="button"
                onClick={() => setMoreLabsExpanded((prev) => !prev)}
                aria-expanded={moreLabsExpanded}
                className="w-full flex items-center justify-between px-2.5 py-2 min-h-[42px] rounded-[6px] bg-[#EFECE2]/60 dark:bg-[#122B2A]/60 text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>الانتقال السريع بين المختبرات</span>
                </span>
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${moreLabsExpanded ? 'rotate-180' : ''}`} />
              </button>

              {moreLabsExpanded && (
                <div className="mt-1.5 space-y-2 max-h-[240px] overflow-y-auto px-0.5">
                  {navGroups.map((group) => (
                    <div key={group.id} className="space-y-1">
                      <div className="text-[10.5px] font-bold text-[#53605E] dark:text-[#A8BCB9] px-1">
                        {group.label}
                      </div>
                      {group.items.map((item) => {
                        const isSelected = !isHome && activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectTab(item.id)}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 min-h-[46px] rounded-[6px] text-right text-xs font-bold cursor-pointer ${
                              isSelected
                                ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                                : 'bg-[#FAF8F2] dark:bg-[#122B2A] text-[#0F1419] dark:text-[#E0E7E6] border border-[#DED8C9]/70 dark:border-[#235251]/70 hover:bg-[#EFECE2]'
                            }`}
                          >
                            <item.icon className="w-4 h-4 text-[#B8935F] shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DropdownMenu>

      </div>
    </header>
  );
};
