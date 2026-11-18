import React from 'react';
import { BookOpen, GitCompare, Sparkles, TrendingUp } from 'lucide-react';
import { SurahData } from '../types';
import { formatSurahName, formatStatValue } from '../utils/arabic';
import { getSurahClusterDisplayInfo } from '../data/sahabaClusters';
import { MathTooltip } from './MathTooltip';
import { ManuscriptCorner } from './ui/ManuscriptCorner';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { isAnalyticalSplitActive } from '../utils/statisticalStandardsEngine';

export interface SurahCardProps {
  surah: SurahData;
  topLetters: [string, number][];
  onSelectSurah: (surah: SurahData) => void;
  onCompareWith: (surahNumber: number) => void;
  onOpenInReader?: (surahNumber: number) => void;
}

export const SurahCard: React.FC<SurahCardProps> = ({
  surah,
  topLetters,
  onSelectSurah,
  onCompareWith,
  onOpenInReader
}) => {
  const { activeProfile } = useStatisticalStandards();
  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const effectiveWords = isSplitActive ? (surah.totalAnalyticalUnits ?? surah.totalWords) : surah.totalWords;
  const effectiveTTR = isSplitActive ? (surah.analyticalVocabularyDiversity ?? surah.vocabularyDiversity) : surah.vocabularyDiversity;
  const effectiveAvgAyah = isSplitActive ? (surah.avgAyahLengthAnalyticalUnits ?? surah.avgAyahLengthWords) : surah.avgAyahLengthWords;
  const clusterInfo = getSurahClusterDisplayInfo(surah.number);
  const isMeccan = surah.isMeccan;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelectSurah(surah)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectSurah(surah);
        }
      }}
      className="relative w-full max-w-full min-w-0 bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-3.5 sm:p-4 hover:border-[#1A5C5C]/60 dark:hover:border-[#C5A16A]/60 transition-all cursor-pointer shadow-xs flex flex-col justify-between group overflow-hidden select-none focus:outline-hidden focus:ring-1 focus:ring-[#1A5C5C]"
    >
      <ManuscriptCorner position="top-right" size={10} color="#B8935F" />
      <ManuscriptCorner position="bottom-left" size={10} color="#B8935F" />

      {/* Zone 1: Header Meta (Number Medallion, Name, Transliteration, Type & Cluster) */}
      <div>
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2.5">
            {/* Number Medallion inspired by Letter Medallion */}
            <div 
              className={`w-9 h-9 rounded-[6px] border flex flex-col items-center justify-center shrink-0 shadow-2xs transition-transform group-hover:scale-105 ${
                isMeccan
                  ? 'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#2B7470]/25 dark:text-[#85C4BE] border-[#1A5C5C]/30'
                  : 'bg-[#B8935F]/15 text-[#8C6B37] dark:bg-[#C5A16A]/20 dark:text-[#C5A16A] border-[#B8935F]/35'
              }`}
              title={`سورة رقم ${surah.number} في الترتيب المصحفي`}
            >
              <span className="font-mono font-black text-xs leading-none">
                {surah.number}
              </span>
              <span className="text-[8px] font-sans opacity-80 leading-none mt-0.5">
                {isMeccan ? 'مكية' : 'مدنية'}
              </span>
            </div>

            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-[4px] font-sans-arabic font-medium border ${
                    isMeccan
                      ? 'bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20 text-[#1A5C5C] dark:text-[#79A9A0] border-[#1A5C5C]/30'
                      : 'bg-[#B8935F]/10 dark:bg-[#C5A16A]/20 text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/30'
                  }`}
                >
                  {isMeccan ? 'مكية' : 'مدنية'}
                </span>

                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic bg-[#F7F4EA] dark:bg-[#121C1B]"
                  title={clusterInfo.tooltip}
                >
                  {clusterInfo.shortLabel}
                </span>
              </div>
              <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono block mt-0.5">
                {surah.englishName}
              </span>
            </div>
          </div>

          {/* Quick Corner Badge: Letter Completeness Status */}
          {surah.letters.absentCount === 0 ? (
            <span 
              className="text-[9px] font-sans font-bold px-1.5 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#2B7470]/25 dark:text-[#85C4BE] border border-[#1A5C5C]/25 whitespace-nowrap"
              title="سورة جامعة لكافة الحروف الهجائية الـ 28"
            >
              كاملة الحروف
            </span>
          ) : (
            <span 
              className="text-[9px] font-sans font-medium px-1.5 py-0.5 rounded-[4px] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] border border-[#DED8C9] dark:border-[#33433F] whitespace-nowrap"
              title={`تخلو السورة من ${surah.letters.absentCount} حرفاً هجائياً`}
            >
              تخلو من {surah.letters.absentCount}
            </span>
          )}
        </div>

        {/* Surah Name in Classical Typography */}
        <div className="mb-3">
          <h3 className="font-heading font-bold text-xl text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] transition-colors leading-tight">
            {formatSurahName(surah.name)}
          </h3>
        </div>

        {/* Zone 2: Core Statistical Metric Grid (3-Column Layout strictly maintained for tests) */}
        <div className="grid grid-cols-3 gap-1.5 mb-3 text-center bg-[#F7F4EA] dark:bg-[#121C1B] p-2 rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D]">
          <div className="p-1 rounded-[4px]">
            <MathTooltip metricId="totalAyahs" value={`${surah.totalAyahs} آية`} showUnderline={true} as="span">
              <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] font-sans-arabic mb-0.5">الآيات</span>
            </MathTooltip>
            <span className="block font-mono font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
              {surah.totalAyahs}
            </span>
          </div>
          <div className="p-1 rounded-[4px] border-x border-[#E8E2D6] dark:border-[#23302D]">
            <MathTooltip metricId="totalWords" value={`${effectiveWords.toLocaleString()} ${isSplitActive ? 'وحدة كلامية' : 'كلمة قرآنية'}`} showUnderline={true} as="span">
              <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] font-sans-arabic mb-0.5">{isSplitActive ? 'وحدة كلامية' : 'كلمة قرآنية'}</span>
            </MathTooltip>
            <span className="block font-mono font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
              {effectiveWords.toLocaleString()}
            </span>
          </div>
          <div className="p-1 rounded-[4px]">
            <MathTooltip metricId="totalChars" value={`${surah.totalChars.toLocaleString()} وحدة حرفية`} showUnderline={true} as="span">
              <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] font-sans-arabic mb-0.5">الحروف</span>
            </MathTooltip>
            <span className="block font-mono font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
              {surah.totalChars.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Zone 3: Analytical Linguistic & Structural Indicators */}
        <div className="space-y-1.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] border-t border-[#E8E2D6] dark:border-[#23302D] pt-2 mb-3">
          {/* TTR Diversity Metric (Contract requires metricId="ttr" and {surah.vocabularyDiversity}%) */}
          <div className="flex items-center justify-between">
            <MathTooltip metricId="ttr" value={`${effectiveTTR}%`} showUnderline={true} as="span">
              <span>تنوع المفردات (TTR):</span>
            </MathTooltip>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                {effectiveTTR}%
              </span>
            </div>
          </div>

          {/* Average Ayah Length */}
          <div className="flex items-center justify-between">
            <MathTooltip metricId="avgAyahLengthWords" value={`${effectiveAvgAyah} ${isSplitActive ? 'وحدة/آية' : 'كلمة/آية'}`} showUnderline={true} as="span">
              <span>متوسط الآية:</span>
            </MathTooltip>
            <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
              {effectiveAvgAyah} {isSplitActive ? 'و' : 'ك'}
            </span>
          </div>

          {/* Absent Letters */}
          <div className="flex items-center justify-between">
            <MathTooltip metricId="absentLetters" value={surah.letters.absentCount > 0 ? `${surah.letters.absentCount} حروف` : 'كاملة (0 حروف غائبة)'} showUnderline={true} as="span">
              <span>الحروف الغائبة:</span>
            </MathTooltip>
            <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
              {surah.letters.absentCount > 0 ? `${surah.letters.absentCount} حروف` : 'كاملة (0)'}
            </span>
          </div>
        </div>

        {/* Zone 4: Top 3 Letters Frequency Ranking */}
        {topLetters.length > 0 && (
          <div className="mb-3 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
            <div className="flex items-center justify-between mb-1.5 text-[11px] font-sans-arabic">
              <span className="font-bold text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#B8935F]" />
                الحروف الأكثر تردداً:
              </span>
              <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] font-mono">
                أعلى {topLetters.length}
              </span>
            </div>

            <div 
              className="grid gap-1.5"
              style={{ gridTemplateColumns: `repeat(${Math.min(topLetters.length, 3)}, minmax(0, 1fr))` }}
            >
              {topLetters.map(([char, pct], idx) => {
                const count = surah.letters?.plainCounts?.[char];
                const formattedPct = typeof pct === 'number' ? Number(pct.toFixed(2)) : pct;

                return (
                  <div
                    key={char}
                    className="flex flex-col items-center justify-center p-1.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#2E423E] hover:border-[#1A5C5C]/50 dark:hover:border-[#C5A16A]/50 transition-colors"
                    title={`حرف «${char}»: ورد ${count ? count.toLocaleString() : 0} مرة بنسبة ${formattedPct}% في ${formatSurahName(surah.name)}`}
                  >
                    <div className="flex items-center gap-1 mb-0.5">
                      <span className="font-heading font-bold text-base text-[#0F1419] dark:text-[#F4F0E7] leading-none">
                        {char}
                      </span>
                      <span className="text-[9px] font-mono font-bold px-1 rounded-[3px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#C5A16A]/15 dark:text-[#C5A16A]">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="flex flex-col items-center">
                      <span className="font-mono text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] tabular-nums" dir="ltr">
                        {formattedPct}%
                      </span>
                      {count !== undefined && (
                        <span className="text-[9px] font-mono text-[#7B8885] dark:text-[#7D8C87] tabular-nums mt-0.5">
                          ({count.toLocaleString()})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Zone 5: Card Action Toolbar */}
      <div
        className="flex items-center justify-between gap-1.5 pt-2.5 border-t border-[#DED8C9] dark:border-[#33433F] shrink-0 mt-1"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] font-sans-arabic group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] transition-colors flex items-center gap-1">
          <span>انقر لتفصيل السورة</span>
          <span className="transition-transform group-hover:-translate-x-0.5">←</span>
        </span>

        <div className="flex items-center gap-1">
          {onOpenInReader && (
            <button
              type="button"
              onClick={() => onOpenInReader(surah.number)}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#1C3331] transition-colors cursor-pointer"
              title="فتح في قراءة المصحف"
              aria-label={`فتح ${formatSurahName(surah.name)} في المصحف`}
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onCompareWith(surah.number)}
            className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#1C3331] transition-colors cursor-pointer"
            title="مقارنة مع سورة أخرى"
            aria-label={`مقارنة ${formatSurahName(surah.name)} مع سورة أخرى`}
          >
            <GitCompare className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
