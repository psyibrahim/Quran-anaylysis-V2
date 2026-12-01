import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpDown, BookOpen, Info } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  computePrimeDistribution,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  normalizeSmallSampleThreshold,
  PrimeCoordinateMode,
  PrimeElementKind,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { SegmentedControl } from '../ui/SegmentedControl';

export type DistSortKey = 'surah' | 'count' | 'percentage' | 'total';
export type DistFilter = 'all' | 'prime-surahs' | 'meccan' | 'medinan';

interface PrimeDistributionMapProps {
  index: QuranicPositionIndex;
  onNavigateToSurahResults: (
    kind: Exclude<PrimeElementKind, 'surah'>,
    surahNumber: number
  ) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
  elementKind?: Exclude<PrimeElementKind, 'surah'>;
  onElementKindChange?: (kind: Exclude<PrimeElementKind, 'surah'>) => void;
  coordinateMode?: PrimeCoordinateMode;
  onCoordinateModeChange?: (mode: PrimeCoordinateMode) => void;
  filterMode?: DistFilter;
  onFilterModeChange?: (filter: DistFilter) => void;
  sortBy?: DistSortKey;
  onSortByChange?: (key: DistSortKey) => void;
  sortDir?: 'asc' | 'desc';
  onSortDirChange?: (dir: 'asc' | 'desc') => void;
  hideInlineFilters?: boolean;
  initialSmallSampleThreshold?: number;
}

/**
 * Computes exact proportional bar width on a unified 0%..100% scale.
 * Never normalizes against the highest surah count in view, so e.g. 20% = 20% width.
 */
export function computeProportionalBarWidth(percentage: number): number {
  if (!Number.isFinite(percentage) || percentage <= 0) return 0;
  if (percentage >= 100) return 100;
  return percentage;
}

export const PrimeDistributionMap: React.FC<PrimeDistributionMapProps> = ({
  index,
  onNavigateToSurahResults,
  onOpenInReader,
  elementKind: controlledElementKind,
  onElementKindChange,
  coordinateMode: controlledCoordinateMode,
  onCoordinateModeChange,
  filterMode: controlledFilterMode,
  onFilterModeChange,
  sortBy: controlledSortBy,
  onSortByChange,
  sortDir: controlledSortDir,
  onSortDirChange,
  hideInlineFilters = false,
  initialSmallSampleThreshold,
}) => {
  const [internalElementKind, setInternalElementKind] = useState<Exclude<PrimeElementKind, 'surah'>>('word');
  const [internalCoordinateMode, setInternalCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [internalSortBy, setInternalSortBy] = useState<DistSortKey>('surah');
  const [internalSortDir, setInternalSortDir] = useState<'asc' | 'desc'>('asc');
  const [internalFilterMode, setInternalFilterMode] = useState<DistFilter>('all');
  const [smallSampleThreshold, setSmallSampleThreshold] = useState<number>(() =>
    normalizeSmallSampleThreshold(initialSmallSampleThreshold)
  );

  const elementKind = controlledElementKind ?? internalElementKind;
  const setElementKind = onElementKindChange ?? setInternalElementKind;
  const coordinateMode = controlledCoordinateMode ?? internalCoordinateMode;
  const setCoordinateMode = onCoordinateModeChange ?? setInternalCoordinateMode;
  const sortBy = controlledSortBy ?? internalSortBy;
  const setSortBy = onSortByChange ?? setInternalSortBy;
  const sortDir = controlledSortDir ?? internalSortDir;
  const setSortDir = onSortDirChange ?? setInternalSortDir;
  const filterMode = controlledFilterMode ?? internalFilterMode;
  const setFilterMode = onFilterModeChange ?? setInternalFilterMode;

  const summary = useMemo(
    () => computePrimeDistribution(index, elementKind, coordinateMode),
    [index, elementKind, coordinateMode]
  );

  const filteredAndSortedRows = useMemo(() => {
    const filtered = summary.rows.filter((r) => {
      if (filterMode === 'prime-surahs') return r.isSurahNumberPrime;
      if (filterMode === 'meccan') return r.isMeccan;
      if (filterMode === 'medinan') return !r.isMeccan;
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'count':
          return (a.primeCount - b.primeCount) * mult;
        case 'percentage':
          return (a.percentage - b.percentage) * mult;
        case 'total':
          return (a.totalInSurah - b.totalInSurah) * mult;
        default:
          return (a.surahNumber - b.surahNumber) * mult;
      }
    });
  }, [summary.rows, filterMode, sortBy, sortDir]);

  const kindLabel =
    elementKind === 'verse' ? 'الآيات' : elementKind === 'word' ? 'الكلمات' : 'الوحدات الحرفية';

  const handleSort = (key: DistSortKey) => {
    if (sortBy === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(key);
      setSortDir(key === 'surah' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-4">
      {/* Main Unified Control & Density Panel */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-lg font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
              خريطة التوزيع الأولي عبر السور الـ 114
            </h2>
            <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
              مقارنة كثافة المواضع الأولية ونسبتها الحقيقية من مجموع مواضع كل سورة على مقياس موحد (0% – 100%)
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums px-2.5 py-1 rounded-[4px] border border-[#C5A16A]/50 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] font-bold shrink-0">
            {summary.totalPrimes.toLocaleString()} موضع أولي
          </span>
        </div>

        {/* Inline Selectors Row (hidden when hosted in sidebar workspace) */}
        {!hideInlineFilters && (
          <div className="px-4 py-3.5 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">
                مستوى التحليل:
              </div>
              <SegmentedControl<Exclude<PrimeElementKind, 'surah'>>
                size="sm"
                value={elementKind}
                onChange={setElementKind}
                options={[
                  { value: 'verse', label: 'الآيات' },
                  { value: 'word', label: 'الكلمات' },
                  { value: 'letter', label: 'الحروف' },
                ]}
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">
                مرجعية الترقيم:
              </div>
              <SegmentedControl<PrimeCoordinateMode>
                size="sm"
                value={coordinateMode}
                onChange={setCoordinateMode}
                options={[
                  { value: 'local', label: 'الموضع المحلي (داخل كل سورة)' },
                  { value: 'global', label: 'الموضع العام (في المصحف)' },
                ]}
              />
            </div>
          </div>
        )}

        {/* Clean Summary Metrics Strip */}
        <div className="px-4 py-3 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">إجمالي {kindLabel} الأولية</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
              {summary.totalPrimes.toLocaleString()}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#4D6260] dark:text-[#8B9B96]">
              من أصل {summary.totalElements.toLocaleString()} في المصحف
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">النسبة في المجتمع الكامل</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
              {summary.overallPercentage.toFixed(2)}%
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#4D6260] dark:text-[#8B9B96]">
              {summary.totalPrimes.toLocaleString()} / {summary.totalElements.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">السور الحاوية لمواضع أولية</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
              {summary.surahsWithPrimes} / 114
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">الأعلى نسبة محلية داخل سورة</div>
            <div className="text-sm font-bold text-[#122B2A] dark:text-[#F4F0E7] truncate">
              {summary.maxByPercentage
                ? `${formatSurahName(summary.maxByPercentage.surahName)} (${summary.maxByPercentage.percentage.toFixed(1)}%)`
                : '—'}
            </div>
            {summary.maxByPercentage && (
              <div className="text-[11px] font-mono tabular-nums text-[#4D6260] dark:text-[#8B9B96]">
                {summary.maxByPercentage.primeCount.toLocaleString()} /{' '}
                {summary.maxByPercentage.totalInSurah.toLocaleString()} (تتأثر بقصر السورة)
              </div>
            )}
          </div>
        </div>

        {/* 114-Surah Responsive Heat Matrix */}
        <div className={`px-4 py-4 sm:px-6 ${hideInlineFilters ? '' : 'border-b border-[#DED8C9] dark:border-[#33433F]'} space-y-2.5`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">
              خريطة الكثافة الأولية للسور (1 — 114)
            </span>
            <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
              انقر على أي سورة للانتقال إلى مواضعها التفصيلية
            </span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(2.35rem,1fr))] gap-1.5">
            {summary.rows.map((row) => {
              const clampedPct = computeProportionalBarWidth(row.percentage);
              const bgOpacity = row.primeCount === 0 ? 0.08 : 0.16 + (clampedPct / 100) * 0.84;
              return (
                <button
                  key={row.surahNumber}
                  type="button"
                  onClick={() => onNavigateToSurahResults(elementKind, row.surahNumber)}
                  title={`${row.surahNumber}. ${formatSurahName(row.surahName)}: ${row.primeCount.toLocaleString()} من ${row.totalInSurah.toLocaleString()} (${row.percentage.toFixed(2)}%)`}
                  style={{
                    backgroundColor:
                      row.primeCount === 0
                        ? 'rgba(123, 136, 133, 0.12)'
                        : `rgba(26, 92, 92, ${bgOpacity.toFixed(2)})`,
                  }}
                  className={`h-8 rounded-[4px] border text-[11px] font-mono tabular-nums flex items-center justify-center cursor-pointer transition-colors hover:ring-2 hover:ring-[#C5A16A] ${
                    row.isSurahNumberPrime
                      ? 'border-[#C5A16A] font-bold'
                      : 'border-[#DED8C9] dark:border-[#33433F]'
                  } ${
                    bgOpacity > 0.55
                      ? 'text-[#FAF8F2]'
                      : 'text-[#122B2A] dark:text-[#F4F0E7]'
                  }`}
                >
                  {row.surahNumber}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#4D6260] dark:text-[#8B9B96] pt-1">
            <span>الإطار الذهبي: سور أرقامها أولية</span>
            <span className="text-[#C5A16A]">·</span>
            <span>شدة التظليل متناسبة طردياً مع النسبة المئوية (0%–100%)</span>
          </div>
        </div>

        {/* Table Filter & Sort Controls (hidden when hosted in sidebar workspace) */}
        {!hideInlineFilters && (
          <div className="px-4 py-3 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 text-xs">
              {([
                { id: 'all', label: 'جميع السور (114)' },
                { id: 'prime-surahs', label: 'السور الأولية (30)' },
                { id: 'meccan', label: 'المكية' },
                { id: 'medinan', label: 'المدنية' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterMode(opt.id)}
                  className={`px-2.5 py-1 rounded-[4px] cursor-pointer transition-colors ${
                    filterMode === opt.id
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] font-bold'
                      : 'text-[#162E2D] dark:text-[#B7C1BC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[#4D6260] dark:text-[#8B9B96] font-bold">ترتيب:</span>
              {([
                { key: 'surah', label: 'رقم السورة' },
                { key: 'count', label: 'عدد الأولية' },
                { key: 'percentage', label: 'النسبة %' },
                { key: 'total', label: 'إجمالي السورة' },
              ] as const).map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => handleSort(btn.key)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border cursor-pointer ${
                    sortBy === btn.key
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                      : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                  }`}
                >
                  <span>{btn.label}</span>
                  {sortBy === btn.key && <ArrowUpDown className="w-3 h-3" />}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Proportional Comparison Table */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        {/* Interpretive Scale & Denominator Caution Banner */}
        <div
          data-testid="distribution-scale-warning"
          className="px-4 py-3 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70 text-xs text-[#162E2D] dark:text-[#B7C1BC] space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[#122B2A] dark:text-[#F4F0E7] flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
              <span>دليل قراءة المقارنة بين السور (العدد المطلق مقابل النسبة داخل السورة مقابل المجتمع الكامل)</span>
            </div>
            <label
              className="inline-flex items-center gap-1.5 text-[11px] text-[#4D6260] dark:text-[#8B9B96]"
              title={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}
            >
              <span>حد تنبيه المقام الصغير (≤):</span>
              <input
                type="number"
                data-testid="distribution-small-sample-threshold-input"
                min={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.minThreshold}
                max={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.maxThreshold}
                step={1}
                value={smallSampleThreshold}
                onChange={(e) =>
                  setSmallSampleThreshold(normalizeSmallSampleThreshold(Number(e.target.value)))
                }
                className="w-16 px-2 py-0.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]"
              />
            </label>
          </div>
          <p className="leading-relaxed">
            يميز الجدول بين ثلاثة مقاييس مختلفة: <strong>العدد المطلق</strong> للمواضع الأولية في السورة،
            و<strong>النسبة داخل السورة</strong> (مقسومة على إجمالي {kindLabel} السورة)،
            و<strong>النسبة من المجتمع الكامل</strong> (مقسومة على إجمالي {kindLabel} المصحف وحصتها من أوليات المصحف).
            تتفاوت أطوال السور تفاوتاً كبيراً؛ لذا فإن ارتفاع النسبة المحلية في سورة قصيرة لا يعني أن الظاهرة فيها أكثر أهمية من سورة طويلة ذات مقام أكبر.
          </p>
          {sortBy === 'percentage' && (
            <p
              data-testid="distribution-percentage-sort-notice"
              className="text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A]"
            >
              تنبيه الترتيب حسب النسبة داخل السورة: تصدّر سورة بنسبة محلية مرتفعة قد يعكس صغر مقامها (قلة عناصرها) ولا يعني بالضرورة أهمية أكبر؛ قارن دائماً بالعدد المطلق والنسبة من المجتمع الكامل.
            </p>
          )}
        </div>

        <div className="overflow-x-auto max-w-full">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#162E2D] dark:text-[#B7C1BC]">
                <th className="py-2.5 px-3 font-bold">#</th>
                <th className="py-2.5 px-3 font-bold">السورة</th>
                <th className="py-2.5 px-3 font-bold whitespace-nowrap">العدد المطلق (أولي)</th>
                <th className="py-2.5 px-3 font-bold whitespace-nowrap">إجمالي {kindLabel} السورة</th>
                <th className="py-2.5 px-3 font-bold min-w-[230px]">
                  <div className="flex flex-col gap-1">
                    <span>النسبة داخل السورة (من المقام المحلي)</span>
                    <div className="flex items-center gap-2 font-mono text-[10px] font-normal text-[#4D6260] dark:text-[#8B9B96]">
                      <div className="flex-1 flex justify-between" dir="ltr">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                      <span className="w-14 text-left">محلية</span>
                    </div>
                  </div>
                </th>
                <th className="py-2.5 px-3 font-bold whitespace-nowrap">من المجتمع الكامل</th>
                <th className="py-2.5 px-3 font-bold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70">
              {filteredAndSortedRows.map((row) => {
                const barWidth = computeProportionalBarWidth(row.percentage);
                const isSmallSurahDenominator =
                  row.totalInSurah > 0 && row.totalInSurah <= smallSampleThreshold;
                const fullPopulationPct =
                  summary.totalElements > 0
                    ? (row.primeCount / summary.totalElements) * 100
                    : null;
                const shareOfPrimesPct =
                  summary.totalPrimes > 0
                    ? (row.primeCount / summary.totalPrimes) * 100
                    : null;
                return (
                  <tr
                    key={row.surahNumber}
                    className="hover:bg-[#F5F2E9]/70 dark:hover:bg-[#121C1B]/60 transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      {row.surahNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold font-heading text-sm text-[#122B2A] dark:text-[#F4F0E7]">
                        {formatSurahName(row.surahName)}
                      </div>
                      <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
                        {row.isMeccan ? 'مكية' : 'مدنية'}
                        {row.isSurahNumberPrime ? ' · رقمها أولي' : ''}
                      </div>
                      {isSmallSurahDenominator && (
                        <div
                          data-testid={`dist-small-sample-${row.surahNumber}`}
                          className="text-[10px] font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A] mt-0.5"
                        >
                          مقام صغير (≤ {smallSampleThreshold}) · تغيّر عنصر = ±
                          {(100 / row.totalInSurah).toFixed(1)} ن.م
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      {row.primeCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#162E2D] dark:text-[#B7C1BC]">
                      {row.totalInSurah.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3" data-surah-bar-cell={row.surahNumber}>
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex-1 h-3 rounded-[3px] bg-[#F5F2E9] dark:bg-[#121C1B] overflow-hidden border border-[#DED8C9] dark:border-[#33433F] relative"
                          dir="ltr"
                          title={`النسبة داخل السورة: ${row.percentage.toFixed(2)}% (${row.primeCount} / ${row.totalInSurah})`}
                        >
                          {/* Subtle 50% midpoint guide */}
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-1/2 w-px bg-[#DED8C9] dark:bg-[#33433F]"
                          />
                          <div
                            data-testid={`dist-bar-${row.surahNumber}`}
                            data-bar-width={barWidth.toFixed(4)}
                            className="h-full bg-[#1A5C5C] dark:bg-[#2B7470]"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <span className="w-14 shrink-0 text-left font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                          {row.percentage.toFixed(2)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                      <div className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">
                        {fullPopulationPct !== null ? `${fullPopulationPct.toFixed(3)}%` : 'غير متاح'}
                      </div>
                      <div className="text-[10px] text-[#4D6260] dark:text-[#8B9B96]">
                        {shareOfPrimesPct !== null
                          ? `${shareOfPrimesPct.toFixed(2)}% من أوليات المصحف`
                          : 'غير متاح'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigateToSurahResults(elementKind, row.surahNumber)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] font-bold cursor-pointer whitespace-nowrap"
                        >
                          <span>النتائج</span>
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInReader(row.surahNumber, 1)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#122B2A] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>المصحف</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
