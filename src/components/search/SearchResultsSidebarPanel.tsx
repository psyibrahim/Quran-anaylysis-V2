import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  RotateCcw,
  Search,
  X,
  PanelRightClose,
  CheckSquare,
  Square,
  LocateFixed,
  EyeOff,
  BookOpen,
  Globe,
  ArrowUpDown,
  Info,
} from 'lucide-react';
import {
  buildContextualSnippet,
  getDetachedWawGroupSlices,
  GroupedResultsSummary,
  GroupedSurfaceForm,
  matchesSurfaceFormFilter,
  ResultsSortBy,
} from '../../search/searchResultGrouping';
import {
  CentralDotlessSearchOptions,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  ParsedSearchQuery,
  QuranReading,
  resolveEffectiveDotlessSearch,
  resolveMushafRasmRules,
  resolveOrthographicRules,
  SearchMode,
  serializeMushafRasmRulesSignature,
  serializeRulesSignature,
} from '../../search';
import { useUnifiedSearchState } from '../../hooks/useUnifiedSearchState';
import { formatSurahName } from '../../utils/arabic';
import { countUniquePhysicalSpans } from '../../search/queryMatchAggregation';
import { HighlightedQuranText } from './HighlightedQuranText';

export type SearchScopeMode = 'surah' | 'quran';

export const OCCURRENCE_PAGE_SIZE_OPTIONS = [3, 5, 10, 15, 20] as const;
export type OccurrencePageSize = (typeof OCCURRENCE_PAGE_SIZE_OPTIONS)[number];
export type ResponsiveOccurrencePageSize = 3 | 5;

export const DRAWER_LARGE_MIN_WIDTH = 720;
export const DRAWER_LARGE_MIN_HEIGHT = 480;
export const SIDEBAR_LARGE_MIN_WIDTH = 320;

export function getResponsiveOccurrencePageSize({
  variant,
  width,
  height,
}: {
  variant: 'sidebar' | 'drawer';
  width: number;
  height: number;
}): ResponsiveOccurrencePageSize {
  if (variant === 'drawer') {
    return width >= DRAWER_LARGE_MIN_WIDTH && height >= DRAWER_LARGE_MIN_HEIGHT ? 5 : 3;
  }
  return width >= SIDEBAR_LARGE_MIN_WIDTH ? 5 : 3;
}

export function recalculatePageOnPageSizeChange(
  currentPage: number,
  previousPageSize: number,
  nextPageSize: number,
  totalItems: number
): number {
  const safeTotal = Math.max(0, totalItems);
  if (safeTotal === 0) return 1;
  const safePrevSize = Math.max(1, previousPageSize);
  const safeNextSize = Math.max(1, nextPageSize);
  const prevTotalPages = Math.max(1, Math.ceil(safeTotal / safePrevSize));
  const clampedPrevPage = Math.min(Math.max(1, currentPage), prevTotalPages);
  const anchorItemIndex = (clampedPrevPage - 1) * safePrevSize;
  const nextTotalPages = Math.max(1, Math.ceil(safeTotal / safeNextSize));
  const nextPage = Math.floor(anchorItemIndex / safeNextSize) + 1;
  return Math.min(Math.max(1, nextPage), nextTotalPages);
}

function measureInitialPanelSize(variant: 'sidebar' | 'drawer'): { width: number; height: number } {
  if (typeof window !== 'undefined') {
    if (variant === 'drawer') {
      return {
        width: Math.max(0, window.innerWidth - 32),
        height: Math.max(0, window.innerHeight - 32),
      };
    }
    return {
      width: window.innerWidth >= 1280 ? 360 : Math.max(0, window.innerWidth - 32),
      height: window.innerHeight,
    };
  }
  return variant === 'drawer' ? { width: 375, height: 667 } : { width: 360, height: 800 };
}

export function getOccurrencePaginationState(
  totalItems: number,
  requestedPage: number,
  pageSize: OccurrencePageSize
) {
  const safeTotal = Math.max(0, totalItems);
  const totalPages = Math.max(1, Math.ceil(safeTotal / pageSize));
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);
  const startIndex = safeTotal === 0 ? 0 : (currentPage - 1) * pageSize;
  const endIndex = safeTotal === 0 ? 0 : Math.min(startIndex + pageSize, safeTotal);
  return {
    totalItems: safeTotal,
    totalPages,
    currentPage,
    pageSize,
    startIndex,
    endIndex,
    displayStart: safeTotal === 0 ? 0 : startIndex + 1,
    displayEnd: endIndex,
  };
}

interface SearchResultsSidebarPanelProps {
  query: string;
  parsedQuery: ParsedSearchQuery | null;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
  searchMode?: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  dotlessSearch?: boolean | CentralDotlessSearchOptions;
  includeDetachedWaw?: boolean;
  reading: QuranReading;
  searchScope: SearchScopeMode;
  onSearchScopeChange: (scope: SearchScopeMode) => void;
  currentSurahNumber: number;
  currentSurahName: string;
  summary: GroupedResultsSummary;
  sortBy: ResultsSortBy;
  onSortByChange: (sort: ResultsSortBy) => void;
  filterText: string;
  onFilterTextChange: (val: string) => void;
  expandedForms: Set<string>;
  onToggleExpandForm: (surfaceForm: string) => void;
  selectedForms: Set<string>;
  onToggleSelectForm: (surfaceForm: string) => void;
  onSelectAllVisibleForms: (surfaceForms: string[]) => void;
  onClearSelectedForms: () => void;
  onExcludeForm: (surfaceForm: string) => void;
  onExcludeSelectedForms: () => void;
  onExcludeOccurrence: (occurrenceId: string) => void;
  onRestoreForm: (surfaceForm: string) => void;
  onRestoreOccurrence: (occurrenceId: string) => void;
  onRestoreAllExclusions: () => void;
  onJumpToOccurrence: (surahNumber: number, ayahNumber: number) => void;
  onClearSearch: () => void;
  onCollapsePanel?: () => void;
  onCloseDrawer?: () => void;
  maxHeightClassName?: string;
  variant?: 'sidebar' | 'drawer';
}

export const SearchResultsSidebarPanel: React.FC<SearchResultsSidebarPanelProps> = ({
  query,
  parsedQuery,
  unifiedSearch: externalUnifiedSearch,
  searchMode,
  orthographicRules,
  mushafRasmRules,
  dotlessSearch,
  includeDetachedWaw = false,
  reading,
  searchScope,
  onSearchScopeChange,
  currentSurahNumber,
  currentSurahName,
  summary,
  sortBy,
  onSortByChange,
  filterText,
  onFilterTextChange,
  expandedForms,
  onToggleExpandForm,
  selectedForms,
  onToggleSelectForm,
  onSelectAllVisibleForms,
  onClearSelectedForms,
  onExcludeForm,
  onExcludeSelectedForms,
  onExcludeOccurrence,
  onRestoreForm,
  onRestoreOccurrence,
  onRestoreAllExclusions,
  onJumpToOccurrence,
  onClearSearch,
  onCollapsePanel,
  onCloseDrawer,
  maxHeightClassName = '',
  variant = 'sidebar',
}) => {
  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const resolvedUnifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;
  const activeSearchMode: SearchMode =
    externalUnifiedSearch?.searchMode ?? searchMode ?? resolvedUnifiedSearch.searchMode;
  const activeOrthographicRules =
    externalUnifiedSearch?.orthographicRules ??
    orthographicRules ??
    resolvedUnifiedSearch.orthographicRules;
  const activeMushafRasmRules =
    externalUnifiedSearch?.mushafRasmRules ??
    mushafRasmRules ??
    resolvedUnifiedSearch.mushafRasmRules;
  const activeDotlessSearch: boolean | CentralDotlessSearchOptions = dotlessSearch ?? false;
  const resolvedDotless = useMemo(
    () => resolveEffectiveDotlessSearch(activeDotlessSearch),
    [activeDotlessSearch]
  );
  const dotlessSignature = resolvedDotless
    ? `dotless:${resolvedDotless.dotlessMatchMode}:${resolvedDotless.standaloneHamzaMode}:${resolvedDotless.profile.id}:${resolvedDotless.profile.hash || ''}`
    : 'dotted';

  const panelVariant: 'sidebar' | 'drawer' = variant === 'drawer' ? 'drawer' : 'sidebar';
  const isDrawer = panelVariant === 'drawer';
  const panelContainerRef = useRef<HTMLDivElement | null>(null);
  const [panelSpace, setPanelSpace] = useState<{ width: number; height: number }>(() =>
    measureInitialPanelSize(panelVariant)
  );
  const responsivePageSize = useMemo(
    () =>
      getResponsiveOccurrencePageSize({
        variant: panelVariant,
        width: panelSpace.width,
        height: panelSpace.height,
      }),
    [panelVariant, panelSpace.width, panelSpace.height]
  );
  const prevResponsivePageSizeRef = useRef<ResponsiveOccurrencePageSize>(responsivePageSize);

  const [excludedSectionOpen, setExcludedSectionOpen] = useState(true);
  const [pageByForm, setPageByForm] = useState<Record<string, number>>({});
  const [pageSizeByForm, setPageSizeByForm] = useState<Record<string, OccurrencePageSize>>({});
  const [infoOpenByForm, setInfoOpenByForm] = useState<Record<string, boolean>>({});

  // قياس المساحة الفعلية المتاحة للوحة النتائج عبر ResizeObserver
  useEffect(() => {
    const el = panelContainerRef.current;
    if (!el || typeof window === 'undefined') return;

    const updateSpace = (width: number, height: number) => {
      if (width <= 0 && height <= 0) return;
      setPanelSpace(prev =>
        prev.width === Math.round(width) && prev.height === Math.round(height)
          ? prev
          : { width: Math.round(width), height: Math.round(height) }
      );
    };

    const rect = el.getBoundingClientRect();
    updateSpace(rect.width, rect.height);

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(entries => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          updateSpace(width, height);
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    const onResize = () => {
      const r = el.getBoundingClientRect();
      updateSpace(r.width, r.height);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [variant]);

  const displayedForms = useMemo(() => {
    if (!filterText.trim()) return summary.forms;
    return summary.forms.filter(group =>
      matchesSurfaceFormFilter(group.surfaceForm, filterText, {
        mode: activeSearchMode,
        orthographicRules: activeOrthographicRules,
        mushafRasmRules: activeMushafRasmRules,
        dotlessSearch: activeDotlessSearch,
        includeDetachedWaw,
        isDetachedWawGroup: group.isDetachedWawGroup,
        detachedWawSlices: getDetachedWawGroupSlices(group),
      })
    );
  }, [
    summary.forms,
    filterText,
    activeSearchMode,
    activeOrthographicRules,
    activeMushafRasmRules,
    activeDotlessSearch,
    includeDetachedWaw,
  ]);

  const orthoRulesSignature = useMemo(
    () => serializeRulesSignature(resolveOrthographicRules(activeOrthographicRules)),
    [activeOrthographicRules]
  );
  const rasmRulesSignature = useMemo(
    () => serializeMushafRasmRulesSignature(resolveMushafRasmRules(activeMushafRasmRules)),
    [activeMushafRasmRules]
  );

  // إعادة حساب أرقام الصفحات تلقائياً عند تغيّر عدد المواضع في الصفحة (5 <-> 3) دون فقدان أو تكرار أو صفحة فارغة
  useEffect(() => {
    const prevSize = prevResponsivePageSizeRef.current;
    if (prevSize === responsivePageSize) return;
    prevResponsivePageSizeRef.current = responsivePageSize;

    setPageByForm(prevPages => {
      let changed = false;
      const nextPages: Record<string, number> = { ...prevPages };
      for (const group of displayedForms) {
        if (pageSizeByForm[group.surfaceForm] !== undefined) continue;
        const currentRequested = prevPages[group.surfaceForm] ?? 1;
        const recalculated = recalculatePageOnPageSizeChange(
          currentRequested,
          prevSize,
          responsivePageSize,
          group.activeOccurrences.length
        );
        if (recalculated !== currentRequested) {
          nextPages[group.surfaceForm] = recalculated;
          changed = true;
        }
      }
      return changed ? nextPages : prevPages;
    });
  }, [responsivePageSize, displayedForms, pageSizeByForm]);

  // إعادة ضبط صفحات المواضع وحالة تفاصيل الصيغ عند تغيّر الاستعلام أو النمط أو القواعد أو الرواية أو النطاق
  useEffect(() => {
    setPageByForm({});
    setInfoOpenByForm({});
  }, [query, activeSearchMode, orthoRulesSignature, rasmRulesSignature, dotlessSignature, reading, searchScope]);

  const visibleSurfaceKeys = useMemo(
    () => displayedForms.map(f => f.surfaceForm),
    [displayedForms]
  );

  const allVisibleSelected =
    visibleSurfaceKeys.length > 0 &&
    visibleSurfaceKeys.every(key => selectedForms.has(key));

  const selectedVisibleCount = useMemo(
    () => visibleSurfaceKeys.filter(key => selectedForms.has(key)).length,
    [visibleSurfaceKeys, selectedForms]
  );

  const hasExclusions =
    summary.excludedFormsList.length > 0 ||
    summary.excludedIndividualOccurrences.length > 0;

  const isFilterActive = Boolean(filterText.trim());
  const filteredSummaryStats = useMemo(() => {
    if (!isFilterActive) return null;
    let rawMatches = 0;
    const ayahKeys = new Set<string>();
    const activeProvs: Array<{
      surahNumber: number;
      ayahNumber: number;
      rawMatchStart: number;
      rawMatchEnd: number;
    }> = [];
    for (const grp of displayedForms) {
      rawMatches += grp.activeCount;
      for (const occ of grp.activeOccurrences) {
        ayahKeys.add(`${occ.surahNumber}:${occ.ayahNumber}`);
        activeProvs.push(occ.provenance);
      }
    }
    return {
      forms: displayedForms.length,
      rawMatches,
      uniquePositions: countUniquePhysicalSpans(activeProvs),
      ayahs: ayahKeys.size,
    };
  }, [isFilterActive, displayedForms]);

  const uniquePositionsAfter =
    summary.stats.uniquePositionsAfter ?? summary.stats.totalMatchesAfter;
  const uniquePositionsBefore =
    summary.stats.uniquePositionsBefore ?? summary.stats.totalMatchesBefore;
  const hasOverlappingPositions =
    uniquePositionsAfter < summary.stats.totalMatchesAfter;

  const dotlessNoonLabel =
    resolvedDotless?.dotlessMatchMode === 'merged_noon'
      ? 'دمج شامل'
      : resolvedDotless?.dotlessMatchMode === 'category'
        ? 'فئات العد'
        : 'رسم القارئ';
  const modeLabel = resolvedDotless
    ? `بلا تنقيط · ${dotlessNoonLabel}`
    : activeSearchMode === 'mushaf_rasm'
      ? 'رسم المصحف الحقيقي'
      : 'البحث الإملائي';
  const readingLabel = reading === 'warsh' ? 'رواية ورش' : 'رواية حفص';
  const formattedSurahTitle = formatSurahName(currentSurahName);

  const renderFormRow = (group: GroupedSurfaceForm) => {
    const isExpanded = expandedForms.has(group.surfaceForm);
    const isSelected = selectedForms.has(group.surfaceForm);
    const isInfoOpen = Boolean(infoOpenByForm[group.surfaceForm]);
    const groupUniquePos = countUniquePhysicalSpans(
      group.activeOccurrences.map(o => o.provenance)
    );
    const groupHasOverlap = groupUniquePos < group.activeCount;

    return (
      <div
        key={group.surfaceForm}
        data-testid={`form-card-${group.surfaceForm}`}
        className={`transition-colors ${
          isSelected
            ? 'bg-[#1A5C5C]/[0.06] dark:bg-[#2B7470]/15'
            : 'bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F7F4EA]/75 dark:hover:bg-[#1B2A28]/70'
        }`}
      >
        {/* Row Header: Concise Surface Form + Total Count + Essential Controls */}
        <div className="px-3 py-2 flex items-center gap-2">
          {/* Multi-select checkbox */}
          <button
            type="button"
            onClick={() => onToggleSelectForm(group.surfaceForm)}
            className="p-0.5 text-[#53605E] dark:text-[#A8BCB9] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer shrink-0"
            aria-label={`تحديد الصيغة ${group.surfaceForm}`}
            title={isSelected ? 'إلغاء تحديد الصيغة' : 'تحديد الصيغة للإقصاء الجماعي'}
          >
            {isSelected ? (
              <CheckSquare className="w-4 h-4 text-[#1A5C5C] dark:text-[#4FB7B2]" />
            ) : (
              <Square className="w-4 h-4 opacity-70" />
            )}
          </button>

          {/* Clickable Expand Area */}
          <button
            type="button"
            onClick={() => onToggleExpandForm(group.surfaceForm)}
            className="flex-1 min-w-0 text-right cursor-pointer group focus:outline-none"
            aria-expanded={isExpanded}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`${
                  group.isDetachedWawGroup
                    ? 'font-sans-arabic text-sm font-bold'
                    : 'font-quran font-cat-large-quran'
                } leading-snug text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] transition-colors truncate`}
              >
                {group.surfaceForm}
              </span>

              <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                <span
                  className="text-sm font-bold text-[#1A5C5C] dark:text-[#4FB7B2]"
                  title={
                    groupHasOverlap
                      ? `${groupUniquePos} موضع فريد من أصل ${group.activeCount} تطابق عبر البدائل`
                      : undefined
                  }
                >
                  {groupUniquePos}
                </span>
                {groupHasOverlap && (
                  <span
                    className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]"
                    title={`إجمالي التطابقات عبر البدائل: ${group.activeCount}`}
                  >
                    ({group.activeCount} تطابق)
                  </span>
                )}
                {group.excludedOccurrenceCount > 0 && (
                  <span
                    className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]"
                    title={`الإجمالي قبل الاستبعاد: ${group.totalCount}`}
                  >
                    /{group.totalCount}
                  </span>
                )}
                <span className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96]">
                  {groupHasOverlap ? 'فريد' : 'موضع'}
                </span>
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#7B8885] shrink-0" />
                ) : (
                  <ChevronLeft className="w-3.5 h-3.5 text-[#7B8885] shrink-0" />
                )}
              </div>
            </div>
          </button>

          {/* Optional Technical Match Details Toggle */}
          <button
            type="button"
            onClick={() =>
              setInfoOpenByForm(prev => ({
                ...prev,
                [group.surfaceForm]: !prev[group.surfaceForm],
              }))
            }
            aria-expanded={isInfoOpen}
            aria-label={`تفاصيل مطابقة صيغة ${group.surfaceForm}`}
            title="عرض تفاصيل المطابقة والتطبيع"
            className={`p-1 rounded-[4px] cursor-pointer shrink-0 transition-colors ${
              isInfoOpen
                ? 'bg-[#1A5C5C]/12 dark:bg-[#2B7470]/30 text-[#1A5C5C] dark:text-[#4FB7B2]'
                : 'text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:bg-[#DED8C9]/40 dark:hover:bg-[#33433F]/50'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
          </button>

          {/* Exclude Form Action */}
          <button
            type="button"
            onClick={() => onExcludeForm(group.surfaceForm)}
            className="p-1 rounded-[4px] text-[#7B8885] hover:text-amber-700 dark:hover:text-amber-300 hover:bg-[#DED8C9]/40 dark:hover:bg-[#33433F]/50 cursor-pointer shrink-0 transition-colors"
            title={`إقصاء صيغة «${group.surfaceForm}» بجميع مواضعها`}
            aria-label={`إقصاء صيغة ${group.surfaceForm}`}
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Optional Technical Details Popover Strip (shown only on demand) */}
        {isInfoOpen && (
          <div
            data-testid={`form-tech-details-${group.surfaceForm}`}
            className="mx-3 mb-2 px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9]/80 dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]"
          >
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
              {group.scopeSummaryLabel}
            </span>
            {group.reasonSummaryLabels.map((reason, idx) => (
              <React.Fragment key={idx}>
                <span className="text-[#B8935F]/70">·</span>
                <span>{reason}</span>
              </React.Fragment>
            ))}
            <span className="text-[#B8935F]/70">·</span>
            <span className="tabular-nums">{group.activeSurahCount} سورة</span>
          </div>
        )}

        {/* Expanded Occurrences Sub-section: Visually Distinct Calm Sage-Grey Nested Group */}
        {isExpanded && (() => {
          const pageSize: OccurrencePageSize = pageSizeByForm[group.surfaceForm] ?? responsivePageSize;
          const requestedPage = pageByForm[group.surfaceForm] ?? 1;
          const pagination = getOccurrencePaginationState(
            group.activeOccurrences.length,
            requestedPage,
            pageSize
          );
          const pagedOccurrences = group.activeOccurrences.slice(
            pagination.startIndex,
            pagination.endIndex
          );

          const setFormPage = (nextPage: number) => {
            setPageByForm(prev => ({
              ...prev,
              [group.surfaceForm]: Math.min(Math.max(1, nextPage), pagination.totalPages),
            }));
          };

          const setFormPageSize = (nextSize: OccurrencePageSize) => {
            const recalculated = recalculatePageOnPageSizeChange(
              pagination.currentPage,
              pageSize,
              nextSize,
              group.activeOccurrences.length
            );
            setPageSizeByForm(prev => ({
              ...prev,
              [group.surfaceForm]: nextSize,
            }));
            setPageByForm(prev => ({
              ...prev,
              [group.surfaceForm]: recalculated,
            }));
          };

          return (
            <div
              data-testid={`form-occurrences-section-${group.surfaceForm}`}
              className="mx-2 mb-2 mt-0.5 rounded-[6px] border border-[#C9D6D2] dark:border-[#2A3F3D] border-r-[3px] border-r-[#1A5C5C]/65 dark:border-r-[#4FB7B2]/65 bg-[#EDF2EF] dark:bg-[#0F1918] overflow-hidden"
            >
              {/* Pagination Header: Total Count Range + Page Size (5/10/15/20) + Prev/Next */}
              <div className="px-2.5 py-1 border-b border-[#D2DFDB] dark:border-[#233533] bg-[#E3EBE7] dark:bg-[#13201F] flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-sans-arabic text-[#465653] dark:text-[#A0B6B2]">
                <span data-testid="occurrences-range-label" className="tabular-nums font-medium">
                  عرض{' '}
                  <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                    {pagination.displayStart}–{pagination.displayEnd}
                  </strong>{' '}
                  من أصل{' '}
                  <strong className="font-mono text-[#1A5C5C] dark:text-[#4FB7B2]">
                    {pagination.totalItems}
                  </strong>{' '}
                  {groupHasOverlap
                    ? 'تطابق'
                    : pagination.totalItems >= 3 && pagination.totalItems <= 10
                      ? 'مواضع'
                      : 'موضعًا'}
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex items-center gap-1">
                    <span className="text-[10px] text-[#5F6F6C] dark:text-[#899E9A]">لكل صفحة:</span>
                    <select
                      value={pageSize}
                      onChange={e => setFormPageSize(Number(e.target.value) as OccurrencePageSize)}
                      aria-label={`عدد المواضع في الصفحة لصيغة ${group.surfaceForm}`}
                      className="py-0.5 px-1 rounded-[4px] border border-[#C2D0CB] dark:border-[#2C4240] bg-[#F7FAF8] dark:bg-[#172524] text-[10px] font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#4FB7B2]"
                    >
                      {OCCURRENCE_PAGE_SIZE_OPTIONS.map(opt => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setFormPage(pagination.currentPage - 1)}
                      disabled={pagination.currentPage <= 1}
                      aria-label={`الصفحة السابقة لمواضع ${group.surfaceForm}`}
                      className="px-1.5 py-0.5 rounded-[4px] border border-[#C2D0CB] dark:border-[#2C4240] bg-[#F7FAF8] dark:bg-[#172524] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#DCE6E2] dark:hover:bg-[#223533] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-bold transition-colors"
                    >
                      السابق
                    </button>
                    <span
                      data-testid="occurrences-page-indicator"
                      className="px-1 font-mono tabular-nums text-[10px] text-[#0F1419] dark:text-[#F4F0E7]"
                    >
                      صفحة {pagination.currentPage} من {pagination.totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormPage(pagination.currentPage + 1)}
                      disabled={pagination.currentPage >= pagination.totalPages}
                      aria-label={`الصفحة التالية لمواضع ${group.surfaceForm}`}
                      className="px-1.5 py-0.5 rounded-[4px] border border-[#C2D0CB] dark:border-[#2C4240] bg-[#F7FAF8] dark:bg-[#172524] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#DCE6E2] dark:hover:bg-[#223533] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-bold transition-colors"
                    >
                      التالي
                    </button>
                  </div>
                </div>
              </div>

              <div
                data-testid="occurrences-page-items"
                className="divide-y divide-[#D2DFDB] dark:divide-[#233533]"
              >
                {pagedOccurrences.map(occ => {
                  const snippet = buildContextualSnippet(
                    occ.provenance.rawAyahText,
                    occ.tokenSpanStart,
                    occ.tokenSpanEnd,
                    3,
                    {
                      rawMatchStart: occ.provenance.rawMatchStart,
                      rawMatchEnd: occ.provenance.rawMatchEnd,
                      termIndex: occ.termIndex,
                      queryTerm: occ.queryTerm,
                    }
                  );

                  const fullSnippetTitle = [
                    snippet.prefixEllipsis ? '…' : '',
                    snippet.beforeText,
                    snippet.matchedText,
                    snippet.afterText,
                    snippet.suffixEllipsis ? '…' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <div key={occ.id} className="px-2.5 py-1.5 space-y-1 min-w-0 overflow-hidden">
                      <div className="flex items-center justify-between gap-1.5 text-[11px] leading-tight font-sans-arabic text-[#4D5D5A] dark:text-[#9CB2AE] min-w-0">
                        <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0 tabular-nums">
                          <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {formatSurahName(occ.surahName)} ({occ.surahNumber})
                          </span>
                          <span className="text-[#8CA09B] dark:text-[#4F6B66]">·</span>
                          <span className="font-bold text-[#1A5C5C] dark:text-[#4FB7B2]">
                            الآية {occ.ayahNumber}
                          </span>
                          <span className="text-[#8CA09B] dark:text-[#4F6B66]">·</span>
                          <span>ج {occ.juz ?? '—'}</span>
                          <span className="text-[#8CA09B] dark:text-[#4F6B66]">·</span>
                          <span>ص {occ.page ?? '—'}</span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onExcludeOccurrence(occ.id)}
                            className="p-0.5 rounded-[4px] text-[#667774] hover:text-amber-700 dark:hover:text-amber-300 hover:bg-[#DCE6E2] dark:hover:bg-[#223533] cursor-pointer transition-colors"
                            title="إقصاء هذا الموضع فقط"
                            aria-label={`إقصاء موضع سورة ${occ.surahNumber} آية ${occ.ayahNumber}`}
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onJumpToOccurrence(occ.surahNumber, occ.ayahNumber)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border border-[#1A5C5C]/40 dark:border-[#2B7470]/60 bg-[#F7FAF8] dark:bg-[#172524] text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C] hover:text-white dark:hover:bg-[#2B7470] dark:hover:text-white text-[10px] font-bold cursor-pointer transition-colors"
                            title={`الانتقال إلى ${formatSurahName(occ.surahName)} الآية ${occ.ayahNumber}`}
                          >
                            <LocateFixed className="w-3 h-3" />
                            <span>انتقال</span>
                          </button>
                        </div>
                      </div>

                      {/* Single-Line Contextual Ayah Snippet keeping Matched Word Visible */}
                      <p
                        data-testid="occurrence-context-line"
                        title={fullSnippetTitle}
                        className="flex items-baseline flex-nowrap gap-1 min-w-0 w-full overflow-hidden whitespace-nowrap font-quran font-cat-large-body-lg leading-[1.7] text-right text-[#0F1419] dark:text-[#F4F0E7] select-text"
                        dir="rtl"
                      >
                        {(snippet.prefixEllipsis || snippet.beforeText) && (
                          <span className="min-w-0 shrink truncate whitespace-nowrap">
                            {snippet.prefixEllipsis && (
                              <span className="text-[#667774] dark:text-[#899E9A]">… </span>
                            )}
                            {snippet.beforeText}
                          </span>
                        )}
                        <span className="shrink-0 max-w-full truncate whitespace-nowrap">
                          <HighlightedQuranText
                            text={snippet.matchedText}
                            spans={snippet.highlightSpans}
                          />
                        </span>
                        {(snippet.afterText || snippet.suffixEllipsis) && (
                          <span className="min-w-0 shrink truncate whitespace-nowrap">
                            {snippet.afterText}
                            {snippet.suffixEllipsis && (
                              <span className="text-[#667774] dark:text-[#899E9A]"> …</span>
                            )}
                          </span>
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>

              {pagination.totalPages > 1 && (
                <div className="px-2.5 py-1 border-t border-[#D2DFDB] dark:border-[#233533] bg-[#E3EBE7]/80 dark:bg-[#13201F]/80 flex items-center justify-between gap-2 text-[10px] font-sans-arabic">
                  <button
                    type="button"
                    onClick={() => setFormPage(pagination.currentPage - 1)}
                    disabled={pagination.currentPage <= 1}
                    className="px-1.5 py-0.5 rounded-[4px] border border-[#C2D0CB] dark:border-[#2C4240] bg-[#F7FAF8] dark:bg-[#172524] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#DCE6E2] dark:hover:bg-[#223533] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-bold transition-colors"
                  >
                    السابق
                  </button>
                  <span className="font-mono tabular-nums text-[#465653] dark:text-[#A0B6B2]">
                    صفحة {pagination.currentPage} من {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormPage(pagination.currentPage + 1)}
                    disabled={pagination.currentPage >= pagination.totalPages}
                    className="px-1.5 py-0.5 rounded-[4px] border border-[#C2D0CB] dark:border-[#2C4240] bg-[#F7FAF8] dark:bg-[#172524] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#DCE6E2] dark:hover:bg-[#223533] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-bold transition-colors"
                  >
                    التالي
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    );
  };

  return (
    <div
      ref={panelContainerRef}
      data-testid="search-results-panel"
      data-panel-variant={variant}
      data-responsive-page-size={responsivePageSize}
      className={
        isDrawer
          ? `bg-[#FBF9F2] dark:bg-[#172322] flex flex-col overflow-hidden h-full [overflow-anchor:none] ${maxHeightClassName}`
          : `bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] flex flex-col [overflow-anchor:none] ${maxHeightClassName}`
      }
      dir="rtl"
    >
      {/* 1. Panel Header */}
      <div
        data-testid="search-results-panel-header"
        className={`px-2.5 py-1.5 sm:px-3 sm:py-2 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex items-center justify-between gap-2 shrink-0 ${
          isDrawer ? '' : 'rounded-t-[8px]'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 leading-tight">
            <h3 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] shrink-0">
              نتائج البحث
            </h3>
            <span className="text-[#B8935F]">·</span>
            <span className="text-[11px] font-sans-arabic text-[#1A5C5C] dark:text-[#C5A16A] font-medium truncate">
              «{query.trim()}»
            </span>
          </div>
          <p className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9] leading-tight mt-0.5 truncate">
            {modeLabel} <span className="text-[#B8935F]">·</span> {readingLabel}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onClearSearch}
            className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#1B2A28] cursor-pointer transition-colors"
            title="إنهاء البحث وإعادة عرض معلومات السورة"
          >
            إغلاق البحث
          </button>
          {onCollapsePanel && (
            <button
              type="button"
              onClick={onCollapsePanel}
              className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#1B2A28] cursor-pointer transition-colors"
              title="طي لوحة النتائج"
              aria-label="طي لوحة النتائج"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
          )}
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="p-1 rounded-[4px] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              aria-label="إغلاق لوحة النتائج"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Scope Switcher & Compact Inline Statistics */}
      <div
        data-testid="search-results-panel-scope"
        className="px-2.5 py-1.5 sm:px-3 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 bg-[#FBF9F2] dark:bg-[#172322] shrink-0 space-y-1.5"
      >
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] text-[11px] font-sans-arabic">
          <button
            type="button"
            onClick={() => onSearchScopeChange('surah')}
            className={`py-1 px-2 rounded-[4px] flex items-center justify-center gap-1.5 font-bold cursor-pointer transition-colors truncate ${
              searchScope === 'surah'
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-white'
                : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
            title={`حصر البحث في ${formattedSurahTitle}`}
          >
            <BookOpen className="w-3 h-3 shrink-0" />
            <span className="truncate">{formattedSurahTitle}</span>
          </button>

          <button
            type="button"
            onClick={() => onSearchScopeChange('quran')}
            className={`py-1 px-2 rounded-[4px] flex items-center justify-center gap-1.5 font-bold cursor-pointer transition-colors ${
              searchScope === 'quran'
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-white'
                : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
            title="توسيع البحث ليشمل جميع سور القرآن الكريم (114 سورة)"
          >
            <Globe className="w-3 h-3 shrink-0" />
            <span>القرآن كاملًا</span>
          </button>
        </div>

        {/* Compact Single-Line Before / After Exclusion Statistics */}
        {parsedQuery?.kind !== 'invalid' && (
          <div className="grid grid-cols-3 divide-x divide-x-reverse divide-[#DED8C9]/80 dark:divide-[#33433F] border border-[#DED8C9]/80 dark:border-[#33433F] rounded-[5px] bg-[#F7F4EA]/70 dark:bg-[#121C1B]/70 text-center">
            <div className="py-1 px-1 flex items-baseline justify-center gap-1 flex-wrap leading-tight">
              <span className="text-xs font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {summary.stats.totalFormsAfter}
                {summary.stats.totalFormsAfter !== summary.stats.totalFormsBefore && (
                  <span className="text-[10px] font-normal text-[#7B8885] dark:text-[#8B9B96]">
                    /{summary.stats.totalFormsBefore}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                صيغة
              </span>
            </div>

            <div className="py-1 px-1 flex items-baseline justify-center gap-1 flex-wrap leading-tight">
              <span
                className="text-xs font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#4FB7B2]"
                title={
                  hasOverlappingPositions
                    ? `${uniquePositionsAfter} موضع فريد من أصل ${summary.stats.totalMatchesAfter} تطابق عبر البدائل`
                    : undefined
                }
              >
                {uniquePositionsAfter}
                {uniquePositionsAfter !== uniquePositionsBefore && (
                  <span className="text-[10px] font-normal text-[#7B8885] dark:text-[#8B9B96]">
                    /{uniquePositionsBefore}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                {hasOverlappingPositions
                  ? `موضع فريد · ${summary.stats.totalMatchesAfter} تطابق`
                  : 'موضع'}
              </span>
            </div>

            <div className="py-1 px-1 flex items-baseline justify-center gap-1 flex-wrap leading-tight">
              <span className="text-xs font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {summary.stats.totalAyahsAfter}
                {summary.stats.totalAyahsAfter !== summary.stats.totalAyahsBefore && (
                  <span className="text-[10px] font-normal text-[#7B8885] dark:text-[#8B9B96]">
                    /{summary.stats.totalAyahsBefore}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                {searchScope === 'quran'
                  ? `آية · ${summary.stats.totalSurahsAfter} سورة`
                  : `آية (${currentSurahNumber})`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 3. Organization Controls (Filter, Sort, Select-All, Batch Exclude) */}
      {parsedQuery?.kind !== 'invalid' && summary.stats.totalMatchesBefore > 0 && (
        <div
          data-testid="search-results-panel-controls"
          className="px-2.5 py-1.5 sm:px-3 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-1 shrink-0 bg-[#FBF9F2] dark:bg-[#172322]"
        >
          <div className="flex items-center gap-1.5">
            {/* Internal filter */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-3 h-3 text-[#7B8885] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterText}
                onChange={e => onFilterTextChange(e.target.value)}
                placeholder="تصفية الصيغ..."
                className="w-full py-1 pr-7 pl-6 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[11px] font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470]"
                dir="rtl"
              />
              {filterText && (
                <button
                  type="button"
                  onClick={() => onFilterTextChange('')}
                  className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[11px] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                  aria-label="مسح تصفية الصيغ"
                >
                  ×
                </button>
              )}
            </div>

            {/* Sort selector */}
            <div className="relative shrink-0 flex items-center">
              <ArrowUpDown className="w-3 h-3 text-[#7B8885] pointer-events-none mr-1 ml-1 hidden sm:block" />
              <select
                value={sortBy}
                onChange={e => onSortByChange(e.target.value as ResultsSortBy)}
                aria-label="ترتيب الصيغ"
                className="py-1 px-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[11px] font-sans-arabic font-medium text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470]"
              >
                <option value="frequency_desc">الأكثر تكرارًا</option>
                <option value="frequency_asc">الأقل تكرارًا</option>
                <option value="mushaf_order">ترتيب المصحف</option>
                <option value="arabic_alpha">ألفبائي عربي</option>
              </select>
            </div>
          </div>

          {/* Filtered vs Total indicator when internal filterText is active */}
          {filteredSummaryStats && (
            <div
              data-testid="search-results-filter-summary"
              className="px-2 py-1 rounded-[4px] border border-[#1A5C5C]/25 dark:border-[#4FB7B2]/25 bg-[#1A5C5C]/6 dark:bg-[#1A5C5C]/15 text-[10px] font-sans-arabic text-[#1A5C5C] dark:text-[#79A9A0] flex flex-wrap items-center justify-between gap-1 tabular-nums"
            >
              <span>
                المعروض بعد التصفية:{' '}
                <strong className="font-mono">{filteredSummaryStats.forms}</strong> من أصل{' '}
                <strong className="font-mono">{summary.stats.totalFormsAfter}</strong> صيغة
              </span>
              <span className="font-mono">
                {filteredSummaryStats.uniquePositions < filteredSummaryStats.rawMatches
                  ? `${filteredSummaryStats.uniquePositions} موضع فريد (${filteredSummaryStats.rawMatches} تطابق)`
                  : `${filteredSummaryStats.uniquePositions} موضع`}{' '}
                · {filteredSummaryStats.ayahs} آية
              </span>
            </div>
          )}

          {/* Selection & Batch Exclude Row */}
          {displayedForms.length > 0 && (
            <div className="flex items-center justify-between gap-2 text-[11px] font-sans-arabic leading-tight pt-0.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    allVisibleSelected
                      ? onClearSelectedForms()
                      : onSelectAllVisibleForms(visibleSurfaceKeys)
                  }
                  className="inline-flex items-center gap-1 text-[#53605E] dark:text-[#A8BCB9] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer font-medium"
                >
                  {allVisibleSelected ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#4FB7B2]" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  <span>{allVisibleSelected ? 'إلغاء تحديد الكل' : 'تحديد الكل'}</span>
                </button>
                {selectedForms.size > 0 && (
                  <button
                    type="button"
                    onClick={onClearSelectedForms}
                    className="text-[11px] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] underline cursor-pointer"
                  >
                    مسح ({selectedForms.size})
                  </button>
                )}
              </div>

              {selectedVisibleCount > 0 && (
                <button
                  type="button"
                  onClick={onExcludeSelectedForms}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-amber-700/40 dark:border-amber-400/40 bg-amber-700/10 dark:bg-amber-400/15 text-amber-800 dark:text-amber-200 hover:bg-amber-700/20 text-[11px] font-bold cursor-pointer transition-colors tabular-nums"
                >
                  <EyeOff className="w-3 h-3" />
                  <span>إقصاء المحدد ({selectedVisibleCount})</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. Results Body (Scrollable ONLY inside small/medium drawer; full natural height on desktop sidebar) */}
      <div
        data-testid="search-results-list-body"
        className={
          isDrawer
            ? 'flex-1 min-h-0 overflow-y-auto [overflow-anchor:none] divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70 pb-2'
            : `divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70 [overflow-anchor:none] ${!hasExclusions ? 'rounded-b-[8px]' : ''}`
        }
      >
        {parsedQuery?.kind === 'invalid' ? (
          <div className="p-4 text-center space-y-2.5">
            <p className="text-sm font-bold text-amber-700 dark:text-amber-300 font-sans-arabic">
              {parsedQuery.error}
            </p>
            <button
              type="button"
              onClick={onClearSearch}
              className="px-3 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B] cursor-pointer"
            >
              مسح الاستعلام
            </button>
          </div>
        ) : summary.stats.totalMatchesBefore === 0 ? (
          <div className="p-5 text-center space-y-3">
            <p className="text-sm text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic leading-relaxed">
              {searchScope === 'surah'
                ? `لم ترد مطابقات لـ «${query.trim()}» في ${formattedSurahTitle} وفق النمط والإعدادات الحالية.`
                : `لم ترد مطابقات لـ «${query.trim()}» في المصحف الشريف وفق النمط والإعدادات الحالية.`}
            </p>
            {searchScope === 'surah' && (
              <button
                type="button"
                onClick={() => onSearchScopeChange('quran')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] bg-[#1A5C5C] dark:bg-[#2B7470] hover:bg-[#144848] text-white text-xs font-bold font-sans-arabic cursor-pointer transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>توسيع البحث للقرآن كاملًا</span>
              </button>
            )}
          </div>
        ) : summary.stats.totalMatchesAfter === 0 ? (
          <div className="p-5 text-center space-y-3">
            <p className="text-sm text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic">
              تم إقصاء جميع المواضع والصيغ المطابقة حاليًا ({summary.stats.totalMatchesBefore} موضع).
            </p>
            <button
              type="button"
              onClick={onRestoreAllExclusions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] bg-[#1A5C5C] dark:bg-[#2B7470] text-white text-xs font-bold font-sans-arabic cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استرجاع جميع النتائج</span>
            </button>
          </div>
        ) : displayedForms.length === 0 ? (
          <div className="p-5 text-center space-y-2.5">
            <p className="text-sm text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic">
              لا توجد صيغ لفظية تطابق عبارة التصفية «{filterText}».
            </p>
            <button
              type="button"
              onClick={() => onFilterTextChange('')}
              className="px-3 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] cursor-pointer"
            >
              إلغاء التصفية
            </button>
          </div>
        ) : (
          displayedForms.map(renderFormRow)
        )}
      </div>

      {/* 5. Dedicated Excluded Items & Restoration Section */}
      {hasExclusions && (
        <div
          className={`border-t border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] shrink-0 ${
            isDrawer ? '' : 'rounded-b-[8px]'
          }`}
        >
          <div className="px-2.5 py-1.5 sm:px-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setExcludedSectionOpen(prev => !prev)}
              className="flex items-center gap-1.5 text-[11px] font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
            >
              {excludedSectionOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-[#7B8885]" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5 text-[#7B8885]" />
              )}
              <span>المستبعدات</span>
              <span className="font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                ({summary.stats.excludedOccurrencesCount} موضع)
              </span>
            </button>

            <button
              type="button"
              onClick={onRestoreAllExclusions}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[#1A5C5C]/40 dark:border-[#2B7470]/60 text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C] hover:text-white dark:hover:bg-[#2B7470] text-[11px] font-bold font-sans-arabic cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>استرجاع الكل</span>
            </button>
          </div>

          {excludedSectionOpen && (
            <div
              className={
                isDrawer
                  ? 'max-h-28 overflow-y-auto border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/50 px-2.5 sm:px-3'
                  : 'border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/50 px-3'
              }
            >
              {summary.excludedFormsList.map(exForm => (
                <div
                  key={`ex-form-${exForm.surfaceForm}`}
                  className="py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span
                      className={`${
                        exForm.isDetachedWawGroup
                          ? 'font-sans-arabic font-bold'
                          : 'font-quran'
                      } text-sm text-[#53605E] dark:text-[#A8BCB9] line-through truncate`}
                    >
                      {exForm.surfaceForm}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#7B8885] shrink-0">
                      ({exForm.totalCount})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreForm(exForm.surfaceForm)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#4FB7B2] hover:underline cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>استرجاع</span>
                  </button>
                </div>
              ))}

              {summary.excludedIndividualOccurrences.map(exOcc => (
                <div
                  key={`ex-occ-${exOcc.id}`}
                  className="py-1.5 flex items-center justify-between gap-2 text-[11px] font-sans-arabic"
                >
                  <div className="flex items-baseline gap-1.5 min-w-0 truncate text-[#53605E] dark:text-[#A8BCB9]">
                    <span className="font-quran text-sm line-through shrink-0">
                      {exOcc.surfaceForm}
                    </span>
                    <span className="text-[#B8935F]/70">·</span>
                    <span className="tabular-nums truncate">
                      {formatSurahName(exOcc.surahName)} ({exOcc.surahNumber}:{exOcc.ayahNumber})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreOccurrence(exOcc.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1A5C5C] dark:text-[#4FB7B2] hover:underline cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>استرجاع</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
