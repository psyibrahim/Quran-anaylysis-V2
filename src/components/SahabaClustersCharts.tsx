// src/components/SahabaClustersCharts.tsx
// الإيقاع والكتلة النصية والتجانس متعدد الأبعاد واختبار CLR لعناقيد الصحابة السبعة

import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  Cell,
  Line,
  Area,
  ComposedChart,
} from 'recharts';
import {
  BarChart3,
  TrendingDown,
  Layers,
  Activity,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import { SurahData } from '../types';
import {
  SAHABA_CLUSTERS,
  SAHABA_PERMUTATION_REFERENCES,
  computeClusterStats,
} from '../data/sahabaClusters';
import { useTheme } from '../context/ThemeContext';
import { useSafeQuranCorpus } from '../context/QuranCorpusContext';
import { useSafeStatisticalStandards } from '../context/StatisticalStandardsContext';
import {
  BASELINE_STANDARD_PROFILE,
  getTerminalCategories,
  isAnalyticalSplitActive,
} from '../utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { formatSurahName } from '../utils/arabic';

interface SahabaClustersChartsProps {
  surahs: SurahData[];
  similarityMatrix?: number[][];
  onSelectSurah: (surah: SurahData) => void;
  section?: 'rhythm-volume' | 'homogeneity-clr' | 'all';
}

type CohesionDimension =
  | 'letters_jsd'
  | 'cadence_3d'
  | 'verse_endings'
  | 'diacritics'
  | 'vocabulary';

const COHESION_DIMENSIONS: { id: CohesionDimension; label: string; shortLabel: string }[] = [
  { id: 'letters_jsd', label: 'الحروف (1-√JSD)', shortLabel: 'الحروف' },
  { id: 'cadence_3d', label: 'الإيقاع (3D)', shortLabel: 'الإيقاع' },
  { id: 'verse_endings', label: 'فواصل الآيات', shortLabel: 'الفواصل' },
  { id: 'diacritics', label: 'التشكيل', shortLabel: 'التشكيل' },
  { id: 'vocabulary', label: 'المفردات (Jaccard)', shortLabel: 'المفردات' },
];

export const SahabaClustersCharts: React.FC<SahabaClustersChartsProps> = ({
  surahs,
  similarityMatrix,
  onSelectSurah,
  section = 'all',
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const corpusCtx = useSafeQuranCorpus();
  const standardsCtx = useSafeStatisticalStandards();
  const activeProfile = standardsCtx?.activeProfile ?? BASELINE_STANDARD_PROFILE;
  const isBaselineActive = standardsCtx?.isBaselineActive ?? true;
  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const propMushaf =
    (surahs[0] as any)?.mushaf ||
    (surahs[1]?.totalAyahs === 285 ? 'madani' : undefined);
  const activeMushaf = propMushaf || corpusCtx?.activeMushaf || 'kufi';
  const categoryCount = useMemo(() => getTerminalCategories(activeProfile).length, [activeProfile]);

  const effectiveSurahs = useMemo(() => {
    if (!corpusCtx) return surahs;
    const needsSplitEnrichment =
      isSplitActive && surahs.some(s => s.totalAnalyticalUnits === undefined);
    const shouldResolveFromCtx =
      surahs === corpusCtx.surahs || needsSplitEnrichment;
    if (!shouldResolveFromCtx) return surahs;
    const dataset =
      activeMushaf === 'madani' ? corpusCtx.madaniDataset : corpusCtx.kufiDataset;
    return getEffectiveSurahsAndStats(
      dataset.corpus,
      surahs,
      dataset.letterStats,
      activeProfile,
      activeMushaf,
      dataset.macroStats
    ).surahs;
  }, [corpusCtx, surahs, isSplitActive, activeMushaf, activeProfile]);

  const getSurahActiveWords = (s: SurahData) =>
    isSplitActive ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;

  const [activeChartTab, setActiveChartTab] = useState<'rhythm' | 'surahs' | 'volume' | 'cohesion'>(
    section === 'homogeneity-clr' ? 'cohesion' : 'rhythm'
  );
  const effectiveChartTab =
    section === 'homogeneity-clr'
      ? 'cohesion'
      : section === 'rhythm-volume' && activeChartTab === 'cohesion'
        ? 'rhythm'
        : activeChartTab;

  const [cohesionDim, setCohesionDim] = useState<CohesionDimension>('letters_jsd');
  const [surahsDisplayMode, setSurahsDisplayMode] = useState<'stacked' | 'grouped'>('stacked');
  const [selectedClusterId, setSelectedClusterId] = useState<number>(6);
  const [surahMetric, setSurahMetric] = useState<'words' | 'ayahs' | 'avgWords'>('words');
  const [activeGuardDetail, setActiveGuardDetail] = useState<'none' | 'length-control' | 'c7-unity'>('none');

  const clustersStats = useMemo(() => {
    return SAHABA_CLUSTERS.map(cDef =>
      computeClusterStats(cDef, effectiveSurahs, similarityMatrix, activeMushaf, activeProfile)
    );
  }, [effectiveSurahs, similarityMatrix, activeMushaf, activeProfile]);

  const totalQuranWords = useMemo(
    () => effectiveSurahs.reduce((sum, s) => sum + getSurahActiveWords(s), 0),
    [effectiveSurahs, isSplitActive]
  );
  const totalQuranAyahs = useMemo(
    () => effectiveSurahs.reduce((sum, s) => sum + s.totalAyahs, 0),
    [effectiveSurahs]
  );

  const chartData = useMemo(() => {
    return clustersStats.map(stat => {
      const c = stat.clusterDef;
      const shortTraditional = c.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ')
        ? 'ثلاث عشرة + ق'
        : c.traditionalLabel;
      return {
        id: c.id,
        name: shortTraditional,
        clusterName: c.name,
        fullName: `${c.name}: ${shortTraditional}`,
        shortLabel: `C${c.id} · ${shortTraditional}`,
        color: c.color,
        'مكية': stat.meccanCount,
        'مدنية': stat.medinanCount,
        totalSurahs: stat.totalSurahs,
        'متوسط كلمات الآية': stat.avgAyahWords,
        'متوسط حروف الآية': stat.avgAyahChars,
        'حصة الكلمات %': stat.percentageOfQuranWords,
        'حصة الآيات %': stat.percentageOfQuranAyahs,
        'إجمالي الكلمات': stat.totalWords,
        'إجمالي الآيات': stat.totalAyahs,
        'درجة التجانس %': stat.intraClusterCohesion,
        activeDimMean: Number(stat.homogeneityDimensions[cohesionDim].mean.toFixed(2)),
        activeDimMedian: Number(stat.homogeneityDimensions[cohesionDim].median.toFixed(2)),
        activeDimIqr: Number(stat.homogeneityDimensions[cohesionDim].iqr.toFixed(2)),
        clrProfile: stat.clrProfile,
        permutationReference: stat.permutationReference,
      };
    });
  }, [clustersStats, cohesionDim]);

  const rhythmDomains = useMemo(() => {
    const maxWords = Math.max(...chartData.map(d => d['متوسط كلمات الآية']), 20);
    const maxChars = Math.max(...chartData.map(d => d['متوسط حروف الآية']), 85);
    return {
      leftMax: Math.ceil((maxWords + 1) / 2) * 2,
      rightMax: Math.ceil((maxChars + 2) / 5) * 5,
    };
  }, [chartData]);

  const selectedClusterStats = useMemo(() => {
    return clustersStats.find(s => s.clusterDef.id === selectedClusterId) || clustersStats[0];
  }, [clustersStats, selectedClusterId]);

  const drillDownSurahsData = useMemo(() => {
    return selectedClusterStats.surahs.map(s => {
      const words = getSurahActiveWords(s);
      const avgWords = s.totalAyahs > 0 ? Number((words / s.totalAyahs).toFixed(1)) : 0;
      const fillColor = s.number === 50
        ? isLight
          ? '#8C6B37'
          : '#C5A16A'
        : s.isMeccan
          ? '#B8935F'
          : isLight
            ? '#1A5C5C'
            : '#2B7470';
      return {
        surah: s,
        number: s.number,
        name: s.name,
        displayName: `${s.number}. ${s.name.replace(/^سورة\s+/, '')}`,
        words,
        ayahs: s.totalAyahs,
        avgWords,
        isMeccan: s.isMeccan,
        isQaf: s.number === 50,
        color: fillColor,
      };
    });
  }, [selectedClusterStats, isLight, isSplitActive]);

  const unitShort = isSplitActive ? 'وحدة' : 'كلمة';
  const unitPlural = isSplitActive ? 'وحدات' : 'كلمات';
  const unitPerAyahShort = isSplitActive ? 'و/آ' : 'ك/آ';
  const unitPerAyahLabel = isSplitActive ? 'وحدة/آية' : 'كلمة/آية';
  const charPerAyahShort = isBaselineActive ? 'ح/آ' : 'و.ح/آ';
  const charPerAyahLabel = isBaselineActive ? 'حرف/آية' : 'وحدة حرفية/آية';

  const c1Stats = clustersStats[0];
  const c7Stats = clustersStats[6];
  const permRefs = SAHABA_PERMUTATION_REFERENCES[activeMushaf];
  const c1VocabRef = permRefs?.[1]?.notableCells.find(c => c.dimension === 'vocabulary');
  const c1LetterRef = permRefs?.[1]?.notableCells.find(c => c.dimension === 'letters_jsd');
  const c3DiacriticRef = permRefs?.[3]?.notableCells.find(c => c.dimension === 'diacritics');

  const tooltipStyle = {
    backgroundColor: isLight ? '#FBF9F2' : '#121C1B',
    borderColor: isLight ? '#DED8C9' : '#33433F',
    borderRadius: '8px',
    color: isLight ? '#0F1419' : '#F4F0E7',
    fontSize: 'var(--font-small-base)',
    fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
    direction: 'rtl' as const,
    boxShadow: isLight ? '0 4px 12px rgba(0,0,0,0.06)' : '0 10px 15px -3px rgba(0,0,0,0.45)',
    padding: '8px 12px',
  };

  const axisTickFill = isLight ? '#0F1419' : '#C7CEC9';
  const axisStroke = isLight ? '#53605E' : '#A8BCB9';
  const gridStroke = isLight ? '#E8E2D6' : '#23302D';

  const cardClass = isLight
    ? 'bg-[#FBF9F2] border-[#DED8C9]'
    : 'bg-[#172322] border-[#33433F]';
  const wellClass = isLight
    ? 'bg-[#F7F4EA] border-[#DED8C9]'
    : 'bg-[#121C1B] border-[#33433F]';

  // =========================================================================
  // SECTION: HOMOGENEITY & CLR (Full-Width Chart + Standalone Full-Width Table)
  // =========================================================================
  if (effectiveChartTab === 'cohesion') {
    const activeDimMeta = COHESION_DIMENSIONS.find(d => d.id === cohesionDim) || COHESION_DIMENSIONS[0];
    return (
      <div className="space-y-3.5 w-full min-w-0">
        {/* Top Bar: 5 Dimensions + On-Demand Guard Chips */}
        <div className={`rounded-[8px] p-3 border transition-colors space-y-2.5 ${cardClass}`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                  التجانس الداخلي وفضاء CLR ({activeMushaf === 'madani' ? 'ورش المدني' : 'حفص الكوفي'})
                </h3>
                <p className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                  5 أبعاد مستقلة · فضاء CLR ({categoryCount} فئة) · المتوسط والوسيط وIQR · أهلية الشذوذ n ≥ 10
                  {!isBaselineActive ? ` · ${activeProfile.name}` : ''}
                </p>
              </div>
            </div>

            {/* 5 Independent Dimensions Selector */}
            <div className={`flex flex-wrap items-center gap-1 p-1 rounded-[6px] border shrink-0 ${wellClass}`}>
              {COHESION_DIMENSIONS.map(dim => (
                <button
                  key={dim.id}
                  type="button"
                  onClick={() => setCohesionDim(dim.id)}
                  className={`px-2.5 py-1 rounded-[4px] text-[11px] font-sans-arabic transition-colors cursor-pointer whitespace-nowrap ${
                    cohesionDim === dim.id
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  {dim.label}
                </button>
              ))}
            </div>
          </div>

          {/* Concise Numeric Indicators + On-Demand Details Triggers */}
          <div
            className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
              isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setActiveGuardDetail(prev => (prev === 'length-control' ? 'none' : 'length-control'))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border transition-colors cursor-pointer ${
                  activeGuardDetail === 'length-control'
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C] dark:border-[#2B7470] font-bold'
                    : isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:border-[#1A5C5C]/50'
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:border-[#2B7470]/60'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="font-sans-arabic">
                  ضبط الطول K=5: C1 (q35={c1VocabRef?.q35.toFixed(3) ?? '0.028'}) · K=10: غير دال
                  {!isBaselineActive && ' (مرجع كانوني 28D)'}
                </span>
                {activeGuardDetail === 'length-control' ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveGuardDetail(prev => (prev === 'c7-unity' ? 'none' : 'c7-unity'))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border transition-colors cursor-pointer ${
                  activeGuardDetail === 'c7-unity'
                    ? 'bg-[#8C6B37] dark:bg-[#C5A16A] text-[#F4F0E7] dark:text-[#101817] border-[#8C6B37] dark:border-[#C5A16A] font-bold'
                    : isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#8C6B37] hover:border-[#B8935F]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#C5A16A] hover:border-[#C5A16A]/60'
                }`}
              >
                <span>وحدة C7: Silhouette=0.0470</span>
                {activeGuardDetail === 'c7-unity' ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <span className="text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic">
              البُعد النشط: <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{activeDimMeta.label}</strong>
            </span>
          </div>

          {/* Expandable On-Demand Guard Panel */}
          {activeGuardDetail === 'length-control' && (
            <div className={`p-3 rounded-[6px] border text-xs font-sans-arabic space-y-2 ${wellClass}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                  مرجعيات ضبط الطول الطبقي ({activeMushaf === 'madani' ? 'ورش المدني' : 'حفص الكوفي'} · B=5000 · m=35)
                </strong>
                <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9] tabular-nums">
                  عتبة الدلالة: q35 &lt; 0.05
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
                {c1VocabRef && (
                  <div className={`p-2.5 rounded-[6px] border ${cardClass}`}>
                    <div className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      C1 · {c1VocabRef.dimensionLabel}
                    </div>
                    <div className="mt-1 text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                      مرصود {c1VocabRef.observed}% مقابل عشوائي {c1VocabRef.nullMean}% (z={c1VocabRef.zScore})
                    </div>
                    <div className="mt-0.5 font-mono text-[#53605E] dark:text-[#A8BCB9] tabular-nums">
                      K=5: q35={c1VocabRef.q35.toFixed(4)} · K=10: q35={c1VocabRef.k10q35.toFixed(4)}
                    </div>
                  </div>
                )}
                {c1LetterRef && (
                  <div className={`p-2.5 rounded-[6px] border ${cardClass}`}>
                    <div className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      C1 · {c1LetterRef.dimensionLabel}
                    </div>
                    <div className="mt-1 text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                      مرصود {c1LetterRef.observed}% مقابل عشوائي {c1LetterRef.nullMean}% (z={c1LetterRef.zScore})
                    </div>
                    <div className="mt-0.5 font-mono text-[#53605E] dark:text-[#A8BCB9] tabular-nums">
                      K=5: q35={c1LetterRef.q35.toFixed(4)} · K=10: q35={c1LetterRef.k10q35.toFixed(4)}
                    </div>
                  </div>
                )}
                {c3DiacriticRef && (
                  <div className={`p-2.5 rounded-[6px] border ${cardClass}`}>
                    <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      C3 · {c3DiacriticRef.dimensionLabel}
                    </div>
                    <div className="mt-1 text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                      مرصود {c3DiacriticRef.observed}% مقابل عشوائي {c3DiacriticRef.nullMean}% (z={c3DiacriticRef.zScore})
                    </div>
                    <div className="mt-0.5 font-mono text-[#53605E] dark:text-[#A8BCB9] tabular-nums">
                      K=5: q35={c3DiacriticRef.q35.toFixed(4)} ({c3DiacriticRef.isSignificantAtK5 ? 'هامش ~0.17%' : 'غير دال'}) · K=10: {c3DiacriticRef.k10q35.toFixed(4)}
                    </div>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                عند التضييق إلى K=10 لا تصمد أي خلية تحت عتبة 0.05 في كلا المصحفين؛ وبقية الخلايا في C2 وC4–C7 لا تتجاوز الدلالة عند K=5.
                {!isBaselineActive && (
                  <span className="block mt-1 text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                    ملاحظة: أرقام اختبار التبديل المرجعية أعلاه محسوبة على المعيار المرجعي الكانوني (28 حرفاً)، بينما تُحدَّث قيم التجانس (1-√JSD) ومسافات CLR أعلاه وأدناه تلقائياً وفق المعيار النشط حالياً ({activeProfile.name} · {categoryCount} فئة).
                  </span>
                )}
              </p>
            </div>
          )}

          {activeGuardDetail === 'c7-unity' && (
            <div className={`p-3 rounded-[6px] border text-xs font-mono space-y-1 tabular-nums ${wellClass}`}>
              <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                استقرار وحدة العنقود السابع (المفصل: الذاريات 51 ← الناس 114)
              </div>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                معامل Silhouette عند حد 77|78 يبلغ <strong className="text-[#0F1419] dark:text-[#F4F0E7]">0.0470</strong> فقط (عدم انفصال). الارتفاع الاستكشافي عند 107|108 (<strong className="text-[#0F1419] dark:text-[#F4F0E7]">0.3602</strong>) أثر مباشر لقِصر الطول المتطرف في السور السبع الأخيرة (108–114) ولا يؤسس تقسيماً هيكلياً.
              </p>
            </div>
          )}
        </div>

        {/* Full-Width 5D Homogeneity Bar Chart */}
        <div className={`w-full rounded-[8px] p-3.5 border ${cardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs sm:leading-[var(--text-sm--line-height)] font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
              توزيع متوسط {activeDimMeta.label} عبر العناقيد السبعة
            </span>
            <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
              انقر على أي عمود لتمييز صفه في جدول CLR أدناه
            </span>
          </div>

          <div className="h-60 sm:h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 16, left: -8, bottom: 16 }}
                onClick={(e: any) => {
                  const id = e?.activePayload?.[0]?.payload?.id;
                  if (id) setSelectedClusterId(id);
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  stroke={axisStroke}
                  tick={{ fill: axisTickFill, fontFamily: 'Amiri, IBM Plex Mono', fontSize: 11 }}
                  interval={0}
                />
                <YAxis
                  stroke={axisStroke}
                  fontSize={10}
                  domain={
                    cohesionDim === 'letters_jsd' || cohesionDim === 'diacritics'
                      ? [65, 100]
                      : [0, 100]
                  }
                  tickFormatter={v => `${v}%`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: any, _name: any, item: any) => {
                    const p = item.payload;
                    return [
                      `متوسط: ${val}% | وسيط: ${p.activeDimMedian}% | IQR: ${p.activeDimIqr}%`,
                      activeDimMeta.shortLabel,
                    ];
                  }}
                  labelFormatter={(label: any) => `${label}`}
                />
                <Bar
                  dataKey="activeDimMean"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={68}
                  cursor="pointer"
                  isAnimationActive={false}
                >
                  {chartData.map(entry => {
                    const isSelected = selectedClusterId === entry.id;
                    return (
                      <Cell
                        key={`cell-coh-${entry.id}`}
                        fill={
                          isSelected
                            ? isLight
                              ? '#1A5C5C'
                              : '#2B7470'
                            : isLight
                              ? '#88ADA8'
                              : '#375A56'
                        }
                        stroke={isSelected ? (isLight ? '#8C6B37' : '#C5A16A') : undefined}
                        strokeWidth={isSelected ? 1.5 : 0}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Standalone Full-Width CLR & Dispersion Metrics Table (Bottom Full Workspace Width) */}
        <section
          aria-label="جدول مقاييس التشتت وفضاء CLR"
          className={`w-full rounded-[8px] border overflow-hidden ${cardClass}`}
        >
          <div
            className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
              isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'
            }`}
          >
            <h4 className="text-xs sm:leading-[var(--text-sm--line-height)] font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
              مقاييس التشتت وفضاء CLR (M_i &gt; 3.5) — {activeDimMeta.label}
            </h4>
            <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9] tabular-nums">
              C1–C4 وصفية (n&lt;10) · C5–C7 مؤهلة للاختبار الإحصائي
            </span>
          </div>

          <div className="w-full overflow-x-auto md:overflow-x-visible">
            <table className="w-full min-w-[680px] md:min-w-0 text-right text-xs font-mono tabular-nums border-collapse">
              <thead>
                <tr
                  className={`border-b ${
                    isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#C5A16A]'
                  }`}
                >
                  <th className="py-2.5 px-3 font-sans-arabic">العنقود</th>
                  <th className="py-2.5 px-2.5 text-center font-sans-arabic">السور</th>
                  <th className="py-2.5 px-2.5 text-center font-sans-arabic">المتوسط</th>
                  <th className="py-2.5 px-2.5 text-center font-sans-arabic">الوسيط</th>
                  <th className="py-2.5 px-2.5 text-center font-sans-arabic">المدى الربيعي (IQR)</th>
                  <th className="py-2.5 px-3 font-sans-arabic">الأبعد عن مركز CLR ({categoryCount}D · d_A)</th>
                  <th className="py-2.5 px-3 font-sans-arabic">اختبار الشذوذ (M_i &gt; 3.5)</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-[#E8E2D6]' : 'divide-[#23302D]'}`}>
                {chartData.map(row => {
                  const isSelected = selectedClusterId === row.id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedClusterId(row.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? isLight
                            ? 'bg-[#E8F1EF]/75'
                            : 'bg-[#183130]/75'
                          : isLight
                            ? 'hover:bg-[#F7F4EA]'
                            : 'hover:bg-[#121C1B]'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: row.color }}
                            aria-hidden="true"
                          />
                          <span className="font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                            C{row.id} · {row.name}
                          </span>
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-bold text-[#53605E] dark:text-[#A8BCB9]">
                        {row.totalSurahs}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {row.activeDimMean.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-2.5 text-center text-[#0F1419] dark:text-[#F4F0E7]">
                        {row.activeDimMedian.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-2.5 text-center text-[#53605E] dark:text-[#A8BCB9]">
                        {row.activeDimIqr.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-3 font-heading whitespace-nowrap text-[#0F1419] dark:text-[#F4F0E7]">
                        #{row.clrProfile.furthestSurahNumber}{' '}
                        {formatSurahName(row.clrProfile.furthestSurahName)}{' '}
                        <span className="font-mono text-[11px] text-[#53605E] dark:text-[#A8BCB9]">
                          (d={row.clrProfile.maxDistance.toFixed(3)})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] whitespace-nowrap font-sans-arabic">
                        {!row.clrProfile.isOutlierTestEligible ? (
                          <span className="text-[#8C6B37] dark:text-[#C5A16A]">
                            وصفي فقط (<span className="font-mono">n={row.clrProfile.clusterSize} &lt; 10</span>)
                          </span>
                        ) : row.clrProfile.outlierCount === 0 ? (
                          <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                            مؤهل · <span className="font-mono">M_max={row.clrProfile.maxModifiedZ?.toFixed(2)} ≤ 3.5</span>
                          </span>
                        ) : (
                          <span className="text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                            {row.clrProfile.outlierCount} شاذة · <span className="font-mono">M_max={row.clrProfile.maxModifiedZ?.toFixed(2)}</span>
                          </span>
                        )}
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
  }

  // =========================================================================
  // SECTION: RHYTHM, REVELATION & VOLUME (Full-Width Macro + Standalone Full-Width Cluster Surah Curve)
  // =========================================================================
  return (
    <div className="space-y-3.5 w-full min-w-0">
      {/* Legacy KPI Strip (only when section === 'all') */}
      {section === 'all' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
          <div className={`rounded-[8px] p-2.5 border ${cardClass}`}>
            <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] block">الهيكل العام</span>
            <strong className="text-base text-[#0F1419] dark:text-[#F4F0E7]">7 عناقيد + الفاتحة</strong>
          </div>
          <div className={`rounded-[8px] p-2.5 border ${cardClass}`}>
            <span className="text-[10px] text-[#1A5C5C] dark:text-[#79A9A0] block">انحدار الإيقاع</span>
            <strong className="text-base text-[#1A5C5C] dark:text-[#79A9A0]">
              {c1Stats?.avgAyahWords} ← {c7Stats?.avgAyahWords} {unitPerAyahShort}
            </strong>
          </div>
          <div className={`rounded-[8px] p-2.5 border ${cardClass}`}>
            <span className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] block">العنقود السادس</span>
            <strong className="text-base text-[#8C6B37] dark:text-[#C5A16A]">14 سورة (مع ق)</strong>
          </div>
          <div className={`rounded-[8px] p-2.5 border ${cardClass}`}>
            <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] block">حزب المفصل (C7)</span>
            <strong className="text-base text-[#0F1419] dark:text-[#F4F0E7]">64 سورة (56.1%)</strong>
          </div>
        </div>
      )}

      {/* Unified Controls Toolbar */}
      <div className={`rounded-[8px] px-3.5 py-2.5 border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${cardClass}`}>
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
          <h3 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
            الإيقاع النظمي والكتلة النصية ({activeMushaf === 'madani' ? 'ورش' : 'حفص'}{isSplitActive ? ' · وحدات تحليلية' : ''})
          </h3>
        </div>

        <div className={`flex flex-wrap items-center gap-1 p-1 rounded-[6px] border shrink-0 self-start lg:self-auto ${wellClass}`}>
          <button
            type="button"
            onClick={() => setActiveChartTab('rhythm')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-sans-arabic transition-colors cursor-pointer whitespace-nowrap ${
              effectiveChartTab === 'rhythm'
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            <span>التدرج الإيقاعي</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveChartTab('surahs')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-sans-arabic transition-colors cursor-pointer whitespace-nowrap ${
              effectiveChartTab === 'surahs'
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>النزول (مكي / مدني)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveChartTab('volume')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-sans-arabic transition-colors cursor-pointer whitespace-nowrap ${
              effectiveChartTab === 'volume'
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>الكتلة النصية (%)</span>
          </button>

          {section === 'all' && (
            <button
              type="button"
              onClick={() => setActiveChartTab('cohesion')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-sans-arabic transition-colors cursor-pointer whitespace-nowrap text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>التجانس وCLR</span>
            </button>
          )}
        </div>
      </div>

      {/* FULL-WIDTH MACRO CHART PANEL */}
      <div className={`w-full rounded-[8px] p-3.5 border space-y-3 ${cardClass}`}>
        {effectiveChartTab === 'rhythm' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                منحنى الانحدار الإيقاعي عبر العناقيد (انقر لتحديد العنقود أدناه)
              </span>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#53605E] dark:text-[#A8BCB9]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#1A5C5C] dark:bg-[#2B7470] inline-block" />
                  <span>{unitPerAyahLabel}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#8C6B37] dark:bg-[#C5A16A] inline-block" />
                  <span>{charPerAyahLabel}</span>
                </span>
              </div>
            </div>

            <div className="h-80 sm:h-96 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 14, right: 18, left: 4, bottom: 16 }}
                  onClick={(e: any) => {
                    const id = e?.activePayload?.[0]?.payload?.id;
                    if (id) setSelectedClusterId(id);
                  }}
                >
                  <defs>
                    <linearGradient id="sahabaRhythmGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={isLight ? '#1A5C5C' : '#2B7470'} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={isLight ? '#1A5C5C' : '#2B7470'} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    stroke={axisStroke}
                    padding={{ left: 20, right: 20 }}
                    tick={{ fill: axisTickFill, fontFamily: 'Amiri, IBM Plex Mono', fontSize: 11 }}
                    interval={0}
                  />
                  <YAxis
                    yAxisId="left"
                    domain={[0, rhythmDomains.leftMax]}
                    tickCount={6}
                    stroke={isLight ? '#1A5C5C' : '#79A9A0'}
                    fontSize={10}
                    tickFormatter={v => `${v} ${isSplitActive ? 'و' : 'ك'}`}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, rhythmDomains.rightMax]}
                    tickCount={6}
                    stroke={isLight ? '#8C6B37' : '#C5A16A'}
                    fontSize={10}
                    tickFormatter={v => `${v} ح`}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: any, name: any) => {
                      if (name === 'متوسط كلمات الآية' || name === 'متوسط وحدات الآية') {
                        return [`${value} ${unitPerAyahShort}`, isSplitActive ? 'متوسط وحدات الآية' : 'متوسط كلمات الآية'];
                      }
                      if (name === 'متوسط حروف الآية' || name === 'متوسط الوحدات الحرفية/آية') {
                        return [`${value} ${charPerAyahShort}`, isBaselineActive ? 'متوسط حروف الآية' : 'متوسط الوحدات الحرفية/آية'];
                      }
                      return [value, name];
                    }}
                    labelFormatter={(label: any) => `${label}`}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="متوسط كلمات الآية"
                    name={isSplitActive ? 'متوسط وحدات الآية' : 'متوسط كلمات الآية'}
                    stroke={isLight ? '#1A5C5C' : '#2B7470'}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#sahabaRhythmGrad)"
                    dot={{
                      r: 4,
                      fill: isLight ? '#1A5C5C' : '#2B7470',
                      stroke: isLight ? '#FBF9F2' : '#172322',
                      strokeWidth: 1.5,
                    }}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="متوسط حروف الآية"
                    name={isBaselineActive ? 'متوسط حروف الآية' : 'متوسط الوحدات الحرفية/آية'}
                    stroke={isLight ? '#8C6B37' : '#C5A16A'}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{
                      r: 3.5,
                      fill: isLight ? '#8C6B37' : '#C5A16A',
                      stroke: isLight ? '#FBF9F2' : '#172322',
                      strokeWidth: 1.5,
                    }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className={`px-3 py-2 rounded-[6px] border text-[11px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 ${wellClass}`}>
              <span className="text-[#0F1419] dark:text-[#F4F0E7]">
                <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">C1: {c1Stats?.avgAyahWords} {unitPerAyahShort}</strong> ({c1Stats?.avgAyahChars} {charPerAyahShort})
                <span className="mx-1.5 text-[#B8935F]">←</span>
                <strong className="text-[#8C6B37] dark:text-[#C5A16A]">C7: {c7Stats?.avgAyahWords} {unitPerAyahShort}</strong> ({c7Stats?.avgAyahChars} {charPerAyahShort})
              </span>
              <span className="text-[#53605E] dark:text-[#A8BCB9]">
                انخفاض طول الآية: {c1Stats?.avgAyahWords ? Math.round(((c1Stats.avgAyahWords - c7Stats.avgAyahWords) / c1Stats.avgAyahWords) * 100) : 79}%
              </span>
            </div>
          </>
        )}

        {effectiveChartTab === 'surahs' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                توزيع السور المكية والمدنية عبر العناقيد (انقر لتحديد العنقود أدناه)
              </span>
              <div className={`flex items-center gap-1 p-0.5 rounded-[6px] border ${wellClass}`}>
                <button
                  type="button"
                  onClick={() => setSurahsDisplayMode('stacked')}
                  className={`px-2.5 py-0.5 rounded-[4px] text-[11px] font-sans-arabic transition-colors cursor-pointer ${
                    surahsDisplayMode === 'stacked'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : 'text-[#53605E] dark:text-[#A8BCB9]'
                  }`}
                >
                  تراكمي
                </button>
                <button
                  type="button"
                  onClick={() => setSurahsDisplayMode('grouped')}
                  className={`px-2.5 py-0.5 rounded-[4px] text-[11px] font-sans-arabic transition-colors cursor-pointer ${
                    surahsDisplayMode === 'grouped'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : 'text-[#53605E] dark:text-[#A8BCB9]'
                  }`}
                >
                  مقارن
                </button>
              </div>
            </div>

            <div className="h-64 sm:h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 14, left: -10, bottom: 16 }}
                  onClick={(e: any) => {
                    const id = e?.activePayload?.[0]?.payload?.id;
                    if (id) setSelectedClusterId(id);
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    stroke={axisStroke}
                    tick={{ fill: axisTickFill, fontFamily: 'Amiri, IBM Plex Mono', fontSize: 11 }}
                    interval={0}
                  />
                  <YAxis stroke={axisStroke} fontSize={10} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: any, name: any) => [`${value} سورة`, name]}
                    labelFormatter={(label: any) => `${label}`}
                  />
                  <Legend
                    wrapperStyle={{
                      paddingTop: '6px',
                      fontSize: 'var(--font-small-label)',
                      fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                    }}
                  />
                  <Bar
                    dataKey="مكية"
                    fill="#B8935F"
                    stackId={surahsDisplayMode === 'stacked' ? 'a' : undefined}
                    radius={surahsDisplayMode === 'stacked' ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                    maxBarSize={68}
                    cursor="pointer"
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="مدنية"
                    fill={isLight ? '#1A5C5C' : '#2B7470'}
                    stackId={surahsDisplayMode === 'stacked' ? 'a' : undefined}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={68}
                    cursor="pointer"
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className={`px-3 py-2 rounded-[6px] border text-[11px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 ${wellClass}`}>
              <span className="text-[#0F1419] dark:text-[#F4F0E7]">
                <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">C1: 100% مدنية</strong> (3/3)
                <span className="mx-1.5 text-[#B8935F]">·</span>
                <strong className="text-[#8C6B37] dark:text-[#C5A16A]">C3–C5: أغلبية مكية</strong>
              </span>
              <span className="text-[#53605E] dark:text-[#A8BCB9]">
                C7 المفصل: {c7Stats?.meccanCount} مك / {c7Stats?.medinanCount} مد
              </span>
            </div>
          </>
        )}

        {effectiveChartTab === 'volume' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
              <span className="font-bold font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                {isSplitActive ? 'حصة الوحدات التحليلية مقابل حصة الآيات (%)' : 'حصة الكلمات مقابل حصة الآيات (%)'} عبر العناقيد السبعة
              </span>
              <span className="text-[11px] text-[#53605E] dark:text-[#A8BCB9]">
                {totalQuranWords.toLocaleString('en-US')} {isSplitActive ? 'وحدة تحليلية' : 'كلمة'} · {totalQuranAyahs.toLocaleString('en-US')} آية
              </span>
            </div>

            <div className="h-64 sm:h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 14, left: -10, bottom: 16 }}
                  onClick={(e: any) => {
                    const id = e?.activePayload?.[0]?.payload?.id;
                    if (id) setSelectedClusterId(id);
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    stroke={axisStroke}
                    tick={{ fill: axisTickFill, fontFamily: 'Amiri, IBM Plex Mono', fontSize: 11 }}
                    interval={0}
                  />
                  <YAxis stroke={axisStroke} fontSize={10} tickFormatter={v => `${v}%`} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any, name: any) => [`${val}% من المصحف`, name]}
                    labelFormatter={(label: any) => `${label}`}
                  />
                  <Legend
                    wrapperStyle={{
                      paddingTop: '6px',
                      fontSize: 'var(--font-small-label)',
                      fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                    }}
                  />
                  <Bar
                    dataKey="حصة الكلمات %"
                    name={isSplitActive ? 'حصة الوحدات التحليلية %' : 'حصة الكلمات %'}
                    fill={isLight ? '#1A5C5C' : '#2B7470'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                    cursor="pointer"
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="حصة الآيات %"
                    fill="#B8935F"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                    cursor="pointer"
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className={`px-3 py-2 rounded-[6px] border text-[11px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 ${wellClass}`}>
              <span className="text-[#0F1419] dark:text-[#F4F0E7]">
                <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">C1:</strong> 2.6% سور ← {c1Stats?.percentageOfQuranWords}% {unitPlural}
              </span>
              <span className="text-[#53605E] dark:text-[#A8BCB9]">
                <strong className="text-[#8C6B37] dark:text-[#C5A16A]">C7:</strong> 56.1% سور ← {c7Stats?.percentageOfQuranWords}% {unitPlural}
              </span>
            </div>
          </>
        )}
      </div>

      {/* STANDALONE FULL-WIDTH BOTTOM ELEMENT: منحنى سور العنقود (1/2/3/4/5/6/7) */}
      <section
        aria-label="منحنى سور العنقود"
        className={`w-full rounded-[8px] p-3.5 sm:p-4 border space-y-3 ${cardClass}`}
      >
        {/* Header + Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-[2px] shrink-0"
              style={{ backgroundColor: selectedClusterStats.clusterDef.color }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h4 className="font-cat-large-body-lg-resp font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                منحنى سور {selectedClusterStats.clusterDef.name} (
                {selectedClusterStats.clusterDef.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ')
                  ? 'ثلاث عشرة + ق'
                  : selectedClusterStats.clusterDef.traditionalLabel}
                ) — {selectedClusterStats.totalSurahs} سورة
              </h4>
              <p className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                عرض كامل بعرض الغرفة لجميع السور الـ {selectedClusterStats.totalSurahs} · انقر على أي عمود لفتح السورة
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#B8935F]" />
                <span>مكية</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1A5C5C] dark:bg-[#2B7470]" />
                <span>مدنية</span>
              </span>
              {selectedClusterId === 6 && (
                <span className="inline-flex items-center gap-1 font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#8C6B37] dark:bg-[#C5A16A]" />
                  <span>سورة ق (50)</span>
                </span>
              )}
            </div>

            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border font-sans-arabic text-[11px] ${wellClass}`}>
              {(
                [
                  { id: 'words', label: isSplitActive ? 'الوحدات التحليلية' : 'الكلمات' },
                  { id: 'ayahs', label: 'الآيات' },
                  { id: 'avgWords', label: 'متوسط الآية' },
                ] as const
              ).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSurahMetric(m.id)}
                  className={`px-2.5 py-1 rounded-[4px] text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    surahMetric === m.id
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Full-Width C1–C7 Selector Strip */}
        <div className={`grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5 p-1 rounded-[6px] border ${wellClass}`}>
          {clustersStats.map(stat => {
            const c = stat.clusterDef;
            const isSelected = selectedClusterId === c.id;
            const shortTrad = c.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ')
              ? 'ثلاث عشرة+ق'
              : c.id === 7
                ? 'المفصل'
                : c.traditionalLabel;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedClusterId(c.id)}
                className={`py-1.5 px-1.5 rounded-[4px] text-[10.5px] font-mono tabular-nums transition-colors cursor-pointer flex items-center justify-between gap-1 ${
                  isSelected
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
                title={`${c.name}: ${c.traditionalLabel} (${c.countRule})`}
              >
                <span className="inline-flex items-center gap-1 min-w-0">
                  <span
                    className="w-1.5 h-1.5 rounded-[1px] shrink-0"
                    style={{ backgroundColor: isSelected ? '#F4F0E7' : c.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-heading">
                    {c.id}·{shortTrad}
                  </span>
                </span>
                <span className="text-[10px] opacity-80 shrink-0">({stat.totalSurahs})</span>
              </button>
            );
          })}
        </div>

        {/* Spacious Full-Width Surah BarChart */}
        <div className="h-72 sm:h-80 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={drillDownSurahsData}
              margin={{
                top: 10,
                right: 14,
                left: -6,
                bottom: selectedClusterId === 7 ? 56 : 36,
              }}
              onClick={(e: any) => {
                const s = e?.activePayload?.[0]?.payload?.surah;
                if (s) onSelectSurah(s);
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="displayName"
                stroke={axisStroke}
                fontSize={selectedClusterId === 7 ? 9 : 11}
                interval={selectedClusterId === 7 ? 1 : 0}
                angle={selectedClusterId === 7 ? -48 : -16}
                textAnchor="end"
                height={selectedClusterId === 7 ? 64 : 44}
                tick={{ fill: axisTickFill, fontFamily: 'Amiri', fontWeight: 'bold' }}
              />
              <YAxis stroke={axisStroke} fontSize={10} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: any) => {
                  if (surahMetric === 'words') {
                    return [`${Number(val).toLocaleString('en-US')} ${unitShort}`, isSplitActive ? 'الوحدات التحليلية' : 'الكلمات'];
                  }
                  if (surahMetric === 'ayahs') return [`${val} آية`, 'الآيات'];
                  return [`${val} ${unitPerAyahLabel}`, 'متوسط الآية'];
                }}
                labelFormatter={(_label: any, payload: any) => {
                  const p = payload?.[0]?.payload;
                  if (!p) return '';
                  return `${formatSurahName(p.name)} (${p.isMeccan ? 'مكية' : 'مدنية'}) · #${p.number}`;
                }}
              />
              <Bar
                dataKey={
                  surahMetric === 'words'
                    ? 'words'
                    : surahMetric === 'ayahs'
                      ? 'ayahs'
                      : 'avgWords'
                }
                radius={[4, 4, 0, 0]}
                maxBarSize={selectedClusterId === 7 ? 16 : 64}
                cursor="pointer"
                isAnimationActive={false}
              >
                {drillDownSurahsData.map((entry, idx) => (
                  <Cell
                    key={`cell-drill-${idx}`}
                    fill={entry.color}
                    stroke={entry.isQaf ? (isLight ? '#0F1419' : '#F4F0E7') : undefined}
                    strokeWidth={entry.isQaf ? 1.5 : 0}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Selected Cluster Summary Footer */}
        <div className={`px-3 py-2 rounded-[6px] border flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${wellClass}`}>
          <span className="text-[#0F1419] dark:text-[#F4F0E7]">
            <strong>{selectedClusterStats.totalSurahs}</strong> سورة
            <span className="mx-1.5 text-[#B8935F]">·</span>
            <strong>{selectedClusterStats.totalAyahs.toLocaleString('en-US')}</strong> آية ({selectedClusterStats.percentageOfQuranAyahs}%)
            <span className="mx-1.5 text-[#B8935F]">·</span>
            متوسط الآية <strong>{selectedClusterStats.avgAyahWords}</strong> {unitPerAyahShort}
          </span>
          <span className="text-[#53605E] dark:text-[#A8BCB9]">
            <strong>{selectedClusterStats.totalWords.toLocaleString('en-US')}</strong> {isSplitActive ? 'وحدة تحليلية' : 'كلمة'} ({selectedClusterStats.percentageOfQuranWords}% من المصحف)
          </span>
        </div>
      </section>
    </div>
  );
};
