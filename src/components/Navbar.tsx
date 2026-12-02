import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  BookOpen,
  Compass,
  BarChart3,
  GitCompare,
  Scale,
  Table,
  Flame,
  Layers,
  Sparkles,
  TrendingUp,
  Music,
  Brain,
  Network,
  Share2,
  Sun,
  Moon,
  ChevronDown,
  Menu,
  X,
  ArrowRightLeft,
  Hash,
  SlidersHorizontal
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

export interface NavGroup {
  id: string;
  label: string;
  shortLabel: string;
  items: {
    id: ActiveTab;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  totalSurahs: number;
  totalAyahs: number;
  totalWords: number;
  selectedSurahName?: string;
  onBackFromAnalysis?: () => void;
  isMethodologyOpen?: boolean;
  onOpenMethodology?: () => void;
  onCloseMethodology?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  totalSurahs,
  totalAyahs,
  totalWords,
  selectedSurahName,
  onBackFromAnalysis,
  isMethodologyOpen = false,
  onOpenMethodology,
  onCloseMethodology,
}) => {
  const { theme, toggleTheme } = useTheme();
  const { openAppearanceSettings, uiScale, fontScale } = useAppearance();
  const { activeMushaf, toggleActiveMushaf, setActiveMushaf, activeMeta } = useQuranCorpus();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();
  const { openQuery, isOpen: isQueryOpen } = useQueryDrawer();
  const { openGuide } = useToolGuide();

  const [openGroupDropdown, setOpenGroupDropdown] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const groupButtonRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});

  // Grouped Navigation Architecture matching user brief
  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        id: 'quran',
        label: 'المصحف والسور',
        shortLabel: 'السور',
        items: [
          {
            id: 'quran-reader',
            label: 'قراءة المصحف',
            desc: 'المتن القرآني الكامل مع التدبر والعد الآياتي',
            icon: BookOpen,
          },
          {
            id: 'explorer',
            label: 'فهرس السور',
            desc: 'فهرس وبحث سور القرآن الـ 114 وبياناتها الوصفية',
            icon: Compass,
          },
          {
            id: 'position-explorer',
            label: 'فهرس المواضع القرآنية',
            desc: 'الوصول المباشر لمواضع الحروف والكلمات والآيات والنطاقات',
            icon: Hash,
          },
          {
            id: 'prime-positions',
            label: 'فهرس المواضع الأولية',
            desc: 'استكشاف السور والآيات والكلمات والحروف ذات المواضع الأولية والعلاقات العددية',
            icon: Sparkles,
          },
          {
            id: 'dashboard',
            label: 'لوحة الإحصاءات',
            desc: 'المؤشرات العامة والموازين الكلية للسور والآيات',
            icon: BarChart3,
          },
        ],
      },
      {
        id: 'mushaf',
        label: 'المصاحف والمقارنات',
        shortLabel: 'المصاحف',
        items: [
          {
            id: 'mushaf-direct',
            label: 'مقارنة آيات المصحفين',
            desc: 'مقابلة نصية متزامنة بين المتن الكوفي والمتن المدني آية بآية',
            icon: Scale,
          },
          {
            id: 'mushaf-diff-table',
            label: 'جدول فوارق المصاحف',
            desc: 'فهرس وحصر فوارق العدين ورؤوس الآي بين الروايتين',
            icon: Table,
          },
          {
            id: 'meccan-medinan',
            label: 'مقارنة المكي والمدني',
            desc: 'التحليل المقارن بين خصائص السور المكية والمدنية',
            icon: BarChart3,
          },
          {
            id: 'comparator',
            label: 'مقارنة السور',
            desc: 'مقارنة إحصائية مباشرة بين سورتين مختارتين',
            icon: GitCompare,
          },
          {
            id: 'word-comparator',
            label: 'مقارنة الكلمات',
            desc: 'المقارنة الإحصائية الخام للكلمات والألفاظ والتزامن النصي',
            icon: ArrowRightLeft,
          },
        ],
      },
      {
        id: 'letters',
        label: 'الحروف والتشكيل',
        shortLabel: 'الحروف',
        items: [
          {
            id: 'letters-heatmap',
            label: 'خريطة الحروف',
            desc: 'مصفوفة التردد الحسابي للحروف الـ 28 عبر كل السور',
            icon: Flame,
          },
          {
            id: 'letters-extremes',
            label: 'القيم القصوى للحروف',
            desc: 'أعلى وأدنى تكرار ونسب لكل حرف من حروف المعجم',
            icon: Layers,
          },
          {
            id: 'letters-diacritics',
            label: 'حركات التشكيل',
            desc: 'إحصاء الحركات والتنوين والسكون والشدات',
            icon: BookOpen,
          },
          {
            id: 'letters-cumulative',
            label: 'التوزيع التراكمي',
            desc: 'المنحنى التراكمي الرياضي لتدفق الحروف عبر القرآن',
            icon: TrendingUp,
          },
        ],
      },
      {
        id: 'linguistics',
        label: 'اللسانيات والإيقاع',
        shortLabel: 'اللسانيات',
        items: [
          {
            id: 'verse-endings',
            label: 'فواصل الآيات والإيقاع',
            desc: 'حروف الروي وتجانس الفواصل الصوتية والإيقاع',
            icon: Music,
          },
          {
            id: 'letters-phonetics',
            label: 'مخارج وأصوات الحروف',
            desc: 'رادار المخارج والصفات الصوتية والتجانس الصوتي',
            icon: Sparkles,
          },
          {
            id: 'openings-families',
            label: 'عوائل السور وفواتح الحروف',
            desc: 'الفواتح الـ 29 وعوائل آل حم والمسبحات والطواسين',
            icon: Sparkles,
          },
          {
            id: 'lexical-richness',
            label: 'مختبر زيف، والتنوع المعجمي',
            desc: 'قانون زيف اللساني، التنوع المفرداتي، والتناسب الذهبي',
            icon: Brain,
          },
        ],
      },
      {
        id: 'similarity',
        label: 'التشابه والتنقيب',
        shortLabel: 'التشابه',
        items: [
          {
            id: 'similarity-matrix',
            label: 'مصفوفة تشابه السور',
            desc: 'مصفوفة ومستكشف التشابه الصرفي والإحصائي 114×114',
            icon: Network,
          },
          {
            id: 'similarity-clusters',
            label: 'عناقيد وتصنيف السور',
            desc: 'عناقيد تحزيب الصحابة المأثور (فَمِي بِشَوْقٍ) والتدرج الإيقاعي',
            icon: Share2,
          },
          {
            id: 'mutashabihat-lab',
            label: 'مختبر المتشابهات',
            desc: 'مقارنة المتشابهات اللفظية والزيادة والنقصان وضوابط التمييز والمراجعة',
            icon: Sparkles,
          },
          {
            id: 'word-frequencies',
            label: 'مختبر الترددات القرآنية',
            desc: 'إحصاءات ترددات الكلمات القرآنية ومواضعها وعلاقاتها العددية',
            icon: BarChart3,
          },
        ],
      },
    ],
    []
  );

  // Identify active group and active item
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

  const handleSelectTab = (tabId: ActiveTab) => {
    setActiveTab(tabId);
    if (isMethodologyOpen && onCloseMethodology) {
      onCloseMethodology();
    }
    setOpenGroupDropdown(null);
    setMobileMenuOpen(false);
  };

  const toggleDropdown = (triggerKey: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setOpenGroupDropdown(prev => prev === triggerKey ? null : triggerKey);
  };

  return (
    <header className="relative z-40 w-full bg-[#FAF8F2] dark:bg-[#0E201E] text-[#0F1419] dark:text-[#F4F0E7] border-b border-[#DED8C9] dark:border-[#1F3835] shadow-xs select-none transition-colors duration-150">
      <div className="max-w-[1600px] w-full mx-auto px-2.5 sm:px-4 lg:px-6">
        
        {/* Tier 1: Main Brand & Scholarly Control Bar */}
        <div className="flex flex-wrap items-center justify-between min-h-[50px] sm:min-h-[56px] py-1.5 sm:py-2 gap-2 min-w-0">
          
          {/* Right Zone (RTL start): Brand Identity — clickable entry to Standalone Methodology Reference */}
          <button
            type="button"
            onClick={() => {
              if (isMethodologyOpen) {
                onCloseMethodology?.();
              } else {
                onOpenMethodology?.();
              }
              setOpenGroupDropdown(null);
              setMobileMenuOpen(false);
            }}
            aria-pressed={isMethodologyOpen}
            aria-label={isMethodologyOpen ? 'العودة من المرجع المنهجي إلى التطبيق' : 'فتح المرجع المنهجي الشامل — بصمة السور'}
            title={isMethodologyOpen ? 'العودة إلى واجهة التطبيق' : 'فتح المرجع المنهجي — بصمة السور'}
            className={`group flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0 text-right rounded-[6px] px-1.5 py-1 -mr-1.5 transition-colors cursor-pointer ${
              isMethodologyOpen
                ? 'bg-[#E8F1EF] dark:bg-[#183130] ring-1 ring-[#1A5C5C]/45 dark:ring-[#C5A16A]/50'
                : 'hover:bg-[#EFECE2]/80 dark:hover:bg-[#122B2A]/80'
            }`}
          >
            {/* Islamic Geometric Rosette Brand Mark */}
            <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-[7px] sm:rounded-[8px] flex items-center justify-center shrink-0 shadow-2xs border transition-colors ${
              isMethodologyOpen
                ? 'bg-[#1A5C5C] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#C5A16A]'
                : 'bg-[#EFECE2] dark:bg-[#162E2B] border-[#DED8C9] dark:border-[#B8935F]/40 group-hover:border-[#1A5C5C]/50 dark:group-hover:border-[#C5A16A]/60'
            }`}>
              <svg
                className={`w-5 h-5 sm:w-5.5 sm:h-5.5 transition-colors ${
                  isMethodologyOpen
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

            {/* Brand Title and Subtitle in rigid horizontal alignment */}
            <div className="flex flex-col justify-center min-w-0 shrink-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap">
                <span className="text-lg font-bold font-sans-arabic tracking-tight text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                  بصمة السور
                </span>
                {/* Methodology status / mathematical badge: strictly 2XL only, NEVER floats on mobile */}
                <span className="hidden 2xl:inline-flex items-center text-[11px] font-mono px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#B8935F]/30 bg-[#EFECE2] dark:bg-[#122B2A]/80 text-[#1A5C5C] dark:text-[#C5A16A] whitespace-nowrap shrink-0">
                  {isMethodologyOpen ? 'المرجع المنهجي مفتوح' : 'المرجع المنهجي'}
                </span>
              </div>
              <div className="hidden xl:block text-[10px] text-[#53605E] dark:text-[#A8BCB9] font-sans tracking-tight truncate max-w-[280px]">
                <span>Surah Fingerprint Lab · اضغط للشعار لفتح المرجع المنهجي</span>
              </div>
            </div>
          </button>

          {/* Center Zone: Active Section Breadcrumb (Desktop 2XL only) */}
          <div className="hidden 2xl:flex items-center gap-3 px-3 py-1.5 rounded-[6px] bg-[#EFECE2]/70 dark:bg-[#122B2A]/70 border border-[#DED8C9] dark:border-[#235251] min-w-0 shrink-0">
            {isMethodologyOpen ? (
              <>
                <span className="text-xs text-[#53605E] dark:text-[#A8BCB9] truncate">
                  التوثيق الأكاديمي
                </span>
                <span className="text-[#B8935F] text-xs">/</span>
                <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5 truncate">
                  <BookOpen className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#B8935F] shrink-0" />
                  <span className="truncate">المرجع المنهجي — بصمة السور</span>
                </span>
              </>
            ) : (
              <>
                <span className="text-xs text-[#53605E] dark:text-[#A8BCB9] truncate">
                  {activeTab === 'statistical-standards' ? 'الضبط المنهجي' : activeGroup.label}
                </span>
                <span className="text-[#B8935F] text-xs">/</span>
                <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5 truncate">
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

          {/* DESKTOP & TABLET CONTROLS (>= 768px): Single or multi-row responsive non-clipping controls */}
          <div className="hidden md:flex flex-wrap items-center gap-1.5 sm:gap-2 justify-end min-w-0">
            
            {/* Mushaf Switcher */}
            <button
              type="button"
              onClick={toggleActiveMushaf}
              className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-xs font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#C5A16A] shadow-2xs cursor-pointer hover:border-[#1A5C5C]/50 transition-colors shrink-0 whitespace-nowrap"
              title={activeMushaf === 'kufi' ? 'المصحف الحالي: الكوفي (حفص) - انقر للتحويل للمدني' : 'المصحف الحالي: المدني (ورش) - انقر للتحويل للكوفي'}
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
              <span>{activeMushaf === 'kufi' ? 'الكوفي' : 'المدني'}</span>
            </button>

            {/* Global Standards Switcher */}
            <GlobalStandardsSwitcher 
              variant="navbar"
              align="left"
              onOpenFullLab={() => setActiveTab('statistical-standards')}
            />

            {/* Appearance Settings (Zoom) */}
            <button
              type="button"
              onClick={openAppearanceSettings}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] text-xs font-bold transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
              title={`إعدادات المظهر والتكبير (${uiScale}٪)`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
              <span className="font-sans-arabic hidden xl:inline">المظهر</span>
              <span className="text-[10px] font-mono px-1 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A]">
                {uiScale}٪
              </span>
            </button>

            {/* Unified Queries Button */}
            <button
              type="button"
              onClick={() => openQuery(activeTab)}
              aria-pressed={isQueryOpen}
              aria-label="الاستعلامات"
              className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-[6px] border text-xs font-bold font-sans-arabic transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap ${
                isQueryOpen
                  ? 'bg-[#E8F1EF] dark:bg-[#183130] border-[#1A5C5C]/50 dark:border-[#C5A16A]/60 text-[#1A5C5C] dark:text-[#C5A16A]'
                  : 'bg-[#FAF8F2] dark:bg-[#122B2A] border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
              }`}
              title={`الاستعلامات والشرح المعرفي: ${activeToolLabel}`}
            >
              <BookOpen className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
              <span className="font-sans-arabic hidden xl:inline">الاستعلامات</span>
            </button>

            {/* Unified Tool Guide & Interactive Explanation Button */}
            <div className="shrink-0">
              <ToolGuideButton
                toolId={activeTab}
                label="دليل الأداة"
                size="md"
                variant="outline"
                tooltipText={`دليل الأداة والشرح التفاعلي: ${activeToolLabel}`}
                className="shadow-2xs whitespace-nowrap [&>span.font-sans-arabic]:hidden [&>span.font-sans-arabic]:xl:inline"
              />
            </div>

            {/* Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 sm:p-2 rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer shadow-2xs shrink-0"
              title={theme === 'light' ? 'التحويل للوضع الليلي' : 'التحويل للوضع النهاري'}
            >
              {theme === 'light' ? (
                <Moon className="w-4 h-4 text-[#1A5C5C]" />
              ) : (
                <Sun className="w-4 h-4 text-[#C5A16A]" />
              )}
            </button>

          </div>

          {/* MOBILE TOP BAR CONTROLS (< 768px): Strictly clean, never overflows */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0 justify-end">
            
            {/* Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 rounded-[6px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer shadow-2xs shrink-0"
              title={theme === 'light' ? 'التحويل للوضع الليلي' : 'التحويل للوضع النهاري'}
            >
              {theme === 'light' ? (
                <Moon className="w-4 h-4 text-[#1A5C5C]" />
              ) : (
                <Sun className="w-4 h-4 text-[#C5A16A]" />
              )}
            </button>

            {/* Mobile Menu & Tools Trigger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] text-xs font-bold font-sans-arabic shadow-2xs cursor-pointer active:scale-95 transition-transform shrink-0 whitespace-nowrap"
              title="أقسام البحث والأدوات"
              aria-label="أقسام البحث والأدوات"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              <span className="text-[11px] font-bold">الأقسام والأدوات</span>
            </button>

          </div>

        </div>

        {/* MOBILE SECONDARY QUICK TOOLBAR (< 768px): Dedicated horizontal scroll bar */}
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto no-scrollbar py-1.5 px-0.5 border-t border-[#DED8C9]/50 dark:border-[#1F3835]/50 flex-nowrap">
          
          {/* Quick Group Switcher for Mobile - opens group tools dropdown */}
          <div className="flex items-center gap-1 shrink-0">
            {navGroups.map((group) => {
              const isGroupActive = activeGroup.id === group.id;
              const isDropdownOpen = openGroupDropdown === `mobile-${group.id}`;
              return (
                <div
                  key={`mobile-${group.id}`}
                  ref={(el) => { groupButtonRefs.current[`mobile-${group.id}`] = el; }}
                  className="shrink-0"
                >
                  <button
                    type="button"
                    data-group-dropdown-trigger="true"
                    onClick={(e) => toggleDropdown(`mobile-${group.id}`, e)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-[11px] font-bold font-sans-arabic shrink-0 whitespace-nowrap cursor-pointer transition-colors ${
                      isDropdownOpen
                        ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-xs ring-1 ring-[#1A5C5C]'
                        : isGroupActive
                          ? 'bg-[#EFECE2] text-[#0F1419] dark:bg-[#162E2B] dark:text-[#F4F0E7] border border-[#1A5C5C]/50'
                          : 'bg-[#FAF8F2] dark:bg-[#122B2A] text-[#53605E] dark:text-[#A8BCB9] border border-[#DED8C9] dark:border-[#235251]'
                    }`}
                    title={`عرض أدوات ${group.label}`}
                    aria-expanded={isDropdownOpen}
                    aria-haspopup="menu"
                  >
                    <span>{group.shortLabel}</span>
                    <ChevronDown className={`w-2.5 h-2.5 text-[#B8935F] transition-transform duration-150 ${isDropdownOpen ? 'rotate-180 text-white' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="w-px h-4 bg-[#DED8C9] dark:bg-[#235251] shrink-0 mx-0.5" />

          {/* 1. Quick Mushaf Switcher */}
          <button
            type="button"
            onClick={toggleActiveMushaf}
            className="flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-[11px] font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#C5A16A] shadow-2xs cursor-pointer shrink-0 whitespace-nowrap"
            title="تبديل المصحف"
          >
            <ArrowRightLeft className="w-3 h-3 text-[#B8935F]" />
            <span>{activeMushaf === 'kufi' ? 'الكوفي' : 'المدني'}</span>
          </button>

          {/* 2. Quick Global Standards Switcher */}
          <GlobalStandardsSwitcher 
            variant="compact"
            align="left"
            onOpenFullLab={() => setActiveTab('statistical-standards')}
          />

          {/* 3. Quick Appearance Modal Trigger */}
          <button
            type="button"
            onClick={openAppearanceSettings}
            className="flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap"
            title="إعدادات المظهر"
          >
            <SlidersHorizontal className="w-3 h-3 text-[#B8935F]" />
            <span className="font-sans-arabic">المظهر</span>
            <span className="text-[10px] font-mono px-0.5 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A]">
              {uiScale}٪
            </span>
          </button>

          {/* 4. Quick Queries Button */}
          <button
            type="button"
            onClick={() => openQuery(activeTab)}
            className="flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#FAF8F2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] text-[11px] font-bold font-sans-arabic cursor-pointer shrink-0 whitespace-nowrap"
            title={`الاستعلامات: ${activeToolLabel}`}
          >
            <BookOpen className="w-3 h-3 text-[#B8935F] shrink-0" />
            <span>الاستعلامات</span>
          </button>

          {/* 5. Quick Tool Guide Button */}
          <div className="shrink-0">
            <ToolGuideButton
              toolId={activeTab}
              label="دليل الأداة"
              size="sm"
              variant="outline"
              tooltipText={`دليل الأداة والشرح التفاعلي: ${activeToolLabel}`}
              className="text-[11px] py-1 px-2 shrink-0 whitespace-nowrap"
            />
          </div>

        </div>

        {/* Tier 2: Primary Hierarchical Navigation Bar (Desktop & Tablet) */}
        <nav
          ref={dropdownRef}
          className="hidden md:block border-t border-[#DED8C9] dark:border-[#1F3835] py-1.5 relative min-w-0"
        >
          {/* Tablet & Desktop: Streamlined Two-Row Structure without disjointed wrapping */}
          <div className="flex flex-col gap-1.5">
            
            {/* Row 1: The 5 Research Groups in a clean, unified horizontal strip with flexible wrapping */}
            <div className="flex items-center gap-1.5 overflow-visible py-1 px-0.5 flex-wrap min-w-0">
              {navGroups.map((group, groupIndex) => {
                const isGroupActive = activeGroup.id === group.id;
                const isDropdownOpen = openGroupDropdown === group.id;
                const alignLeft = groupIndex >= 3;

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
                      className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-[6px] text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap min-h-[34px] ${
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
                      <span className="hidden lg:inline">{group.label}</span>
                      <span className="lg:hidden">{group.shortLabel}</span>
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

            {/* Row 2: Sub-tools of currently active group in an elegant flexible strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-0.5 border-t border-[#DED8C9]/40 dark:border-[#1F3835]/40 flex-wrap min-w-0">
              {activeGroup.items.map((item) => {
                const isSelected = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[5px] text-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap min-h-[32px] ${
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

        {/* Unified Portal Dropdown for Group Tools (Desktop & Mobile) */}
        {openGroupDropdown && (() => {
          const effectiveGroupId = openGroupDropdown.replace('mobile-', '');
          const group = navGroups.find(g => g.id === effectiveGroupId);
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
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1A5C5C] dark:bg-[#C5A16A]" />
                  <span>{group.label}</span>
                </span>
                <span className="font-mono text-[10px] text-[#7B8885] dark:text-[#8B9B96] px-1.5 py-0.5 rounded bg-[#EFECE2] dark:bg-[#1A2E2C]">
                  {group.items.length} أدوات
                </span>
              </div>
              <div className="py-1 space-y-1">
                {group.items.map((item) => {
                  const isItemActive = activeTab === item.id;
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

        {/* Mobile Navigation Drawer / Panel */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#DED8C9] dark:border-[#1F3835] bg-[#FAF8F2] dark:bg-[#0E201E] py-3 px-2.5 space-y-4 max-h-[80vh] overflow-y-auto animate-in slide-in-from-top-2 duration-150">
            
            {/* 1. Mobile Utilities Card: All secondary tools organized neatly */}
            <div className="p-2.5 rounded-[8px] bg-[#EFECE2]/70 dark:bg-[#122B2A]/70 border border-[#DED8C9] dark:border-[#235251] space-y-2">
              <div className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#B8935F] px-1">
                إعدادات المصحف والمعايير والمظهر
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                {/* Standards Switcher full trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSelectTab('statistical-standards');
                  }}
                  className="flex items-center justify-between p-2 rounded-[6px] text-xs font-bold bg-[#FAF8F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] border border-[#DED8C9] dark:border-[#33433F] cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                    <span className="truncate">المعايير ({activeProfile.categories.length}ح)</span>
                  </div>
                  <ChevronDown className="w-3 h-3 text-[#7B8885] -rotate-90" />
                </button>

                {/* Appearance Modal trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAppearanceSettings();
                  }}
                  className="flex items-center justify-between p-2 rounded-[6px] text-xs font-bold bg-[#FAF8F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] border border-[#DED8C9] dark:border-[#33433F] cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] shrink-0" />
                    <span>المظهر ({uiScale}٪)</span>
                  </div>
                  <ChevronDown className="w-3 h-3 text-[#7B8885] -rotate-90" />
                </button>

                {/* Queries trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openQuery(activeTab);
                  }}
                  className="flex items-center justify-center gap-1.5 p-2 rounded-[6px] text-xs font-bold bg-[#FAF8F2] dark:bg-[#172322] text-[#1A5C5C] dark:text-[#C5A16A] border border-[#DED8C9] dark:border-[#33433F] cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                  <span>الاستعلامات</span>
                </button>

                {/* Tool Guide trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openGuide(activeTab);
                  }}
                  className="flex items-center justify-center gap-1.5 p-2 rounded-[6px] text-xs font-bold bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                  <span className="truncate">دليل الأداة: {activeToolLabel}</span>
                </button>
              </div>
            </div>

            {/* 2. All 5 Navigation Groups with Touch-friendly Cards */}
            <div className="space-y-3">
              {navGroups.map((group) => (
                <div key={group.id} className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#B8935F] px-1.5 flex items-center justify-between">
                    <span>{group.label}</span>
                    <span className="font-mono text-[10px] opacity-70">({group.items.length} أدوات)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1">
                    {group.items.map((item) => {
                      const isSelected = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectTab(item.id)}
                          className={`flex items-center justify-between p-3 min-h-[46px] rounded-[6px] text-xs font-sans-arabic text-right transition-colors cursor-pointer active:scale-[0.99] ${
                            isSelected
                              ? 'bg-[#1A5C5C] text-white font-bold dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-xs'
                              : 'bg-[#FAF8F2] dark:bg-[#122B2A]/60 text-[#53605E] dark:text-[#A8BCB9] border border-[#DED8C9]/80 dark:border-[#235251]/60 hover:bg-[#EFECE2]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <item.icon className="w-4 h-4 text-[#B8935F] shrink-0" />
                            <div className="flex flex-col min-w-0">
                              <span className="font-bold truncate">{item.label}</span>
                              <span className={`text-[10px] truncate ${isSelected ? 'text-[#EFECE2]' : 'text-[#7B8885]'}`}>{item.desc}</span>
                            </div>
                          </div>
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#B8935F] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

          </div>
        )}

      </div>
    </header>
  );
};
