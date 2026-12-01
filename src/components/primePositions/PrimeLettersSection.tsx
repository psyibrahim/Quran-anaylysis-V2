import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeLetters,
  PrimeCoordinateMode,
  PrimeScope,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { SegmentedControl } from '../ui/SegmentedControl';
import { PaginationBar } from './PaginationBar';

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
  const [internalCoordinateMode, setInternalCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [internalSelectedCanonical, setInternalSelectedCanonical] = useState<string>('all');
  const [internalFilterText, setInternalFilterText] = useState('');
  const [page, setPage] = useState(1);

  const coordinateMode = controlledCoordinateMode ?? internalCoordinateMode;
  const setCoordinateMode = onCoordinateModeChange ?? setInternalCoordinateMode;
  const selectedCanonical = controlledSelectedCanonical ?? internalSelectedCanonical;
  const setSelectedCanonical = onSelectedCanonicalChange ?? setInternalSelectedCanonical;
  const filterText = controlledFilterText ?? internalFilterText;
  const setFilterText = onFilterTextChange ?? setInternalFilterText;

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

  const filteredItems = useMemo(() => {
    const q = filterText.trim();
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
      return (
        it.letter.grapheme.includes(q) ||
        it.letter.canonical.includes(q) ||
        it.letter.letterName.includes(q) ||
        it.word.token.includes(q) ||
        formatSurahName(it.verse.surahName).includes(q)
      );
    });
  }, [rawItems, selectedCanonical, filterText]);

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
    <div className="space-y-4">
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        <div className={`px-4 py-3.5 sm:px-6 ${hideInlineFilters ? '' : 'border-b border-[#DED8C9] dark:border-[#33433F]'} flex flex-wrap items-center justify-between gap-3`}>
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-lg font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
              الحروف (الوحدات الحرفية) ذات المواضع الأولية
            </h2>
            <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
              استخراج الوحدات الحرفية وفق الفهرس الإحصائي (مع التمييز بين الحرف المرسوم والوحدة المعيارية وبيانات التفكيك)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums text-xs shrink-0">
            <span className="text-[#162E2D] dark:text-[#B7C1BC]">
              المعروض بالتصفية: <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{filteredItems.length.toLocaleString()}</strong> / {rawItems.length.toLocaleString()}
            </span>
            <span className="px-2.5 py-1 rounded-[4px] border border-[#C5A16A]/50 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] font-bold">
              {totalDenominator > 0
                ? `${rawItems.length.toLocaleString()} / ${totalDenominator.toLocaleString()} (${primePercentage}% ${
                    scope === 'surah' ? 'من وحدات السورة الحرفية' : 'من وحدات المصحف الحرفية'
                  })`
                : 'غير متاح (المقام = 0)'}
            </span>
          </div>
        </div>

        {/* Inline Controls & Filters (hidden when hosted in sidebar workspace) */}
        {!hideInlineFilters && (
          <>
            <div className="px-4 py-3.5 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">نطاق البحث:</div>
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl<PrimeScope>
                    size="sm"
                    value={scope}
                    onChange={onScopeChange}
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
                      className="w-full sm:w-auto sm:flex-1 max-w-full px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                    >
                      {index.surahBounds.map((b) => (
                        <option key={b.surahNumber} value={b.surahNumber}>
                          {b.surahNumber}. {formatSurahName(b.surahName)} ({b.totalChars.toLocaleString()} وحدة)
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">الموضع المفحوص:</div>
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

            <div className="px-4 py-3.5 sm:px-6 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
                النتائج المطابقة:{' '}
                <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                  {filteredItems.length.toLocaleString()} وحدة حرفية
                </strong>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
                <select
                  value={selectedCanonical}
                  onChange={(e) => setSelectedCanonical(e.target.value)}
                  aria-label="تصفية حسب الحرف المعياري"
                  className="w-full sm:w-auto max-w-full px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                >
                  <option value="all">جميع الحروف ({availableLetters.length})</option>
                  {availableLetters.map((l) => (
                    <option key={l.canonical} value={l.canonical}>
                      {l.canonical} — {l.name} ({l.count.toLocaleString()})
                    </option>
                  ))}
                </select>

                <div className="relative w-full sm:w-60 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="بحث برقم الموضع أو الكلمة..."
                    className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {pagedItems.length === 0 ? (
        <div className="p-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center text-sm text-[#162E2D] dark:text-[#B7C1BC]">
          لا توجد وحدات حرفية أولية مطابقة لمعايير البحث.
        </div>
      ) : (
        <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#162E2D] dark:text-[#B7C1BC]">
                  <th className="py-2.5 px-3 font-bold">الرسم</th>
                  <th className="py-2.5 px-3 font-bold">المعياري</th>
                  <th className="py-2.5 px-3 font-bold">الاسم</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">الموضع المحلي</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">الموضع العام</th>
                  <th className="py-2.5 px-3 font-bold">السورة والآية</th>
                  <th className="py-2.5 px-3 font-bold">الكلمة الحاضنة</th>
                  <th className="py-2.5 px-3 font-bold">تفاصيل المصدر</th>
                  <th className="py-2.5 px-3 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                {pagedItems.map((item) => (
                  <tr
                    key={`${item.globalPosition}-${item.coordinateMode}`}
                    className="hover:bg-[#F5F2E9]/70 dark:hover:bg-[#121C1B]/60 transition-colors"
                  >
                    <td className={`py-2.5 px-3 ${quranFontClass} text-xl text-[#1A5C5C] dark:text-[#79A9A0]`}>
                      {item.letter.grapheme}
                    </td>
                    <td className={`py-2.5 px-3 ${quranFontClass} text-lg text-[#122B2A] dark:text-[#F4F0E7]`}>
                      {item.letter.canonical}
                    </td>
                    <td className="py-2.5 px-3 text-[#122B2A] dark:text-[#F4F0E7]">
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
                      <span className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">
                        {formatSurahName(item.verse.surahName)}
                      </span>
                      <span className="text-[#C5A16A] mx-1">·</span>
                      <span className="font-mono tabular-nums text-[#162E2D] dark:text-[#B7C1BC]">
                        آية {item.verse.verseNumberInSurah}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`${quranFontClass} text-base text-[#122B2A] dark:text-[#F4F0E7]`}>
                        {item.word.token}
                      </span>
                      <div className="text-[10px] font-mono tabular-nums text-[#4D6260] dark:text-[#8B9B96]">
                        حرف {item.letter.indexInWord} من {item.word.charCount}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-[#162E2D] dark:text-[#B7C1BC] max-w-[240px]">
                      <div>{item.reasonText}</div>
                      {item.letter.provenanceNote && (
                        <div className="text-[10px] text-[#4D6260] dark:text-[#8B9B96] truncate" title={item.letter.provenanceNote}>
                          {item.letter.provenanceNote}
                        </div>
                      )}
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
