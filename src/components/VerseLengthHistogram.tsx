import React, { useState, useMemo, useEffect } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  ReferenceLine,
  AreaChart,
  Area
} from 'recharts';

import { SurahData, QuranAyah } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { analyzeTextWithStandard, tokenizeOriginalQuranWords, tokenizeStatisticalUnits, isAnalyticalSplitActive, isWawConjunctionActive } from '../utils/statisticalStandardsEngine';
import { formatSurahName } from '../utils/arabic';
import { ChartMidpointMarker } from './ChartMidpointMarker';
import { ResearchCard } from './ui/ResearchCard';
import { SectionHeader } from './ui/SectionHeader';
import { SegmentedControl } from './ui/SegmentedControl';
import type { SurahVerseLengthsExportSnapshot } from '../export';

interface VerseLengthHistogramProps {
  surah: SurahData;
  ayahs?: QuranAyah[];
  onExportStateChange?: (snapshot: SurahVerseLengthsExportSnapshot) => void;
}

interface LengthBin {
  range: string;
  min: number;
  max: number;
  count: number;
  percentage: number;
}

export type HistogramMetricType = 'words' | 'analyticalUnits' | 'chars';

export interface VerseHistogramSummaryStats {
  mean: number | null;
  median: number | null;
  stdDev: number | null;
  cv: number | null;
  min: number | null;
  max: number | null;
  uniformityText: string;
  uniformitySubtext: string;
}

export function buildVerseLengthFallbackStats(
  surah: SurahData,
  effectiveMetricType: HistogramMetricType
): VerseHistogramSummaryStats {
  if (effectiveMetricType === 'words') {
    const mean = typeof surah.avgAyahLengthWords === 'number' ? surah.avgAyahLengthWords : null;
    const stdDev = typeof surah.verseLengthStdDev === 'number' ? surah.verseLengthStdDev : null;
    const cv = mean !== null && mean > 0 && stdDev !== null
      ? Number(((stdDev / mean) * 100).toFixed(1))
      : null;
    return {
      mean,
      median: null,
      stdDev,
      cv,
      min: typeof surah.ayahs?.shortestAyah?.wordCount === 'number' ? surah.ayahs.shortestAyah.wordCount : null,
      max: typeof surah.ayahs?.longestAyah?.wordCount === 'number' ? surah.ayahs.longestAyah.wordCount : null,
      uniformityText: surah.isUniform ? 'إيقاع فائق التماثل والانتظام' : 'إيقاع تعبيري متدرج التنوع',
      uniformitySubtext: cv !== null && cv < 35 ? 'تناغم إيقاعي عالي' : 'تنوع تركيبي بلاغي'
    };
  }

  if (effectiveMetricType === 'analyticalUnits') {
    const mean = typeof surah.avgAyahLengthAnalyticalUnits === 'number'
      ? surah.avgAyahLengthAnalyticalUnits
      : null;
    const min = typeof surah.ayahs?.shortestAyah?.analyticalUnitCount === 'number'
      ? surah.ayahs.shortestAyah.analyticalUnitCount
      : null;
    const max = typeof surah.ayahs?.longestAyah?.analyticalUnitCount === 'number'
      ? surah.ayahs.longestAyah.analyticalUnitCount
      : null;
    return {
      mean,
      median: null,
      stdDev: null,
      cv: null,
      min,
      max,
      uniformityText: 'غير متاح',
      uniformitySubtext: 'يتطلب بيانات الآيات التفصيلية'
    };
  }

  // 'chars'
  const mean = typeof surah.avgAyahLengthChars === 'number' ? surah.avgAyahLengthChars : null;
  const min = typeof surah.ayahs?.shortestAyah?.charCount === 'number' ? surah.ayahs.shortestAyah.charCount : null;
  const max = typeof surah.ayahs?.longestAyah?.charCount === 'number' ? surah.ayahs.longestAyah.charCount : null;
  return {
    mean,
    median: null,
    stdDev: null,
    cv: null,
    min,
    max,
    uniformityText: 'غير متاح',
    uniformitySubtext: 'يتطلب بيانات الآيات التفصيلية'
  };
}

export function buildVerseLengthFallbackBins(
  surah: SurahData,
  effectiveMetricType: HistogramMetricType
): LengthBin[] {
  if (effectiveMetricType !== 'words') {
    return [];
  }
  return (surah.ayahs?.histogramBins || []).map(b => ({
    ...b,
    percentage: Number(((b.count / Math.max(1, surah.totalAyahs)) * 100).toFixed(1))
  }));
}

export const VerseLengthHistogram: React.FC<VerseLengthHistogramProps> = ({
  surah,
  ayahs = [],
  onExportStateChange
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const { activeProfile } = useStatisticalStandards();

  const isCliticsActive = isAnalyticalSplitActive(activeProfile);
  const isWawConjunction = isWawConjunctionActive(activeProfile);
  const [metricType, setMetricType] = useState<'words' | 'analyticalUnits' | 'chars'>('words');
  const effectiveMetricType: 'words' | 'analyticalUnits' | 'chars' =
    !isCliticsActive && metricType === 'analyticalUnits' ? 'words' : metricType;
  const [viewMode, setViewMode] = useState<'histogram' | 'sequence'>('histogram');

  const unitLabel =
    effectiveMetricType === 'words'
      ? 'كلمة قرآنية'
      : effectiveMetricType === 'analyticalUnits'
      ? 'وحدة تحليلية'
      : 'حرف';

  const unitAxisLabel =
    effectiveMetricType === 'words'
      ? 'الكلمات القرآنية'
      : effectiveMetricType === 'analyticalUnits'
      ? 'الوحدات التحليلية'
      : 'الحروف';

  // Compute lengths array for all ayahs according to active statistical profile
  const verseLengths = useMemo(() => {
    if (ayahs && ayahs.length > 0) {
      return ayahs.map(a => {
        const raw = a.textUthmani || a.textSimple || '';
        const words = tokenizeOriginalQuranWords(raw).length;
        const analyticalUnits = tokenizeStatisticalUnits(raw, activeProfile).length;
        const chars = analyzeTextWithStandard(raw, activeProfile).totalUnits;
        return {
          verseNumber: a.numberInSurah,
          words,
          analyticalUnits,
          chars,
          textUthmani: a.textUthmani
        };
      });
    }
    return [];
  }, [ayahs, activeProfile]);

  // Statistical calculations
  const stats = useMemo<VerseHistogramSummaryStats>(() => {
    const vals = verseLengths.map(v =>
      effectiveMetricType === 'words'
        ? v.words
        : effectiveMetricType === 'analyticalUnits'
        ? v.analyticalUnits
        : v.chars
    );
    if (vals.length === 0) {
      return buildVerseLengthFallbackStats(surah, effectiveMetricType);
    }

    const n = vals.length;
    const sum = vals.reduce((a, b) => a + b, 0);
    const mean = Number((sum / n).toFixed(2));

    const sorted = [...vals].sort((a, b) => a - b);
    const median = n % 2 === 0 ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2 : sorted[Math.floor(n / 2)];

    const variance = vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
    const stdDev = Number(Math.sqrt(variance).toFixed(2));
    const cv = mean > 0 ? Number(((stdDev / mean) * 100).toFixed(1)) : 0;

    let uniformityText = 'إيقاع فائق التماثل والانتظام';
    if (cv > 65) {
      uniformityText = 'تنوع تركيبي ومقاطع ممتدة';
    } else if (cv > 35) {
      uniformityText = 'إيقاع متدرج ومتوازن';
    }

    return {
      mean,
      median,
      stdDev,
      cv,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      uniformityText,
      uniformitySubtext: cv < 35 ? 'تناغم إيقاعي عالي' : 'تنوع تركيبي بلاغي'
    };
  }, [verseLengths, effectiveMetricType, surah]);

  // Generate dynamic histogram bins based on values
  const binsData = useMemo(() => {
    if (verseLengths.length === 0) {
      return buildVerseLengthFallbackBins(surah, effectiveMetricType);
    }

    const vals = verseLengths.map(v =>
      effectiveMetricType === 'words'
        ? v.words
        : effectiveMetricType === 'analyticalUnits'
        ? v.analyticalUnits
        : v.chars
    );
    const maxVal = Math.max(...vals);

    let binStep = 5;
    if (effectiveMetricType === 'words' || effectiveMetricType === 'analyticalUnits') {
      if (maxVal > 80) binStep = 15;
      else if (maxVal > 40) binStep = 10;
      else if (maxVal > 20) binStep = 5;
      else binStep = 3;
    } else {
      if (maxVal > 400) binStep = 60;
      else if (maxVal > 200) binStep = 30;
      else if (maxVal > 100) binStep = 20;
      else binStep = 10;
    }

    const numBins = Math.min(12, Math.max(4, Math.ceil(maxVal / binStep)));
    const bins: LengthBin[] = [];

    for (let i = 0; i < numBins; i++) {
      const min = i * binStep + 1;
      const max = (i + 1) * binStep;
      const count = vals.filter(v => v >= min && v <= max).length;
      const rangeLabel = i === numBins - 1 && max < maxVal 
        ? `${min}+` 
        : `${min}-${max}`;

      bins.push({
        range: rangeLabel,
        min,
        max,
        count,
        percentage: Number(((count / vals.length) * 100).toFixed(1))
      });
    }

    return bins;
  }, [verseLengths, effectiveMetricType, surah]);

  useEffect(() => {
    if (!onExportStateChange) return;
    onExportStateChange({
      metricType: effectiveMetricType,
      viewMode,
      unitLabel,
      mean: stats.mean,
      median: stats.median,
      stdDev: stats.stdDev,
      cv: stats.cv,
      min: stats.min,
      max: stats.max,
      bins: binsData,
      verseLengths,
    });
  }, [onExportStateChange, effectiveMetricType, viewMode, unitLabel, stats, binsData, verseLengths]);

  const metricOptions: Array<{ value: 'words' | 'analyticalUnits' | 'chars'; label: string }> = [
    { value: 'words', label: 'الكلمات القرآنية' },
    ...(isCliticsActive
      ? [{ value: 'analyticalUnits' as const, label: isWawConjunction ? 'وحدات (فصل الواو المتصلة)' : 'الوحدات التحليلية' }]
      : []),
    { value: 'chars', label: 'الحروف' },
  ];

  const viewOptions: Array<{ value: 'histogram' | 'sequence'; label: string }> = [
    { value: 'histogram', label: 'مدرج تكراري' },
    ...(verseLengths.length > 0 ? [{ value: 'sequence' as const, label: 'المسار المتسلسل' }] : []),
  ];

  const maxBinCount = useMemo(
    () => (binsData.length > 0 ? Math.max(...binsData.map(b => b.count)) : 0),
    [binsData]
  );

  const axisColor = isLight ? '#53605E' : '#8B9B96';
  const tooltipStyle: React.CSSProperties = {
    backgroundColor: isLight ? '#FFFFFF' : '#162C29',
    borderColor: isLight ? '#DED8C9' : '#33433F',
    borderRadius: '6px',
    color: isLight ? '#0F1419' : '#F4F0E7',
    fontSize: 'var(--font-small-base)',
    fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
    textAlign: 'right',
    direction: 'rtl',
    boxShadow: isLight ? '0 4px 12px rgba(15, 20, 25, 0.08)' : 'none',
  };

  return (
    <ResearchCard withCorners padding="md" className="space-y-4">
      {/* Header & Controls */}
      <SectionHeader
        title="المدرج الإحصائي لتوزيع أطوال الآيات"
        subtitle={`تحليل النزعة المركزية والتشتت لبيان انتظام الإيقاع في ${formatSurahName(surah.name)}`}
        className="mb-0"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              size="sm"
              options={metricOptions}
              value={effectiveMetricType}
              onChange={setMetricType}
            />
            {viewOptions.length > 1 && (
              <SegmentedControl
                size="sm"
                options={viewOptions}
                value={viewMode}
                onChange={setViewMode}
              />
            )}
          </div>
        }
      />

      {/* Statistical Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
            المتوسط الحسابي (μ)
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
            {stats.mean !== null ? `${stats.mean}` : 'غير متاح'}
            {stats.mean !== null && (
              <span className="text-[10px] font-sans-arabic font-normal text-[#7B8885] dark:text-[#8B9B96] mr-1">
                {unitLabel}
              </span>
            )}
          </div>
          <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            معدل طول الآية
          </div>
        </div>

        <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
            الوسيط الإحصائي (M)
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
            {stats.median !== null ? `${stats.median}` : 'غير متاح'}
            {stats.median !== null && (
              <span className="text-[10px] font-sans-arabic font-normal text-[#7B8885] dark:text-[#8B9B96] mr-1">
                {unitLabel}
              </span>
            )}
          </div>
          <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            القيمة المنصفة للأطوال
          </div>
        </div>

        <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
            الانحراف المعياري (σ)
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
            {stats.stdDev !== null ? `± ${stats.stdDev}` : 'غير متاح'}
          </div>
          <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            تشتت الأطوال حول الوسط
          </div>
        </div>

        <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] font-sans-arabic font-medium text-[#8C6B37] dark:text-[#C5A16A]">
            معامل التشتت (CV)
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A] mt-0.5">
            {stats.cv !== null ? `${stats.cv}%` : 'غير متاح'}
          </div>
          <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            نسبة الانحراف للمتوسط
          </div>
        </div>

        <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
            المدى (الأدنى ← الأقصى)
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] mt-0.5">
            {stats.min !== null && stats.max !== null ? `${stats.min} ← ${stats.max}` : 'غير متاح'}
          </div>
          <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
            {unitLabel}
          </div>
        </div>

        <div className="p-3 rounded-[6px] bg-[#E8F1EF] dark:bg-[#163331] border border-[#1A5C5C]/25 dark:border-[#2B7470]/40">
          <div className="text-[11px] font-sans-arabic font-semibold text-[#1A5C5C] dark:text-[#79A9A0]">
            مؤشر الانتظام
          </div>
          <div className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] mt-1 leading-snug">
            {stats.uniformityText}
          </div>
          <div className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {stats.uniformitySubtext}
          </div>
        </div>
      </div>

      {/* Chart Section */}
      <div className="bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F] rounded-[6px] p-3 sm:p-4">
        {viewMode === 'histogram' ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mb-3">
              <span>الفئات الإحصائية (طول الآية بـ {unitAxisLabel})</span>
              <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-semibold">عدد الآيات في كل فئة</span>
            </div>

            {binsData.length === 0 ? (
              <div className="h-60 w-full flex items-center justify-center text-xs font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                توزيع الفئات غير متاح لمقياس {unitAxisLabel} عند غياب بيانات الآيات التفصيلية
              </div>
            ) : (
              <div className="h-60 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={binsData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                    <XAxis
                      dataKey="range"
                      stroke={axisColor}
                      fontSize={10}
                    />
                    <YAxis
                      stroke={axisColor}
                      fontSize={10}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: unknown, _name: unknown, item: { payload?: LengthBin }) => [
                        `${val} آية (${item?.payload?.percentage ?? 0}% من السورة)`,
                        'العدد'
                      ]}
                      labelFormatter={(lbl) => `فئة الطول: ${lbl} ${unitLabel}`}
                    />
                    <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                      {binsData.map((entry, index) => {
                        const isDominant = entry.count > 0 && entry.count === maxBinCount;
                        return (
                          <Cell
                            key={`cell-bin-${index}`}
                            fill={
                              isDominant
                                ? (isLight ? '#B8935F' : '#C5A16A')
                                : entry.count > 0
                                  ? (isLight ? '#1A5C5C' : '#2B7470')
                                  : (isLight ? '#DED8C9' : '#1B302D')
                            }
                          />
                        );
                      })}
                    </Bar>
                    {binsData.length > 0 && (
                      <ChartMidpointMarker
                        y={Math.round(Math.max(maxBinCount, 1) / 2)}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mb-3">
              <span className="font-mono tabular-nums">مسار أطوال الآيات المتسلسل (1 – {surah.totalAyahs})</span>
              <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-semibold">تغيّر الطول عبر متن السورة</span>
            </div>

            <div className="h-60 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={verseLengths} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <XAxis
                    dataKey="verseNumber"
                    stroke={axisColor}
                    fontSize={10}
                    tickFormatter={(v) => `آية ${v}`}
                  />
                  <YAxis
                    stroke={axisColor}
                    fontSize={10}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: unknown) => [
                      `${val} ${unitLabel}`,
                      'طول الآية'
                    ]}
                    labelFormatter={(v) => `الآية رقم ${v}`}
                  />
                  {stats.mean !== null && (
                    <ReferenceLine
                      y={stats.mean}
                      stroke={isLight ? '#8C6B37' : '#C5A16A'}
                      strokeDasharray="3 3"
                      label={{
                        value: `المتوسط μ = ${stats.mean}`,
                        fill: isLight ? '#8C6B37' : '#C5A16A',
                        fontSize: 10,
                        position: 'insideTopLeft'
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey={effectiveMetricType === 'words' ? 'words' : effectiveMetricType === 'analyticalUnits' ? 'analyticalUnits' : 'chars'}
                    stroke={isLight ? '#1A5C5C' : '#2B7470'}
                    fill={isLight ? 'rgba(26, 92, 92, 0.16)' : 'rgba(43, 116, 112, 0.22)'}
                    strokeWidth={2}
                  />
                  {verseLengths.length > 0 && (
                    <ChartMidpointMarker
                      y={Math.round((stats.max || 1) / 2)}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {viewMode === 'histogram' && (
          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-center mt-2 flex flex-wrap items-center justify-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#B8935F] dark:bg-[#C5A16A] inline-block" />
              <span>الفئة الأكثر شيوعاً (المنوال)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1A5C5C] dark:bg-[#2B7470] inline-block" />
              <span>الفئات الفرعية</span>
            </span>
          </div>
        )}
      </div>
    </ResearchCard>
  );
};
