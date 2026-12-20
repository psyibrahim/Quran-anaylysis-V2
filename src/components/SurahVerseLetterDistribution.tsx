import React, { useState, useMemo, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine
} from 'recharts';
import {
  ChevronLeft,
  ChevronRight,
  X
} from 'lucide-react';
import { QuranAyah } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import {
  analyzeVerseLetterDistribution,
  VerseLetterDensityItem
} from '../utils/verseLetterAnalysis';
import { formatSurahName } from '../utils/arabic';
import { ResearchCard } from './ui/ResearchCard';
import { SectionHeader } from './ui/SectionHeader';
import { SegmentedControl } from './ui/SegmentedControl';
import { VerseNumberMedallion } from './ui/VerseNumberMedallion';
import type { SurahVerseLettersExportSnapshot } from '../export';

interface SurahVerseLetterDistributionProps {
  ayahs: QuranAyah[];
  surahName: string;
  surahNumber: number;
  onExportStateChange?: (snapshot: SurahVerseLettersExportSnapshot) => void;
}

const DEFAULT_ARABIC_LETTERS = [
  'ALL',
  'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر',
  'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف',
  'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
];

export const SurahVerseLetterDistribution: React.FC<SurahVerseLetterDistributionProps> = ({
  ayahs,
  surahName,
  surahNumber,
  onExportStateChange
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile } = useStatisticalStandards();

  const [selectedLetter, setSelectedLetter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'verse-order' | 'frequency-desc' | 'frequency-asc'>('verse-order');
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number>(0);
  const [selectedVerseDetail, setSelectedVerseDetail] = useState<VerseLetterDensityItem | null>(null);

  useEffect(() => {
    setActiveSegmentIndex(0);
    setSelectedVerseDetail(null);
  }, [surahNumber]);

  const availableLetters = useMemo(() => {
    if (activeProfile?.categories && activeProfile.categories.length > 0) {
      return ['ALL', ...activeProfile.categories.map(c => c.symbol)];
    }
    return DEFAULT_ARABIC_LETTERS;
  }, [activeProfile]);

  const analysis = useMemo(() => {
    return analyzeVerseLetterDistribution(ayahs, selectedLetter, sortBy, activeProfile);
  }, [ayahs, selectedLetter, sortBy, activeProfile]);

  useEffect(() => {
    if (!onExportStateChange) return;
    onExportStateChange({
      selectedLetter,
      letterLabel: selectedLetter === 'ALL' ? 'الكل (كثافة الآية)' : `حرف «${selectedLetter}»`,
      sortBy,
      totalOccurrences: analysis.totalOccurrences,
      versesWithLetter: analysis.versesWithLetter,
      versesWithoutLetter: analysis.versesWithoutLetter,
      maxOccurrenceInSingleVerse: analysis.maxOccurrenceInSingleVerse,
      peakVerseNumber: analysis.peakVerseNumber,
      averagePerVerse: analysis.averagePerVerse,
      totalAyahs: ayahs.length,
      items: analysis.items.map((item) => ({
        verseNumber: item.verseNumber,
        letterCount: item.letterCount,
        totalLettersInVerse: item.totalLettersInVerse,
        wordCount: item.wordCount,
        analyticalUnitCount: item.analyticalUnitCount,
        densityPercentage: item.densityPercentage,
        textUthmani: item.textUthmani,
        isPeak: item.isPeak,
      })),
    });
  }, [onExportStateChange, analysis, selectedLetter, sortBy, ayahs.length]);

  // For long surahs (> 60 ayahs), paginate into 50-ayah segments when ordered sequentially
  const pageSize = 50;
  const isSegmented = ayahs.length > 60 && sortBy === 'verse-order';
  const totalSegments = isSegmented ? Math.ceil(analysis.items.length / pageSize) : 1;

  const displayedItems = useMemo(() => {
    if (!isSegmented) return analysis.items;
    const start = activeSegmentIndex * pageSize;
    return analysis.items.slice(start, start + pageSize);
  }, [analysis.items, isSegmented, activeSegmentIndex]);

  const headerSubtitle =
    selectedLetter === 'ALL'
      ? `تتبع كثافة الحروف آية بآية في ${formatSurahName(surahName)}`
      : `مسار تكرار حرف «${selectedLetter}» عبر آيات ${formatSurahName(surahName)}`;

  return (
    <ResearchCard withCorners padding="md" className="space-y-5">
      <SectionHeader
        title="توزيع الحروف عبر الآيات"
        subtitle={headerSubtitle}
        className="mb-0"
        action={
          <SegmentedControl
            size="sm"
            value={sortBy}
            onChange={(val) => {
              setSortBy(val);
              setActiveSegmentIndex(0);
            }}
            options={[
              { value: 'verse-order', label: 'تسلسل الآيات' },
              { value: 'frequency-desc', label: 'الأعلى تكراراً' },
              { value: 'frequency-asc', label: 'الأدنى تكراراً' },
            ]}
          />
        }
      />

      {/* Letter Selector Bar */}
      <div className="space-y-2">
        <div className="text-xs font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
          اختر الحرف المراد تتبع مساره:
        </div>

        <div className="flex flex-wrap gap-1.5 p-2 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
          {availableLetters.map(char => {
            const isAll = char === 'ALL';
            const active = selectedLetter === char;
            return (
              <button
                key={char}
                type="button"
                onClick={() => {
                  setSelectedLetter(char);
                  setSelectedVerseDetail(null);
                  setActiveSegmentIndex(0);
                }}
                className={`px-2.5 py-1 rounded-[6px] text-xs transition-colors cursor-pointer ${
                  isAll ? 'font-sans-arabic' : 'font-heading text-sm min-w-[30px]'
                } ${
                  active
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold shadow-2xs'
                    : 'bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] border border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]/60'
                }`}
              >
                {isAll ? 'الكل (كثافة الآية)' : char}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Summary Metric Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
          <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
            إجمالي التكرار
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
            {analysis.totalOccurrences.toLocaleString('en-US')}
          </div>
          <div className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            في مجموع السورة
          </div>
        </div>

        <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
          <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
            الآيات الحاوية للحرف
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
            {analysis.versesWithLetter.toLocaleString('en-US')} / {ayahs.length.toLocaleString('en-US')}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            {((analysis.versesWithLetter / Math.max(1, ayahs.length)) * 100).toFixed(1)}% من الآيات
          </div>
        </div>

        <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
          <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
            ذروة الكثافة بالآية
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A] mt-0.5">
            {analysis.maxOccurrenceInSingleVerse.toLocaleString('en-US')} مرة
          </div>
          <div className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            في الآية {analysis.peakVerseNumber}
          </div>
        </div>

        <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
          <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
            المعدل لكل آية
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
            {analysis.averagePerVerse}
          </div>
          <div className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            حرف / آية واحدة
          </div>
        </div>
      </div>

      {/* Segment Pagination Controls (for long surahs) */}
      {isSegmented && (
        <div className="flex items-center justify-between px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-xs">
          <span className="font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
            المقطع المعروض: الآيات{' '}
            <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
              {activeSegmentIndex * pageSize + 1}–{Math.min(ayahs.length, (activeSegmentIndex + 1) * pageSize)}
            </strong>{' '}
            من {ayahs.length.toLocaleString('en-US')}
          </span>
          <div className="flex items-center gap-1.5 font-mono">
            <button
              type="button"
              onClick={() => setActiveSegmentIndex(p => Math.max(0, p - 1))}
              disabled={activeSegmentIndex === 0}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#192826] transition-colors disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              title="المقطع السابق"
              aria-label="المقطع السابق"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-bold tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
              {activeSegmentIndex + 1} / {totalSegments}
            </span>
            <button
              type="button"
              onClick={() => setActiveSegmentIndex(p => Math.min(totalSegments - 1, p + 1))}
              disabled={activeSegmentIndex === totalSegments - 1}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#192826] transition-colors disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              title="المقطع التالي"
              aria-label="المقطع التالي"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Bar Chart */}
      <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] p-3 sm:p-4 space-y-2.5">
        <div className="h-64 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={displayedItems}
              margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
              onClick={(e: any) => {
                if (e && e.activePayload && e.activePayload.length > 0) {
                  setSelectedVerseDetail(e.activePayload[0].payload as VerseLetterDensityItem);
                }
              }}
            >
              <XAxis
                dataKey="verseNumber"
                stroke={isLight ? '#7B8885' : '#7D8C87'}
                fontSize={10}
                tickFormatter={(num) => `آية ${num}`}
                interval={displayedItems.length > 30 ? Math.ceil(displayedItems.length / 15) : 0}
              />
              <YAxis
                stroke={isLight ? '#7B8885' : '#7D8C87'}
                fontSize={10}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isLight ? '#FFFFFF' : '#162C29',
                  borderColor: isLight ? '#DED8C9' : '#33433F',
                  borderRadius: '6px',
                  color: isLight ? '#0F1419' : '#F4F0E7',
                  fontSize: 'var(--font-small-label)',
                  fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                  textAlign: 'right',
                  direction: 'rtl',
                  boxShadow: isLight ? '0 4px 10px -2px rgba(15,20,25,0.08)' : 'none'
                }}
                formatter={(val: any, _name: any, item: any) => {
                  const p = item.payload as VerseLetterDensityItem;
                  return [
                    `${val} مرة (${p.densityPercentage}% من حروف الآية)`,
                    selectedLetter === 'ALL' ? 'إجمالي الحروف' : `تكرار حرف ${selectedLetter}`
                  ];
                }}
                labelFormatter={(v) => `الآية رقم ${v}`}
              />
              <ReferenceLine
                y={analysis.averagePerVerse}
                stroke={isLight ? '#B8935F' : '#C5A16A'}
                strokeDasharray="3 3"
                label={{
                  value: `المتوسط: ${analysis.averagePerVerse}`,
                  fill: isLight ? '#8C6B37' : '#C5A16A',
                  fontSize: 10,
                  position: 'insideTopLeft'
                }}
              />
              <Bar
                dataKey="letterCount"
                radius={[2, 2, 0, 0]}
                cursor="pointer"
              >
                {displayedItems.map((entry, index) => {
                  let fillColor = isLight ? '#1A5C5C' : '#2B7470';
                  if (entry.isPeak) {
                    fillColor = isLight ? '#B8935F' : '#C5A16A';
                  } else if (entry.letterCount === 0) {
                    fillColor = isLight ? '#E8E2D6' : '#23302D';
                  } else if (entry.densityPercentage > 20) {
                    fillColor = isLight ? '#2B7470' : '#4FB7B2';
                  }
                  return <Cell key={`cell-verse-${index}`} fill={fillColor} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] pt-1 border-t border-[#E8E2D6] dark:border-[#23302D]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#B8935F] dark:bg-[#C5A16A] inline-block" />
            <span>الذروة التكرارية</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#2B7470] dark:bg-[#4FB7B2] inline-block" />
            <span>كثافة مرتفعة (&gt;20٪)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1A5C5C] dark:bg-[#2B7470] inline-block" />
            <span>كثافة اعتيادية</span>
          </span>
          <span className="text-[#B8935F] dark:text-[#C5A16A] hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-[#1A5C5C] dark:text-[#C5A16A] hidden sm:inline">
            انقر على أي عمود لمعاينة نص الآية
          </span>
        </div>
      </div>

      {/* Selected Verse Preview */}
      {selectedVerseDetail && (
        <div className="p-3.5 sm:p-4 rounded-[8px] border border-[#B8935F]/45 dark:border-[#C5A16A]/40 bg-[#F7F4EA] dark:bg-[#101817] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-sans-arabic font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
              <VerseNumberMedallion number={selectedVerseDetail.verseNumber} size="sm" />
              <span>معاينة الآية {selectedVerseDetail.verseNumber}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                <span>{selectedVerseDetail.letterCount} مرة</span>
                <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                <span>{selectedVerseDetail.densityPercentage}% من حروف الآية</span>
                <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                <span>{selectedVerseDetail.wordCount} كلمات</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVerseDetail(null)}
                className="p-1 rounded-[4px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#EFECE2] dark:hover:bg-[#172322] transition-colors cursor-pointer"
                title="إغلاق المعاينة"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            className="quran-ayah-container p-3.5 sm:p-4 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] font-quran text-lg leading-[2.2] sm:leading-[2.5] text-right text-[#0F1419] dark:text-[#F4F0E7] select-text"
            dir="rtl"
          >
            {selectedVerseDetail.textUthmani}{' '}
            <span className="inline-block mr-1 text-[#8C6B37] dark:text-[#C5A16A] text-sm font-mono font-bold select-none" dir="ltr">
              ﴿{selectedVerseDetail.verseNumber}﴾
            </span>
          </div>
        </div>
      )}
    </ResearchCard>
  );
};

