import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw, Search, X } from 'lucide-react';
import { ActiveTab, MacroStatsData, MushafType } from '../types';
import { ALL_HOME_GROUPS, LabToolItem, findLabItemByTab } from '../data/labCatalog';
import { computeHomeFitScale } from '../utils/homeViewportFit';

function normalizeSearchText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

interface HomeViewProps {
  macroStats: MacroStatsData;
  activeMushaf: MushafType;
  lastActiveTab: ActiveTab;
  hasEnteredLab: boolean;
  homeResetNonce: number;
  onSelectTool: (tab: ActiveTab) => void;
  onOpenMethodology: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  macroStats,
  activeMushaf,
  lastActiveTab,
  hasEnteredLab,
  homeResetNonce,
  onSelectTool,
  onOpenMethodology,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [fitScale, setFitScale] = useState(1);

  const outerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const fitScaleRef = useRef(1);
  fitScaleRef.current = fitScale;

  // Reset back to Level 1 (primary labs) whenever user clicks the top-bar Home button
  useEffect(() => {
    setSelectedGroupId(null);
    setSearchQuery('');
  }, [homeResetNonce]);

  const lastToolInfo = useMemo(() => findLabItemByTab(lastActiveTab), [lastActiveTab]);

  const selectedGroup = useMemo(() => {
    if (!selectedGroupId) return null;
    return ALL_HOME_GROUPS.find((g) => g.id === selectedGroupId) || null;
  }, [selectedGroupId]);

  const normalizedQuery = useMemo(
    () => normalizeSearchText(searchQuery),
    [searchQuery]
  );

  const searchMatches = useMemo(() => {
    if (!normalizedQuery) return [];
    const termSpecs = searchQuery.includes('/')
      ? searchQuery
          .split('/')
          .map(seg => ({
            term: normalizeSearchText(seg),
            endsAtWordBoundary: /\s$/.test(seg),
          }))
          .filter(s => s.term.length > 0)
      : [
          {
            term: normalizedQuery,
            endsAtWordBoundary: /\s$/.test(searchQuery),
          },
        ];
    if (termSpecs.length === 0) return [];
    const matchesText = (rawText: string): boolean => {
      const normText = normalizeSearchText(rawText);
      const tokens = normText.split(/\s+/).map(token => token.replace(/[()«».,:;،؛\-—]/g, ''));
      return termSpecs.some(spec =>
        spec.endsAtWordBoundary
          ? tokens.some(token => token.endsWith(spec.term))
          : normText.includes(spec.term)
      );
    };
    const results: Array<{ groupLabel: string; item: LabToolItem }> = [];
    for (const group of ALL_HOME_GROUPS) {
      const groupMatched = matchesText(
        `${group.label} ${group.shortSummary} ${group.scopeSummary}`
      );
      for (const item of group.items) {
        const itemText = `${item.label} ${item.desc} ${item.researchBrief} ${item.keywords.join(' ')}`;
        if (groupMatched || matchesText(itemText)) {
          results.push({ groupLabel: group.label, item });
        }
      }
    }
    return results;
  }, [normalizedQuery, searchQuery]);

  // Dynamically guarantee Level 1 & Level 2 fit completely inside the available screen height
  // without vertical scrolling across window dimensions and zoom levels.
  useLayoutEffect(() => {
    if (normalizedQuery !== '') {
      if (fitScaleRef.current !== 1) {
        setFitScale(1);
      }
      return;
    }

    const measureAndFit = () => {
      const outer = outerRef.current;
      const content = contentRef.current;
      if (!outer || !content) return;

      const availableHeight = outer.getBoundingClientRect().height;
      const currentScale = fitScaleRef.current || 1;
      const naturalHeight = content.getBoundingClientRect().height / currentScale;

      const nextScale = computeHomeFitScale({
        availableHeight,
        naturalHeight,
        minScale: 0.55,
        safetyMarginPx: 6,
      });

      if (Math.abs(nextScale - currentScale) > 0.015) {
        setFitScale(nextScale);
      }
    };

    measureAndFit();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && outerRef.current) {
      ro = new ResizeObserver(() => {
        measureAndFit();
      });
      ro.observe(outerRef.current);
    }

    window.addEventListener('resize', measureAndFit, { passive: true });
    window.visualViewport?.addEventListener('resize', measureAndFit);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureAndFit);
      window.visualViewport?.removeEventListener('resize', measureAndFit);
    };
  }, [normalizedQuery, selectedGroupId, hasEnteredLab, activeMushaf, macroStats.totalQuranVerses]);

  const handleOpenItem = (item: LabToolItem) => {
    if (item.isMethodology || item.id === 'methodology-reference') {
      onOpenMethodology();
    } else {
      onSelectTool(item.id);
    }
  };

  const handleSelectPrimaryGroup = (groupId: string) => {
    setSearchQuery('');
    setSelectedGroupId(groupId);
  };

  const mushafLabel = activeMushaf === 'madani' ? 'المصحف المدني (ورش)' : 'المصحف الكوفي (حفص)';

  return (
    <div
      ref={outerRef}
      className="w-full flex-1 min-h-0 flex flex-col justify-center overflow-hidden"
      dir="rtl"
    >
      {/* Search Results Mode */}
      {normalizedQuery !== '' ? (
        <div className="w-full max-w-5xl mx-auto flex-1 min-h-0 flex flex-col gap-4 py-1">
          {/* Top Centered Search Input */}
          <div className="w-full max-w-lg mx-auto space-y-2 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7B8885] dark:text-[#8B9B96] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن مختبر أو أداة..."
                aria-label="ابحث في مختبرات وأدوات التطبيق"
                autoFocus
                className="w-full pr-10 pl-9 py-2.5 rounded-[6px] border border-[#1A5C5C]/60 dark:border-[#C5A16A]/60 bg-[#FFFFFF] dark:bg-[#121C1B] text-sm text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] dark:placeholder:text-[#7D8C87] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A] transition-colors"
              />
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-between text-xs text-[#53605E] dark:text-[#A8BCB9] px-0.5">
              <span className="font-mono tabular-nums">
                نتائج البحث: {searchMatches.length}
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
              >
                العودة للمختبرات الأساسية
              </button>
            </div>
          </div>

          {searchMatches.length === 0 ? (
            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-8 text-center space-y-3 max-w-lg mx-auto w-full">
              <p className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                لا توجد أدوات مطابقة لعبارة «{searchQuery}»
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-[#F4F0E7] text-xs font-bold cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>عرض المختبرات الأساسية</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto no-scrollbar pr-0.5 min-h-0">
              {searchMatches.map(({ groupLabel, item }) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className="group text-right rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C] dark:hover:border-[#C5A16A] bg-[#FBF9F2] dark:bg-[#172322] p-4 transition-colors cursor-pointer flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
                          <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A]">
                            {item.label}
                          </span>
                        </div>
                        <ArrowLeft className="w-3.5 h-3.5 text-[#7B8885] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] shrink-0" />
                      </div>
                      <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed line-clamp-2">
                        {item.researchBrief}
                      </p>
                    </div>
                    <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                      {groupLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : selectedGroup ? (
        /* Level 2: Minimalist Centered Sub-Labs Matching Primary Home Design */
        <div
          ref={contentRef}
          style={fitScale < 0.995 ? { zoom: fitScale } : undefined}
          className="w-full max-w-4xl mx-auto flex flex-col items-center justify-center gap-3 sm:gap-4"
        >
          {/* Centered Header: Back Button + Primary Lab Title + Scope Summary */}
          <div className="text-center space-y-1 max-w-2xl mx-auto shrink-0">
            <button
              type="button"
              onClick={() => setSelectedGroupId(null)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              <span>العودة للمختبرات الأساسية</span>
            </button>

            <h1 className="text-xl sm:text-2xl font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] tracking-tight">
              {selectedGroup.label}
            </h1>

            <p className="text-xs sm:text-sm text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              {selectedGroup.scopeSummary}
            </p>
          </div>

          {/* Borderless Minimalist Grid of Sub-Labs */}
          <div
            className={`w-full grid gap-2 sm:gap-3 ${
              selectedGroup.items.length <= 2
                ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto'
                : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
            }`}
          >
            {selectedGroup.items.map((item) => {
              const Icon = item.icon;
              const isCurrent = hasEnteredLab && !item.isMethodology && lastActiveTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className={`group flex flex-col items-center text-center gap-1.5 p-2.5 sm:p-3 rounded-[8px] border transition-colors duration-150 cursor-pointer ${
                    isCurrent
                      ? 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/50 bg-[#FBF9F2]/80 dark:bg-[#172322]/80'
                      : 'border-transparent hover:border-[#DED8C9] dark:hover:border-[#33433F] hover:bg-[#FBF9F2] dark:hover:bg-[#172322]'
                  }`}
                >
                  <Icon className="w-7 h-7 text-[#1A5C5C] dark:text-[#C5A16A] transition-transform duration-150 group-hover:scale-105 shrink-0" />
                  <div className="space-y-1">
                    <h2 className="text-base font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] transition-colors">
                      {item.label}
                    </h2>
                    <p className="text-xs text-[#7B8885] dark:text-[#8B9B96] leading-snug max-w-[270px] mx-auto">
                      {item.researchBrief}
                    </p>
                    {isCurrent && (
                      <span className="block pt-0.5 text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        المختبر المفتوح حالياً
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Level 1: Minimalist Centered Home showing ONLY the 6 Primary Labs */
        <div
          ref={contentRef}
          style={fitScale < 0.995 ? { zoom: fitScale } : undefined}
          className="w-full max-w-4xl mx-auto flex flex-col items-center justify-center gap-3 sm:gap-4"
        >
          {/* Minimalist Centered Title & Subtle Corpus Summary */}
          <div className="text-center space-y-1 shrink-0">
            <h1 className="text-xl sm:text-2xl font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] tracking-tight">
              مختبرات بصمة السور
            </h1>
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[#53605E] dark:text-[#A8BCB9]">
              <span>{mushafLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{macroStats.totalSurahs} سورة</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{macroStats.totalQuranVerses.toLocaleString()} آية</span>
              {hasEnteredLab && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onSelectTool(lastActiveTab)}
                    className="inline-flex items-center gap-1 font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                  >
                    <span>متابعة: {lastToolInfo.item.label}</span>
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Single Centered Search Input */}
          <div className="w-full max-w-lg mx-auto shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7B8885] dark:text-[#8B9B96] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن مختبر أو أداة..."
                aria-label="ابحث في مختبرات وأدوات التطبيق"
                className="w-full pr-10 pl-4 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-sm text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] dark:placeholder:text-[#7D8C87] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A] transition-colors"
              />
            </div>
          </div>

          {/* Minimalist 3x2 Grid of ONLY the 6 Primary Labs */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 sm:gap-3">
            {ALL_HOME_GROUPS.map((group) => {
              const Icon = group.icon;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => handleSelectPrimaryGroup(group.id)}
                  className="group flex flex-col items-center text-center gap-1.5 p-2.5 sm:p-3 rounded-[8px] border border-transparent hover:border-[#DED8C9] dark:hover:border-[#33433F] hover:bg-[#FBF9F2] dark:hover:bg-[#172322] transition-colors duration-150 cursor-pointer"
                >
                  <Icon className="w-7 h-7 text-[#1A5C5C] dark:text-[#C5A16A] transition-transform duration-150 group-hover:scale-105 shrink-0" />
                  <div className="space-y-0.5">
                    <h2 className="text-base font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] transition-colors">
                      {group.label}
                    </h2>
                    <p className="text-xs text-[#7B8885] dark:text-[#8B9B96] leading-snug max-w-[235px] mx-auto">
                      {group.shortSummary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
