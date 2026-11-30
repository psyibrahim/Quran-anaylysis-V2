import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeVerses,
  PrimeCoordinateMode,
  PrimeScope,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { SegmentedControl } from '../ui/SegmentedControl';
import { PaginationBar } from './PaginationBar';
import { ConnectedSurahPrimeReader } from './ConnectedSurahPrimeReader';

export type VersesViewMode = 'list' | 'connected';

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

  const isWarsh = index.mushafType === 'madani';
  const quranFontClass = isWarsh ? 'font-quran-warsh' : 'font-quran-hafs';

  return (
    <div className="space-y-4">
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        <div className={`px-4 py-3.5 sm:px-6 ${hideInlineFilters ? '' : 'border-b border-[#DED8C9] dark:border-[#33433F]'} flex flex-wrap items-center justify-between gap-3`}>
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-lg font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
              الآيات ذات المواضع الأولية
            </h2>
            <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
              استخراج الآيات التي يقع رقمها ضمن الأعداد الأولية محلياً (داخل السورة) أو عاماً (في المصحف)
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums px-2.5 py-1 rounded-[4px] border border-[#C5A16A]/50 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] font-bold shrink-0">
            {rawItems.length.toLocaleString()} / {totalDenominator.toLocaleString()} ({primePercentage}%)
          </span>
        </div>

        {/* Scope & Coordinate Controls + View Switcher (hidden when hosted in sidebar workspace) */}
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
                      { value: 'surah', label: 'داخل سورة محددة' },
                      { value: 'quran', label: 'القرآن كاملاً' },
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
                          {b.surahNumber}. {formatSurahName(b.surahName)} ({b.totalVerses} آية)
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">نوع الموضع المفحوص:</div>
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
              <SegmentedControl<VersesViewMode>
                size="sm"
                value={viewMode}
                onChange={setViewMode}
                options={[
                  { value: 'list', label: 'عرض تسلسلي' },
                  { value: 'connected', label: 'عرض السورة متصلة' },
                ]}
              />

              <div className="relative w-full sm:w-72 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="بحث برقم الآية أو نصها أو السورة..."
                  className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                />
              </div>
            </div>
          </>
        )}
      </section>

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
        <div className="p-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center text-sm text-[#162E2D] dark:text-[#B7C1BC]">
          لا توجد آيات بمواضع أولية مطابقة في هذا النطاق.
        </div>
      ) : (
        <div className="space-y-3">
          {pagedItems.map((item) => (
            <article
              key={`${item.globalPosition}-${item.coordinateMode}`}
              className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden"
            >
              <div className="px-4 py-3 sm:px-5 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold font-heading text-base text-[#122B2A] dark:text-[#F4F0E7]">
                      {formatSurahName(item.verse.surahName)}
                    </span>
                    <span className="text-[#C5A16A]">·</span>
                    <span className="font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      الآية المحلية: #{item.localPosition.toLocaleString()}
                    </span>
                    <span className="text-[#C5A16A]">·</span>
                    <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      الموضع العام: #{item.globalPosition.toLocaleString()}
                    </span>
                    <span className="text-[#C5A16A]">·</span>
                    <span className="font-mono tabular-nums text-[#4D6260] dark:text-[#B7C1BC]">
                      {item.verse.wordCount.toLocaleString()} كلمة / {item.verse.charCount.toLocaleString()} حرفاً
                    </span>
                  </div>
                  <div className="text-[11px] text-[#162E2D] dark:text-[#B7C1BC]">
                    سبب الظهور:{' '}
                    <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      {item.reasonText}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onOpenInReader(item.verse.surahNumber, item.verse.verseNumberInSurah)
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 text-xs font-bold cursor-pointer transition-colors shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>فتح في المصحف</span>
                </button>
              </div>

              <div
                className={`px-4 py-3.5 sm:px-5 bg-[#FAF8F2] dark:bg-[#121C1B] ${quranFontClass} text-xl leading-[2.3] text-[#122B2A] dark:text-[#F4F0E7]`}
                dir="rtl"
              >
                {item.verse.textUthmani}{' '}
                <span className="font-mono text-sm text-[#8C6B37] dark:text-[#C5A16A] select-none">
                  ۝{item.verse.verseNumberInSurah}
                </span>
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
