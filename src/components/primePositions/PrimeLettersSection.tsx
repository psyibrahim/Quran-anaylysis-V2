import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  LayoutGrid,
  LayoutList,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { getHeatmapColorByRatio } from '../../design/heatmapPalette';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeLetters,
  PrimeCoordinateMode,
  PrimeScope,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { getSharedSearchEngine, SearchOptions } from '../../search';
import { useUnifiedSearchState } from '../../hooks/useUnifiedSearchState';
import { PaginationBar } from './PaginationBar';
import { HorizontalScrollRibbon } from './HorizontalScrollRibbon';

export type LettersViewMode = 'table' | 'cards';

interface PrimeLettersSectionProps {
  index: QuranicPositionIndex;
  scope: PrimeScope;
  surahNumber: number;
  onScopeChange: (scope: PrimeScope) => void;
  onSurahChange: (surahNumber: number) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
  coordinateMode?: PrimeCoordinateMode;
  onCoordinateModeChange?: (mode: PrimeCoordinateMode) => void;
  selectedCanonical?: string;
  onSelectedCanonicalChange?: (canonical: string) => void;
  filterText?: string;
  onFilterTextChange?: (text: string) => void;
  hideInlineFilters?: boolean;
}

const PAGE_SIZE = 30;

export const PrimeLettersSection: React.FC<PrimeLettersSectionProps> = ({
  index,
  scope,
  surahNumber,
  onScopeChange,
  onSurahChange,
  onOpenInReader,
  coordinateMode: controlledCoordinateMode,
  onCoordinateModeChange,
  selectedCanonical: controlledSelectedCanonical,
  onSelectedCanonicalChange,
  filterText: controlledFilterText,
  onFilterTextChange,
  hideInlineFilters = false,
}) => {
  const { isLight } = useTheme();
  const [internalCoordinateMode, setInternalCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [internalSelectedCanonical, setInternalSelectedCanonical] = useState<string>('all');
  const [internalFilterText, setInternalFilterText] = useState('');
  const [viewMode, setViewMode] = useState<LettersViewMode>('table');
  const [page, setPage] = useState(1);

  const coordinateMode = controlledCoordinateMode ?? internalCoordinateMode;
  const setCoordinateMode = onCoordinateModeChange ?? setInternalCoordinateMode;
  const selectedCanonical = controlledSelectedCanonical ?? internalSelectedCanonical;
  const setSelectedCanonical = onSelectedCanonicalChange ?? setInternalSelectedCanonical;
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
    () => extractPrimeLetters(index, scope, coordinateMode, surahNumber),
    [index, scope, coordinateMode, surahNumber]
  );

  const availableLetters = useMemo(() => {
    const counts = new Map<string, { canonical: string; name: string; count: number }>();
    for (const it of rawItems) {
      const c = it.letter.canonical;
      const existing = counts.get(c);
      if (existing) {
        existing.count++;
      } else {
        counts.set(c, { canonical: c, name: it.letter.letterName, count: 1 });
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [rawItems]);

  const maxLetterCount = availableLetters[0]?.count ?? 1;
  const topLetter = availableLetters[0] ?? null;

  const filteredItems = useMemo(() => {
    const q = filterText.trim();
    const engine = q && !/^\d+$/.test(q) ? getSharedSearchEngine() : null;
    return rawItems.filter((it) => {
      if (selectedCanonical !== 'all' && it.letter.canonical !== selectedCanonical) {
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
        engine.isTextMatch(it.letter.grapheme, filterText, { mode: 'orthographic', dotlessSearch: false }) ||
        engine.isTextMatch(it.letter.canonical, filterText, { mode: 'orthographic', dotlessSearch: false }) ||
        engine.isTextMatch(it.letter.letterName, filterText, { mode: 'orthographic', dotlessSearch: false }) ||
        engine.isTextMatch(it.word.token, filterText, activeTextSearchOptions) ||
        engine.isTextMatch(formatSurahName(it.verse.surahName), filterText, {
          mode: 'orthographic',
          dotlessSearch: false,
        })
      );
    });
  }, [rawItems, selectedCanonical, filterText, activeTextSearchOptions]);

  useEffect(() => {
    setPage(1);
  }, [scope, coordinateMode, surahNumber, selectedCanonical, filterText, index]);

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
  const totalDenominator = activeBounds ? activeBounds.totalChars : index.totalChars;
  const primePercentage =
    totalDenominator > 0 ? ((rawItems.length / totalDenominator) * 100).toFixed(2) : '0.00';

  const isWarsh = index.mushafType === 'madani';
  const quranFontClass = isWarsh ? 'font-quran-warsh' : 'font-quran-hafs';

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* 1. 4-Card KPI Summary Strip (LettersLab Reference Style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="الوحدات الحرفية الواقعة في مواضع أولية وفق معيار الإحصاء النشط"
        >
          <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
            الحروف بمواضع أولية
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
            {rawItems.length.toLocaleString()} وحدة حرفية
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {totalDenominator > 0
              ? `${primePercentage}% من أصل ${totalDenominator.toLocaleString()}`
              : 'المقام = 0'}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="عدد الحروف المعيارية المميزة التي ظهرت في المواضع الأولية داخل النطاق"
        >
          <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>الحروف المميزة الحاضرة</span>
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
            {availableLetters.length} حرفاً
          </div>
          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 truncate">
            {scope === 'surah' && activeBounds
              ? `${formatSurahName(activeBounds.surahName)} · ${coordinateMode === 'local' ? 'محلي' : 'عام'}`
              : `القرآن كاملاً · ${coordinateMode === 'local' ? 'محلي' : 'عام'}`}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="النتائج المطابقة لتصفية الحرف أو البحث"
        >
          <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1">
            المعروض بالتصفية
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
            {filteredItems.length.toLocaleString()} / {rawItems.length.toLocaleString()}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {selectedCanonical === 'all' ? 'جميع الحروف' : `حرف: ${selectedCanonical}`}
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
          title="أكثر حرف معياري ظهوراً في المواضع الأولية داخل هذا النطاق"
        >
          <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-[#C5A16A] shrink-0" />
            <span>أكثر الحروف تكراراً بالأوليات</span>
          </div>
          <div className="text-base font-bold text-[#F4F0E7] flex items-center gap-1.5">
            <span className="font-heading font-black text-xl text-[#F4F0E7]">
              {topLetter ? `${topLetter.name} (${topLetter.canonical})` : '—'}
            </span>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#C5A16A] font-bold mt-0.5">
            {topLetter ? `${topLetter.count.toLocaleString()} ظهور أولي` : '—'}
          </div>
        </div>
      </div>

      {/* 2. Integrated Horizontal Toolbar */}
      {!hideInlineFilters && (
        <div
          data-testid="prime-settings-letters"
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {/* Scope */}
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

              {scope === 'surah' && (
                <select
                  value={surahNumber}
                  onChange={(e) => onSurahChange(parseInt(e.target.value, 10))}
                  aria-label="اختيار السورة"
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                >
                  {index.surahBounds.map((b) => (
                    <option key={b.surahNumber} value={b.surahNumber}>
                      {b.surahNumber}. {formatSurahName(b.surahName)} ({b.totalChars.toLocaleString()} وحدة)
                    </option>
                  ))}
                </select>
              )}

              {/* Coordinate Mode */}
              <div
                className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                title="الموضع المحلي: ترتيب الحرف داخل السورة | الموضع العام: ترتيب الحرف من أول المصحف"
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

            {/* Canonical Filter + Search + View Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedCanonical}
                onChange={(e) => setSelectedCanonical(e.target.value)}
                aria-label="تصفية حسب الحرف المعياري"
                className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
              >
                <option value="all">جميع الحروف ({availableLetters.length})</option>
                {availableLetters.map((l) => (
                  <option key={l.canonical} value={l.canonical}>
                    {l.canonical} — {l.name} ({l.count.toLocaleString()})
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-52 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#53605E] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="بحث بالموضع أو الكلمة..."
                  title="ابحث برقم الموضع أو الحرف أو الكلمة الحاضنة"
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

              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    viewMode === 'cards'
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
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Quick Letter Ribbon (LettersLab Reference Style with 7-Stop Density Underline) */}
      {availableLetters.length > 0 && (
        <HorizontalScrollRibbon
          label="تصفية سريعة:"
          dataTestId="prime-letters-quick-ribbon"
          itemSignature={`${scope}-${surahNumber}-${coordinateMode}-${availableLetters.length}`}
          leadingSlot={
            <button
              type="button"
              onClick={() => setSelectedCanonical('all')}
              className={`px-2.5 py-1 rounded-[5px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                selectedCanonical === 'all'
                  ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C]'
                  : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
              }`}
            >
              الكل
            </button>
          }
        >
          {availableLetters.map((l) => {
            const isSelected = selectedCanonical === l.canonical;
            const stop = getHeatmapColorByRatio(l.count / Math.max(1, maxLetterCount), isLight);
            return (
              <button
                key={l.canonical}
                type="button"
                onClick={() => setSelectedCanonical(isSelected ? 'all' : l.canonical)}
                title={`${l.name} (${l.canonical}): ${l.count.toLocaleString()} مرة في المواضع الأولية`}
                style={{ borderBottomColor: stop.bg, borderBottomWidth: '3px' }}
                className={`px-2.5 py-1 rounded-[5px] text-xs font-heading font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-all flex items-center gap-1 ${
                  isSelected
                    ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C]'
                    : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]'
                }`}
              >
                <span>{l.canonical}</span>
                <span className="text-[10px] font-mono tabular-nums opacity-75">
                  {l.count.toLocaleString()}
                </span>
              </button>
            );
          })}
        </HorizontalScrollRibbon>
      )}

      {/* 4. Data Display (Cards or Table) */}
      {pagedItems.length === 0 ? (
        <div className="p-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
          لا توجد وحدات حرفية أولية مطابقة لمعايير البحث.
        </div>
      ) : viewMode === 'cards' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {pagedItems.map((item) => (
              <article
                key={`${item.globalPosition}-${item.coordinateMode}`}
                className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3.5 flex flex-col justify-between gap-2.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-10 h-10 rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20 border border-[#1A5C5C]/25 flex items-center justify-center ${quranFontClass} text-2xl text-[#1A5C5C] dark:text-[#79A9A0] shrink-0`}
                    >
                      {item.letter.grapheme}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {item.letter.letterName} ({item.letter.canonical})
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        محلي #{item.localPosition.toLocaleString()} · عام #{item.globalPosition.toLocaleString()}
                      </div>
                    </div>
                  </div>
                  {item.letter.isDecomposedUnit && (
                    <span
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded-[4px] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/40 shrink-0"
                      title={item.letter.provenanceNote || 'وحدة مفككة وفق المعيار النشط'}
                    >
                      وحدة {(item.letter.unitIndexInChar ?? 0) + 1}/{item.letter.totalUnitsFromGrapheme || 2}
                    </span>
                  )}
                </div>

                <div className="py-2 border-y border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between gap-2 text-xs">
                  <span className={`${quranFontClass} text-base text-[#0F1419] dark:text-[#F4F0E7]`}>
                    {item.word.token}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                    حرف {item.letter.indexInWord}/{item.word.charCount}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] truncate">
                    {formatSurahName(item.verse.surahName)} · آية {item.verse.verseNumberInSurah}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenInReader(item.verse.surahNumber, item.verse.verseNumberInSurah)
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 font-bold cursor-pointer whitespace-nowrap shrink-0"
                    title={item.reasonText}
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>المصحف</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredItems.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      ) : (
        <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden shadow-xs">
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC]">
                  <th className="py-2.5 px-3 font-bold">الرسم</th>
                  <th className="py-2.5 px-3 font-bold">المعياري</th>
                  <th className="py-2.5 px-3 font-bold">الاسم</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">الموضع المحلي</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">الموضع العام</th>
                  <th className="py-2.5 px-3 font-bold">السورة والآية</th>
                  <th className="py-2.5 px-3 font-bold">الكلمة الحاضنة</th>
                  <th className="py-2.5 px-3 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                {pagedItems.map((item) => (
                  <tr
                    key={`${item.globalPosition}-${item.coordinateMode}`}
                    title={item.letter.provenanceNote ? `${item.reasonText} — ${item.letter.provenanceNote}` : item.reasonText}
                    className="hover:bg-[#F5F2E9]/70 dark:hover:bg-[#121C1B]/60 transition-colors"
                  >
                    <td className={`py-2.5 px-3 ${quranFontClass} text-xl text-[#1A5C5C] dark:text-[#79A9A0]`}>
                      {item.letter.grapheme}
                    </td>
                    <td className={`py-2.5 px-3 ${quranFontClass} text-lg text-[#0F1419] dark:text-[#F4F0E7]`}>
                      {item.letter.canonical}
                    </td>
                    <td className="py-2.5 px-3 text-[#0F1419] dark:text-[#F4F0E7]">
                      <div>{item.letter.letterName}</div>
                      {item.letter.isDecomposedUnit && (
                        <div className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] font-mono">
                          تفكيك 1←{item.letter.totalUnitsFromGrapheme || 2} (وحدة {(item.letter.unitIndexInChar ?? 0) + 1})
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      #{item.localPosition.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      #{item.globalPosition.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(item.verse.surahName)}
                      </span>
                      <span className="text-[#C5A16A] mx-1">·</span>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        آية {item.verse.verseNumberInSurah}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`${quranFontClass} text-base text-[#0F1419] dark:text-[#F4F0E7]`}>
                        {item.word.token}
                      </span>
                      <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        حرف {item.letter.indexInWord} من {item.word.charCount}
                      </div>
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
      )}
    </div>
  );
};
