import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeLetters,
  PrimeCoordinateMode,
  PrimeScope,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { ResearchCard } from '../ui/ResearchCard';
import { SectionHeader } from '../ui/SectionHeader';
import { SegmentedControl } from '../ui/SegmentedControl';
import { StatChip } from '../ui/StatChip';
import { PaginationBar } from './PaginationBar';

interface PrimeLettersSectionProps {
  index: QuranicPositionIndex;
  scope: PrimeScope;
  surahNumber: number;
  onScopeChange: (scope: PrimeScope) => void;
  onSurahChange: (surahNumber: number) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
}

const PAGE_SIZE = 30;

export const PrimeLettersSection: React.FC<PrimeLettersSectionProps> = ({
  index,
  scope,
  surahNumber,
  onScopeChange,
  onSurahChange,
  onOpenInReader,
}) => {
  const [coordinateMode, setCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [selectedCanonical, setSelectedCanonical] = useState<string>('all');
  const [filterText, setFilterText] = useState('');
  const [page, setPage] = useState(1);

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
  const primePercentage = totalDenominator > 0 ? ((rawItems.length / totalDenominator) * 100).toFixed(2) : '0.00';

  return (
    <div className="space-y-4">
      <ResearchCard padding="md">
        <SectionHeader
          title="الحروف (الوحدات الحرفية) ذات المواضع الأولية"
          subtitle="استخراج الوحدات الحرفية وفق الفهرس الإحصائي (مع الحفاظ على التمييز بين الحرف المرسوم والوحدة المعيارية وبيانات المصدر)"
          badge={`${rawItems.length.toLocaleString()} وحدة أولية`}
        />

        {/* Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
          <div className="p-3 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
            <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">مستوى البحث:</div>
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
                  className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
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

        {/* Metrics & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatChip label="الوحدات الأولية" value={rawItems.length.toLocaleString()} variant="teal" />
            <StatChip label="إجمالي النطاق" value={totalDenominator.toLocaleString()} unit="وحدة" variant="neutral" />
            <StatChip label="النسبة" value={`${primePercentage}%`} variant="gold" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCanonical}
              onChange={(e) => setSelectedCanonical(e.target.value)}
              aria-label="تصفية حسب الحرف المعياري"
              className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
            >
              <option value="all">جميع الحروف ({availableLetters.length})</option>
              {availableLetters.map((l) => (
                <option key={l.canonical} value={l.canonical}>
                  {l.canonical} — {l.name} ({l.count.toLocaleString()})
                </option>
              ))}
            </select>

            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="بحث برقم الموضع أو الكلمة..."
                className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
              />
            </div>
          </div>
        </div>
      </ResearchCard>

      {/* Results Table */}
      {pagedItems.length === 0 ? (
        <ResearchCard padding="lg" className="text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
          لا توجد وحدات حرفية أولية مطابقة لمعايير البحث.
        </ResearchCard>
      ) : (
        <ResearchCard padding="md" className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#8B9B96]">
                  <th className="py-2 px-2 font-bold">الرسم</th>
                  <th className="py-2 px-2 font-bold">المعياري</th>
                  <th className="py-2 px-2 font-bold">الاسم</th>
                  <th className="py-2 px-2 font-bold">الموضع المحلي</th>
                  <th className="py-2 px-2 font-bold">الموضع العام</th>
                  <th className="py-2 px-2 font-bold">السورة والآية</th>
                  <th className="py-2 px-2 font-bold">الكلمة الحاضنة</th>
                  <th className="py-2 px-2 font-bold">تفاصيل الموضع والمصدر</th>
                  <th className="py-2 px-2 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/50">
                {pagedItems.map((item) => (
                  <tr
                    key={`${item.globalPosition}-${item.coordinateMode}`}
                    className="hover:bg-[#F1ECE0]/50 dark:hover:bg-[#121C1B]/60 transition-colors"
                  >
                    <td className="py-2 px-2 font-quran text-xl font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      {item.letter.grapheme}
                    </td>
                    <td className="py-2 px-2 font-quran text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      {item.letter.canonical}
                    </td>
                    <td className="py-2 px-2 text-[#0F1419] dark:text-[#F4F0E7]">
                      <div>{item.letter.letterName}</div>
                      {item.letter.isDecomposedUnit && (
                        <div className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] font-mono">
                          تفكيك 1←{item.letter.totalUnitsFromGrapheme || 2} (وحدة {(item.letter.unitIndexInChar ?? 0) + 1})
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      #{item.localPosition.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      #{item.globalPosition.toLocaleString()}
                    </td>
                    <td className="py-2 px-2">
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(item.verse.surahName)}
                      </span>
                      <span className="text-[#B8935F] mx-1">·</span>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        آية {item.verse.verseNumberInSurah}
                      </span>
                    </td>
                    <td className="py-2 px-2">
                      <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                        {item.word.token}
                      </span>
                      <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                        حرف {item.letter.indexInWord} من {item.word.charCount} بالكلمة
                      </div>
                    </td>
                    <td className="py-2 px-2 text-[11px] text-[#53605E] dark:text-[#B7C1BC] max-w-[240px]">
                      <div>{item.reasonText}</div>
                      {item.letter.provenanceNote && (
                        <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] truncate" title={item.letter.provenanceNote}>
                          {item.letter.provenanceNote}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      <button
                        type="button"
                        onClick={() => onOpenInReader(item.verse.surahNumber, item.verse.verseNumberInSurah)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 font-bold cursor-pointer whitespace-nowrap"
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

          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredItems.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </ResearchCard>
      )}
    </div>
  );
};
