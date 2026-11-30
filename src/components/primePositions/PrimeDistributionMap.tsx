import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpDown, BookOpen } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  computePrimeDistribution,
  PrimeCoordinateMode,
  PrimeElementKind,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { ResearchCard } from '../ui/ResearchCard';
import { SectionHeader } from '../ui/SectionHeader';
import { SegmentedControl } from '../ui/SegmentedControl';
import { StatChip } from '../ui/StatChip';

interface PrimeDistributionMapProps {
  index: QuranicPositionIndex;
  onNavigateToSurahResults: (
    kind: Exclude<PrimeElementKind, 'surah'>,
    surahNumber: number
  ) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
}

type DistSortKey = 'surah' | 'count' | 'percentage' | 'total';
type DistFilter = 'all' | 'prime-surahs' | 'meccan' | 'medinan';

export const PrimeDistributionMap: React.FC<PrimeDistributionMapProps> = ({
  index,
  onNavigateToSurahResults,
  onOpenInReader,
}) => {
  const [elementKind, setElementKind] = useState<Exclude<PrimeElementKind, 'surah'>>('word');
  const [coordinateMode, setCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [sortBy, setSortBy] = useState<DistSortKey>('surah');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [filterMode, setFilterMode] = useState<DistFilter>('all');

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

  const maxCountInView = useMemo(
    () => filteredAndSortedRows.reduce((m, r) => Math.max(m, r.primeCount), 1),
    [filteredAndSortedRows]
  );

  const kindLabel =
    elementKind === 'verse' ? 'الآيات' : elementKind === 'word' ? 'الكلمات' : 'الوحدات الحرفية';

  const handleSort = (key: DistSortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'surah' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-4">
      <ResearchCard padding="md">
        <SectionHeader
          title="خريطة التوزيع الأولي عبر السور الـ 114"
          subtitle="تحليل عددي لكثافة المواضع الأولية ونسبتها من مجموع مواضع كل سورة مع إمكانية المقارنة والانتقال المباشر لنتائج السورة"
          badge={`${summary.totalPrimes.toLocaleString()} موضع أولي`}
        />

        {/* Level & Coordinate Selectors */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
          <div className="p-3 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
            <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">تطبيق التوزيع على مستوى:</div>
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

          <div className="p-3 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
            <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">مرجعية الترقيم:</div>
            <SegmentedControl<PrimeCoordinateMode>
              size="sm"
              value={coordinateMode}
              onChange={setCoordinateMode}
              options={[
                { value: 'local', label: 'الموضع المحلي (داخل كل سورة)' },
                { value: 'global', label: 'الموضع العام (تسلسل المصحف)' },
              ]}
            />
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <StatChip
            label={`إجمالي ${kindLabel} الأولية`}
            value={summary.totalPrimes.toLocaleString()}
            variant="teal"
          />
          <StatChip
            label="النسبة العامة"
            value={`${summary.overallPercentage.toFixed(2)}%`}
            variant="gold"
          />
          <StatChip
            label="السور الحاوية لمواضع أولية"
            value={`${summary.surahsWithPrimes} / 114`}
            variant="neutral"
          />
          {summary.maxByCount && (
            <StatChip
              label="الأكثر عدداً"
              value={`${formatSurahName(summary.maxByCount.surahName)} (${summary.maxByCount.primeCount.toLocaleString()})`}
              variant="neutral"
            />
          )}
          {summary.maxByPercentage && (
            <StatChip
              label="الأعلى نسبة"
              value={`${formatSurahName(summary.maxByPercentage.surahName)} (${summary.maxByPercentage.percentage.toFixed(1)}%)`}
              variant="neutral"
            />
          )}
        </div>

        {/* Visual Heat Strip across 114 Surahs (Informational Density Matrix) */}
        <div className="p-3 rounded-[6px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2 mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              الشريط البصري لنسب الكثافة الأولية عبر السور (1 — 114)
            </span>
            <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
              انقر على أي خلية سورة للانتقال إلى نتائجها التفصيلية
            </span>
          </div>
          <div className="grid grid-cols-12 sm:grid-cols-19 md:grid-cols-[repeat(38,minmax(0,1fr))] gap-1">
            {summary.rows.map((row) => {
              const intensity = row.percentage > 0 ? Math.min(1, row.percentage / 60) : 0;
              const bgOpacity = row.primeCount === 0 ? 0.06 : 0.2 + intensity * 0.8;
              return (
                <button
                  key={row.surahNumber}
                  type="button"
                  onClick={() => onNavigateToSurahResults(elementKind, row.surahNumber)}
                  title={`${row.surahNumber}. ${formatSurahName(row.surahName)}: ${row.primeCount.toLocaleString()} من ${row.totalInSurah.toLocaleString()} (${row.percentage.toFixed(1)}%)`}
                  style={{
                    backgroundColor:
                      row.primeCount === 0
                        ? 'rgba(123, 136, 133, 0.12)'
                        : `rgba(26, 92, 92, ${bgOpacity.toFixed(2)})`,
                  }}
                  className={`h-7 rounded-[3px] border text-[10px] font-mono tabular-nums flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                    row.isSurahNumberPrime
                      ? 'border-[#B8935F] dark:border-[#C5A16A] font-bold'
                      : 'border-[#DED8C9]/70 dark:border-[#33433F]/70'
                  } ${
                    bgOpacity > 0.55
                      ? 'text-[#F4F0E7]'
                      : 'text-[#0F1419] dark:text-[#F4F0E7]'
                  }`}
                >
                  {row.surahNumber}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#53605E] dark:text-[#B7C1BC] pt-1">
            <span>الحدود الذهبية: سور أرقامها أولية</span>
            <span className="text-[#B8935F]">·</span>
            <span>تدرج اللون: نسبة المواضع الأولية من إجمالي مواضع السورة</span>
          </div>
        </div>

        {/* Table Filter & Sort Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] p-0.5 text-xs">
            {([
              { id: 'all', label: 'جميع السور (114)' },
              { id: 'prime-surahs', label: 'السور الأولية رقمياً (30)' },
              { id: 'meccan', label: 'المكية' },
              { id: 'medinan', label: 'المدنية' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterMode(opt.id)}
                className={`px-2.5 py-1 rounded-[4px] cursor-pointer transition-colors ${
                  filterMode === opt.id
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                    : 'text-[#53605E] dark:text-[#B7C1BC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[#7B8885] dark:text-[#8B9B96] font-bold">ترتيب:</span>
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
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C] font-bold'
                    : 'bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                }`}
              >
                <span>{btn.label}</span>
                {sortBy === btn.key && <ArrowUpDown className="w-3 h-3" />}
              </button>
            ))}
          </div>
        </div>
      </ResearchCard>

      {/* Comparison Table */}
      <ResearchCard padding="md">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#8B9B96]">
                <th className="py-2 px-2 font-bold">#</th>
                <th className="py-2 px-2 font-bold">السورة</th>
                <th className="py-2 px-2 font-bold">المواضع الأولية</th>
                <th className="py-2 px-2 font-bold">إجمالي {kindLabel}</th>
                <th className="py-2 px-2 font-bold">النسبة من السورة</th>
                <th className="py-2 px-2 font-bold w-48">التمثيل النسبي</th>
                <th className="py-2 px-2 font-bold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/50">
              {filteredAndSortedRows.map((row) => {
                const barWidth = maxCountInView > 0 ? (row.primeCount / maxCountInView) * 100 : 0;
                return (
                  <tr key={row.surahNumber} className="hover:bg-[#F1ECE0]/50 dark:hover:bg-[#121C1B]/60">
                    <td className="py-2 px-2 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      {row.surahNumber}
                    </td>
                    <td className="py-2 px-2">
                      <span className="font-bold font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(row.surahName)}
                      </span>
                      <span className="text-[#B8935F] mx-1.5">·</span>
                      <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                        {row.isMeccan ? 'مكية' : 'مدنية'}
                        {row.isSurahNumberPrime ? ' · رقمها أولي' : ''}
                      </span>
                    </td>
                    <td className="py-2 px-2 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      {row.primeCount.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      {row.totalInSurah.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      {row.percentage.toFixed(2)}%
                    </td>
                    <td className="py-2 px-2">
                      <div className="w-full h-2.5 rounded-[3px] bg-[#F1ECE0] dark:bg-[#121C1B] overflow-hidden border border-[#DED8C9]/60 dark:border-[#33433F]/60">
                        <div
                          className="h-full bg-[#1A5C5C] dark:bg-[#2B7470]"
                          style={{ width: `${Math.max(row.primeCount > 0 ? 2 : 0, barWidth)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigateToSurahResults(elementKind, row.surahNumber)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] font-bold cursor-pointer whitespace-nowrap"
                        >
                          <span>عرض النتائج</span>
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
      </ResearchCard>
    </div>
  );
};
