import React from 'react';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { SurahDivergenceAnalysis } from '../utils/mushafVerseDiff';

interface MushafShiftRibbonProps {
  analysis: SurahDivergenceAnalysis;
  highlightedAyah: number | null;
  highlightedMushaf?: 'kufi' | 'madani';
  highlightedAnchorAyah?: number | null;
  onSelectAyah: (ayahNum: number, mushaf?: 'kufi' | 'madani') => void;
  onJumpNextDiff: () => void;
  onJumpPrevDiff: () => void;
}

export const MushafShiftRibbon: React.FC<MushafShiftRibbonProps> = ({
  analysis,
  highlightedAyah,
  highlightedMushaf,
  highlightedAnchorAyah,
  onSelectAyah,
  onJumpNextDiff,
  onJumpPrevDiff,
}) => {
  const totalVerses = Math.max(analysis.kufiAyahsCount, analysis.madaniAyahsCount);
  if (totalVerses === 0) return null;

  const getVerseStatus = (ayahNum: number) => {
    const kufiInfo = analysis.kufiShiftMap.get(ayahNum);
    if (!kufiInfo) {
      const madaniInfo = analysis.madaniShiftMap.get(ayahNum);
      if (madaniInfo) {
        return {
          mushaf: 'madani' as const,
          bg: 'bg-[#2E6F7E] text-white',
          hasWordDot: madaniInfo.hasWordDiff,
          label: `الآية ${ayahNum} (ورش فقط · تقابل حفص: ${madaniInfo.mappedNumbers.join('، ')})`,
        };
      }
      return {
        mushaf: 'kufi' as const,
        bg: 'bg-[#DED8C9]/40 dark:bg-[#33433F]/40 text-[#7B8885]',
        hasWordDot: false,
        label: `الآية ${ayahNum}`,
      };
    }

    const extraWordLabel = kufiInfo.hasWordDiff
      ? ` · (+${kufiInfo.wordDiffCount} فرق لفظي/رسمي)`
      : '';

    if (kufiInfo.type === 'split') {
      return {
        mushaf: 'kufi' as const,
        bg: 'bg-[#1A5C5C] text-white',
        hasWordDot: kufiInfo.hasWordDiff,
        label: `الآية ${ayahNum}: انقسام فاصلة (تقابل المدني: ${kufiInfo.mappedNumbers.join('، ')})${extraWordLabel}`,
      };
    }

    if (kufiInfo.type === 'merged') {
      return {
        mushaf: 'kufi' as const,
        bg: 'bg-[#2E6F7E] text-white',
        hasWordDot: kufiInfo.hasWordDiff,
        label: `الآية ${ayahNum}: دمج فواصل (ضمن آية ${kufiInfo.mappedNumbers.join('، ')} بالمدني)${extraWordLabel}`,
      };
    }

    if (kufiInfo.type === 'shifted') {
      const sign = kufiInfo.shiftOffset > 0 ? `+${kufiInfo.shiftOffset}` : `${kufiInfo.shiftOffset}`;
      return {
        mushaf: 'kufi' as const,
        bg: 'bg-[#B8935F] text-white',
        hasWordDot: kufiInfo.hasWordDiff,
        label:
          kufiInfo.mappedNumbers.length > 0
            ? `الآية ${ayahNum}: زحزحة بالترقيم (${sign}) تقابل آية ${kufiInfo.mappedNumbers[0]} بالمدني${extraWordLabel}`
            : `الآية ${ayahNum}: ${kufiInfo.badgeLabel}${extraWordLabel}`,
      };
    }

    if (kufiInfo.hasWordDiff) {
      return {
        mushaf: 'kufi' as const,
        bg: 'bg-[#A84B4B] text-white',
        hasWordDot: false,
        label: `الآية ${ayahNum}: مطابقة بالعد مع ${kufiInfo.wordDiffCount} فرق لفظي/قرائي`,
      };
    }

    return {
      mushaf: 'kufi' as const,
      bg: 'bg-[#2E7D5A]/20 text-[#2E7D5A] dark:text-[#52B788] border border-[#2E7D5A]/30',
      hasWordDot: false,
      label: `الآية ${ayahNum}: متطابقة في الفاصلة والعد`,
    };
  };

  const hasDiffs = analysis.divergentAyahNumbers.length > 0;

  return (
    <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-3.5 sm:p-4 space-y-3 shadow-xs">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#C5A16A] rounded-xs" />
          <h4 className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
            خريطة فواصل الآيات ومواضع الاختلاف بالسورة
          </h4>
          <span className="text-[11px] font-mono text-[#7B8885] tabular-nums">
            ({analysis.kufiAyahsCount} حفص · {analysis.madaniAyahsCount} ورش)
          </span>
        </div>

        {hasDiffs && (
          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <span className="text-[11px] font-mono text-[#7B8885] ml-1">
              مواضع الاختلاف:{' '}
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                {analysis.divergentAyahNumbers.length}
              </strong>
            </span>
            <button
              type="button"
              onClick={onJumpPrevDiff}
              className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="الاختلاف السابق"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onJumpNextDiff}
              className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="الاختلاف التالي"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Visual Legend */}
      <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#2E7D5A]/40 border border-[#2E7D5A]" />
          <span>تطابق الفاصلة</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#1A5C5C]" />
          <span>انقسام فاصلة</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#2E6F7E]" />
          <span>دمج فواصل</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#B8935F]" />
          <span>زحزحة بالترقيم</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#A84B4B]" />
          <span>اختلاف لفظي/فرش</span>
        </div>
      </div>

      {/* Verse Minimap Grid */}
      <div className="flex flex-wrap gap-1 p-1 bg-[#F7F4EA]/50 dark:bg-[#121C1B]/50 rounded-[6px] border border-[#DED8C9]/60 dark:border-[#33433F]/60">
        {Array.from({ length: totalVerses }, (_, i) => i + 1).map(ayahNum => {
          const status = getVerseStatus(ayahNum);
          const isSelected =
            status.mushaf === 'madani'
              ? highlightedMushaf === 'madani' && highlightedAnchorAyah === ayahNum
              : highlightedAyah === ayahNum;

          return (
            <button
              key={ayahNum}
              type="button"
              data-ribbon-ayah={ayahNum}
              data-ribbon-mushaf={status.mushaf}
              onClick={() => onSelectAyah(ayahNum, status.mushaf)}
              title={status.label}
              className={`relative h-6 min-w-[24px] px-1 rounded-[3px] text-[10px] font-mono font-bold transition-all cursor-pointer flex items-center justify-center ${status.bg} ${
                isSelected
                  ? 'ring-2 ring-[#0F1419] dark:ring-[#F4F0E7] scale-110 z-10 shadow-xs'
                  : 'hover:opacity-90'
              }`}
            >
              {ayahNum}
              {status.hasWordDot && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -left-0.5 w-1.5 h-1.5 rounded-full bg-[#A84B4B] ring-1 ring-[#FBF9F2]"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
