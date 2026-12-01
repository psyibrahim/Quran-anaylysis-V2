import React, { useMemo, useState } from 'react';
import { ArrowUpDown, BookOpen, Search } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import { extractPrimeSurahs } from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';

export type SurahSortKey = 'number' | 'verses' | 'words' | 'chars';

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
  hideInlineFilters = false,
}) => {
  const [internalSortBy, setInternalSortBy] = useState<SurahSortKey>('number');
  const [internalSortDir, setInternalSortDir] = useState<'asc' | 'desc'>('asc');
  const [internalRevFilter, setInternalRevFilter] = useState<'all' | 'meccan' | 'medinan'>('all');
  const [internalSearchText, setInternalSearchText] = useState('');

  const sortBy = controlledSortBy ?? internalSortBy;
  const sortDir = controlledSortDir ?? internalSortDir;
  const revelationFilter = controlledRevFilter ?? internalRevFilter;
  const searchText = controlledSearchText ?? internalSearchText;

  const setSortBy = onSortByChange ?? setInternalSortBy;
  const setSortDir = onSortDirChange ?? setInternalSortDir;
  const setRevelationFilter = onRevelationFilterChange ?? setInternalRevFilter;
  const setSearchText = onSearchTextChange ?? setInternalSearchText;

  const primeSurahs = useMemo(() => extractPrimeSurahs(index), [index]);

  const filteredAndSorted = useMemo(() => {
    const q = searchText.trim();
    const filtered = primeSurahs.filter((item) => {
      if (revelationFilter === 'meccan' && !item.bounds.isMeccan) return false;
      if (revelationFilter === 'medinan' && item.bounds.isMeccan) return false;
      if (q) {
        const cleanName = formatSurahName(item.bounds.surahName);
        if (
          !cleanName.includes(q) &&
          !item.bounds.surahName.includes(q) &&
          String(item.surahNumber) !== q
        ) {
          return false;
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
  }, [primeSurahs, revelationFilter, searchText, sortBy, sortDir]);

  const totalStats = useMemo(() => {
    let verses = 0;
    let words = 0;
    let chars = 0;
    for (const s of primeSurahs) {
      verses += s.bounds.totalVerses;
      words += s.bounds.totalWords;
      chars += s.bounds.totalChars;
    }
    return { verses, words, chars };
  }, [primeSurahs]);

  const handleSortClick = (key: SurahSortKey) => {
    if (sortBy === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(key);
      setSortDir(key === 'number' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        <div className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-lg font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
              السور ذات الأرقام الأولية في المصحف
            </h2>
            <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
              السور التي يقع رقم ترتيبها في المصحف (1–114) ضمن الأعداد الأولية (من البقرة #2 حتى الفلق #113)
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums px-2.5 py-1 rounded-[4px] border border-[#C5A16A]/50 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] font-bold shrink-0">
            {primeSurahs.length} / 114 سورة ({((primeSurahs.length / 114) * 100).toFixed(1)}% من سور المصحف)
          </span>
        </div>

        {/* Summary Metrics Strip */}
        <div className={`px-4 py-3 sm:px-6 ${hideInlineFilters ? '' : 'border-b border-[#DED8C9] dark:border-[#33433F]'} grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs`}>
          <div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">المعروض حالياً (من الأولية)</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
              {filteredAndSorted.length} / {primeSurahs.length} سورة
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">مجموع آيات السور الأولية الـ {primeSurahs.length}</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
              {totalStats.verses.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">مجموع كلمات السور الأولية الـ {primeSurahs.length}</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
              {totalStats.words.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">مجموع حروف السور الأولية الـ {primeSurahs.length}</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
              {totalStats.chars.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Filter & Sort Controls Band (hidden when hosted in sidebar workspace) */}
        {!hideInlineFilters && (
          <div className="px-4 py-3 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
                <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="تصفية باسم السورة أو رقمها..."
                  className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                />
              </div>

              <div className="inline-flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 text-xs">
                {([
                  { id: 'all', label: 'الكل' },
                  { id: 'meccan', label: 'مكية' },
                  { id: 'medinan', label: 'مدنية' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRevelationFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-[4px] font-sans-arabic cursor-pointer transition-colors ${
                      revelationFilter === opt.id
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] font-bold'
                        : 'text-[#162E2D] dark:text-[#B7C1BC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] font-bold ml-1">ترتيب:</span>
              {([
                { key: 'number', label: 'رقم السورة' },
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
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                  >
                    <span>{btn.label}</span>
                    {active && <ArrowUpDown className="w-3 h-3" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {filteredAndSorted.length === 0 ? (
        <div className="p-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center text-sm text-[#162E2D] dark:text-[#B7C1BC]">
          لا توجد سور أولية مطابقة لمعايير التصفية المحددة.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {filteredAndSorted.map((item) => (
            <article
              key={item.surahNumber}
              className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-sans-arabic flex items-center gap-1.5 text-[#4D6260] dark:text-[#8B9B96]">
                      <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        سورة #{item.surahNumber}
                      </span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>{item.bounds.isMeccan ? 'مكية' : 'مدنية'}</span>
                    </div>
                    <h3 className="text-lg font-bold font-heading text-[#122B2A] dark:text-[#F4F0E7] mt-0.5">
                      {formatSurahName(item.bounds.surahName)}
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-[4px] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/45 shrink-0">
                    أولي #{item.surahNumber}
                  </span>
                </div>

                {/* Hairline Metrics Strip (No nested bordered well) */}
                <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-[#DED8C9]/70 dark:border-[#33433F]/70 text-center">
                  <div>
                    <div className="text-[10px] text-[#4D6260] dark:text-[#8B9B96]">الآيات</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
                      {item.bounds.totalVerses.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#4D6260] dark:text-[#8B9B96]">الكلمات</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      {item.bounds.totalWords.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#4D6260] dark:text-[#8B9B96]">الحروف</div>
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 font-bold cursor-pointer transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>فتح في المصحف</span>
                </button>

                {onInspectSurah && (
                  <button
                    type="button"
                    onClick={() => onInspectSurah(item.surahNumber)}
                    className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-[#162E2D] dark:text-[#B7C1BC] hover:border-[#1A5C5C] cursor-pointer transition-colors"
                  >
                    فحص آياتها الأولية
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
