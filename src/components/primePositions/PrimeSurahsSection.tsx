import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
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
import { extractPrimeSurahs } from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { getSharedSearchEngine } from '../../search';
import { HorizontalScrollRibbon } from './HorizontalScrollRibbon';

export type SurahSortKey = 'number' | 'verses' | 'words' | 'chars';
export type SurahViewMode = 'cards' | 'table';

interface PrimeSurahsSectionProps {
  index: QuranicPositionIndex;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
  onInspectSurah?: (surahNumber: number) => void;
  sortBy?: SurahSortKey;
  onSortByChange?: (key: SurahSortKey) => void;
  sortDir?: 'asc' | 'desc';
  onSortDirChange?: (dir: 'asc' | 'desc') => void;
  revelationFilter?: 'all' | 'meccan' | 'medinan';
  onRevelationFilterChange?: (filter: 'all' | 'meccan' | 'medinan') => void;
  searchText?: string;
  onSearchTextChange?: (text: string) => void;
  quickSurahNumber?: number | null;
  onQuickSurahNumberChange?: (num: number | null) => void;
  hideInlineFilters?: boolean;
}

export const PrimeSurahsSection: React.FC<PrimeSurahsSectionProps> = ({
  index,
  onOpenInReader,
  onInspectSurah,
  sortBy: controlledSortBy,
  onSortByChange,
  sortDir: controlledSortDir,
  onSortDirChange,
  revelationFilter: controlledRevFilter,
  onRevelationFilterChange,
  searchText: controlledSearchText,
  onSearchTextChange,
  quickSurahNumber: controlledQuickSurahNumber,
  onQuickSurahNumberChange,
  hideInlineFilters = false,
}) => {
  const { isLight } = useTheme();
  const [internalSortBy, setInternalSortBy] = useState<SurahSortKey>('number');
  const [internalSortDir, setInternalSortDir] = useState<'asc' | 'desc'>('asc');
  const [internalRevFilter, setInternalRevFilter] = useState<'all' | 'meccan' | 'medinan'>('all');
  const [internalSearchText, setInternalSearchText] = useState('');
  const [viewMode, setViewMode] = useState<SurahViewMode>('cards');
  const [internalQuickSurahNumber, setInternalQuickSurahNumber] = useState<number | null>(null);

  const sortBy = controlledSortBy ?? internalSortBy;
  const sortDir = controlledSortDir ?? internalSortDir;
  const revelationFilter = controlledRevFilter ?? internalRevFilter;
  const searchText = controlledSearchText ?? internalSearchText;
  const quickSurahNumber =
    controlledQuickSurahNumber !== undefined ? controlledQuickSurahNumber : internalQuickSurahNumber;

  const setSortBy = onSortByChange ?? setInternalSortBy;
  const setSortDir = onSortDirChange ?? setInternalSortDir;
  const setRevelationFilter = onRevelationFilterChange ?? setInternalRevFilter;
  const setSearchText = onSearchTextChange ?? setInternalSearchText;
  const setQuickSurahNumber = onQuickSurahNumberChange ?? setInternalQuickSurahNumber;

  const primeSurahs = useMemo(() => extractPrimeSurahs(index), [index]);

  const totalStats = useMemo(() => {
    let verses = 0;
    let words = 0;
    let chars = 0;
    let longest = primeSurahs[0] ?? null;
    for (const s of primeSurahs) {
      verses += s.bounds.totalVerses;
      words += s.bounds.totalWords;
      chars += s.bounds.totalChars;
      if (!longest || s.bounds.totalVerses > longest.bounds.totalVerses) {
        longest = s;
      }
    }
    return { verses, words, chars, longest };
  }, [primeSurahs]);

  const maxVersesInPrimeSurahs = totalStats.longest?.bounds.totalVerses ?? 1;

  const filteredAndSorted = useMemo(() => {
    const q = searchText.trim();
    const engine = q && !/^\d+$/.test(q) ? getSharedSearchEngine() : null;
    const filtered = primeSurahs.filter((item) => {
      if (quickSurahNumber !== null && item.surahNumber !== quickSurahNumber) return false;
      if (revelationFilter === 'meccan' && !item.bounds.isMeccan) return false;
      if (revelationFilter === 'medinan' && item.bounds.isMeccan) return false;
      if (q) {
        if (/^\d+$/.test(q)) {
          if (String(item.surahNumber) !== q) return false;
        } else if (engine) {
          const cleanName = formatSurahName(item.bounds.surahName);
          if (
            !engine.isTextMatch(cleanName, searchText, { mode: 'orthographic', dotlessSearch: false }) &&
            !engine.isTextMatch(item.bounds.surahName, searchText, { mode: 'orthographic', dotlessSearch: false })
          ) {
            return false;
          }
        }
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'verses':
          return (a.bounds.totalVerses - b.bounds.totalVerses) * mult;
        case 'words':
          return (a.bounds.totalWords - b.bounds.totalWords) * mult;
        case 'chars':
          return (a.bounds.totalChars - b.bounds.totalChars) * mult;
        default:
          return (a.surahNumber - b.surahNumber) * mult;
      }
    });
  }, [primeSurahs, quickSurahNumber, revelationFilter, searchText, sortBy, sortDir]);

  const handleSortClick = (key: SurahSortKey) => {
    if (sortBy === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(key);
      setSortDir(key === 'number' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* 1. 4-Card Macro Summary Strip (LettersLab Reference Style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="السور التي يقع رقم ترتيبها في المصحف (1–114) ضمن الأعداد الأولية من البقرة #2 حتى الفلق #113"
        >
          <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
            السور ذات الأرقام الأولية
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
            {primeSurahs.length} / 114 سورة
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {((primeSurahs.length / 114) * 100).toFixed(1)}% من سور المصحف
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="مجموع الآيات داخل السور الأولية الـ 30"
        >
          <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>مجموع الآيات الأولية</span>
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
            {totalStats.verses.toLocaleString()} آية
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {totalStats.words.toLocaleString()} كلمة بالمجموعة
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="مجموع الحروف والمعروض حسب التصفية الحالية"
        >
          <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1">
            مجموع الحروف والمعروض
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
            {totalStats.chars.toLocaleString()} حرفاً
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            المعروض حالياً: {filteredAndSorted.length} / {primeSurahs.length}
          </div>
        </div>

        {/* 4th Highlight Card in Deep Teal + Scholar Gold */}
        <div
          style={{
            backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A',
            borderColor: isLight ? '#B8935F' : '#C5A16A',
            color: '#F4F0E7',
          }}
          className="p-3 rounded-[8px] border shadow-xs"
          title="أطول سورة تحمل رقماً أولياً في المصحف"
        >
          <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-[#C5A16A] shrink-0" />
            <span>أطول سورة أولية</span>
          </div>
          <div className="text-base font-bold text-[#F4F0E7] flex items-center gap-1.5 min-w-0">
            <span className="font-heading font-black text-lg text-[#F4F0E7] truncate">
              {totalStats.longest ? formatSurahName(totalStats.longest.bounds.surahName) : '—'}
            </span>
            {totalStats.longest && (
              <span className="font-mono text-xs font-extrabold text-[#C5A16A] shrink-0">
                #{totalStats.longest.surahNumber}
              </span>
            )}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#F4F0E7]/90 mt-0.5">
            {totalStats.longest
              ? `${totalStats.longest.bounds.totalVerses.toLocaleString()} آية · ${totalStats.longest.bounds.totalWords.toLocaleString()} كلمة`
              : '—'}
          </div>
        </div>
      </div>

      {/* 2. Integrated Horizontal Action & Filter Toolbar */}
      {!hideInlineFilters && (
        <div
          data-testid="prime-settings-surahs"
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
                <Search className="w-3.5 h-3.5 text-[#53605E] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="بحث باسم السورة أو رقمها..."
                  title="ابحث باسم السورة أو رقمها في المصحف"
                  className="w-full pr-8 pl-7 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-[#53605E] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                    title="مسح البحث"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Revelation Filter */}
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                {([
                  { id: 'all', label: 'الكل' },
                  { id: 'meccan', label: 'مكية' },
                  { id: 'medinan', label: 'مدنية' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRevelationFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      revelationFilter === opt.id
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Sort Buttons */}
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                {([
                  { key: 'number', label: 'الرقم' },
                  { key: 'verses', label: 'الآيات' },
                  { key: 'words', label: 'الكلمات' },
                  { key: 'chars', label: 'الحروف' },
                ] as const).map((btn) => {
                  const active = sortBy === btn.key;
                  return (
                    <button
                      key={btn.key}
                      type="button"
                      onClick={() => handleSortClick(btn.key)}
                      title={`ترتيب حسب ${btn.label}`}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                          : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                      }`}
                    >
                      <span>{btn.label}</span>
                      {active && <ArrowUpDown className="w-3 h-3" />}
                    </button>
                  );
                })}
              </div>

              {/* View Mode Switcher: Cards vs Table */}
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    viewMode === 'cards'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                  title="عرض شبكة البطاقات"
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
                  title="عرض جدول المقارنة الشامل"
                >
                  <LayoutList className="w-3.5 h-3.5" />
                  <span>الجدول</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Quick-Access Prime Surah Ribbon (30 Prime Surahs with 7-Stop Density Underline) */}
      <HorizontalScrollRibbon
        label="وصول سريع:"
        dataTestId="prime-surahs-quick-ribbon"
        itemSignature={primeSurahs.length}
        leadingSlot={
          <button
            type="button"
            onClick={() => setQuickSurahNumber(null)}
            className={`px-2.5 py-1 rounded-[5px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
              quickSurahNumber === null
                ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C]'
                : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
            }`}
          >
            الكل ({primeSurahs.length})
          </button>
        }
      >
        {primeSurahs.map((s) => {
          const isSelected = quickSurahNumber === s.surahNumber;
          const stop = getHeatmapColorByRatio(
            s.bounds.totalVerses / Math.max(1, maxVersesInPrimeSurahs),
            isLight
          );
          const cleanName = formatSurahName(s.bounds.surahName);
          return (
            <button
              key={s.surahNumber}
              type="button"
              onClick={() => setQuickSurahNumber(isSelected ? null : s.surahNumber)}
              title={`سورة ${cleanName} (#${s.surahNumber}) · ${s.bounds.totalVerses} آية · ${s.bounds.totalWords.toLocaleString()} كلمة`}
              style={{ borderBottomColor: stop.bg, borderBottomWidth: '3px' }}
              className={`px-2 py-1 rounded-[5px] text-xs font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer border transition-all ${
                isSelected
                  ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C] font-bold'
                  : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]'
              }`}
            >
              {s.surahNumber} {cleanName}
            </button>
          );
        })}
      </HorizontalScrollRibbon>

      {/* 4. Results Grid or Table */}
      {filteredAndSorted.length === 0 ? (
        <div className="p-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
          لا توجد سور أولية مطابقة لمعايير التصفية المحددة.
        </div>
      ) : viewMode === 'table' ? (
        <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden shadow-xs">
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC]">
                  <th className="py-2.5 px-3 font-bold">الرقم الأولي</th>
                  <th className="py-2.5 px-3 font-bold">السورة</th>
                  <th className="py-2.5 px-3 font-bold">النزول</th>
                  <th className="py-2.5 px-3 font-bold">الآيات</th>
                  <th className="py-2.5 px-3 font-bold">الكلمات</th>
                  <th className="py-2.5 px-3 font-bold">الحروف</th>
                  <th className="py-2.5 px-3 font-bold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                {filteredAndSorted.map((item) => {
                  const stop = getHeatmapColorByRatio(
                    item.bounds.totalVerses / Math.max(1, maxVersesInPrimeSurahs),
                    isLight
                  );
                  return (
                    <tr
                      key={item.surahNumber}
                      className="hover:bg-[#F5F2E9]/70 dark:hover:bg-[#121C1B]/60 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono tabular-nums font-bold">
                        <span
                          style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                          className="inline-block px-2 py-0.5 rounded-[4px] border"
                        >
                          #{item.surahNumber}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(item.bounds.surahName)}
                      </td>
                      <td className="py-2.5 px-3 text-[#53605E] dark:text-[#B7C1BC]">
                        {item.bounds.isMeccan ? 'مكية' : 'مدنية'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {item.bounds.totalVerses.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {item.bounds.totalWords.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                        {item.bounds.totalChars.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenInReader(item.surahNumber, 1)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 font-bold cursor-pointer whitespace-nowrap"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>فتح في المصحف</span>
                          </button>
                          {onInspectSurah && (
                            <button
                              type="button"
                              onClick={() => onInspectSurah(item.surahNumber)}
                              className="px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] cursor-pointer whitespace-nowrap"
                            >
                              الآيات الأولية
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {filteredAndSorted.map((item) => {
            const stop = getHeatmapColorByRatio(
              item.bounds.totalVerses / Math.max(1, maxVersesInPrimeSurahs),
              isLight
            );
            return (
              <article
                key={item.surahNumber}
                className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 flex flex-col justify-between gap-3 shadow-xs hover:border-[#1A5C5C]/60 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-sans-arabic flex items-center gap-1.5 text-[#53605E] dark:text-[#B7C1BC]">
                        <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                          سورة #{item.surahNumber}
                        </span>
                        <span className="text-[#B8935F]">·</span>
                        <span>{item.bounds.isMeccan ? 'مكية' : 'مدنية'}</span>
                      </div>
                      <h3 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
                        {formatSurahName(item.bounds.surahName)}
                      </h3>
                    </div>
                    <span
                      style={{
                        backgroundColor: stop.bg,
                        color: stop.text,
                        borderColor: stop.border,
                      }}
                      className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-[4px] border font-bold shrink-0"
                    >
                      أولي #{item.surahNumber}
                    </span>
                  </div>

                  {/* Clean Hairline Metrics Strip */}
                  <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-[#DED8C9]/70 dark:border-[#33433F]/70 text-center">
                    <div>
                      <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC]">الآيات</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                        {item.bounds.totalVerses.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC]">الكلمات</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                        {item.bounds.totalWords.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC]">الحروف</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                        {item.bounds.totalChars.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenInReader(item.surahNumber, 1)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 font-bold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>فتح في المصحف</span>
                  </button>

                  {onInspectSurah && (
                    <button
                      type="button"
                      onClick={() => onInspectSurah(item.surahNumber)}
                      className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] cursor-pointer transition-colors whitespace-nowrap"
                    >
                      فحص آياتها الأولية
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
