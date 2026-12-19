import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { getHeatmapColorByRatio } from '../../design/heatmapPalette';
import { IndexedWord, QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeWords,
  PrimeCoordinateMode,
  PrimeScope,
  PrimeWordItem,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery, SearchOptions } from '../../search';
import { useUnifiedSearchState } from '../../hooks/useUnifiedSearchState';
import { VerseNumberMedallion } from '../ui/VerseNumberMedallion';
import { PaginationBar } from './PaginationBar';
import { ConnectedSurahPrimeReader } from './ConnectedSurahPrimeReader';
import { HorizontalScrollRibbon } from './HorizontalScrollRibbon';

interface PrimeWordsSectionProps {
  index: QuranicPositionIndex;
  scope: PrimeScope;
  surahNumber: number;
  onScopeChange: (scope: PrimeScope) => void;
  onSurahChange: (surahNumber: number) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
  initialViewMode?: WordsViewMode;
  coordinateMode?: PrimeCoordinateMode;
  onCoordinateModeChange?: (mode: PrimeCoordinateMode) => void;
  viewMode?: WordsViewMode;
  onViewModeChange?: (mode: WordsViewMode) => void;
  filterText?: string;
  onFilterTextChange?: (text: string) => void;
  surahFilter?: number;
  onSurahFilterChange?: (surahNum: number) => void;
  hideInlineFilters?: boolean;
}

export type WordsViewMode = 'list' | 'connected' | 'by-surah' | 'by-word';

export interface GroupedSurahLexicalForm {
  key: string;
  sampleToken: string;
  surfaceVariants: Array<{ token: string; count: number }>;
  count: number;
  percentageOfSurahPrimes: number;
  firstLocalPosition: number;
  items: PrimeWordItem[];
}

export interface SurahWordGroupingSummary {
  surahNumber: number;
  surahName: string;
  totalPrimeOccurrences: number;
  uniqueFormsCount: number;
  groupedForms: GroupedSurahLexicalForm[];
}

export function filterPrimeDetailForms(
  forms: readonly GroupedSurahLexicalForm[],
  groupedFormFilter: string,
  searchOptions: SearchOptions = { mode: 'orthographic' }
): GroupedSurahLexicalForm[] {
  const q = groupedFormFilter.trim();
  if (!q) return [...forms];
  if (/^\d+$/.test(q)) {
    const n = parseInt(q, 10);
    return forms.filter(
      (f) =>
        f.count === n ||
        f.firstLocalPosition === n ||
        f.key.includes(q) ||
        f.surfaceVariants.some((v) => v.token.includes(q) || v.count === n)
    );
  }
  const parsed = parseSearchQuery(groupedFormFilter, { mode: searchOptions.mode });
  if (parsed.kind === 'invalid') return [];
  const engine = getSharedSearchEngine();
  return forms.filter(
    (f) =>
      engine.isTextMatch(f.key, groupedFormFilter, searchOptions) ||
      engine.isTextMatch(f.sampleToken, groupedFormFilter, searchOptions) ||
      f.surfaceVariants.some((v) =>
        engine.isTextMatch(v.token, groupedFormFilter, searchOptions)
      )
  );
}

/**
 * Groups prime-positioned words within a single surah by normalized form key
 * from IndexedWord (without splitting one form across multiple items for differing positions).
 * Preserves ALL occurrences inside each lexical group.
 */
export function groupSurahWordsByLexicalForm(items: PrimeWordItem[]): GroupedSurahLexicalForm[] {
  const totalOccurrences = items.length;
  const map = new Map<
    string,
    {
      key: string;
      sampleToken: string;
      variantCounts: Map<string, number>;
      items: PrimeWordItem[];
      firstLocalPosition: number;
    }
  >();

  for (const it of items) {
    const key = it.word.normalizedText || it.word.canonicalText || it.word.token;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        sampleToken: it.word.token,
        variantCounts: new Map<string, number>(),
        items: [],
        firstLocalPosition: it.localPosition,
      };
      map.set(key, entry);
    }
    entry.items.push(it);
    entry.variantCounts.set(it.word.token, (entry.variantCounts.get(it.word.token) || 0) + 1);
    if (it.localPosition < entry.firstLocalPosition) {
      entry.firstLocalPosition = it.localPosition;
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      key: entry.key,
      sampleToken: entry.sampleToken,
      surfaceVariants: Array.from(entry.variantCounts.entries())
        .map(([token, count]) => ({ token, count }))
        .sort((a, b) => b.count - a.count),
      count: entry.items.length,
      percentageOfSurahPrimes:
        totalOccurrences > 0 ? (entry.items.length / totalOccurrences) * 100 : 0,
      firstLocalPosition: entry.firstLocalPosition,
      items: entry.items,
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.firstLocalPosition - b.firstLocalPosition;
    });
}

const PAGE_SIZE = 24;
type SurahDetailSort = 'count_desc' | 'order_asc' | 'alpha_asc';

export const PrimeWordsSection: React.FC<PrimeWordsSectionProps> = ({
  index,
  scope,
  surahNumber,
  onScopeChange,
  onSurahChange,
  onOpenInReader,
  initialViewMode = 'list',
  coordinateMode: controlledCoordinateMode,
  onCoordinateModeChange,
  viewMode: controlledViewMode,
  onViewModeChange,
  filterText: controlledFilterText,
  onFilterTextChange,
  surahFilter: controlledSurahFilter,
  onSurahFilterChange,
  hideInlineFilters = false,
}) => {
  const { isLight } = useTheme();
  const [internalCoordinateMode, setInternalCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [internalViewMode, setInternalViewMode] = useState<WordsViewMode>(initialViewMode);
  const [internalFilterText, setInternalFilterText] = useState('');
  const [internalSurahFilter, setInternalSurahFilter] = useState<number>(0); // 0 = all surahs in quran scope
  const [page, setPage] = useState(1);

  const coordinateMode = controlledCoordinateMode ?? internalCoordinateMode;
  const setCoordinateMode = onCoordinateModeChange ?? setInternalCoordinateMode;
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onViewModeChange ?? setInternalViewMode;
  const filterText = controlledFilterText ?? internalFilterText;
  const setFilterText = onFilterTextChange ?? setInternalFilterText;
  const surahFilter = controlledSurahFilter ?? internalSurahFilter;
  const setSurahFilter = onSurahFilterChange ?? setInternalSurahFilter;

  // Per-surah grouped lexical detail state inside 'by-surah' (never switches back to 'list')
  const [selectedGroupedSurah, setSelectedGroupedSurah] = useState<number | null>(null);
  const [groupedFormFilter, setGroupedFormFilter] = useState('');
  const [groupedDetailSort, setGroupedDetailSort] = useState<SurahDetailSort>('count_desc');
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null);
  const [expandedGlobalWordKey, setExpandedGlobalWordKey] = useState<string | null>(null);

  useEffect(() => {
    if (viewMode !== 'by-surah') {
      setSelectedGroupedSurah(null);
    }
  }, [viewMode]);

  useEffect(() => {
    setSelectedGroupedSurah(null);
  }, [scope, surahNumber]);

  const unifiedSearch = useUnifiedSearchState();
  const activeTextSearchOptions = useMemo<SearchOptions>(
    () =>
      unifiedSearch.searchMode === 'mushaf_rasm'
        ? {
            mode: 'mushaf_rasm',
            mushafRasmRules: unifiedSearch.mushafRasmRules,
            dotlessSearch: false,
          }
        : {
            mode: 'orthographic',
            orthographicRules: unifiedSearch.orthographicRules,
            dotlessSearch: false,
          },
    [
      unifiedSearch.searchMode,
      unifiedSearch.orthographicRules,
      unifiedSearch.mushafRasmRules,
    ]
  );

  const rawItems = useMemo(
    () => extractPrimeWords(index, scope, coordinateMode, surahNumber),
    [index, scope, coordinateMode, surahNumber]
  );

  // When switching to 'connected' in quran scope, determine target surah cleanly without mutating user settings
  const connectedSurahNumber =
    scope === 'surah' ? surahNumber : surahFilter > 0 ? surahFilter : surahNumber;

  const connectedSurahPrimeWords = useMemo(() => {
    if (viewMode !== 'connected') return [];
    if (scope === 'surah' && connectedSurahNumber === surahNumber) {
      return rawItems;
    }
    return extractPrimeWords(index, 'surah', coordinateMode, connectedSurahNumber);
  }, [viewMode, scope, connectedSurahNumber, surahNumber, rawItems, index, coordinateMode]);

  const filteredItems = useMemo(() => {
    const q = filterText.trim();
    const engine = q && !/^\d+$/.test(q) ? getSharedSearchEngine() : null;
    return rawItems.filter((it) => {
      if (scope === 'quran' && surahFilter > 0 && it.word.surahNumber !== surahFilter) {
        return false;
      }
      if (!q) return true;
      if (/^\d+$/.test(q)) {
        const n = parseInt(q, 10);
        return (
          it.localPosition === n ||
          it.globalPosition === n ||
          it.verse.verseNumberInSurah === n
        );
      }
      if (!engine) return true;
      return (
        engine.isTextMatch(it.word.token, filterText, activeTextSearchOptions) ||
        engine.isTextMatch(it.word.normalizedText, filterText, activeTextSearchOptions) ||
        engine.isTextMatch(it.word.canonicalText, filterText, activeTextSearchOptions) ||
        engine.isTextMatch(formatSurahName(it.verse.surahName), filterText, {
          mode: 'orthographic',
          dotlessSearch: false,
        })
      );
    });
  }, [rawItems, filterText, scope, surahFilter, activeTextSearchOptions]);

  const quickTopForms = useMemo(() => groupSurahWordsByLexicalForm(rawItems).slice(0, 18), [rawItems]);
  const maxQuickFormCount = quickTopForms[0]?.count ?? 1;

  // Grouping 1: By Surah -> groups each surah's prime occurrences by lexical form
  const groupedBySurah: SurahWordGroupingSummary[] = useMemo(() => {
    if (viewMode !== 'by-surah') return [];
    const bySurahMap = new Map<
      number,
      { surahNumber: number; surahName: string; items: PrimeWordItem[] }
    >();

    for (const it of filteredItems) {
      let entry = bySurahMap.get(it.word.surahNumber);
      if (!entry) {
        entry = {
          surahNumber: it.word.surahNumber,
          surahName: it.verse.surahName,
          items: [],
        };
        bySurahMap.set(it.word.surahNumber, entry);
      }
      entry.items.push(it);
    }

    return Array.from(bySurahMap.values())
      .sort((a, b) => a.surahNumber - b.surahNumber)
      .map((s) => {
        const groupedForms = groupSurahWordsByLexicalForm(s.items);
        return {
          surahNumber: s.surahNumber,
          surahName: s.surahName,
          totalPrimeOccurrences: s.items.length,
          uniqueFormsCount: groupedForms.length,
          groupedForms,
        };
      });
  }, [filteredItems, viewMode]);

  // Effective inspected surah inside 'by-surah' mode:
  const activeGroupedSurahNumber =
    viewMode === 'by-surah'
      ? scope === 'surah'
        ? surahNumber
        : selectedGroupedSurah
      : null;

  const activeSurahGroupingDetail = useMemo(() => {
    if (activeGroupedSurahNumber === null) return null;
    const found = groupedBySurah.find((g) => g.surahNumber === activeGroupedSurahNumber);
    if (found) return found;
    const bounds = index.getSurahBounds(activeGroupedSurahNumber);
    if (!bounds) return null;
    return {
      surahNumber: bounds.surahNumber,
      surahName: bounds.surahName,
      totalPrimeOccurrences: 0,
      uniqueFormsCount: 0,
      groupedForms: [],
    };
  }, [activeGroupedSurahNumber, groupedBySurah, index]);

  const filteredAndSortedDetailForms = useMemo(() => {
    if (!activeSurahGroupingDetail) return [];
    const forms = filterPrimeDetailForms(
      activeSurahGroupingDetail.groupedForms,
      groupedFormFilter,
      activeTextSearchOptions
    );
    if (groupedDetailSort === 'order_asc') {
      return [...forms].sort((a, b) => a.firstLocalPosition - b.firstLocalPosition);
    }
    if (groupedDetailSort === 'alpha_asc') {
      return [...forms].sort((a, b) => a.key.localeCompare(b.key, 'ar'));
    }
    return forms;
  }, [activeSurahGroupingDetail, groupedFormFilter, groupedDetailSort, activeTextSearchOptions]);

  // Grouping 2: By Word across active scope
  const groupedByWord = useMemo(() => {
    if (viewMode !== 'by-word') return [];
    const map = new Map<
      string,
      { key: string; sampleToken: string; count: number; items: PrimeWordItem[] }
    >();
    for (const it of filteredItems) {
      const k = it.word.normalizedText || it.word.canonicalText || it.word.token;
      let entry = map.get(k);
      if (!entry) {
        entry = {
          key: k,
          sampleToken: it.word.token,
          count: 0,
          items: [],
        };
        map.set(k, entry);
      }
      entry.count++;
      entry.items.push(it);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [filteredItems, viewMode]);

  useEffect(() => {
    setPage(1);
    setExpandedGroupKey(null);
    setExpandedGlobalWordKey(null);
  }, [
    scope,
    coordinateMode,
    surahNumber,
    filterText,
    surahFilter,
    viewMode,
    selectedGroupedSurah,
    groupedFormFilter,
    groupedDetailSort,
    index,
  ]);

  const activeListLength =
    viewMode === 'list'
      ? filteredItems.length
      : viewMode === 'by-surah'
        ? activeSurahGroupingDetail
          ? filteredAndSortedDetailForms.length
          : groupedBySurah.length
        : viewMode === 'by-word'
          ? groupedByWord.length
          : 0;

  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pagedList = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const pagedBySurah = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return groupedBySurah.slice(start, start + PAGE_SIZE);
  }, [groupedBySurah, safePage]);

  const pagedSurahDetailForms = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAndSortedDetailForms.slice(start, start + PAGE_SIZE);
  }, [filteredAndSortedDetailForms, safePage]);

  const pagedByWord = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return groupedByWord.slice(start, start + PAGE_SIZE);
  }, [groupedByWord, safePage]);

  const activeBounds = useMemo(
    () => (scope === 'surah' ? index.getSurahBounds(surahNumber) : null),
    [index, scope, surahNumber]
  );
  const totalDenominator = activeBounds ? activeBounds.totalWords : index.totalWords;
  const primePercentage =
    totalDenominator > 0 ? ((rawItems.length / totalDenominator) * 100).toFixed(2) : '0.00';

  const isWarsh = index.mushafType === 'madani';
  const quranFontClass = isWarsh ? 'font-quran-warsh' : 'font-quran-hafs';

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* 1. 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="الكلمات الواقعة في مواضع أولية وفق معيار الإحصاء النشط"
        >
          <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
            الكلمات بمواضع أولية
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
            {rawItems.length.toLocaleString()} كلمة
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {totalDenominator > 0
              ? `${primePercentage}% من أصل ${totalDenominator.toLocaleString()}`
              : 'المقام = 0'}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="نطاق الفحص ونظام الموضع النشط"
        >
          <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>النطاق ونظام الموضع</span>
          </div>
          <div className="text-base font-bold font-heading text-[#1A5C5C] dark:text-[#79A9A0] truncate">
            {scope === 'surah' && activeBounds
              ? formatSurahName(activeBounds.surahName)
              : 'القرآن كاملاً'}
          </div>
          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {coordinateMode === 'local' ? 'الموضع المحلي (داخل السورة)' : 'الموضع العام (في المصحف)'}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="عدد النتائج المطابقة للتصفية الحالية"
        >
          <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1">
            المعروض بالتصفية
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
            {filteredItems.length.toLocaleString()} / {rawItems.length.toLocaleString()}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            صفحة {safePage} من {totalPages}
          </div>
        </div>

        {/* 4th Highlight Card */}
        <div
          style={{
            backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A',
            borderColor: isLight ? '#B8935F' : '#C5A16A',
            color: '#F4F0E7',
          }}
          className="p-3 rounded-[8px] border shadow-xs"
          title="أكثر صيغة لفظية تكررت في المواضع الأولية داخل هذا النطاق"
        >
          <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-[#C5A16A] shrink-0" />
            <span>الأكثر تكراراً بالأوليات</span>
          </div>
          <div className="text-base font-bold text-[#F4F0E7] flex items-center gap-1.5 min-w-0">
            <span className={`${quranFontClass} font-bold text-lg text-[#F4F0E7] truncate`}>
              {quickTopForms[0]?.sampleToken ?? '—'}
            </span>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#C5A16A] font-bold mt-0.5">
            {quickTopForms[0] ? `${quickTopForms[0].count.toLocaleString()} تكرار أولي` : '—'}
          </div>
        </div>
      </div>

      {/* 2. Integrated Horizontal Toolbar */}
      {!hideInlineFilters && (
        <div
          data-testid="prime-settings-words"
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {/* Scope */}
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <button
                  type="button"
                  onClick={() => {
                    onScopeChange('surah');
                    setSurahFilter(0);
                    setSelectedGroupedSurah(null);
                  }}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    scope === 'surah'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  داخل سورة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onScopeChange('quran');
                    setSurahFilter(0);
                    setSelectedGroupedSurah(null);
                  }}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    scope === 'quran'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  القرآن كاملاً
                </button>
              </div>

              {scope === 'surah' && (
                <select
                  value={surahNumber}
                  onChange={(e) => {
                    onSurahChange(parseInt(e.target.value, 10));
                    setSelectedGroupedSurah(null);
                  }}
                  aria-label="اختيار السورة"
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                >
                  {index.surahBounds.map((b) => (
                    <option key={b.surahNumber} value={b.surahNumber}>
                      {b.surahNumber}. {formatSurahName(b.surahName)} ({b.totalWords.toLocaleString()} كلمة)
                    </option>
                  ))}
                </select>
              )}

              {/* Coordinate Mode */}
              <div
                className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                title="الموضع المحلي: داخل السورة | الموضع العام: في المصحف"
              >
                <button
                  type="button"
                  onClick={() => setCoordinateMode('local')}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    coordinateMode === 'local'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  الموضع المحلي
                </button>
                <button
                  type="button"
                  onClick={() => setCoordinateMode('global')}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    coordinateMode === 'global'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  الموضع العام
                </button>
              </div>
            </div>

            {/* View Mode Switcher + Search */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] overflow-x-auto">
                {([
                  { value: 'list', label: 'عرض تسلسلي' },
                  { value: 'connected', label: 'عرض السورة متصلة' },
                  { value: 'by-surah', label: 'تجميع حسب السورة' },
                  { value: 'by-word', label: 'تجميع حسب الكلمة' },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setViewMode(opt.value);
                      if (opt.value !== 'by-surah') {
                        setSelectedGroupedSurah(null);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      viewMode === opt.value
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-52 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#53605E] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="بحث بالكلمة أو الموضع..."
                  className="w-full pr-8 pl-7 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                />
                {filterText && (
                  <button
                    type="button"
                    onClick={() => setFilterText('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-[#53605E] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                    title="مسح البحث"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {scope === 'quran' && viewMode !== 'connected' && !activeSurahGroupingDetail && (
                <select
                  value={surahFilter}
                  onChange={(e) => setSurahFilter(parseInt(e.target.value, 10))}
                  aria-label="تصفية حسب السورة"
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                >
                  <option value={0}>جميع السور (114)</option>
                  {index.surahBounds.map((b) => (
                    <option key={b.surahNumber} value={b.surahNumber}>
                      {b.surahNumber}. {formatSurahName(b.surahName)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Quick Top Lexical Forms Ribbon */}
      {viewMode !== 'connected' && quickTopForms.length > 0 && (
        <HorizontalScrollRibbon
          label="تصفية سريعة:"
          dataTestId="prime-words-quick-ribbon"
          itemSignature={`${scope}-${surahNumber}-${coordinateMode}-${quickTopForms.length}-${filterText ? 1 : 0}`}
          leadingSlot={
            filterText ? (
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="px-2 py-1 rounded-[5px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer bg-[#8C6B37]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/40"
              >
                الكل
              </button>
            ) : undefined
          }
        >
          {quickTopForms.map((f) => {
            const stop = getHeatmapColorByRatio(f.count / Math.max(1, maxQuickFormCount), isLight);
            const isSelected = filterText.trim() === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilterText(isSelected ? '' : f.key)}
                title={`تصفية بكلمة «${f.sampleToken}» (${f.count.toLocaleString()} تكرار في الأوليات)`}
                style={{ borderBottomColor: stop.bg, borderBottomWidth: '3px' }}
                className={`px-2 py-1 rounded-[5px] text-xs whitespace-nowrap shrink-0 cursor-pointer border transition-all flex items-center gap-1 ${
                  isSelected
                    ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C] font-bold'
                    : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]'
                }`}
              >
                <span className={`${quranFontClass} text-sm`}>{f.sampleToken}</span>
                <span className="text-[10px] font-mono tabular-nums opacity-75">×{f.count}</span>
              </button>
            );
          })}
        </HorizontalScrollRibbon>
      )}

      {/* View 1: Sequential Verse Cards (Unified layout with PrimeVersesSection: right rail + highlighted word in verse) */}
      {viewMode === 'list' &&
        (pagedList.length === 0 ? (
          <div className="p-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center text-sm text-[#162E2D] dark:text-[#B7C1BC]">
            لا توجد كلمات مطابقة لخيارات البحث والتصفية.
          </div>
        ) : (
          <div className="space-y-2.5" data-testid="prime-words-unified-list">
            {pagedList.map((item) => {
              const wordGroups: IndexedWord[][] = [];
              for (const w of item.verse.words) {
                const prevGroup = wordGroups[wordGroups.length - 1];
                if (
                  prevGroup &&
                  w.orthographicWordIndex !== undefined &&
                  prevGroup[0].orthographicWordIndex === w.orthographicWordIndex
                ) {
                  prevGroup.push(w);
                } else {
                  wordGroups.push([w]);
                }
              }

              return (
                <article
                  key={`${item.word.globalIndex}-${item.coordinateMode}`}
                  title={item.reasonText}
                  className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden flex flex-col md:flex-row items-stretch shadow-xs"
                >
                  {/* Compact RTL Metadata & Action Rail (matches PrimeVersesSection) */}
                  <div className="md:w-[216px] lg:w-[228px] shrink-0 bg-[#F1ECE0]/70 dark:bg-[#142825]/80 border-b md:border-b-0 md:border-e border-[#DED8C9]/80 dark:border-[#33433F]/80 px-3 py-2.5 flex flex-col justify-between gap-2 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2 min-w-0">
                        <h3 className="font-bold font-heading text-sm leading-snug text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          {formatSurahName(item.verse.surahName)} · آية {item.verse.verseNumberInSurah}
                        </h3>
                        <span
                          className={`${quranFontClass} text-lg font-bold text-[#1A5C5C] dark:text-[#79A9A0] shrink-0`}
                        >
                          {item.word.token}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono tabular-nums">
                        <span
                          className={
                            coordinateMode === 'local'
                              ? 'font-bold text-[#8C6B37] dark:text-[#C5A16A]'
                              : 'text-[#53605E] dark:text-[#B7C1BC]'
                          }
                        >
                          محلي #{item.localPosition.toLocaleString()}
                        </span>
                        <span className="text-[#C5A16A]">·</span>
                        <span
                          className={
                            coordinateMode === 'global'
                              ? 'font-bold text-[#1A5C5C] dark:text-[#79A9A0]'
                              : 'text-[#53605E] dark:text-[#B7C1BC]'
                          }
                        >
                          عام #{item.globalPosition.toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        كلمة {item.word.indexInVerse}/{item.word.totalWordsInVerse} · {item.word.charCount} أحرف
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-[#DED8C9]/65 dark:border-[#33433F]/65 flex items-center justify-start">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInReader(item.verse.surahNumber, item.verse.verseNumberInSurah)
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 text-[11px] font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>فتح في المصحف</span>
                      </button>
                    </div>
                  </div>

                  {/* Main Verse Reading Canvas with Highlighted Prime Word */}
                  <div className="flex-1 min-w-0 px-4 sm:px-5 py-3 bg-[#FAF8F2] dark:bg-[#121C1B] flex items-center">
                    <p
                      className={`${quranFontClass} text-xl leading-[2.25] text-[#0F1419] dark:text-[#F4F0E7] text-right w-full`}
                      dir="rtl"
                    >
                      {wordGroups.map((grp, gIdx) => (
                        <React.Fragment key={`${item.word.globalIndex}-g-${gIdx}`}>
                          {gIdx > 0 ? ' ' : ''}
                          {grp.map((w) => (
                            <span
                              key={w.globalIndex}
                              className={
                                w.globalIndex === item.word.globalIndex
                                  ? 'inline-block px-1.5 mx-0.5 rounded-[4px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2]'
                                  : ''
                              }
                            >
                              {w.token}
                            </span>
                          ))}
                        </React.Fragment>
                      ))}{' '}
                      <span className="inline-block align-middle mx-1">
                        <VerseNumberMedallion number={item.verse.verseNumberInSurah} />
                      </span>
                    </p>
                  </div>
                </article>
              );
            })}

            <PaginationBar
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredItems.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        ))}

      {/* View 2: Connected Surah Reading Mode */}
      {viewMode === 'connected' && (
        <ConnectedSurahPrimeReader
          mode="words"
          index={index}
          surahNumber={connectedSurahNumber}
          coordinateMode={coordinateMode}
          primeWords={connectedSurahPrimeWords}
          activeFilterQuery={filterText}
          onSurahChange={(nextSurah) => {
            if (scope === 'surah') {
              onSurahChange(nextSurah);
            } else {
              setSurahFilter(nextSurah);
              onSurahChange(nextSurah);
            }
          }}
          onOpenInReader={onOpenInReader}
        />
      )}

      {/* View 3: Grouped By Surah (Independent Grouped Lexical Forms View) */}
      {viewMode === 'by-surah' && (
        activeSurahGroupingDetail ? (
          /* Independent Detailed Grouped Lexical View for Selected Surah (Stays inside 'by-surah') */
          <section
            className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden"
            data-testid="surah-grouped-lexical-detail"
          >
            {/* Breadcrumb & Surah Lexical Header */}
            <div className="px-4 py-4 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {scope === 'quran' && selectedGroupedSurah !== null && (
                    <button
                      type="button"
                      onClick={() => setSelectedGroupedSurah(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] hover:border-[#1A5C5C] cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>قائمة السور</span>
                    </button>
                  )}
                  <h3 className="text-lg font-bold font-heading text-[#122B2A] dark:text-[#F4F0E7]">
                    {formatSurahName(activeSurahGroupingDetail.surahName)} — الكلمات الأولية المجمعة
                  </h3>
                </div>
                <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
                  <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                    {activeSurahGroupingDetail.uniqueFormsCount.toLocaleString()}
                  </span>{' '}
                  صيغة لفظية مميزة في{' '}
                  <span className="font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                    {activeSurahGroupingDetail.totalPrimeOccurrences.toLocaleString()}
                  </span>{' '}
                  موضعاً أولياً ({coordinateMode === 'local' ? 'محلياً' : 'عاماً'}) · النسب تُحسب من أوليات السورة ({activeSurahGroupingDetail.totalPrimeOccurrences.toLocaleString()}) وفق الصيغة المطبّعة لوحدات الفهرس النشط (دون خلط بالتحليل الجذري).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {scope === 'quran' && (
                  <select
                    value={activeSurahGroupingDetail.surahNumber}
                    onChange={(e) => setSelectedGroupedSurah(parseInt(e.target.value, 10))}
                    aria-label="الانتقال إلى سورة أخرى في العرض المجمع"
                    className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]"
                  >
                    {groupedBySurah.map((g) => (
                      <option key={g.surahNumber} value={g.surahNumber}>
                        {g.surahNumber}. {formatSurahName(g.surahName)} ({g.uniqueFormsCount} صيغة)
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => onOpenInReader(activeSurahGroupingDetail.surahNumber, 1)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] hover:border-[#1A5C5C] cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#1A5C5C]" />
                  <span>فتح السورة في المصحف</span>
                </button>
              </div>
            </div>

            {/* Filter & Sort Controls inside Surah Grouped Lexical View */}
            <div className="px-4 py-3 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={groupedFormFilter}
                  onChange={(e) => setGroupedFormFilter(e.target.value)}
                  placeholder="بحث داخل صيغ السورة المجمعة..."
                  className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[#4D6260] dark:text-[#8B9B96] font-bold">ترتيب الصيغ:</span>
                {([
                  { key: 'count_desc', label: 'الأكثر تكراراً' },
                  { key: 'order_asc', label: 'أول ظهور' },
                  { key: 'alpha_asc', label: 'أبجدياً' },
                ] as const).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setGroupedDetailSort(opt.key)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border cursor-pointer ${
                      groupedDetailSort === opt.key
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#121C1B] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {groupedDetailSort === opt.key && <ArrowUpDown className="w-3 h-3" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Grouped Lexical Forms List */}
            {pagedSurahDetailForms.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#162E2D] dark:text-[#B7C1BC]">
                لا توجد صيغ لفظية مطابقة في هذه السورة.
              </div>
            ) : (
              <div className="divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70">
                {pagedSurahDetailForms.map((entry) => {
                  const isExpanded = expandedGroupKey === entry.key;
                  return (
                    <div key={entry.key} className="px-4 py-3.5 sm:px-6 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
                          <span className={`${quranFontClass} text-2xl text-[#1A5C5C] dark:text-[#79A9A0]`}>
                            {entry.sampleToken}
                          </span>
                          <span className="text-xs font-sans-arabic text-[#4D6260] dark:text-[#8B9B96]">
                            الصيغة المطبّعة: <strong className="text-[#122B2A] dark:text-[#F4F0E7]">{entry.key}</strong>
                          </span>
                          {entry.surfaceVariants.length > 1 && (
                            <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
                              ({entry.surfaceVariants.map((v) => `${v.token} ×${v.count}`).join(' · ')})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                          <span className="font-mono tabular-nums font-bold px-2.5 py-1 rounded-[4px] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/45">
                            {entry.count.toLocaleString()} {entry.count === 1 ? 'تكرار' : 'تكرارات'} ({entry.percentageOfSurahPrimes.toFixed(1)}% من أوليات السورة)
                          </span>

                          <button
                            type="button"
                            onClick={() => setExpandedGroupKey(isExpanded ? null : entry.key)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-[#1A5C5C] dark:text-[#79A9A0] font-bold hover:border-[#1A5C5C] cursor-pointer"
                          >
                            <span>مواضع الظهور ({entry.count})</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="pt-2 border-t border-[#DED8C9]/50 dark:border-[#33433F]/50 flex flex-wrap gap-2 text-xs">
                          {entry.items.map((occ) => (
                            <button
                              key={occ.word.globalIndex}
                              type="button"
                              onClick={() =>
                                onOpenInReader(occ.verse.surahNumber, occ.verse.verseNumberInSurah)
                              }
                              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[5px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C] cursor-pointer"
                            >
                              <span className={`${quranFontClass} text-base text-[#122B2A] dark:text-[#F4F0E7]`}>
                                {occ.word.token}
                              </span>
                              <span className="font-mono tabular-nums text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
                                آية {occ.verse.verseNumberInSurah}
                              </span>
                              <span className="font-mono tabular-nums text-[11px] text-[#8C6B37] dark:text-[#C5A16A]">
                                محلي #{occ.localPosition}
                              </span>
                              <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#79A9A0]">
                                عام #{occ.globalPosition}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="px-4 py-3 sm:px-6 bg-[#FAF8F2] dark:bg-[#121C1B]">
              <PaginationBar
                page={safePage}
                totalPages={totalPages}
                totalItems={filteredAndSortedDetailForms.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </div>
          </section>
        ) : (
          /* 114-Surah Grouped Lexical Overview Cards */
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {pagedBySurah.map((group) => (
                <article
                  key={group.surahNumber}
                  className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-[#4D6260] dark:text-[#8B9B96]">
                          سورة #{group.surahNumber}
                        </div>
                        <h4 className="text-base font-bold font-heading text-[#122B2A] dark:text-[#F4F0E7]">
                          {formatSurahName(group.surahName)}
                        </h4>
                      </div>
                      <div className="text-left font-mono tabular-nums">
                        <div className="text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                          {group.uniqueFormsCount.toLocaleString()} صيغة مميزة
                        </div>
                        <div className="text-[11px] text-[#8C6B37] dark:text-[#C5A16A]">
                          {group.totalPrimeOccurrences.toLocaleString()} موضع أولي
                        </div>
                      </div>
                    </div>

                    {/* Grouped Lexical Forms Preview with Frequencies (Never Duplicate One Form) */}
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {group.groupedForms.slice(0, 12).map((form) => (
                        <button
                          key={form.key}
                          type="button"
                          onClick={() => setSelectedGroupedSurah(group.surahNumber)}
                          title={`${form.key}: تكررت ${form.count} مرة في المواضع الأولية لهذه السورة`}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C] cursor-pointer"
                        >
                          <span className={`${quranFontClass} text-base text-[#122B2A] dark:text-[#F4F0E7]`}>
                            {form.sampleToken}
                          </span>
                          <span className="font-mono text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                            ×{form.count}
                          </span>
                        </button>
                      ))}
                      {group.groupedForms.length > 12 && (
                        <span className="px-2 py-1 text-[11px] font-mono text-[#4D6260] dark:text-[#8B9B96]">
                          +{group.groupedForms.length - 12} صيغة أخرى
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedGroupedSurah(group.surahNumber)}
                      className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold hover:underline cursor-pointer"
                    >
                      استعراض كلمات السورة تفصيلياً ({group.uniqueFormsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInReader(group.surahNumber, 1)}
                      className="text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#122B2A] dark:hover:text-[#F4F0E7] cursor-pointer"
                    >
                      فتح السورة في المصحف
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <PaginationBar
              page={safePage}
              totalPages={totalPages}
              totalItems={groupedBySurah.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        )
      )}

      {/* View 4: Grouped By Word across Active Scope */}
      {viewMode === 'by-word' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pagedByWord.map((group) => {
              const isExpanded = expandedGlobalWordKey === group.key;
              const visibleItems = isExpanded ? group.items : group.items.slice(0, 5);
              return (
                <article
                  key={group.key}
                  className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className={`${quranFontClass} text-2xl text-[#1A5C5C] dark:text-[#79A9A0]`}>
                        {group.sampleToken}
                      </span>
                      <span className="text-xs text-[#4D6260] dark:text-[#8B9B96]">({group.key})</span>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-bold px-2 py-0.5 rounded-[4px] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/45 shrink-0">
                      {group.count.toLocaleString()} / {filteredItems.length.toLocaleString()}{' '}
                      {filteredItems.length !== rawItems.length
                        ? 'من المواضع الأولية المعروضة'
                        : 'من المواضع الأولية'}
                    </span>
                  </div>

                  <div className="divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/50 text-xs">
                    {visibleItems.map((it) => (
                      <div
                        key={it.word.globalIndex}
                        className="py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-[#122B2A] dark:text-[#F4F0E7]">
                          {formatSurahName(it.verse.surahName)} ({it.verse.verseNumberInSurah})
                        </span>
                        <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                          <span className="text-[#8C6B37] dark:text-[#C5A16A]">محلي #{it.localPosition}</span>
                          <span className="text-[#1A5C5C] dark:text-[#79A9A0]">عام #{it.globalPosition}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenInReader(it.verse.surahNumber, it.verse.verseNumberInSurah)
                            }
                            className="text-[#1A5C5C] dark:text-[#79A9A0] font-sans-arabic font-bold hover:underline cursor-pointer"
                          >
                            المصحف
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {group.items.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setExpandedGlobalWordKey(isExpanded ? null : group.key)}
                      className="text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] hover:underline cursor-pointer"
                    >
                      {isExpanded
                        ? 'طي المواضع الإضافية'
                        : `عرض جميع المواضع (${group.items.length.toLocaleString()})`}
                    </button>
                  )}
                </article>
              );
            })}
          </div>

          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={groupedByWord.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
};
