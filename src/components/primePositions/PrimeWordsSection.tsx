import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeWords,
  PrimeCoordinateMode,
  PrimeScope,
  PrimeWordItem,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { ResearchCard } from '../ui/ResearchCard';
import { SectionHeader } from '../ui/SectionHeader';
import { SegmentedControl } from '../ui/SegmentedControl';
import { StatChip } from '../ui/StatChip';
import { PaginationBar } from './PaginationBar';

interface PrimeWordsSectionProps {
  index: QuranicPositionIndex;
  scope: PrimeScope;
  surahNumber: number;
  onScopeChange: (scope: PrimeScope) => void;
  onSurahChange: (surahNumber: number) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
}

type WordsViewMode = 'list' | 'by-surah' | 'by-word';

const PAGE_SIZE = 24;

export const PrimeWordsSection: React.FC<PrimeWordsSectionProps> = ({
  index,
  scope,
  surahNumber,
  onScopeChange,
  onSurahChange,
  onOpenInReader,
}) => {
  const [coordinateMode, setCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [viewMode, setViewMode] = useState<WordsViewMode>('list');
  const [filterText, setFilterText] = useState('');
  const [surahFilter, setSurahFilter] = useState<number>(0); // 0 = all surahs in quran scope
  const [page, setPage] = useState(1);

  const rawItems = useMemo(
    () => extractPrimeWords(index, scope, coordinateMode, surahNumber),
    [index, scope, coordinateMode, surahNumber]
  );

  const filteredItems = useMemo(() => {
    const q = filterText.trim();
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
      return (
        it.word.token.includes(q) ||
        it.word.normalizedText.includes(q) ||
        it.word.canonicalText.includes(q) ||
        formatSurahName(it.verse.surahName).includes(q)
      );
    });
  }, [rawItems, filterText, scope, surahFilter]);

  // Grouping: By Surah
  const groupedBySurah = useMemo(() => {
    if (viewMode !== 'by-surah') return [];
    const map = new Map<number, { surahNumber: number; surahName: string; items: PrimeWordItem[] }>();
    for (const it of filteredItems) {
      let entry = map.get(it.word.surahNumber);
      if (!entry) {
        entry = {
          surahNumber: it.word.surahNumber,
          surahName: it.verse.surahName,
          items: [],
        };
        map.set(it.word.surahNumber, entry);
      }
      entry.items.push(it);
    }
    return Array.from(map.values()).sort((a, b) => a.surahNumber - b.surahNumber);
  }, [filteredItems, viewMode]);

  // Grouping: By Word (using canonical/normalized key from IndexedWord directly)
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
      if (entry.items.length < 8) {
        entry.items.push(it);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [filteredItems, viewMode]);

  useEffect(() => {
    setPage(1);
  }, [scope, coordinateMode, surahNumber, filterText, surahFilter, viewMode, index]);

  const activeListLength =
    viewMode === 'list'
      ? filteredItems.length
      : viewMode === 'by-surah'
        ? groupedBySurah.length
        : groupedByWord.length;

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

  const pagedByWord = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return groupedByWord.slice(start, start + PAGE_SIZE);
  }, [groupedByWord, safePage]);

  const activeBounds = useMemo(
    () => (scope === 'surah' ? index.getSurahBounds(surahNumber) : null),
    [index, scope, surahNumber]
  );
  const totalDenominator = activeBounds ? activeBounds.totalWords : index.totalWords;
  const primePercentage = totalDenominator > 0 ? ((rawItems.length / totalDenominator) * 100).toFixed(2) : '0.00';

  return (
    <div className="space-y-4">
      <ResearchCard padding="md">
        <SectionHeader
          title="الكلمات ذات المواضع الأولية"
          subtitle="استخراج الكلمات (وفق وحدة العدّ المعتمدة في فهرس المواضع) التي تقع أرقام مواضعها ضمن الأعداد الأولية، داخل سورة محددة أو في كامل المصحف"
          badge={`${rawItems.length.toLocaleString()} كلمة أولية`}
        />

        {/* Scope & Coordinate Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
          <div className="p-3 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
            <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">مستوى البحث:</div>
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl<PrimeScope>
                size="sm"
                value={scope}
                onChange={(val) => {
                  onScopeChange(val);
                  setSurahFilter(0);
                }}
                options={[
                  { value: 'surah', label: 'بحث داخل سورة' },
                  { value: 'quran', label: 'بحث في القرآن كاملاً' },
                ]}
              />

              {scope === 'surah' && (
                <select
                  value={surahNumber}
                  onChange={(e) => onSurahChange(parseInt(e.target.value, 10))}
                  aria-label="اختيار السورة"
                  className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                >
                  {index.surahBounds.map((b) => (
                    <option key={b.surahNumber} value={b.surahNumber}>
                      {b.surahNumber}. {formatSurahName(b.surahName)} ({b.totalWords.toLocaleString()} كلمة)
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="p-3 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
            <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">الموضع المفحوص:</div>
            <SegmentedControl<PrimeCoordinateMode>
              size="sm"
              value={coordinateMode}
              onChange={setCoordinateMode}
              options={[
                { value: 'local', label: 'الموضع المحلي (داخل السورة)' },
                { value: 'global', label: 'الموضع العام (في المصحف)' },
              ]}
            />
          </div>
        </div>

        {/* View Mode, Filters & Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatChip label="الكلمات الأولية" value={rawItems.length.toLocaleString()} variant="teal" />
            <StatChip label="إجمالي النطاق" value={totalDenominator.toLocaleString()} unit="كلمة" variant="neutral" />
            <StatChip label="النسبة" value={`${primePercentage}%`} variant="gold" />
          </div>

          <SegmentedControl<WordsViewMode>
            size="sm"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'list', label: 'عرض تسلسلي' },
              { value: 'by-surah', label: 'تجميع حسب السورة' },
              { value: 'by-word', label: 'تجميع حسب الكلمة' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="تصفية بنص الكلمة أو رقم الموضع أو اسم السورة..."
              className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
            />
          </div>

          {scope === 'quran' && (
            <select
              value={surahFilter}
              onChange={(e) => setSurahFilter(parseInt(e.target.value, 10))}
              aria-label="تصفية حسب السورة"
              className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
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
      </ResearchCard>

      {/* View 1: Sequential Detailed List */}
      {viewMode === 'list' && (
        pagedList.length === 0 ? (
          <ResearchCard padding="lg" className="text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
            لا توجد كلمات مطابقة لخيارات البحث والتصفية.
          </ResearchCard>
        ) : (
          <div className="space-y-3">
            {pagedList.map((item) => (
              <ResearchCard key={`${item.word.globalIndex}-${item.coordinateMode}`} padding="md">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-2.5 mb-2.5 border-b border-[#DED8C9]/60 dark:border-[#33433F]/60">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-quran text-2xl font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {item.word.token}
                      </span>
                      <span className="text-[#B8935F]">·</span>
                      <span className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(item.verse.surahName)} ({item.verse.surahNumber}:{item.verse.verseNumberInSurah})
                      </span>
                      <span className="text-[#B8935F]">·</span>
                      <span className="font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                        الموضع المحلي: #{item.localPosition.toLocaleString()}
                      </span>
                      <span className="text-[#B8935F]">·</span>
                      <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        الموضع العام: #{item.globalPosition.toLocaleString()}
                      </span>
                      <span className="text-[#B8935F]">·</span>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        {item.word.charCount} أحرف (كلمة {item.word.indexInVerse} من {item.word.totalWordsInVerse} بالآية)
                      </span>
                    </div>
                    <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                      سبب الظهور: <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{item.reasonText}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenInReader(item.verse.surahNumber, item.verse.verseNumberInSurah)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 text-xs font-bold cursor-pointer transition-colors shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>فتح الآية في المصحف</span>
                  </button>
                </div>

                {/* Verse Context with Target Word Highlighted */}
                <div
                  className="p-3 rounded-[6px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9]/70 dark:border-[#33433F]/70 font-quran text-lg leading-[2.3] text-[#0F1419] dark:text-[#F4F0E7]"
                  dir="rtl"
                >
                  {item.verse.words.map((w, idx) => (
                    <span
                      key={w.globalIndex}
                      className={
                        w.globalIndex === item.word.globalIndex
                          ? 'inline-block px-1.5 mx-0.5 rounded-[4px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                          : ''
                      }
                    >
                      {idx > 0 ? ' ' : ''}
                      {w.token}
                    </span>
                  ))}
                  <span className="font-mono text-xs text-[#8C6B37] dark:text-[#C5A16A] mr-2 select-none">
                    ۝{item.verse.verseNumberInSurah}
                  </span>
                </div>
              </ResearchCard>
            ))}

            <PaginationBar
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredItems.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        )
      )}

      {/* View 2: Grouped By Surah */}
      {viewMode === 'by-surah' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pagedBySurah.map((group) => (
              <ResearchCard key={group.surahNumber} padding="md" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-[#7B8885] dark:text-[#8B9B96]">سورة #{group.surahNumber}</div>
                    <h4 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                      {formatSurahName(group.surahName)}
                    </h4>
                  </div>
                  <div className="text-left">
                    <span className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      {group.items.length.toLocaleString()} كلمة أولية
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs">
                  {group.items.slice(0, 10).map((it) => (
                    <button
                      key={it.word.globalIndex}
                      type="button"
                      onClick={() => onOpenInReader(it.verse.surahNumber, it.verse.verseNumberInSurah)}
                      title={`الآية ${it.verse.verseNumberInSurah} · محلي #${it.localPosition} · عام #${it.globalPosition}`}
                      className="px-2 py-1 rounded-[4px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C] cursor-pointer"
                    >
                      <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] ml-1">{it.word.token}</span>
                      <span className="font-mono text-[10px] text-[#8C6B37] dark:text-[#C5A16A]">
                        #{it.matchedPosition}
                      </span>
                    </button>
                  ))}
                  {group.items.length > 10 && (
                    <span className="px-2 py-1 text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                      +{group.items.length - 10} أخرى
                    </span>
                  )}
                </div>

                <div className="pt-2 border-t border-[#DED8C9]/50 dark:border-[#33433F]/50 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onScopeChange('surah');
                      onSurahChange(group.surahNumber);
                      setViewMode('list');
                    }}
                    className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold hover:underline cursor-pointer"
                  >
                    استعراض كلمات السورة تفصيلياً
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInReader(group.surahNumber, 1)}
                    className="text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                  >
                    فتح السورة في المصحف
                  </button>
                </div>
              </ResearchCard>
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
      )}

      {/* View 3: Grouped By Word */}
      {viewMode === 'by-word' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pagedByWord.map((group) => (
              <ResearchCard key={group.key} padding="md" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-quran text-2xl font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      {group.sampleToken}
                    </span>
                    <span className="text-xs text-[#7B8885] dark:text-[#8B9B96]">({group.key})</span>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-bold px-2 py-0.5 rounded-[4px] bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30">
                    {group.count.toLocaleString()} موضع أولي
                  </span>
                </div>

                <div className="space-y-1 text-xs">
                  {group.items.slice(0, 5).map((it) => (
                    <div
                      key={it.word.globalIndex}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded-[4px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9]/60 dark:border-[#33433F]/60"
                    >
                      <span className="text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(it.verse.surahName)} ({it.verse.verseNumberInSurah})
                      </span>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="text-[#8C6B37] dark:text-[#C5A16A]">محلي #{it.localPosition}</span>
                        <span className="text-[#1A5C5C] dark:text-[#79A9A0]">عام #{it.globalPosition}</span>
                        <button
                          type="button"
                          onClick={() => onOpenInReader(it.verse.surahNumber, it.verse.verseNumberInSurah)}
                          className="text-[#1A5C5C] dark:text-[#79A9A0] font-sans-arabic font-bold hover:underline cursor-pointer"
                        >
                          المصحف
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </ResearchCard>
            ))}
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
