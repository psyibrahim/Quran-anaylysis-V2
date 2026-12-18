/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Surah Detail Modal for Statistical Standards Lab
 * Displays complete unit counts and percentages for a selected Surah
 * under the currently active statistical standard, compared to baseline.
 */

import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { Modal } from '../overlay/Modal';
import { SurahData } from '../../types';
import { StatisticalCategory } from '../../types/statisticalStandards';
import { formatStatValue, formatSurahName } from '../../utils/arabic';
import { formatLabQuranDisplayText } from '../../utils/dotlessDisplay';

interface SurahDetailModalProps {
  surah: SurahData | null;
  baselineSurah: SurahData | null;
  availableCategories: StatisticalCategory[];
  activeStandardName: string;
  isBaselineActive: boolean;
  hideTashkeel?: boolean;
  onClose: () => void;
}

export const SurahDetailModal: React.FC<SurahDetailModalProps> = ({
  surah,
  baselineSurah,
  availableCategories,
  activeStandardName,
  isBaselineActive,
  hideTashkeel = false,
  onClose,
}) => {
  const categoryBreakdown = useMemo(() => {
    if (!surah) return [];
    const total = Object.values(surah.letters.plainCounts).reduce<number>(
      (sum, val) => sum + Number(val || 0),
      0
    );

    return Object.entries(surah.letters.plainCounts)
      .map(([symbol, countVal]) => {
        const count = Number(countVal || 0);
        const cat = availableCategories.find(
          (c) => c.symbol === symbol || c.id === symbol
        );
        const pct =
          surah.letters.plainPercentages?.[symbol] ??
          (total > 0 ? (count / total) * 100 : 0);
        return {
          symbol,
          name: cat?.label || symbol,
          count,
          percentage: Number(pct || 0),
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [surah, availableCategories]);

  if (!surah) return null;

  const totalUnits = Object.values(surah.letters.plainCounts).reduce<number>(
    (sum, val) => sum + Number(val || 0),
    0
  );
  const baselineTotal = baselineSurah
    ? Object.values(baselineSurah.letters.plainCounts).reduce<number>(
        (sum, val) => sum + Number(val || 0),
        0
      )
    : totalUnits;
  const diff = totalUnits - baselineTotal;

  const displaySurahName = formatLabQuranDisplayText(
    formatSurahName(surah.name),
    hideTashkeel
  );

  return (
    <Modal
      isOpen={Boolean(surah)}
      onClose={onClose}
      maxWidth="2xl"
      ariaLabel={`تفاصيل إحصاء ${displaySurahName}`}
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h3 className="font-cat-large-h3-resp font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A] truncate">
            {displaySurahName}
          </h3>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            رقم {surah.number} · {surah.isMeccan ? 'مكية' : 'مدنية'} ·{' '}
            {formatStatValue(surah.totalAyahs)} آية · المعيار: {activeStandardName}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق تفاصيل السورة"
          className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-right min-w-0">
        {/* Clean Summary Line */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
          <div>
            <span className="block text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
              إجمالي الوحدات (المعيار النشط)
            </span>
            <strong className="text-lg font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
              {formatStatValue(totalUnits)}
            </strong>
          </div>

          {!isBaselineActive && (
            <>
              <div>
                <span className="block text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                  المعيار الأصلي (الكانوني)
                </span>
                <strong className="text-lg font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                  {formatStatValue(baselineTotal)}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                  الفارق عن الأصلي
                </span>
                <strong
                  className={`text-lg font-mono tabular-nums ${
                    diff === 0
                      ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                      : 'text-[#8C6B37] dark:text-[#C5A16A]'
                  }`}
                >
                  {diff === 0 ? '0 (تطابق)' : `${diff > 0 ? '+' : ''}${formatStatValue(diff)}`}
                </strong>
              </div>
            </>
          )}

          {isBaselineActive && (
            <div>
              <span className="block text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                عدد الفئات المحتسبة
              </span>
              <strong className="text-lg font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {categoryBreakdown.length}
              </strong>
            </div>
          )}
        </div>

        {/* Categories Breakdown Table */}
        <div className="overflow-x-auto rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#EFECE2] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
              <tr>
                <th className="py-2 px-3">#</th>
                <th className="py-2 px-3">الرمز</th>
                <th className="py-2 px-3">الفئة</th>
                <th className="py-2 px-3">التكرار</th>
                <th className="py-2 px-3">النسبة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
              {categoryBreakdown.map((row, idx) => (
                <tr key={row.symbol}>
                  <td className="py-1.5 px-3 font-mono tabular-nums text-[#7B8885]">
                    {idx + 1}
                  </td>
                  <td className="py-1.5 px-3 font-heading font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                    {row.symbol}
                  </td>
                  <td className="py-1.5 px-3 font-medium text-[#0F1419] dark:text-[#F4F0E7]">
                    {row.name}
                  </td>
                  <td className="py-1.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    {formatStatValue(row.count)}
                  </td>
                  <td className="py-1.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                    {row.percentage.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
};
