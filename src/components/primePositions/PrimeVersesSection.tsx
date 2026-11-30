import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeVerses,
  PrimeCoordinateMode,
  PrimeScope,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { ResearchCard } from '../ui/ResearchCard';
import { SectionHeader } from '../ui/SectionHeader';
import { SegmentedControl } from '../ui/SegmentedControl';
import { StatChip } from '../ui/StatChip';
import { PaginationBar } from './PaginationBar';

interface PrimeVersesSectionProps {
  index: QuranicPositionIndex;
  scope: PrimeScope;
  surahNumber: number;
  onScopeChange: (scope: PrimeScope) => void;
  onSurahChange: (surahNumber: number) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
}

const PAGE_SIZE = 20;

export const PrimeVersesSection: React.FC<PrimeVersesSectionProps> = ({
  index,
  scope,
  surahNumber,
  onScopeChange,
  onSurahChange,
  onOpenInReader,
}) => {
  const [coordinateMode, setCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [filterText, setFilterText] = useState('');
  const [page, setPage] = useState(1);

  const rawItems = useMemo(
    () => extractPrimeVerses(index, scope, coordinateMode, surahNumber),
    [index, scope, coordinateMode, surahNumber]
  );

  const filteredItems = useMemo(() => {
    const q = filterText.trim();
    if (!q) return rawItems;
    if (/^\d+$/.test(q)) {
      const n = parseInt(q, 10);
      return rawItems.filter(
        (it) =>
          it.localPosition === n ||
          it.globalPosition === n ||
          it.verse.surahNumber === n
      );
    }
    return rawItems.filter(
      (it) =>
        it.verse.textUthmani.includes(q) ||
        formatSurahName(it.verse.surahName).includes(q)
    );
  }, [rawItems, filterText]);

  useEffect(() => {
    setPage(1);
  }, [scope, coordinateMode, surahNumber, filterText, index]);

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
  const primePercentage = totalDenominator > 0 ? ((rawItems.length / totalDenominator) * 100).toFixed(2) : '0.00';

  return (
    <div className="space-y-4">
      <ResearchCard padding="md">
        <SectionHeader
          title="الآيات ذات المواضع الأولية"
          subtitle="استخراج الآيات التي يقع رقمها ضمن مجموعة الأعداد الأولية وفق الفهرسة المحلية (داخل السورة) أو الفهرسة العامة (في كامل المصحف)"
          badge={`${rawItems.length.toLocaleString()} آية أولية`}
        />

        {/* Scope & Coordinate Mode Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
          <div className="p-3 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
            <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">نطاق البحث:</div>
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl<PrimeScope>
                size="sm"
                value={scope}
                onChange={onScopeChange}
                options={[
                  { value: 'quran', label: 'القرآن كاملاً' },
                  { value: 'surah', label: 'داخل سورة محددة' },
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
                      {b.surahNumber}. {formatSurahName(b.surahName)} ({b.totalVerses} آية)
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="p-3 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
            <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">نوع الموضع المفحوص:</div>
            <SegmentedControl<PrimeCoordinateMode>
              size="sm"
              value={coordinateMode}
              onChange={setCoordinateMode}
              options={[
                { value: 'local', label: 'الموضع المحلي (رقم الآية داخل السورة)' },
                { value: 'global', label: 'الموضع العام (رقم الآية في المصحف)' },
              ]}
            />
          </div>
        </div>

        {/* Summary KPIs + Text/Number Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatChip label="النتائج الأولية" value={rawItems.length.toLocaleString()} variant="teal" />
            <StatChip
              label="إجمالي النطاق"
              value={totalDenominator.toLocaleString()}
              unit="آية"
              variant="neutral"
            />
            <StatChip label="النسبة" value={`${primePercentage}%`} variant="gold" />
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="بحث برقم الآية أو نصها أو السورة..."
              className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
            />
          </div>
        </div>
      </ResearchCard>

      {/* Results List */}
      {pagedItems.length === 0 ? (
        <ResearchCard padding="lg" className="text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
          لا توجد آيات بمواضع أولية مطابقة في هذا النطاق.
        </ResearchCard>
      ) : (
        <div className="space-y-3">
          {pagedItems.map((item) => (
            <ResearchCard key={`${item.globalPosition}-${item.coordinateMode}`} padding="md">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-2.5 mb-2.5 border-b border-[#DED8C9]/60 dark:border-[#33433F]/60">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold font-heading text-base text-[#0F1419] dark:text-[#F4F0E7]">
                      {formatSurahName(item.verse.surahName)}
                    </span>
                    <span className="text-[#B8935F]">·</span>
                    <span className="font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      الآية المحلية: #{item.localPosition.toLocaleString()}
                    </span>
                    <span className="text-[#B8935F]">·</span>
                    <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      الموضع العام: #{item.globalPosition.toLocaleString()}
                    </span>
                    <span className="text-[#B8935F]">·</span>
                    <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      {item.verse.wordCount.toLocaleString()} كلمة / {item.verse.charCount.toLocaleString()} حرفاً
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
                  <span>فتح في المصحف</span>
                </button>
              </div>

              <div
                className="p-3.5 rounded-[6px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9]/70 dark:border-[#33433F]/70 font-quran text-xl leading-[2.3] text-[#0F1419] dark:text-[#F4F0E7]"
                dir="rtl"
              >
                {item.verse.textUthmani}{' '}
                <span className="font-mono text-sm text-[#8C6B37] dark:text-[#C5A16A] select-none">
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
      )}
    </div>
  );
};
