/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Tool Guide Modal Component — Surah Fingerprint Lab
 * Authoritative educational reference and scientific operational manual.
 * Dedicated in-depth documentation router for all tools in the laboratory,
 * powered directly by the comprehensive data in toolGuidesData.ts and advancedToolGuidesData.ts.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  SlidersHorizontal,
  Flame,
  Grid,
  LayoutDashboard,
  BookOpen,
  Compass,
  MapPin,
  ArrowRightLeft,
  Scale,
  Award,
  Activity,
  CheckCircle2,
  TrendingUp,
  Music,
  BarChart2,
  Search,
  Sparkles,
  Network,
  Share2,
  Split,
  Columns,
  Table,
  Layers,
  HelpCircle,
  Lightbulb,
  FileQuestion,
  Wrench,
  Check,
  ChevronDown,
  Info,
  GraduationCap,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { useToolGuide, ADVANCED_SECTIONS_ORDER } from '../../context/ToolGuideContext';
import { useTheme } from '../../context/ThemeContext';
import { ActiveTab } from '../../types';
import { Modal } from '../overlay/Modal';
import { getToolGuide, TOOL_GUIDES_DATA } from '../../data/toolGuidesData';
import { AdvancedGuideSectionId, ToolGuideData } from '../../types/toolGuides';
import { AdvancedGuideView } from './AdvancedGuideView';
import { getSharedSearchEngine, parseSearchQuery } from '../../search';

const TOOL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'dashboard': LayoutDashboard,
  'quran-reader': BookOpen,
  'explorer': Compass,
  'position-explorer': MapPin,
  'comparator': ArrowRightLeft,
  'letters-heatmap': Flame,
  'letters-comparator': Scale,
  'letters-extremes': Award,
  'letters-phonetics': Activity,
  'letters-diacritics': CheckCircle2,
  'letters-cumulative': TrendingUp,
  'verse-endings': Music,
  'lexical-richness': BarChart2,
  'word-comparator': Search,
  'openings-families': Sparkles,
  'similarity-matrix': Grid,
  'similarity-matrix-114': Grid,
  'similarity-closest': Network,
  'similarity-clusters': Share2,
  'meccan-medinan': Split,
  'mushaf-direct': Columns,
  'mushaf': Columns,
  'mushaf-diff-table': Table,
  'statistical-standards': SlidersHorizontal
};

export const ToolGuideModal: React.FC = () => {
  const { isOpen, activeToolId, openGuide, closeGuide } = useToolGuide();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const toolKey = activeToolId || 'statistical-standards';
  const guideData: ToolGuideData | null = useMemo(() => {
    return getToolGuide(toolKey);
  }, [toolKey]);

  const [activeTab, setActiveTab] = useState<'concept' | 'research-questions' | 'usage' | 'interpretation'>('concept');
  const [viewMode, setViewMode] = useState<'standard' | 'advanced'>('standard');
  const [activeAdvancedSection, setActiveAdvancedSection] = useState<AdvancedGuideSectionId>('conceptual-intro');
  const [isToolSwitcherOpen, setIsToolSwitcherOpen] = useState(false);
  const [toolSearchQuery, setToolSearchQuery] = useState('');
  const switcherRef = useRef<HTMLDivElement>(null);

  // Close switcher when clicking outside it
  useEffect(() => {
    if (!isToolSwitcherOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setIsToolSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isToolSwitcherOpen]);

  // Handle modal close: if tool switcher is open, close switcher first on Escape
  const handleModalClose = () => {
    if (isToolSwitcherOpen) {
      setIsToolSwitcherOpen(false);
      return;
    }
    closeGuide();
  };

  // All available guides for search and navigation
  const allAvailableTools = useMemo(() => {
    return Object.values(TOOL_GUIDES_DATA).map(g => ({
      id: g.id,
      title: g.title,
      category: g.category,
      badgeText: g.badgeText,
      subtitle: g.subtitle
    }));
  }, []);

  const toolSearchParsed = useMemo(() => parseSearchQuery(toolSearchQuery), [toolSearchQuery]);

  // Filtered tools in switcher
  const filteredTools = useMemo(() => {
    if (!toolSearchQuery.trim()) return allAvailableTools;
    if (toolSearchParsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    const ortho = { mode: 'orthographic' as const };
    return allAvailableTools.filter(t =>
      engine.isTextMatch(t.title, toolSearchQuery, ortho) ||
      engine.isTextMatch(t.category, toolSearchQuery, ortho) ||
      engine.isTextMatch(t.subtitle, toolSearchQuery, ortho) ||
      (t.badgeText && engine.isTextMatch(t.badgeText, toolSearchQuery, ortho))
    );
  }, [allAvailableTools, toolSearchQuery, toolSearchParsed]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab('concept');
      setViewMode('standard');
      setActiveAdvancedSection('conceptual-intro');
      setIsToolSwitcherOpen(false);
      setToolSearchQuery('');
    }
  }, [isOpen, toolKey]);

  if (!isOpen) return null;

  const ToolIcon = (activeToolId && TOOL_ICONS[activeToolId]) || SlidersHorizontal;
  const title = guideData?.title || 'الدليل المعياري للأداة';
  const subtitle = guideData?.subtitle || 'المرجع الأكاديمي والتشغيلي للمختبر';
  const category = guideData?.category || 'المعايير والتوثيق';
  const hasAdvanced = Boolean(guideData?.hasAdvancedGuide && guideData?.advancedGuide);

  const handleNextAdvancedSection = () => {
    const currentIndex = ADVANCED_SECTIONS_ORDER.indexOf(activeAdvancedSection);
    if (currentIndex < ADVANCED_SECTIONS_ORDER.length - 1) {
      setActiveAdvancedSection(ADVANCED_SECTIONS_ORDER[currentIndex + 1]);
    }
  };

  const handlePrevAdvancedSection = () => {
    const currentIndex = ADVANCED_SECTIONS_ORDER.indexOf(activeAdvancedSection);
    if (currentIndex > 0) {
      setActiveAdvancedSection(ADVANCED_SECTIONS_ORDER[currentIndex - 1]);
    }
  };

  const handleSelectTool = (id: string) => {
    openGuide(id as ActiveTab);
    setIsToolSwitcherOpen(false);
    setToolSearchQuery('');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleModalClose}
      maxWidth="5xl"
      ariaLabel={title}
      closeOnBackdropClick={true}
      closeOnEscape={true}
      className={`rounded-[8px] border shadow-2xl overflow-hidden flex flex-col ${
        isDark 
          ? 'bg-[#101817] border-[#33433F] text-[#F4F0E7]' 
          : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
      }`}
    >
      {/* 1. Header with Title & Navigation Switcher */}
      <div className={`flex items-center justify-between px-4 sm:px-6 py-3.5 border-b shrink-0 relative ${
        isDark ? 'border-[#33433F] bg-[#142625]' : 'border-[#DED8C9] bg-[#F7F4EA]'
      }`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[6px] bg-[#1A5C5C] text-[#F4F0E7] flex items-center justify-center font-bold shadow-xs shrink-0">
            <ToolIcon className="w-5 h-5 text-[#F4F0E7]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setIsToolSwitcherOpen(!isToolSwitcherOpen)}
                className="group flex items-center gap-1.5 font-heading font-bold text-base sm:text-lg text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer truncate text-right"
                title="انقر لتصفح والتبديل بين أدلة الأدوات القرآنية"
              >
                <span className="truncate">{title}</span>
                <ChevronDown className={`w-4 h-4 transition-transform shrink-0 ${isToolSwitcherOpen ? 'rotate-180' : ''}`} />
              </button>

              <span className={`text-[10px] px-2 py-0.5 rounded-[4px] font-sans-arabic font-bold border shrink-0 ${
                isDark ? 'bg-[#1A3836] border-[#33433F] text-[#C5A16A]' : 'bg-[#EFECE2] border-[#DED8C9] text-[#1A5C5C]'
              }`}>
                {category}
              </span>

              {guideData?.badgeText && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 font-sans-arabic hidden sm:inline">
                  {guideData.badgeText}
                </span>
              )}
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] truncate mt-0.5 font-sans-arabic">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 mr-2">
          {hasAdvanced && (
            <div className="flex items-center rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] p-0.5 bg-[#FAF8F2] dark:bg-[#121C1B]">
              <button
                type="button"
                onClick={() => setViewMode('standard')}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-sans-arabic font-bold transition-all cursor-pointer ${
                  viewMode === 'standard'
                    ? 'bg-[#1A5C5C] text-white shadow-xs'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
                }`}
              >
                الدليل المعياري
              </button>
              <button
                type="button"
                onClick={() => setViewMode('advanced')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs font-sans-arabic font-bold transition-all cursor-pointer ${
                  viewMode === 'advanced'
                    ? 'bg-[#B8935F] text-white shadow-xs'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>المسار التعليمي</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={closeGuide}
            className={`p-1.5 rounded-[6px] transition-colors cursor-pointer shrink-0 ${
              isDark ? 'text-[#B7C1BC] hover:text-[#F4F0E7] hover:bg-white/5' : 'text-[#53605E] hover:text-[#0F1419] hover:bg-black/5'
            }`}
            aria-label="إغلاق الدليل"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Searchable Tool Switcher Dropdown Panel */}
        {isToolSwitcherOpen && (
          <div 
            ref={switcherRef}
            className="absolute top-full right-2 left-2 sm:right-6 sm:left-auto sm:w-[440px] max-w-[calc(100vw-2rem)] z-50 mt-1 max-h-[calc(100dvh-120px)] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-2xl p-3 flex flex-col gap-2 animate-in fade-in slide-in-from-top-2 duration-150"
          >
            <div className="flex items-center justify-between pb-1 border-b border-[#DED8C9] dark:border-[#33433F] shrink-0">
              <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5 font-sans-arabic">
                <BookOpen className="w-3.5 h-3.5 text-[#B8935F]" />
                فهرس أدلة ومختبرات بصمة السور
              </span>
              <button
                type="button"
                onClick={() => setIsToolSwitcherOpen(false)}
                className="text-xs text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7B8885]" />
                <input
                  type="text"
                  value={toolSearchQuery}
                  onChange={(e) => setToolSearchQuery(e.target.value)}
                  placeholder="ابحث عن أداة أو مختبر..."
                  className="w-full pr-8 pl-3 py-1.5 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] focus:outline-hidden focus:border-[#1A5C5C]"
                  autoFocus
                />
              </div>
              {toolSearchQuery.trim() && toolSearchParsed.kind === 'invalid' && (
                <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                  {toolSearchParsed.error}
                </p>
              )}
            </div>

            <div className="max-h-48 sm:max-h-56 overflow-y-auto divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60 scrollbar-thin">
              {filteredTools.map(t => {
                const ItemIcon = TOOL_ICONS[t.id] || SlidersHorizontal;
                const isCurrent = t.id === toolKey;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTool(t.id)}
                    className={`w-full text-right p-2 flex items-center justify-between gap-2 hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B] rounded-[4px] transition-colors cursor-pointer ${
                      isCurrent ? 'bg-[#1A5C5C]/10 font-bold' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <ItemIcon className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-[#0F1419] dark:text-[#F4F0E7] truncate">{t.title}</div>
                        <div className="text-[10px] text-[#7B8885] truncate font-mono">{t.category}</div>
                      </div>
                    </div>
                    {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
              {filteredTools.length === 0 && (
                <div className="p-4 text-center text-xs text-[#7B8885]">
                  لا توجد أداة تطابق "{toolSearchQuery}"
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Standard Guide Navigation Tabs (if in standard mode) */}
      {viewMode === 'standard' && (
        <div className={`px-4 sm:px-6 py-2 border-b flex items-center gap-2 overflow-x-auto shrink-0 ${
          isDark ? 'border-[#33433F] bg-[#121C1B]' : 'border-[#E8E2D6] bg-[#F1ECE0]/60'
        }`}>
          {[
            { id: 'concept', label: '1. الفكرة والمفهوم', icon: Lightbulb },
            { id: 'research-questions', label: '2. السؤال البحثي', icon: FileQuestion },
            { id: 'usage', label: '3. طريقة الاستخدام', icon: Wrench },
            { id: 'interpretation', label: '4. فهم النتائج والمؤشرات', icon: BarChart2 }
          ].map(tab => {
            const TabIcon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-sans-arabic font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#1A5C5C] text-white shadow-xs'
                    : isDark
                      ? 'text-[#B7C1BC] hover:text-[#F4F0E7] hover:bg-white/5'
                      : 'text-[#53605E] hover:text-[#0F1419] hover:bg-white/60'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Content Area */}
      <div className="p-4 sm:p-6 overflow-y-auto space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed flex-1">
        {viewMode === 'advanced' && guideData?.advancedGuide ? (
          <AdvancedGuideView
            guide={guideData.advancedGuide}
            activeSection={activeAdvancedSection}
            onSelectSection={setActiveAdvancedSection}
            onNextSection={handleNextAdvancedSection}
            onPrevSection={handlePrevAdvancedSection}
          />
        ) : guideData ? (
          <div className="space-y-6 max-w-4xl mx-auto">
            {/* TAB 1: Concept */}
            {activeTab === 'concept' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="p-4 rounded-[8px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
                  <h4 className="font-heading font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                    ما هي هذه الأداة بالضبط وما فائدتها؟
                  </h4>
                  <p className="text-xs sm:text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-relaxed">
                    {guideData.concept.simpleExplanation}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-2">
                    <h5 className="font-bold text-xs text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-[#B8935F]" />
                      <span>لماذا نحتاج هذا التحليل؟</span>
                    </h5>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                      {guideData.concept.whyNeedIt}
                    </p>
                  </div>

                  <div className="p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-2">
                    <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#79A9A0] flex items-center gap-1.5">
                      <Compass className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                      <span>الهدف البحثي والاستقرائي</span>
                    </h5>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                      {guideData.concept.researchGoal}
                    </p>
                  </div>
                </div>

                {guideData.concept.distinctiveFeature && (
                  <div className="p-4 rounded-[8px] bg-[#1A5C5C]/5 dark:bg-[#2B7470]/10 border border-[#1A5C5C]/20 dark:border-[#2B7470]/30 space-y-1">
                    <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                      الميزة الفارقة لهذه الأداة:
                    </h5>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                      {guideData.concept.distinctiveFeature}
                    </p>
                  </div>
                )}

                {guideData.concept.keyPoints && guideData.concept.keyPoints.length > 0 && (
                  <div className="p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-2">
                    <h5 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                      النقاط والميزات الجوهرية:
                    </h5>
                    <ul className="space-y-1.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      {guideData.concept.keyPoints.map((pt, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0 mt-0.5" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Research Questions */}
            {activeTab === 'research-questions' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="p-4 rounded-[8px] bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 border border-[#1A5C5C]/25 dark:border-[#2B7470]/35 space-y-2">
                  <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                    <span>السؤال البحثي الأكبر الذي تجيب عنه الأداة:</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-[#0F1419] dark:text-[#F4F0E7] font-bold leading-relaxed">
                    {guideData.researchQuestions.primaryQuestion}
                  </p>
                </div>

                {guideData.researchQuestions.subQuestions && guideData.researchQuestions.subQuestions.length > 0 && (
                  <div className="space-y-3">
                    <h5 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                      أسئلة فرعية تفصيلية يمكنك بحثها:
                    </h5>
                    <div className="grid grid-cols-1 gap-3">
                      {guideData.researchQuestions.subQuestions.map((sq, idx) => (
                        <div key={idx} className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-1.5">
                          <div className="font-bold text-xs text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
                            <span className="w-4 h-4 rounded-full bg-[#B8935F]/20 flex items-center justify-center text-[10px] font-mono shrink-0">
                              {idx + 1}
                            </span>
                            <span>{sq.question}</span>
                          </div>
                          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                            {sq.explanation}
                          </p>
                          {sq.exampleQuery && (
                            <div className="p-2 rounded-[4px] bg-[#F7F4EA] dark:bg-[#121C1B] text-[11px] text-[#1A5C5C] dark:text-[#79A9A0] font-mono">
                              💡 مثال استقرائي: {sq.exampleQuery}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {guideData.researchQuestions.realWorldQueries && guideData.researchQuestions.realWorldQueries.length > 0 && (
                  <div className="space-y-3">
                    <h5 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#B8935F]" />
                      <span>تطبيقات وأسئلة عملية جاهزة للتجربة الفورية:</span>
                    </h5>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {guideData.researchQuestions.realWorldQueries.map((rq, idx) => (
                        <div key={idx} className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-2">
                          <h6 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                            {rq.title}
                          </h6>
                          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                            {rq.prompt}
                          </p>
                          <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] space-y-1">
                            <span className="font-bold block">خطوات التنفيذ:</span>
                            <ol className="list-decimal list-inside space-y-0.5">
                              {rq.actionSteps.map((step, sIdx) => (
                                <li key={sIdx}>{step}</li>
                              ))}
                            </ol>
                          </div>
                          <div className="p-2 rounded-[4px] bg-[#B8935F]/10 text-[11px] text-[#8C6B37] dark:text-[#C5A16A]">
                            ✨ المخرج المتوقع: {rq.expectedInsight}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Usage */}
            {activeTab === 'usage' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="space-y-3">
                  <h4 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    خطوات الاستخدام خطوة بخطوة:
                  </h4>
                  <div className="space-y-2">
                    {guideData.usageGuide.steps.map((step, idx) => (
                      <div key={idx} className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full bg-[#1A5C5C] text-white flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5">
                          {step.stepNumber || idx + 1}
                        </div>
                        <div className="space-y-1 flex-1">
                          <h5 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                            {step.title}
                          </h5>
                          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                            {step.description}
                          </p>
                          {step.tip && (
                            <div className="text-[11px] text-[#8C6B37] dark:text-[#C5A16A] pt-0.5">
                              💡 {step.tip}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {guideData.usageGuide.optionsExplained && guideData.usageGuide.optionsExplained.length > 0 && (
                  <div className="space-y-3">
                    <h5 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                      عناصر التحكم والخيارات المتاحة:
                    </h5>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {guideData.usageGuide.optionsExplained.map((ctrl, idx) => (
                        <div key={idx} className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-1">
                          <div className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                            {ctrl.name}
                          </div>
                          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                            {ctrl.meaning}
                          </p>
                          <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                            متى يُستخدم: {ctrl.whenToUse}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {guideData.usageGuide.executionAndDisplay && (
                  <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-1 text-xs">
                    <div className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      طريقة التنفيذ ومكان ظهور النتائج:
                    </div>
                    <p className="text-[#53605E] dark:text-[#B7C1BC]">
                      {guideData.usageGuide.executionAndDisplay.howToExecute}
                    </p>
                    <p className="text-[#7B8885] dark:text-[#8B9B96]">
                      {guideData.usageGuide.executionAndDisplay.whereResultsAppear}
                    </p>
                  </div>
                )}

                {guideData.usageGuide.proTip && (
                  <div className="p-3.5 rounded-[8px] bg-[#B8935F]/15 border border-[#B8935F]/35 space-y-1">
                    <span className="font-bold text-xs text-[#8C6B37] dark:text-[#C5A16A] block">
                      💡 نصيحة احترافية للباحث المتقدم:
                    </span>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                      {guideData.usageGuide.proTip}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: Interpretation */}
            {activeTab === 'interpretation' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="space-y-3">
                  <h4 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    المؤشرات الإحصائية وكيفية قراءتها وتفسيرها:
                  </h4>
                  <div className="space-y-3">
                    {guideData.resultsInterpretation.metrics.map((metric, idx) => (
                      <div key={idx} className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-1.5">
                        <div className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                          {metric.term}
                        </div>
                        <p className="text-xs text-[#0F1419] dark:text-[#F4F0E7] leading-relaxed">
                          {metric.plainMeaning}
                        </p>
                        <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                          🔍 <span className="font-bold">دليل القراءة:</span> {metric.interpretationGuide}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {guideData.resultsInterpretation.advancedNotes && guideData.resultsInterpretation.advancedNotes.length > 0 && (
                  <div className="p-3.5 rounded-[6px] bg-[#B8935F]/10 border border-[#B8935F]/30 space-y-1.5">
                    <span className="font-bold text-xs text-[#8C6B37] dark:text-[#C5A16A] block">
                      ملاحظات وتنبيهات علمية:
                    </span>
                    <ul className="list-disc list-inside space-y-1 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      {guideData.resultsInterpretation.advancedNotes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-12 space-y-2">
            <HelpCircle className="w-8 h-8 text-[#7B8885] mx-auto opacity-50" />
            <p className="text-sm text-[#53605E] dark:text-[#B7C1BC]">
              لم يتم العثور على دليل لهذه الأداة حالياً.
            </p>
          </div>
        )}
      </div>

      {/* 4. Footer */}
      <div className={`px-4 sm:px-6 py-3 border-t flex items-center justify-between shrink-0 ${
        isDark ? 'border-[#33433F] bg-[#142625]' : 'border-[#DED8C9] bg-[#F7F4EA]'
      }`}>
        <div className="flex items-center gap-2 text-[11px] text-[#7B8885] dark:text-[#8B9B96] hidden sm:flex font-sans-arabic">
          <span className="w-2 h-2 rounded-full bg-[#1A5C5C] dark:bg-[#C5A16A]" />
          <span>بصمة السور — المرجع الأكاديمي والتشغيلي الموحد للمختبرات القرآنية (22 مختبراً وأداة موثقة)</span>
        </div>
        <button
          type="button"
          onClick={closeGuide}
          className="px-5 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134646] text-white text-xs font-bold font-sans-arabic cursor-pointer transition-colors shadow-xs mr-auto sm:mr-0"
        >
          إغلاق الدليل
        </button>
      </div>
    </Modal>
  );
};
