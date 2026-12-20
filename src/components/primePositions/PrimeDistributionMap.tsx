import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  Info,
  LayoutGrid,
  LayoutList,
  TrendingUp,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import {
  getHeatmapColorByPercentage,
  getHeatmapStops,
} from '../../design/heatmapPalette';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  computePrimeDistribution,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  normalizeSmallSampleThreshold,
  PrimeCoordinateMode,
  PrimeElementKind,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';

export type DistSortKey = 'surah' | 'count' | 'percentage' | 'total';
export type DistFilter = 'all' | 'prime-surahs' | 'meccan' | 'medinan';
export type DistViewMode = 'table' | 'cards';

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
  initialTierFilter?: number | null;
  tierFilter?: number | null;
  onTierFilterChange?: (tier: number | null) => void;
  smallSampleThreshold?: number;
  onSmallSampleThresholdChange?: (threshold: number) => void;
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

const TIER_DESCRIPTIONS = [
  'غياب تام (0%)',
  'نادر (< 2%)',
  'منخفض (2-5%)',
  'معتدل (5-8%)',
  'مرتفع (8-12%)',
  'مرتفع جداً (12-16%)',
  'ذروة (> 16%)',
];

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
  initialTierFilter = null,
  tierFilter: controlledTierFilter,
  onTierFilterChange,
  smallSampleThreshold: controlledSmallSampleThreshold,
  onSmallSampleThresholdChange,
}) => {
  const { isLight } = useTheme();
  const [internalElementKind, setInternalElementKind] = useState<Exclude<PrimeElementKind, 'surah'>>('word');
  const [internalCoordinateMode, setInternalCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [internalSortBy, setInternalSortBy] = useState<DistSortKey>('surah');
  const [internalSortDir, setInternalSortDir] = useState<'asc' | 'desc'>('asc');
  const [internalFilterMode, setInternalFilterMode] = useState<DistFilter>('all');
  const [internalTierFilter, setInternalTierFilter] = useState<number | null>(initialTierFilter);
  const [viewMode, setViewMode] = useState<DistViewMode>('table');
  const [internalSmallSampleThreshold, setInternalSmallSampleThreshold] = useState<number>(() =>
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
  const tierFilter = controlledTierFilter !== undefined ? controlledTierFilter : internalTierFilter;
  const setTierFilter = onTierFilterChange ?? setInternalTierFilter;
  const smallSampleThreshold =
    controlledSmallSampleThreshold !== undefined
      ? controlledSmallSampleThreshold
      : internalSmallSampleThreshold;
  const setSmallSampleThreshold = onSmallSampleThresholdChange ?? setInternalSmallSampleThreshold;

  const summary = useMemo(
    () => computePrimeDistribution(index, elementKind, coordinateMode),
    [index, elementKind, coordinateMode]
  );

  const baseFilteredRows = useMemo(() => {
    return summary.rows.filter((r) => {
      if (filterMode === 'prime-surahs' && !r.isSurahNumberPrime) return false;
      if (filterMode === 'meccan' && !r.isMeccan) return false;
      if (filterMode === 'medinan' && r.isMeccan) return false;
      return true;
    });
  }, [summary.rows, filterMode]);

  const tierCounts = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const r of baseFilteredRows) {
      const stop = getHeatmapColorByPercentage(r.percentage, isLight);
      counts[stop.level] = (counts[stop.level] ?? 0) + 1;
    }
    return counts;
  }, [baseFilteredRows, isLight]);

  const sortedAllRows = useMemo(() => {
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...summary.rows].sort((a, b) => {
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
  }, [summary.rows, sortBy, sortDir]);

  const filteredAndSortedRows = useMemo(() => {
    return sortedAllRows.filter((r) => {
      if (filterMode === 'prime-surahs' && !r.isSurahNumberPrime) return false;
      if (filterMode === 'meccan' && !r.isMeccan) return false;
      if (filterMode === 'medinan' && r.isMeccan) return false;
      if (tierFilter !== null) {
        const stop = getHeatmapColorByPercentage(r.percentage, isLight);
        if (stop.level !== tierFilter) return false;
      }
      return true;
    });
  }, [sortedAllRows, filterMode, tierFilter, isLight]);

  const matchingSurahSet = useMemo(
    () => new Set(filteredAndSortedRows.map((r) => r.surahNumber)),
    [filteredAndSortedRows]
  );

  const hasActiveFilter = filterMode !== 'all' || tierFilter !== null;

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
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* 1. 4-Card Macro Summary Strip (LettersLab Style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="إجمالي العناصر الواقعة في مواضع أولية عبر المصحف كاملاً"
        >
          <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
            خريطة التوزيع الأولي · {kindLabel}
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
            {summary.totalPrimes.toLocaleString()} موضعاً
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            من أصل {summary.totalElements.toLocaleString()} في المصحف
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="النسبة المئوية للمواضع الأولية من المجتمع الكامل للمصحف"
        >
          <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>النسبة في المجتمع الكامل</span>
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
            {summary.overallPercentage.toFixed(2)}%
          </div>
          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {coordinateMode === 'local' ? 'ترقيم محلي داخل كل سورة' : 'ترقيم عام في المصحف'}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="عدد السور التي تحتوي على موضع أولي واحد على الأقل"
        >
          <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1">
            السور الحاوية لأوليات
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
            {summary.surahsWithPrimes} / 114 سورة
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            المعروض بالجدول: {filteredAndSortedRows.length} سورة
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
          title="السورة الأعلى نسبة محلية داخل السورة — لاحظ أثر قصر السورة على ارتفاع النسبة"
        >
          <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-[#C5A16A] shrink-0" />
            <span>الأعلى نسبة محلية</span>
          </div>
          <div className="text-base font-bold text-[#F4F0E7] flex items-center gap-1.5 min-w-0">
            <span className="font-heading font-black text-base text-[#F4F0E7] truncate">
              {summary.maxByPercentage ? formatSurahName(summary.maxByPercentage.surahName) : '—'}
            </span>
            {summary.maxByPercentage && (
              <span className="font-mono text-xs font-extrabold text-[#C5A16A] shrink-0">
                ({summary.maxByPercentage.percentage.toFixed(1)}%)
              </span>
            )}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#F4F0E7]/90 mt-0.5">
            {summary.maxByPercentage
              ? `${summary.maxByPercentage.primeCount.toLocaleString()} / ${summary.maxByPercentage.totalInSurah.toLocaleString()}`
              : '—'}
          </div>
        </div>
      </div>

      {/* 2. Integrated Horizontal Toolbar */}
      {!hideInlineFilters && (
        <div
          data-testid="prime-settings-distribution"
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {/* Element Kind */}
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                {([
                  { value: 'verse', label: 'الآيات' },
                  { value: 'word', label: 'الكلمات' },
                  { value: 'letter', label: 'الحروف' },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setElementKind(opt.value)}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      elementKind === opt.value
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Coordinate Mode */}
              <div
                className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                title="الموضع المحلي: داخل كل سورة | الموضع العام: تسلسل العنصر في المصحف"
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

              {/* Filter Mode */}
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                {([
                  { id: 'all', label: 'الكل (114)' },
                  { id: 'prime-surahs', label: 'الأولية (30)' },
                  { id: 'meccan', label: 'مكية' },
                  { id: 'medinan', label: 'مدنية' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilterMode(opt.id)}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      filterMode === opt.id
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Sort */}
              <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                {([
                  { key: 'surah', label: 'السورة' },
                  { key: 'count', label: 'العدد' },
                  { key: 'percentage', label: 'النسبة %' },
                  { key: 'total', label: 'الإجمالي' },
                ] as const).map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => handleSort(btn.key)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      sortBy === btn.key
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    <span>{btn.label}</span>
                    {sortBy === btn.key && <ArrowUpDown className="w-3 h-3" />}
                  </button>
                ))}
              </div>

              {/* View Mode Switcher */}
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

      {/* 3. Interactive 7-Stop Graded Spectrum Legend + 114-Surah Heat Grid */}
      <section className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-[2px]" />
            <span>مقياس التدرج السباعي وخريطة السور الـ 114</span>
            <span
              className="text-[#53605E] dark:text-[#B7C1BC] cursor-help"
              title="انقر على أي فئة لونية لتصفية السور حسب كثافتها، أو انقر على أي رقم سورة للانتقال إلى نتائجها. الإطار الذهبي يميز السور ذات الأرقام الأولية."
            >
              <Info className="w-3.5 h-3.5" />
            </span>
          </div>

          {hasActiveFilter && (
            <div className="flex items-center gap-2">
              <span
                data-testid="distribution-map-match-count"
                className="text-[11px] font-mono tabular-nums font-bold px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#1A5C5C] dark:text-[#79A9A0]"
              >
                {filteredAndSortedRows.length} / 114 سورة مطابقة
              </span>
              <button
                type="button"
                onClick={() => {
                  setTierFilter(null);
                  setFilterMode('all');
                }}
                className="px-2.5 py-1 rounded-[4px] text-xs font-bold border border-[#1A5C5C] bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#1A5C5C]/30 dark:text-[#85C4BE] cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <X className="w-3 h-3" />
                <span>إلغاء التصفية</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {getHeatmapStops(isLight).map((stop) => {
            const countInTier = tierCounts[stop.level] ?? 0;
            const isSelected = tierFilter === stop.level;
            return (
              <button
                key={stop.level}
                type="button"
                onClick={() => setTierFilter(isSelected ? null : stop.level)}
                title={`تصفية السور ضمن فئة ${stop.label}: ${TIER_DESCRIPTIONS[stop.level]}`}
                style={{
                  backgroundColor: stop.bg,
                  color: stop.text,
                  borderColor: isSelected ? (isLight ? '#0F1419' : '#FFFFFF') : stop.border,
                }}
                className={`p-2 rounded-[6px] border text-right transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] shadow-md' : 'hover:opacity-95'
                }`}
              >
                <div className="flex items-center justify-between gap-1 w-full mb-1">
                  <span className="font-mono font-black text-xs">{stop.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 rounded-[4px] font-bold border ${
                      stop.level >= 4
                        ? 'bg-black/20 text-white border-white/20'
                        : 'bg-black/5 text-inherit border-black/10'
                    }`}
                  >
                    {countInTier} سورة
                  </span>
                </div>
                <div className="text-[10px] font-medium opacity-90 truncate">
                  {TIER_DESCRIPTIONS[stop.level]}
                </div>
              </button>
            );
          })}
        </div>

        {/* 114-Surah Color Heat Grid (reacts to filterMode, tierFilter, sortBy/sortDir, and smallSampleThreshold) */}
        <div
          data-testid="distribution-114-map"
          className="grid grid-cols-[repeat(auto-fill,minmax(2.35rem,1fr))] gap-1.5 pt-1"
        >
          {sortedAllRows.map((row) => {
            const stop = getHeatmapColorByPercentage(row.percentage, isLight);
            const isMatch = !hasActiveFilter || matchingSurahSet.has(row.surahNumber);
            const isSmall = row.totalInSurah > 0 && row.totalInSurah <= smallSampleThreshold;
            return (
              <button
                key={row.surahNumber}
                type="button"
                data-testid={`dist-map-cell-${row.surahNumber}`}
                data-map-match={isMatch ? 'true' : 'false'}
                onClick={() => onNavigateToSurahResults(elementKind, row.surahNumber)}
                title={`${row.surahNumber}. ${formatSurahName(row.surahName)}: ${row.primeCount.toLocaleString()} من ${row.totalInSurah.toLocaleString()} (${row.percentage.toFixed(2)}%)${isSmall ? ` · مقام صغير ≤ ${smallSampleThreshold}` : ''}`}
                style={{
                  backgroundColor: isMatch ? stop.bg : isLight ? '#F1ECE0' : '#121C1B',
                  color: isMatch ? stop.text : isLight ? '#8A8375' : '#5E6D68',
                  borderColor: !isMatch
                    ? isLight
                      ? '#DED8C9'
                      : '#263330'
                    : row.isSurahNumberPrime
                      ? isLight
                        ? '#B8935F'
                        : '#C5A16A'
                      : stop.border,
                }}
                className={`h-8 rounded-[4px] border text-[11px] font-mono tabular-nums flex items-center justify-center cursor-pointer transition-all hover:ring-2 hover:ring-[#C5A16A] ${
                  !isMatch
                    ? 'opacity-25'
                    : hasActiveFilter
                      ? 'font-bold ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A]'
                      : row.isSurahNumberPrime
                        ? 'font-bold ring-1 ring-[#C5A16A]/60'
                        : ''
                }`}
              >
                {row.surahNumber}
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Data Display (Table or Cards) with Compact Tooltip-Backed Scale Bar */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden shadow-xs">
        <div
          data-testid="distribution-scale-warning"
          className="px-4 py-2.5 sm:px-5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div
            className="flex items-center gap-1.5 text-[#0F1419] dark:text-[#F4F0E7] cursor-help"
            title={`يميز العرض بين: العدد المطلق للمواضع الأولية، والنسبة داخل السورة (مقسومة على إجمالي ${kindLabel} السورة)، والنسبة من المجتمع الكامل (مقسومة على إجمالي ${kindLabel} المصحف وحصتها من أوليات المصحف). ارتفاع النسبة في سورة قصيرة قد يعكس صغر مقامها.`}
          >
            <Info className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <span className="font-bold">المقاييس:</span>
            <span className="text-[#53605E] dark:text-[#B7C1BC]">
              العدد المطلق · النسبة داخل السورة · من المجتمع الكامل
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {sortBy === 'percentage' && (
              <span
                data-testid="distribution-percentage-sort-notice"
                className="text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A]"
                title="تصدّر سورة قصيرة بنسبة محلية مرتفعة قد يعكس صغر مقامها؛ قارن دائماً بالعدد المطلق ومن المجتمع الكامل."
              >
                تنبيه الترتيب: النسبة تتأثر بصغر مقام السور القصيرة
              </span>
            )}
            <label
              className="inline-flex items-center gap-1.5 text-[11px] text-[#53605E] dark:text-[#B7C1BC]"
              title={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}
            >
              <span>حد المقام الصغير (≤):</span>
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
                className="w-16 px-2 py-0.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]"
              />
            </label>
          </div>
        </div>

        {filteredAndSortedRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
            لا توجد سور تطابق معايير التصفية الحالية.
          </div>
        ) : viewMode === 'cards' ? (
          <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {filteredAndSortedRows.map((row) => {
              const barWidth = computeProportionalBarWidth(row.percentage);
              const stop = getHeatmapColorByPercentage(row.percentage, isLight);
              const isSmall = row.totalInSurah > 0 && row.totalInSurah <= smallSampleThreshold;
              const fullPopulationPct =
                summary.totalElements > 0 ? (row.primeCount / summary.totalElements) * 100 : null;
              const shareOfPrimesPct =
                summary.totalPrimes > 0 ? (row.primeCount / summary.totalPrimes) * 100 : null;

              return (
                <article
                  key={row.surahNumber}
                  className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                        <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                          #{row.surahNumber}
                        </span>
                        <span className="text-[#B8935F] mx-1">·</span>
                        <span>{row.isMeccan ? 'مكية' : 'مدنية'}</span>
                        {row.isSurahNumberPrime && (
                          <>
                            <span className="text-[#B8935F] mx-1">·</span>
                            <span className="text-[#8C6B37] dark:text-[#C5A16A] font-bold">رقم أولي</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-heading font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(row.surahName)}
                      </h3>
                    </div>
                    <span
                      style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                      className="px-2 py-0.5 rounded-[4px] border text-xs font-mono tabular-nums font-bold shrink-0"
                    >
                      {row.percentage.toFixed(1)}%
                    </span>
                  </div>

                  <div data-surah-bar-cell={row.surahNumber} className="space-y-1">
                    <div
                      className="w-full h-2.5 rounded-[3px] bg-[#F1ECE0] dark:bg-[#172322] overflow-hidden border border-[#DED8C9] dark:border-[#33433F]"
                      dir="ltr"
                    >
                      <div
                        data-testid={`dist-bar-${row.surahNumber}`}
                        data-bar-width={barWidth.toFixed(4)}
                        style={{ width: `${barWidth}%`, backgroundColor: stop.bg }}
                        className="h-full"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      <span>
                        {row.primeCount.toLocaleString()} / {row.totalInSurah.toLocaleString()}
                      </span>
                      <span>
                        {shareOfPrimesPct !== null
                          ? `${shareOfPrimesPct.toFixed(2)}% من أوليات المصحف`
                          : ''}
                        {fullPopulationPct !== null
                          ? ` (${fullPopulationPct.toFixed(3)}%)`
                          : ''}
                      </span>
                    </div>
                    {isSmall && (
                      <div
                        data-testid={`dist-small-sample-${row.surahNumber}`}
                        className="text-[10px] font-mono text-[#8C6B37] dark:text-[#C5A16A]"
                      >
                        مقام صغير (≤ {smallSampleThreshold})
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 text-xs">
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
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>المصحف</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC]">
                  <th className="py-2.5 px-3 font-bold">#</th>
                  <th className="py-2.5 px-3 font-bold">السورة</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">العدد المطلق (أولي)</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">إجمالي {kindLabel} السورة</th>
                  <th className="py-2.5 px-3 font-bold min-w-[230px]">
                    <div className="flex flex-col gap-1">
                      <span>النسبة داخل السورة (من المقام المحلي)</span>
                      <div className="flex items-center gap-2 font-mono text-[10px] font-normal text-[#53605E] dark:text-[#8B9B96]">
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
                  const stop = getHeatmapColorByPercentage(row.percentage, isLight);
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
                        <div className="font-bold font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                          {formatSurahName(row.surahName)}
                        </div>
                        <div className="text-[11px] text-[#53605E] dark:text-[#8B9B96]">
                          {row.isMeccan ? 'مكية' : 'مدنية'}
                          {row.isSurahNumberPrime ? ' · رقمها أولي' : ''}
                        </div>
                        {isSmallSurahDenominator && (
                          <div
                            data-testid={`dist-small-sample-${row.surahNumber}`}
                            className="text-[10px] font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A] mt-0.5"
                            title={`مقام صغير (≤ ${smallSampleThreshold}): تغيّر عنصر واحد يغيّر النسبة بمقدار ±${(100 / row.totalInSurah).toFixed(1)} نقطة مئوية`}
                          >
                            مقام صغير (≤ {smallSampleThreshold})
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {row.primeCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#0F1419] dark:text-[#B7C1BC]">
                        {row.totalInSurah.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3" data-surah-bar-cell={row.surahNumber}>
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex-1 h-3 rounded-[3px] bg-[#F5F2E9] dark:bg-[#121C1B] overflow-hidden border border-[#DED8C9] dark:border-[#33433F] relative"
                            dir="ltr"
                            title={`النسبة داخل السورة: ${row.percentage.toFixed(2)}% (${row.primeCount} / ${row.totalInSurah})`}
                          >
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-0 left-1/2 w-px bg-[#DED8C9] dark:bg-[#33433F]"
                            />
                            <div
                              data-testid={`dist-bar-${row.surahNumber}`}
                              data-bar-width={barWidth.toFixed(4)}
                              className="h-full"
                              style={{ width: `${barWidth}%`, backgroundColor: stop.bg }}
                            />
                          </div>
                          <span className="w-14 shrink-0 text-left font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                            {row.percentage.toFixed(2)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {fullPopulationPct !== null ? `${fullPopulationPct.toFixed(3)}%` : 'غير متاح'}
                        </div>
                        <div className="text-[10px] text-[#53605E] dark:text-[#8B9B96]">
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
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap"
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
        )}
      </section>
    </div>
  );
};
