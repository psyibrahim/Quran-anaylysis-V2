import React, { useMemo, useState } from 'react';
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
} from 'lucide-react';
import {
  buildContextualSnippet,
  GroupedResultsSummary,
  GroupedSurfaceForm,
  ResultsSortBy,
} from '../../search/searchResultGrouping';
import { ParsedSearchQuery, QuranReading, SearchMode } from '../../search/types';
import { formatSurahName } from '../../utils/arabic';

export type SearchScopeMode = 'surah' | 'quran';

interface SearchResultsSidebarPanelProps {
  query: string;
  parsedQuery: ParsedSearchQuery | null;
  searchMode: SearchMode;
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
}

export const SearchResultsSidebarPanel: React.FC<SearchResultsSidebarPanelProps> = ({
  query,
  parsedQuery,
  searchMode,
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
  maxHeightClassName = 'max-h-[calc(100vh-6rem)]',
}) => {
  const [excludedSectionOpen, setExcludedSectionOpen] = useState(true);

  const visibleSurfaceKeys = useMemo(
    () => summary.forms.map(f => f.surfaceForm),
    [summary.forms]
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

  const modeLabel =
    searchMode === 'mushaf_rasm' ? 'رسم المصحف الحقيقي' : 'البحث الإملائي';
  const readingLabel = reading === 'warsh' ? 'رواية ورش' : 'رواية حفص';
  const formattedSurahTitle = formatSurahName(currentSurahName);

  const renderFormRow = (group: GroupedSurfaceForm) => {
    const isExpanded = expandedForms.has(group.surfaceForm);
    const isSelected = selectedForms.has(group.surfaceForm);

    return (
      <div
        key={group.surfaceForm}
        className={`transition-colors ${
          isSelected
            ? 'bg-[#1A5C5C]/[0.06] dark:bg-[#2B7470]/15'
            : 'hover:bg-[#F7F4EA]/80 dark:hover:bg-[#121C1B]/70'
        }`}
      >
        {/* Row Header */}
        <div className="px-3 py-2.5 flex items-start gap-2">
          {/* Multi-select checkbox */}
          <button
            type="button"
            onClick={() => onToggleSelectForm(group.surfaceForm)}
            className="mt-1 p-0.5 text-[#53605E] dark:text-[#A8BCB9] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer shrink-0"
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
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-quran text-[19px] leading-snug text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] transition-colors truncate">
                  {group.surfaceForm}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                <span className="text-sm font-bold text-[#1A5C5C] dark:text-[#4FB7B2]">
                  {group.activeCount}
                </span>
                {group.excludedOccurrenceCount > 0 && (
                  <span
                    className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]"
                    title={`الإجمالي قبل الاستبعاد: ${group.totalCount}`}
                  >
                    /{group.totalCount}
                  </span>
                )}
                <span className="text-[10.5px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96]">
                  موضع
                </span>
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#7B8885] shrink-0" />
                ) : (
                  <ChevronLeft className="w-3.5 h-3.5 text-[#7B8885] shrink-0" />
                )}
              </div>
            </div>

            {/* Quiet Academic Metadata Line */}
            <div
              className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]"
              title={group.reasonSummaryLabels.join(' · ')}
            >
              <span className="font-medium text-[#8C6B37] dark:text-[#C5A16A]">
                {group.scopeSummaryLabel}
              </span>
              {group.reasonSummaryLabels.slice(0, 2).map((reason, idx) => (
                <React.Fragment key={idx}>
                  <span className="text-[#B8935F]/70">·</span>
                  <span>{reason}</span>
                </React.Fragment>
              ))}
              {group.reasonSummaryLabels.length > 2 && (
                <>
                  <span className="text-[#B8935F]/70">·</span>
                  <span className="tabular-nums">+{group.reasonSummaryLabels.length - 2}</span>
                </>
              )}
              {(searchScope === 'quran' || group.activeSurahCount > 1) && (
                <>
                  <span className="text-[#B8935F]/70">·</span>
                  <span className="tabular-nums">{group.activeSurahCount} سورة</span>
                </>
              )}
            </div>
          </button>

          {/* Exclude Form Action */}
          <button
            type="button"
            onClick={() => onExcludeForm(group.surfaceForm)}
            className="mt-1 p-1 rounded-[4px] text-[#7B8885] hover:text-amber-700 dark:hover:text-amber-300 hover:bg-[#DED8C9]/40 dark:hover:bg-[#33433F]/50 cursor-pointer shrink-0 transition-colors"
            title={`إقصاء صيغة «${group.surfaceForm}» بجميع مواضعها`}
            aria-label={`إقصاء صيغة ${group.surfaceForm}`}
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Expanded Occurrences List */}
        {isExpanded && (
          <div className="bg-[#F7F4EA]/70 dark:bg-[#121C1B]/70 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/50">
            {group.activeOccurrences.map(occ => {
              const snippet = buildContextualSnippet(
                occ.provenance.rawAyahText,
                occ.tokenSpanStart,
                occ.tokenSpanEnd,
                6
              );

              return (
                <div key={occ.id} className="px-3 py-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 tabular-nums">
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(occ.surahName)} ({occ.surahNumber})
                      </span>
                      <span className="text-[#B8935F]/70">·</span>
                      <span className="font-bold text-[#1A5C5C] dark:text-[#4FB7B2]">
                        الآية {occ.ayahNumber}
                      </span>
                      <span className="text-[#B8935F]/70">·</span>
                      <span>جزء {occ.juz ?? '—'}</span>
                      <span className="text-[#B8935F]/70">·</span>
                      <span>صفحة {occ.page ?? '—'}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onExcludeOccurrence(occ.id)}
                        className="p-1 rounded-[4px] text-[#7B8885] hover:text-amber-700 dark:hover:text-amber-300 hover:bg-[#DED8C9]/40 dark:hover:bg-[#33433F]/50 cursor-pointer transition-colors"
                        title="إقصاء هذا الموضع فقط"
                        aria-label={`إقصاء موضع سورة ${occ.surahNumber} آية ${occ.ayahNumber}`}
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToOccurrence(occ.surahNumber, occ.ayahNumber)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[#1A5C5C]/40 dark:border-[#2B7470]/60 bg-[#1A5C5C]/10 dark:bg-[#2B7470]/25 text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C] hover:text-white dark:hover:bg-[#2B7470] dark:hover:text-white text-[10.5px] font-bold cursor-pointer transition-colors"
                        title={`الانتقال إلى ${formatSurahName(occ.surahName)} الآية ${occ.ayahNumber}`}
                      >
                        <LocateFixed className="w-3 h-3" />
                        <span>انتقال</span>
                      </button>
                    </div>
                  </div>

                  {/* Contextual Ayah Snippet with UTF-16 Word Highlighting */}
                  <p
                    className="font-quran text-[16px] leading-[2.1] text-right text-[#0F1419] dark:text-[#F4F0E7] select-text"
                    dir="rtl"
                  >
                    {snippet.prefixEllipsis && (
                      <span className="text-[#7B8885] dark:text-[#8B9B96]">… </span>
                    )}
                    {snippet.beforeText && <span>{snippet.beforeText} </span>}
                    <mark className="bg-[#B8935F]/25 dark:bg-[#C5A16A]/25 text-[#0F1419] dark:text-[#F4F0E7] px-1 py-0.5 rounded-[3px] border-b border-[#B8935F]">
                      {snippet.matchedText}
                    </mark>
                    {snippet.afterText && <span> {snippet.afterText}</span>}
                    {snippet.suffixEllipsis && (
                      <span className="text-[#7B8885] dark:text-[#8B9B96]"> …</span>
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] flex flex-col overflow-hidden ${maxHeightClassName}`}
      dir="rtl"
    >
      {/* 1. Panel Header */}
      <div className="px-3 py-2.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] truncate">
              نتائج البحث اللغوي
            </h3>
            <span className="text-[#B8935F]">·</span>
            <span className="text-[11px] font-sans-arabic text-[#1A5C5C] dark:text-[#C5A16A] font-medium truncate">
              «{query.trim()}»
            </span>
          </div>
          <p className="text-[10.5px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
            {modeLabel} <span className="text-[#B8935F]">·</span> {readingLabel}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onClearSearch}
            className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[10.5px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#1B2A28] cursor-pointer transition-colors"
            title="إنهاء البحث وإعادة عرض معلومات السورة"
          >
            إغلاق البحث
          </button>
          {onCollapsePanel && (
            <button
              type="button"
              onClick={onCollapsePanel}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#1B2A28] cursor-pointer transition-colors"
              title="طي اللوحة الجانبية"
              aria-label="طي اللوحة الجانبية"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
          )}
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="p-1.5 rounded-[4px] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              aria-label="إغلاق لوحة النتائج"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Scope Switcher: Current Surah vs Full Quran */}
      <div className="px-3 py-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 bg-[#FBF9F2] dark:bg-[#172322] shrink-0 space-y-2">
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] text-[11px] font-sans-arabic">
          <button
            type="button"
            onClick={() => onSearchScopeChange('surah')}
            className={`py-1.5 px-2 rounded-[4px] flex items-center justify-center gap-1.5 font-bold cursor-pointer transition-colors truncate ${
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
            className={`py-1.5 px-2 rounded-[4px] flex items-center justify-center gap-1.5 font-bold cursor-pointer transition-colors ${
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

        {/* Before / After Exclusion Statistics */}
        {parsedQuery?.kind !== 'invalid' && (
          <div className="grid grid-cols-3 divide-x divide-x-reverse divide-[#DED8C9]/80 dark:divide-[#33433F] border border-[#DED8C9]/80 dark:border-[#33433F] rounded-[6px] bg-[#F7F4EA]/70 dark:bg-[#121C1B]/70 text-center">
            <div className="py-1.5 px-1.5">
              <div className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {summary.stats.totalFormsAfter}
                {summary.stats.totalFormsAfter !== summary.stats.totalFormsBefore && (
                  <span className="text-[10.5px] font-normal text-[#7B8885] dark:text-[#8B9B96]">
                    {' '}
                    / {summary.stats.totalFormsBefore}
                  </span>
                )}
              </div>
              <div className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                صيغة لفظية
              </div>
            </div>

            <div className="py-1.5 px-1.5">
              <div className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#4FB7B2]">
                {summary.stats.totalMatchesAfter}
                {summary.stats.totalMatchesAfter !== summary.stats.totalMatchesBefore && (
                  <span className="text-[10.5px] font-normal text-[#7B8885] dark:text-[#8B9B96]">
                    {' '}
                    / {summary.stats.totalMatchesBefore}
                  </span>
                )}
              </div>
              <div className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                موضع مطابق
              </div>
            </div>

            <div className="py-1.5 px-1.5">
              <div className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {summary.stats.totalAyahsAfter}
                {summary.stats.totalAyahsAfter !== summary.stats.totalAyahsBefore && (
                  <span className="text-[10.5px] font-normal text-[#7B8885] dark:text-[#8B9B96]">
                    {' '}
                    / {summary.stats.totalAyahsBefore}
                  </span>
                )}
              </div>
              <div className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                {searchScope === 'quran'
                  ? `آية · ${summary.stats.totalSurahsAfter} سورة`
                  : `آية (سورة ${currentSurahNumber})`}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Organization Controls (Filter, Sort, Select-All, Batch Exclude) */}
      {parsedQuery?.kind !== 'invalid' && summary.stats.totalMatchesBefore > 0 && (
        <div className="px-3 py-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-2 shrink-0 bg-[#FBF9F2] dark:bg-[#172322]">
          <div className="flex items-center gap-1.5">
            {/* Internal filter */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-3 h-3 text-[#7B8885] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterText}
                onChange={e => onFilterTextChange(e.target.value)}
                placeholder="تصفية الصيغ..."
                className="w-full py-1 pr-7 pl-6 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[11.5px] font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470]"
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

          {/* Selection & Batch Exclude Row */}
          {summary.forms.length > 0 && (
            <div className="flex items-center justify-between gap-2 text-[11px] font-sans-arabic">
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
                    className="text-[10.5px] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] underline cursor-pointer"
                  >
                    مسح ({selectedForms.size})
                  </button>
                )}
              </div>

              {selectedVisibleCount > 0 && (
                <button
                  type="button"
                  onClick={onExcludeSelectedForms}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-amber-700/40 dark:border-amber-400/40 bg-amber-700/10 dark:bg-amber-400/15 text-amber-800 dark:text-amber-200 hover:bg-amber-700/20 text-[10.5px] font-bold cursor-pointer transition-colors tabular-nums"
                >
                  <EyeOff className="w-3 h-3" />
                  <span>إقصاء المحدد ({selectedVisibleCount})</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. Scrollable Results Body */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70">
        {parsedQuery?.kind === 'invalid' ? (
          <div className="p-4 text-center space-y-2.5">
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300 font-sans-arabic">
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
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic leading-relaxed">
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
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic">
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
        ) : summary.forms.length === 0 ? (
          <div className="p-5 text-center space-y-2.5">
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic">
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
          summary.forms.map(renderFormRow)
        )}
      </div>

      {/* 5. Dedicated Excluded Items & Restoration Section */}
      {hasExclusions && (
        <div className="border-t border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] shrink-0">
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setExcludedSectionOpen(prev => !prev)}
              className="flex items-center gap-1.5 text-[11.5px] font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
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
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[#1A5C5C]/40 dark:border-[#2B7470]/60 text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C] hover:text-white dark:hover:bg-[#2B7470] text-[10.5px] font-bold font-sans-arabic cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>استرجاع الكل</span>
            </button>
          </div>

          {excludedSectionOpen && (
            <div className="max-h-40 overflow-y-auto border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/50 px-3">
              {summary.excludedFormsList.map(exForm => (
                <div
                  key={`ex-form-${exForm.surfaceForm}`}
                  className="py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="font-quran text-[15px] text-[#53605E] dark:text-[#A8BCB9] line-through truncate">
                      {exForm.surfaceForm}
                    </span>
                    <span className="text-[10.5px] font-mono tabular-nums text-[#7B8885] shrink-0">
                      ({exForm.totalCount})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreForm(exForm.surfaceForm)}
                    className="inline-flex items-center gap-1 text-[10.5px] font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#4FB7B2] hover:underline cursor-pointer shrink-0"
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
                    <span className="font-quran text-[14px] line-through shrink-0">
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
                    className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1A5C5C] dark:text-[#4FB7B2] hover:underline cursor-pointer shrink-0"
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
