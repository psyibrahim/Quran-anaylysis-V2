import React, { useMemo } from 'react';
import {
  BarChart3
} from 'lucide-react';
import { MacroStatsData, LetterStatsData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { MathTooltip } from './MathTooltip';
import { ChartMidpointMarker } from './ChartMidpointMarker';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { ManuscriptCorner } from './ui/ManuscriptCorner';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useSafeQuranCorpus } from '../context/QuranCorpusContext';
import { isAnalyticalSplitActive, getWordTokenizationLabel } from '../utils/statisticalStandardsEngine';
import { ExportMenu } from './export/ExportMenu';
import {
  buildMeccanMedinanExportPayload,
  type ExportScopeOption,
} from '../export';

interface MeccanMedinanLabProps {
  macroStats: MacroStatsData;
  letterStats: LetterStatsData;
}

const MeccanMedinanLabComponent: React.FC<MeccanMedinanLabProps> = ({
  macroStats,
  letterStats
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile } = useStatisticalStandards();
  const corpusCtx = useSafeQuranCorpus();
  const activeMushaf = corpusCtx?.activeMushaf ?? 'kufi';
  const activeMeta = corpusCtx?.activeMeta;
  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const tokenizationLabel = getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy);
  const { meccan, medinan } = macroStats;

  const mecWords = isSplitActive ? (meccan.totalAnalyticalUnits ?? meccan.totalWords) : meccan.totalWords;
  const medWords = isSplitActive ? (medinan.totalAnalyticalUnits ?? medinan.totalWords) : medinan.totalWords;
  const mecAvgAyah = isSplitActive ? (meccan.avgAyahLengthAnalyticalUnits ?? meccan.avgAyahLengthWords) : meccan.avgAyahLengthWords;
  const medAvgAyah = isSplitActive ? (medinan.avgAyahLengthAnalyticalUnits ?? medinan.avgAyahLengthWords) : medinan.avgAyahLengthWords;
  const mecTTR = isSplitActive ? (meccan.avgAnalyticalVocabDiversity ?? meccan.avgVocabDiversity) : meccan.avgVocabDiversity;
  const medTTR = isSplitActive ? (medinan.avgAnalyticalVocabDiversity ?? medinan.avgVocabDiversity) : medinan.avgVocabDiversity;

  const mecAvgVerses = meccan.surahsCount > 0 ? Math.round(meccan.totalVerses / meccan.surahsCount) : 0;
  const medAvgVerses = medinan.surahsCount > 0 ? Math.round(medinan.totalVerses / medinan.surahsCount) : 0;
  const totalSurahsCount = macroStats.totalSurahs || (meccan.surahsCount + medinan.surahsCount) || 1;
  const meccanSurahsSharePct = Number(((meccan.surahsCount / totalSurahsCount) * 100).toFixed(1));
  const ayahLengthRatio = mecAvgAyah > 0 ? Number((medAvgAyah / mecAvgAyah).toFixed(2)) : 0;
  const activeCategoryCount = letterStats.letters.length;

  const exportMushafMeta = useMemo(
    () => ({
      id: activeMushaf,
      name: activeMeta?.name || (activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: activeMeta?.riwayah,
    }),
    [activeMushaf, activeMeta?.name, activeMeta?.riwayah]
  );

  const exportStandardMeta = useMemo(
    () => ({
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const totalExportRows =
    8 +
    letterStats.letters.length +
    (meccan.topRhymes?.length ?? 0) +
    (medinan.topRhymes?.length ?? 0);

  const exportScopes = useMemo<ExportScopeOption[]>(
    () => [
      {
        scope: 'all',
        label: 'كامل المقارنة المكية والمدنية',
        count: totalExportRows,
        totalAvailableCount: totalExportRows,
        description: 'يشمل المؤشرات الكلية، القوافي المكية، القوافي المدنية، ومقارنة جميع الفئات الحرفية.',
        buildPayload: () =>
          buildMeccanMedinanExportPayload({
            macroStats,
            letterStats,
            mushaf: exportMushafMeta,
            statisticalStandard: exportStandardMeta,
            isSplitActive,
            tokenizationLabel,
          }),
      },
    ],
    [
      macroStats,
      letterStats,
      exportMushafMeta,
      exportStandardMeta,
      isSplitActive,
      tokenizationLabel,
      totalExportRows,
    ]
  );

  // Prepare letter difference comparison data
  const lettersComparisonData = letterStats.letters.map(letter => {
    const pMec = meccan.letterPercentages[letter] || 0;
    const pMed = medinan.letterPercentages[letter] || 0;
    const diff = Number((pMec - pMed).toFixed(2));
    return {
      letter,
      name: letterStats.letterNames[letter],
      'القرآن المكي': pMec,
      'القرآن المدني': pMed,
      diff
    };
  });

  const macroMetrics = [
    {
      title: 'عدد السور',
      meccanVal: `${meccan.surahsCount} سورة`,
      medinanVal: `${medinan.surahsCount} سورة`,
      desc: `${meccanSurahsSharePct}٪ من سور المصحف مكية`
    },
    {
      title: 'إجمالي الآيات',
      meccanVal: `${meccan.totalVerses.toLocaleString('en-US')} آية`,
      medinanVal: `${medinan.totalVerses.toLocaleString('en-US')} آية`,
      desc: `متوسط عدد الآيات بالسورة المكية ${mecAvgVerses} مقابل ${medAvgVerses} للمدنية`
    },
    {
      title: isSplitActive ? `إجمالي الوحدات (${getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy)})` : 'إجمالي الكلمات',
      meccanVal: mecWords.toLocaleString('en-US'),
      medinanVal: medWords.toLocaleString('en-US'),
      desc: isSplitActive ? 'الوحدات الإحصائية وفق معيار التجزئة النشط' : 'المفردات المنطوقة والمكتوبة'
    },
    {
      title: isSplitActive ? 'متوسط طول الآية (بالوحدات)' : 'متوسط طول الآية (بالكلمات)',
      metricId: 'avgAyahLengthWords',
      meccanVal: `${mecAvgAyah} ${isSplitActive ? 'وحدة' : 'كلمة'}`,
      medinanVal: `${medAvgAyah} ${isSplitActive ? 'وحدة' : 'كلمة'}`,
      desc: `الآيات المدنية أطول بـ ${ayahLengthRatio}× في المتوسط من المكية`
    },
    {
      title: 'متوسط طول الآية (بالحروف)',
      metricId: 'avgWordLength',
      meccanVal: `${meccan.avgAyahLengthChars} حرف`,
      medinanVal: `${medinan.avgAyahLengthChars} حرف`,
      desc: 'الكثافة الحرفية لكل آية'
    },
    {
      title: 'مؤشر تنوع المفردات (TTR)',
      metricId: 'ttr',
      meccanVal: `${mecTTR}%`,
      medinanVal: `${medTTR}%`,
      desc: isSplitActive ? 'نسبة الوحدات الفريدة إلى إجمالي الوحدات التحليلية' : 'نسبة الكلمات الفريدة إلى إجمالي الكلمات'
    },
  ];

  return (
    <div className="space-y-4">
      
      {/* Header */}
      <div className="relative p-3.5 sm:p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-wrap items-center justify-between gap-3 transition-colors">
        <ManuscriptCorner position="top-right" />
        <ManuscriptCorner position="top-left" />
        <ManuscriptCorner position="bottom-right" />
        <ManuscriptCorner position="bottom-left" />

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[6px] border border-[#1A5C5C]/30 bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 text-[#1A5C5C] dark:text-[#C5A16A] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
              <h2 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                المختبر الإحصائي الكلي: المقارنة بين المكي والمدني
              </h2>
            </div>
            <p className="text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC] pr-3.5">
              تحليل رياضي ومقارنة إحصائية جماعية بين الـ {meccan.surahsCount} سورة مكية والـ {medinan.surahsCount} سورة مدنية
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <ExportMenu
            scopes={exportScopes}
            variant="secondary"
            size="sm"
          />
        </div>
      </div>

      {/* Macro Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {macroMetrics.map((item, idx) => (
          <div key={idx} className="rounded-[8px] p-3 space-y-2 border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
            <div className="flex items-center justify-between">
              {item.metricId ? (
                <MathTooltip metricId={item.metricId} showUnderline={true}>
                  <h3 className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{item.title}</h3>
                </MathTooltip>
              ) : (
                <h3 className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{item.title}</h3>
              )}
            </div>
            
            <div className="grid grid-cols-2 gap-2 text-center pt-1 border-t border-[#DED8C9] dark:border-[#33433F] font-mono">
              <div className="p-2 rounded-[6px] border border-[#1A5C5C]/30 dark:border-[#1A5C5C]/40 bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[10px] font-semibold mb-0.5 text-[#1A5C5C] dark:text-[#79A9A0]">المكي ({meccan.surahsCount})</div>
                {item.metricId ? (
                  <MathTooltip metricId={item.metricId} value={item.meccanVal} showUnderline={false}>
                    <div className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">{item.meccanVal}</div>
                  </MathTooltip>
                ) : (
                  <div className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">{item.meccanVal}</div>
                )}
              </div>
              
              <div className="p-2 rounded-[6px] border border-[#B8935F]/30 dark:border-[#C5A16A]/40 bg-[#F7F4EA] dark:bg-[#121C1B]">
                <div className="text-[10px] font-semibold mb-0.5 text-[#8C6B37] dark:text-[#C5A16A]">المدني ({medinan.surahsCount})</div>
                {item.metricId ? (
                  <MathTooltip metricId={item.metricId} value={item.medinanVal} showUnderline={false}>
                    <div className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">{item.medinanVal}</div>
                  </MathTooltip>
                ) : (
                  <div className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">{item.medinanVal}</div>
                )}
              </div>
            </div>

            <p className="text-[10px] text-center font-mono text-[#53605E] dark:text-[#B7C1BC]">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Rhyme & Ending Structure Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        
        {/* Meccan Rhymes */}
        <div className="rounded-[8px] p-3.5 space-y-3 border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
          <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-xs bg-[#1A5C5C] inline-block"></span>
              <h3 className="font-bold text-sm font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                القوافي وفواصل الآيات في القرآن المكي
              </h3>
            </div>
            <span className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC]">تنوع صوتي وإيقاعي غني</span>
          </div>

          <div className="space-y-1.5 font-mono">
            {(meccan.topRhymes || []).map((r, i) => (
              <div key={i} className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs transition-colors">
                <span className="font-heading font-bold text-sm px-2 py-0.5 rounded-[4px] border border-[#1A5C5C]/30 bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0]">
                  {r.pattern}
                </span>
                <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                  {r.count.toLocaleString('en-US')} آية ({r.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Medinan Rhymes */}
        <div className="rounded-[8px] p-3.5 space-y-3 border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
          <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-xs bg-[#B8935F] inline-block"></span>
              <h3 className="font-bold text-sm font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                القوافي وفواصل الآيات في القرآن المدني
              </h3>
            </div>
            <span className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC]">هيمنة لفاصلة «ـون / ـين»</span>
          </div>

          <div className="space-y-1.5 font-mono">
            {(medinan.topRhymes || []).map((r, i) => (
              <div key={i} className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs transition-colors">
                <span className="font-heading font-bold text-sm px-2 py-0.5 rounded-[4px] border border-[#B8935F]/30 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                  {r.pattern}
                </span>
                <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                  {r.count.toLocaleString('en-US')} آية ({r.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* 28 Letters Distribution: Meccan vs Medinan */}
      <div className="rounded-[8px] p-4 shadow-xs space-y-3 border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
              <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
              مقارنة تردد الفئات الصوتية/الحرفية الـ {activeCategoryCount}: المكي مقابل المدني
            </h3>
            <p className="text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC] pr-3.5">
              متوسط النسبة المئوية لتكرار كل حرف في المجموعة المكية مقابل المجموعة المدنية
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <div className="flex items-center gap-1.5 text-[#1A5C5C] dark:text-[#79A9A0]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1A5C5C] inline-block"></span>
              <span>المكي</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#8C6B37] dark:text-[#C5A16A]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#B8935F] inline-block"></span>
              <span>المدني</span>
            </div>
          </div>
        </div>

        <div className="h-64 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={lettersComparisonData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
              <XAxis 
                dataKey="letter" 
                stroke={isLight ? '#7B8885' : '#8B9B96'} 
                fontSize={11} 
                tick={{ fill: isLight ? '#0F1419' : '#F4F0E7', fontFamily: 'Amiri', fontSize: 13, fontWeight: 'bold' }} 
              />
              <YAxis stroke={isLight ? '#7B8885' : '#8B9B96'} fontSize={10} tickFormatter={(v) => `${v}%`} />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: isLight ? '#FCFAF5' : '#142825', 
                  borderColor: isLight ? '#DED8C9' : '#33433F', 
                  borderRadius: '6px', 
                  color: isLight ? '#0F1419' : '#F4F0E7',
                  fontSize: 'var(--font-small-label)',
                  fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                  direction: 'rtl',
                  boxShadow: 'none'
                }}
                formatter={(val: any, name: any) => [`${val}%`, name]}
              />
              <Bar dataKey="القرآن المكي" fill="#1A5C5C" radius={[2, 2, 0, 0]} />
              <Bar dataKey="القرآن المدني" fill="#B8935F" radius={[2, 2, 0, 0]} />
              {lettersComparisonData.length > 0 && (
                <ChartMidpointMarker 
                  y={Number((Math.max(...lettersComparisonData.map(d => Math.max(Number(d['القرآن المكي']) || 0, Number(d['القرآن المدني']) || 0)), 1) / 2).toFixed(1))}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

    </div>
  );
};

export const MeccanMedinanLab = React.memo(MeccanMedinanLabComponent);
