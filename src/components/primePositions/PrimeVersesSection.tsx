import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  LayoutGrid,
  LayoutList,
  ScrollText,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { getHeatmapColorByRatio } from '../../design/heatmapPalette';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeVerses,
  PrimeCoordinateMode,
  PrimeScope,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { getSharedSearchEngine, SearchOptions } from '../../search';
import { useUnifiedSearchState } from '../../hooks/useUnifiedSearchState';
import { VerseNumberMedallion } from '../ui/VerseNumberMedallion';
import { PaginationBar } from './PaginationBar';
import { ConnectedSurahPrimeReader } from './ConnectedSurahPrimeReader';
import { HorizontalScrollRibbon } from './HorizontalScrollRibbon';

export type VersesViewMode = 'list' | 'table' | 'connected';

interface PrimeVersesSectionProps {
  index: QuranicPositionIndex;
  scope: PrimeScope;
  surahNumber: number;
  onScopeChange: (scope: PrimeScope) => void;
  onSurahChange: (surahNumber: number) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
  coordinateMode?: PrimeCoordinateMode;
  onCoordinateModeChange?: (mode: PrimeCoordinateMode) => void;
  viewMode?: VersesViewMode;
  onViewModeChange?: (mode: VersesViewMode) => void;
  filterText?: string;
  onFilterTextChange?: (text: string) => void;
  hideInlineFilters?: boolean;
}

const PAGE_SIZE = 20;

export const PrimeVersesSection: React.FC<PrimeVersesSectionProps> = ({
  index,
  scope,
  surahNumber,
  onScopeChange,
  onSurahChange,
  onOpenInReader,
  coordinateMode: controlledCoordinateMode,
  onCoordinateModeChange,
  viewMode: controlledViewMode,
  onViewModeChange,
  filterText: controlledFilterText,
  onFilterTextChange,
  hideInlineFilters = false,
}) => {
  const { isLight } = useTheme();
  const [internalCoordinateMode, setInternalCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [internalViewMode, setInternalViewMode] = useState<VersesViewMode>('list');
  const [internalFilterText, setInternalFilterText] = useState('');
  const [page, setPage] = useState(1);

  const coordinateMode = controlledCoordinateMode ?? internalCoordinateMode;
  const setCoordinateMode = onCoordinateModeChange ?? setInternalCoordinateMode;
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onViewModeChange ?? setInternalViewMode;
  const filterText = controlledFilterText ?? internalFilterText;
  const setFilterText = onFilterTextChange ?? setInternalFilterText;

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
    () => extractPrimeVerses(index, scope, coordinateMode, surahNumber),
    [index, scope, coordinateMode, surahNumber]
  );

  const connectedSurahVerses = useMemo(() => {
    if (viewMode !== 'connected') return [];
    if (scope === 'surah') return rawItems;
    return extractPrimeVerses(index, 'surah', coordinateMode, surahNumber);
  }, [viewMode, scope, rawItems, index, coordinateMode, surahNumber]);

  const filteredItems = useMemo(() => {
    const q = filterText.trim();
    if (!q) return rawItems;
    if (/^\d+$/.test(q)) {
      const n = parseInt(q, 10);
      return rawItems.filter(
        (it) =>
          it.localPosition === n ||
          it.globalPosition === n ||
          it.verse.verseNumberInSurah === n ||
          it.verse.surahNumber === n
      );
    }
    const engine = getSharedSearchEngine();
    return rawItems.filter(
      (it) =>
        engine.isTextMatch(it.verse.textUthmani, filterText, activeTextSearchOptions) ||
        engine.isTextMatch(formatSurahName(it.verse.surahName), filterText, {
          mode: 'orthographic',
          dotlessSearch: false,
        })
    );
  }, [rawItems, filterText, activeTextSearchOptions]);

  useEffect(() => {
    setPage(1);
  }, [scope, coordinateMode, surahNumber, filterText, viewMode, index]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const activeBounds = useMemo(
    () => (scope === 'surah' ? index.getSurahBounds(surahNumber) : null),
    [index, scope, surahNumber]
  );

  const totalDenominator = activeBounds ? activeBounds.totalVerses : index.totalVerses;
  const primePercentage =
    totalDenominator > 0 ? ((rawItems.length / totalDenominator) * 100).toFixed(2) : '0.00';

  const longestMatchedVerse = useMemo(() => {
    if (rawItems.length === 0) return null;
    let maxItem = rawItems[0];
    for (const item of rawItems) {
      if (item.verse.wordCount > maxItem.verse.wordCount) {
        maxItem = item;
      }
    }
    return maxItem;
  }, [rawItems]);

  const maxWordCountInList = longestMatchedVerse?.verse.wordCount ?? 1;

  const isWarsh = index.mushafType === 'madani';
  const quranFontClass = isWarsh ? 'font-quran-warsh' : 'font-quran-hafs';

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* 1. 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="الآيات التي يقع رقم موضعها ضمن الأعداد الأولية في النطاق المحدد"
        >
          <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
            الآيات الأولية المرصودة
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
            {rawItems.length.toLocaleString()} آية
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {totalDenominator > 0 ? `${primePercentage}% من أصل ${totalDenominator.toLocaleString()}` : 'المقام = 0'}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="النطاق ونظام الترقيم النشط"
        >
          <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>النطاق ونظام الموضع</span>
          </div>
          <div className="text-base font-bold font-heading text-[#1A5C5C] dark:text-[#79A9A0] truncate">
            {scope === 'surah' && activeBounds ? formatSurahName(activeBounds.surahName) : 'القرآن كاملاً'}
          </div>
          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {coordinateMode === 'local' ? 'الموضع المحلي (داخل السورة)' : 'الموضع العام (في المصحف)'}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="عدد الآيات المطابقة للتصفية النصية أو الرقمية"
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
          title="أكثر آية أولية في هذا النطاق من حيث عدد الكلمات"
        >
          <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-[#C5A16A] shrink-0" />
            <span>أطول آية أولية بالنطاق</span>
          </div>
          <div className="text-base font-bold text-[#F4F0E7] flex items-center gap-1.5 min-w-0">
            <span className="font-heading font-black text-base text-[#F4F0E7] truncate">
              {longestMatchedVerse
                ? `${formatSurahName(longestMatchedVerse.verse.surahName)} : ${longestMatchedVerse.verse.verseNumberInSurah}`
                : '—'}
            </span>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#C5A16A] font-bold mt-0.5">
            {longestMatchedVerse
              ? `${longestMatchedVerse.verse.wordCount.toLocaleString()} كلمة · ${longestMatchedVerse.verse.charCount.toLocaleString()} حرفاً`
              : 'لا توجد آيات'}
          </div>
        </div>
      </div>

      {/* 2. Integrated Horizontal Toolbar */}
      {!hideInlineFilters && (
        <div
          data-testid="prime-settings-verses"
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Scope & Surah */}
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <button
                  type="button"
                  onClick={() => onScopeChange('surah')}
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
                  onClick={() => onScopeChange('quran')}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    scope === 'quran'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  القرآن كاملاً
                </button>
              </div>

              {(scope === 'surah' || viewMode === 'connected') && (
                <select
                  value={surahNumber}
                  onChange={(e) => onSurahChange(parseInt(e.target.value, 10))}
                  aria-label="اختيار السورة"
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                >
                  {index.surahBounds.map((b) => (
                    <option key={b.surahNumber} value={b.surahNumber}>
                      {b.surahNumber}. {formatSurahName(b.surahName)} ({b.totalVerses} آية)
                    </option>
                  ))}
                </select>
              )}

              {/* Coordinate Mode */}
              <div
                className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                title="الموضع المحلي: رقم الآية داخل السورة | الموضع العام: تسلسل الآية من بداية المصحف"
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

            {/* Search & View Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#53605E] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="بحث برقم الآية أو نصها..."
                  title="أدخل رقم الآية أو جزءاً من نصها أو اسم السورة"
                  className="w-full pr-8 pl-7 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                />
                {filterText && (
                  <button
                    type="button"
                    onClick={() => setFilterText('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-[#53605E] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                    title="مسح التصفية"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>البطاقات</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    viewMode === 'table'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5" />
                  <span>الجدول</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('connected')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    viewMode === 'connected'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                  title="عرض آيات السورة كاملة مع تظليل الآيات الأولية"
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>عرض السورة متصلة</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Quick Access Ribbon (Prime Verse Numbers inside active surah / Quick Surah chips in Quran scope) */}
      {viewMode !== 'connected' && rawItems.length > 0 && (
        <HorizontalScrollRibbon
          label={scope === 'surah' ? 'انتقال سريع للآية:' : 'أوليات النطاق:'}
          dataTestId="prime-verses-quick-ribbon"
          itemSignature={`${scope}-${surahNumber}-${coordinateMode}-${rawItems.length}-${filterText ? 1 : 0}`}
          leadingSlot={
            filterText ? (
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="px-2 py-1 rounded-[5px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer bg-[#8C6B37]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/40"
              >
                عرض الكل
              </button>
            ) : undefined
          }
        >
          {rawItems.slice(0, 28).map((item) => {
            const stop = getHeatmapColorByRatio(
              item.verse.wordCount / Math.max(1, maxWordCountInList),
              isLight
            );
            const posValue =
              coordinateMode === 'local' ? item.localPosition : item.globalPosition;
            const isSelected = filterText.trim() === String(posValue);
            return (
              <button
                key={`${item.globalPosition}-${item.coordinateMode}-q`}
                type="button"
                onClick={() => setFilterText(isSelected ? '' : String(posValue))}
                title={`${formatSurahName(item.verse.surahName)} · آية ${item.verse.verseNumberInSurah} (${item.verse.wordCount} كلمة)`}
                style={{ borderBottomColor: stop.bg, borderBottomWidth: '3px' }}
                className={`px-2 py-1 rounded-[5px] text-xs font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  isSelected
                    ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C] font-bold'
                    : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]'
                }`}
              >
                {scope === 'surah'
                  ? `#${posValue}`
                  : `${item.verse.surahNumber}:${item.verse.verseNumberInSurah}`}
              </button>
            );
          })}
        </HorizontalScrollRibbon>
      )}

      {/* 4. Main View */}
      {viewMode === 'connected' ? (
        <ConnectedSurahPrimeReader
          mode="verses"
          index={index}
          surahNumber={surahNumber}
          coordinateMode={coordinateMode}
          primeVerses={connectedSurahVerses}
          activeFilterQuery={filterText}
          onSurahChange={onSurahChange}
          onOpenInReader={onOpenInReader}
        />
      ) : pagedItems.length === 0 ? (
        <div className="p-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
          لا توجد آيات بمواضع أولية مطابقة في هذا النطاق.
        </div>
      ) : viewMode === 'table' ? (
        <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden shadow-xs">
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC]">
                  <th className="py-2.5 px-3 font-bold">السورة والآية</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">الموضع المحلي</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">الموضع العام</th>
                  <th className="py-2.5 px-3 font-bold">نص الآية</th>
                  <th className="py-2.5 px-3 font-bold">الكلمات / الحروف</th>
                  <th className="py-2.5 px-3 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                {pagedItems.map((item) => (
                  <tr
                    key={`${item.globalPosition}-${item.coordinateMode}`}
                    className="hover:bg-[#F5F2E9]/70 dark:hover:bg-[#121C1B]/60 transition-colors"
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(item.verse.surahName)}
                      </span>
                      <span className="text-[#B8935F] mx-1">·</span>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        {item.verse.verseNumberInSurah}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      #{item.localPosition.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      #{item.globalPosition.toLocaleString()}
                    </td>
                    <td className={`py-2.5 px-3 ${quranFontClass} text-base leading-relaxed text-[#0F1419] dark:text-[#F4F0E7] max-w-xl`}>
                      {item.verse.textUthmani}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] whitespace-nowrap">
                      {item.verse.wordCount} كلمة · {item.verse.charCount} حرف
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInReader(item.verse.surahNumber, item.verse.verseNumberInSurah)
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 font-bold cursor-pointer whitespace-nowrap"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>المصحف</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 sm:px-6 bg-[#FAF8F2] dark:bg-[#121C1B]">
            <PaginationBar
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredItems.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        </section>
      ) : (
        <div className="space-y-2.5">
          {pagedItems.map((item) => (
            <article
              key={`${item.globalPosition}-${item.coordinateMode}`}
              className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden flex flex-col md:flex-row items-stretch shadow-xs"
            >
              {/* Compact RTL Metadata & Action Rail */}
              <div className="md:w-[216px] lg:w-[228px] shrink-0 bg-[#F1ECE0]/70 dark:bg-[#142825]/80 border-b md:border-b-0 md:border-e border-[#DED8C9]/80 dark:border-[#33433F]/80 px-3 py-2.5 flex flex-col justify-between gap-2 text-xs">
                <div className="space-y-1 min-w-0">
                  <h3 className="font-bold font-heading text-sm leading-snug text-[#0F1419] dark:text-[#F4F0E7] truncate">
                    {formatSurahName(item.verse.surahName)} · آية {item.verse.verseNumberInSurah}
                  </h3>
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
                    {item.verse.wordCount.toLocaleString()} كلمة · {item.verse.charCount.toLocaleString()} حرفاً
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

              {/* Main Verse Reading Canvas */}
              <div className="flex-1 min-w-0 px-4 sm:px-5 py-3 bg-[#FAF8F2] dark:bg-[#121C1B] flex items-center">
                <p
                  className={`${quranFontClass} text-xl leading-[2.25] text-[#0F1419] dark:text-[#F4F0E7] text-right w-full`}
                  dir="rtl"
                >
                  {item.verse.textUthmani}{' '}
                  <span className="inline-block align-middle mx-1">
                    <VerseNumberMedallion number={item.verse.verseNumberInSurah} />
                  </span>
                </p>
              </div>
            </article>
          ))}

          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredItems.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
};
